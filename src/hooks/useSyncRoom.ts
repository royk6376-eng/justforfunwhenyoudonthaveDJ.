'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AudioReadyStatus,
  ClientMessage,
  DemoPreset,
  DeviceInfo,
  PlaybackState,
  ServerMessage,
  Track,
} from '@shared/protocol';
import { ClockSyncEstimator, localNowMs, type ClockSyncSnapshot } from '@/lib/clockSync';
import { SyncAudioEngine } from '@/lib/audioEngine';
import { getApiBaseUrl, getWsUrl } from '@/lib/config';
import {
  generateRandomUsername,
  getOrCreateClientIdentity,
  persistUsername,
} from '@/lib/username';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'error';

export function useSyncRoom(roomCode: string) {
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [youId, setYouId] = useState<string>('');
  const [username, setUsername] = useState<string>('Sync Listener');
  const [hostId, setHostId] = useState<string | null>(null);
  const [hostOnlyControl, setHostOnlyControl] = useState<boolean>(false);
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [playback, setPlayback] = useState<PlaybackState>({
    status: 'idle',
    trackId: null,
    trackPositionSec: 0,
    anchorServerTimeMs: Date.now(),
    playbackRate: 1.0,
    sequence: 0,
  });

  const [syncStats, setSyncStats] = useState<ClockSyncSnapshot>({
    offsetMs: 0,
    rttMs: null,
    sampleCount: 0,
    quality: 'syncing',
  });
  const [driftMs, setDriftMs] = useState<number>(0);
  const [audioStatus, setAudioStatus] = useState<AudioReadyStatus>('suspended');
  const [audioDetail, setAudioDetail] = useState<string | null>(null);
  const [volume, setVolumeState] = useState<number>(0.85);
  const [muted, setMutedState] = useState<boolean>(false);
  const [calibrationMs, setCalibrationMsState] = useState<number>(0);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const clockRef = useRef<ClockSyncEstimator | null>(null);
  const engineRef = useRef<SyncAudioEngine | null>(null);
  const tracksRef = useRef<Track[]>([]);
  const lastSequenceRef = useRef<number>(-1);
  const youIdRef = useRef<string>('');
  const hostIdRef = useRef<string | null>(null);
  const lastEndedSeqRef = useRef<number>(-1);

  tracksRef.current = tracks;
  hostIdRef.current = hostId;

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const sendMessage = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const reportSyncToServer = useCallback((statusOverride?: AudioReadyStatus) => {
    const clock = clockRef.current;
    const engine = engineRef.current;
    if (!clock) return;
    const snap = clock.getSnapshot();
    sendMessage({
      type: 'REPORT_SYNC',
      rttMs: snap.rttMs,
      offsetMs: snap.offsetMs,
      audioStatus: statusOverride ?? engine?.getStatus() ?? 'suspended',
    });
  }, [sendMessage]);

  useEffect(() => {
    const identity = getOrCreateClientIdentity();
    setUsername(identity.username);
    setYouId(identity.clientId);
    youIdRef.current = identity.clientId;

    const clock = new ClockSyncEstimator();
    clockRef.current = clock;

    const engine = new SyncAudioEngine(clock, {
      onStatusChange: (status, detail) => {
        setAudioStatus(status);
        setAudioDetail(detail ?? null);
        reportSyncToServer(status);
      },
      onDurationDetected: (trackId, durationSec) => {
        sendMessage({ type: 'UPDATE_TRACK_DURATION', trackId, durationSec });
      },
      onDriftSample: (d) => setDriftMs(d),
      onTrackEnded: () => {
        // Only host advances automatically to prevent duplicate NEXT_TRACK broadcasts
        if (youIdRef.current && hostIdRef.current === youIdRef.current) {
          if (lastEndedSeqRef.current !== lastSequenceRef.current && tracksRef.current.length > 0) {
            lastEndedSeqRef.current = lastSequenceRef.current;
            sendMessage({ type: 'NEXT_TRACK' });
          }
        }
      },
    });
    engineRef.current = engine;

    let cancelled = false;
    let reconnectAttempt = 0;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let burstTimers: number[] = [];

    const clearPingTimers = () => {
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
      burstTimers.forEach((id) => window.clearTimeout(id));
      burstTimers = [];
    };

    const sendPing = () => {
      sendMessage({ type: 'PING', clientTime: localNowMs() });
    };

    const startClockSyncLoop = () => {
      clearPingTimers();
      // Rapid initial burst of 8 NTP pings for fast lock-in
      for (let i = 0; i < 8; i++) {
        const t = window.setTimeout(() => {
          if (!cancelled) sendPing();
        }, i * 160);
        burstTimers.push(t);
      }
      // Periodic re-sync every 4 seconds
      pingTimer = window.setInterval(() => {
        if (!cancelled) sendPing();
      }, 4000);
    };

    const connect = () => {
      if (cancelled) return;
      setConnectionState(reconnectAttempt === 0 ? 'connecting' : 'reconnecting');
      setErrorMsg(null);

      const ws = new WebSocket(getWsUrl());
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        if (cancelled) {
          ws.close();
          return;
        }
        reconnectAttempt = 0;
        setConnectionState('connected');
        clock.reset();
        lastSequenceRef.current = -1;

        ws.send(
          JSON.stringify({
            type: 'JOIN_ROOM',
            roomCode,
            clientId: identity.clientId,
            username: identity.username,
            color: identity.color,
            deviceType: identity.deviceType,
          } satisfies ClientMessage)
        );

        startClockSyncLoop();
      });

      ws.addEventListener('message', (event) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }

        switch (msg.type) {
          case 'PONG': {
            const snap = clock.recordPong(msg.clientTime, msg.serverReceiveTime, msg.serverTransmitTime);
            setSyncStats(snap);
            if (snap.sampleCount <= 8 || snap.sampleCount % 2 === 0) {
              reportSyncToServer();
            }
            break;
          }

          case 'ROOM_STATE': {
            setYouId(msg.youId);
            youIdRef.current = msg.youId;
            setHostId(msg.room.hostId);
            hostIdRef.current = msg.room.hostId;
            setHostOnlyControl(msg.room.hostOnlyControl);
            setDevices(msg.room.devices);
            setTracks(msg.room.tracks);
            tracksRef.current = msg.room.tracks;
            setPlayback(msg.room.playback);
            lastSequenceRef.current = msg.room.playback.sequence;

            // Preload active track right away
            void engine.applyPlaybackState(msg.room.playback, msg.room.tracks);
            break;
          }

          case 'DEVICES_UPDATED': {
            setDevices(msg.devices);
            setHostId(msg.hostId);
            hostIdRef.current = msg.hostId;
            break;
          }

          case 'TRACKS_UPDATED': {
            setTracks(msg.tracks);
            tracksRef.current = msg.tracks;
            engine.pruneCache(new Set(msg.tracks.map((t) => t.id)));
            break;
          }

          case 'PLAYBACK_UPDATED': {
            if (msg.playback.sequence < lastSequenceRef.current) return;
            lastSequenceRef.current = msg.playback.sequence;
            setPlayback(msg.playback);
            void engine.applyPlaybackState(msg.playback, tracksRef.current);
            break;
          }

          case 'SETTINGS_UPDATED': {
            setHostOnlyControl(msg.hostOnlyControl);
            break;
          }

          case 'TOAST': {
            pushToast(msg.message, msg.tone);
            break;
          }

          case 'ERROR': {
            setErrorMsg(msg.message);
            pushToast(msg.message, 'error');
            break;
          }
        }
      });

      ws.addEventListener('close', () => {
        clearPingTimers();
        if (cancelled) return;
        reconnectAttempt += 1;
        const delay = Math.min(8000, 600 * Math.pow(1.6, reconnectAttempt));
        setConnectionState('reconnecting');
        reconnectTimer = window.setTimeout(connect, delay);
      });

      ws.addEventListener('error', () => {
        setConnectionState('error');
      });
    };

    connect();

    return () => {
      cancelled = true;
      clearPingTimers();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      engine.destroy();
      engineRef.current = null;
    };
  }, [roomCode, pushToast, reportSyncToServer, sendMessage]);

  const unlockAudio = useCallback(async () => {
    return (await engineRef.current?.unlock()) ?? false;
  }, []);

  const rerollUsername = useCallback(() => {
    const next = generateRandomUsername(username);
    setUsername(next);
    persistUsername(next);
    sendMessage({ type: 'SET_USERNAME', username: next });
    pushToast(`Renamed to "${next}"`, 'info');
  }, [username, sendMessage, pushToast]);

  const play = useCallback(
    async (trackId?: string, positionSec?: number) => {
      await unlockAudio();
      sendMessage({ type: 'PLAY', trackId, positionSec });
    },
    [unlockAudio, sendMessage]
  );

  const pause = useCallback(() => {
    const pos = engineRef.current?.getDisplayPositionSec(tracksRef.current);
    sendMessage({ type: 'PAUSE', positionSec: pos });
  }, [sendMessage]);

  const seek = useCallback(
    (positionSec: number) => {
      sendMessage({ type: 'SEEK', positionSec });
    },
    [sendMessage]
  );

  const selectTrack = useCallback(
    async (trackId: string, autoPlay = true) => {
      await unlockAudio();
      sendMessage({ type: 'SELECT_TRACK', trackId, autoPlay });
    },
    [unlockAudio, sendMessage]
  );

  const removeTrack = useCallback(
    (trackId: string) => {
      sendMessage({ type: 'REMOVE_TRACK', trackId });
    },
    [sendMessage]
  );

  const addDemoTrack = useCallback(
    async (preset: DemoPreset = 'pulse') => {
      await unlockAudio();
      sendMessage({ type: 'ADD_DEMO_TRACK', preset });
    },
    [unlockAudio, sendMessage]
  );

  const nextTrack = useCallback(() => sendMessage({ type: 'NEXT_TRACK' }), [sendMessage]);
  const prevTrack = useCallback(() => sendMessage({ type: 'PREV_TRACK' }), [sendMessage]);

  const toggleHostOnly = useCallback(
    (enabled: boolean) => {
      sendMessage({ type: 'SET_HOST_ONLY', enabled });
    },
    [sendMessage]
  );

  const forceResyncClock = useCallback(() => {
    clockRef.current?.reset();
    for (let i = 0; i < 6; i++) {
      window.setTimeout(() => {
        sendMessage({ type: 'PING', clientTime: localNowMs() });
      }, i * 120);
    }
    pushToast('Re-syncing device clock…', 'info');
  }, [sendMessage, pushToast]);

  const setVolume = useCallback((v: number) => {
    setVolumeState(v);
    engineRef.current?.setVolume(v);
    if (v > 0) {
      setMutedState(false);
      engineRef.current?.setMuted(false);
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMutedState((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const setCalibrationMs = useCallback((ms: number) => {
    setCalibrationMsState(ms);
    engineRef.current?.setCalibrationOffsetMs(ms);
  }, []);

  const uploadAudioFile = useCallback(
    async (file: File) => {
      setUploading(true);
      setUploadProgress(0);
      try {
        await new Promise<void>((resolve, reject) => {
          const form = new FormData();
          form.append('file', file);
          form.append('uploadedBy', username);
          const xhr = new XMLHttpRequest();
          xhr.open('POST', `${getApiBaseUrl()}/api/rooms/${encodeURIComponent(roomCode)}/upload`);
          xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
              setUploadProgress(Math.round((e.loaded / e.total) * 100));
            }
          };
          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve();
            } else {
              try {
                const parsed = JSON.parse(xhr.responseText);
                reject(new Error(parsed.error || 'Upload failed'));
              } catch {
                reject(new Error(`Upload failed (${xhr.status})`));
              }
            }
          };
          xhr.onerror = () => reject(new Error('Network error during upload'));
          xhr.send(form);
        });
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Upload failed', 'error');
      } finally {
        setUploading(false);
        setUploadProgress(0);
      }
    },
    [roomCode, username, pushToast]
  );

  const getDisplayPositionSec = useCallback(() => {
    return engineRef.current?.getDisplayPositionSec(tracksRef.current) ?? playback.trackPositionSec;
  }, [playback.trackPositionSec]);

  const getAnalyser = useCallback(() => {
    return engineRef.current?.getAnalyser() ?? null;
  }, []);

  const activeTrack = useMemo(
    () => tracks.find((t) => t.id === playback.trackId) ?? null,
    [tracks, playback.trackId]
  );

  const isHost = Boolean(youId && hostId && youId === hostId);
  const canControl = !hostOnlyControl || isHost;

  return {
    connectionState,
    errorMsg,
    youId,
    username,
    isHost,
    hostOnlyControl,
    canControl,
    devices,
    tracks,
    activeTrack,
    playback,
    syncStats,
    driftMs,
    audioStatus,
    audioDetail,
    volume,
    muted,
    calibrationMs,
    uploading,
    uploadProgress,
    toasts,
    unlockAudio,
    rerollUsername,
    play,
    pause,
    seek,
    selectTrack,
    removeTrack,
    addDemoTrack,
    nextTrack,
    prevTrack,
    toggleHostOnly,
    forceResyncClock,
    setVolume,
    toggleMute,
    setCalibrationMs,
    uploadAudioFile,
    getDisplayPositionSec,
    getAnalyser,
  };
}
