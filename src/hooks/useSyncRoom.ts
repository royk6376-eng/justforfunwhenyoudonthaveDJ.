'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AudioReadyStatus,
  ChatMessage,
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
import { DEFAULT_RECONNECT_POLICY, computeBackoffDelay, shouldAttemptReconnect } from '@/lib/reconnect';
import {
  generateRandomUsername,
  getOrCreateClientIdentity,
  persistUsername,
} from '@/lib/username';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  dedupeKey?: string;
}

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'error';

const WS_CONNECTING = 0;
const WS_OPEN = 1;

export function useSyncRoom(roomCode: string) {
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [youId, setYouId] = useState<string>('');
  const [username, setUsername] = useState<string>('Sync Listener');
  const [hostId, setHostId] = useState<string | null>(null);
  const [hostOnlyControl, setHostOnlyControl] = useState<boolean>(false);
  const [shuffled, setShuffled] = useState<boolean>(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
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
  const retryConnectionRef = useRef<() => void>(() => {});
  const resyncClockRef = useRef<() => void>(() => {});
  const lastOfflineToastAtRef = useRef<number>(0);

  tracksRef.current = tracks;
  hostIdRef.current = hostId;

  const pushToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'info', dedupeKey?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => {
        if (dedupeKey && prev.some((t) => t.dedupeKey === dedupeKey)) return prev;
        return [...prev.slice(-3), { id, message, tone, dedupeKey }];
      });
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const isSocketOpen = useCallback(() => wsRef.current?.readyState === WS_OPEN, []);

  const notifyOffline = useCallback(() => {
    const now = Date.now();
    if (now - lastOfflineToastAtRef.current < 2500) return;
    lastOfflineToastAtRef.current = now;
    pushToast(
      'Not connected to the sync room yet. Actions unlock automatically once it reconnects.',
      'warning',
      'offline-action'
    );
  }, [pushToast]);

  const sendMessage = useCallback((msg: ClientMessage): boolean => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WS_OPEN) {
      ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }, []);

  const reportSyncToServer = useCallback(
    (statusOverride?: AudioReadyStatus) => {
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
    },
    [sendMessage]
  );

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
    let socketGeneration = 0;
    let reconnectAttempts = 0;
    let reconnectTimer: number | null = null;
    let connectTimeoutTimer: number | null = null;
    let pingTimer: number | null = null;
    let burstTimers: number[] = [];
    let manualBurstTimers: number[] = [];
    let lastManualResyncAt = 0;
    let hadConnectedOnce = false;

    const clearReconnectTimer = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const clearConnectTimeout = () => {
      if (connectTimeoutTimer !== null) {
        window.clearTimeout(connectTimeoutTimer);
        connectTimeoutTimer = null;
      }
    };

    const clearScheduledBursts = () => {
      burstTimers.forEach((id) => window.clearTimeout(id));
      burstTimers = [];
    };

    const clearManualBursts = () => {
      manualBurstTimers.forEach((id) => window.clearTimeout(id));
      manualBurstTimers = [];
    };

    const clearPingLoop = () => {
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
    };

    const clearAllPingTimers = () => {
      clearPingLoop();
      clearScheduledBursts();
      clearManualBursts();
    };

    const sendPing = () => {
      sendMessage({ type: 'PING', clientTime: localNowMs() });
    };

    const startClockSyncLoop = (gen: number) => {
      clearAllPingTimers();
      // Rapid initial burst of 8 NTP pings for fast lock-in
      for (let i = 0; i < 8; i++) {
        const t = window.setTimeout(() => {
          if (!cancelled && gen === socketGeneration) sendPing();
        }, i * 160);
        burstTimers.push(t);
      }
      // Periodic re-sync every 4 seconds
      pingTimer = window.setInterval(() => {
        if (!cancelled && gen === socketGeneration) sendPing();
      }, 4000);
    };

    function handleDisconnect(gen: number, reason?: string) {
      if (cancelled || gen !== socketGeneration) return;
      socketGeneration += 1; // Ignore any late events from the dying socket
      clearConnectTimeout();
      clearAllPingTimers();
      if (wsRef.current) wsRef.current = null;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setConnectionState('error');
        setErrorMsg('You appear to be offline. Check your internet connection, then tap Retry.');
        return;
      }

      reconnectAttempts += 1;
      setReconnectAttempt(reconnectAttempts);

      if (!shouldAttemptReconnect(reconnectAttempts, DEFAULT_RECONNECT_POLICY)) {
        setConnectionState('error');
        setErrorMsg(
          reason
            ? `Could not reach the sync server (${reason}). Tap Retry to try again.`
            : `Could not reach the sync server after ${DEFAULT_RECONNECT_POLICY.maxAttempts} attempts. Tap Retry to try again.`
        );
        return;
      }

      const delay = computeBackoffDelay(reconnectAttempts, DEFAULT_RECONNECT_POLICY);
      setConnectionState('reconnecting');
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, delay);
    }

    const connect = () => {
      if (cancelled) return;
      clearReconnectTimer();
      clearConnectTimeout();

      const gen = ++socketGeneration;
      setConnectionState(reconnectAttempts > 0 ? 'reconnecting' : 'connecting');
      setErrorMsg(null);

      let ws: WebSocket;
      try {
        ws = new WebSocket(getWsUrl());
      } catch (err) {
        handleDisconnect(gen, err instanceof Error ? err.message : 'invalid WebSocket URL');
        return;
      }
      wsRef.current = ws;

      connectTimeoutTimer = window.setTimeout(() => {
        if (cancelled || gen !== socketGeneration) return;
        try {
          ws.close();
        } catch {
          // ignore
        }
        handleDisconnect(gen, 'connection timed out');
      }, DEFAULT_RECONNECT_POLICY.connectTimeoutMs);

      ws.addEventListener('open', () => {
        if (cancelled || gen !== socketGeneration) {
          try {
            ws.close();
          } catch {
            // ignore
          }
          return;
        }
        clearConnectTimeout();
        reconnectAttempts = 0;
        setReconnectAttempt(0);
        setConnectionState('connected');
        setErrorMsg(null);
        clock.reset();
        setSyncStats(clock.getSnapshot());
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

        if (hadConnectedOnce) {
          pushToast('Reconnected — re-syncing devices', 'success', 'reconnected');
        }
        hadConnectedOnce = true;
        startClockSyncLoop(gen);
      });

      ws.addEventListener('message', (event) => {
        if (cancelled || gen !== socketGeneration) return;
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
            setShuffled(Boolean(msg.room.shuffled));
            setChatMessages(msg.room.chat ?? []);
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

          case 'SHUFFLE_UPDATED': {
            setShuffled(Boolean(msg.shuffled));
            break;
          }

          case 'CHAT_MESSAGE': {
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.message.id)) return prev;
              return [...prev.slice(-(99)), msg.message];
            });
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
        handleDisconnect(gen);
      });

      ws.addEventListener('error', () => {
        if (cancelled || gen !== socketGeneration) return;
        // Browsers normally emit `close` right after `error`; make sure it happens.
        try {
          ws.close();
        } catch {
          // ignore
        }
      });
    }

    const triggerManualResync = () => {
      if (!wsRef.current || wsRef.current.readyState !== WS_OPEN) {
        notifyOffline();
        return;
      }
      const now = Date.now();
      if (now - lastManualResyncAt < 1500) return;
      lastManualResyncAt = now;
      clearManualBursts();
      clock.reset();
      setSyncStats(clock.getSnapshot());
      for (let i = 0; i < 6; i++) {
        manualBurstTimers.push(
          window.setTimeout(() => {
            if (!cancelled && wsRef.current?.readyState === WS_OPEN) sendPing();
          }, i * 120)
        );
      }
      pushToast('Re-syncing device clock…', 'info', 'resync-clock');
    };
    resyncClockRef.current = triggerManualResync;

    const retryNow = () => {
      if (cancelled) return;
      const ws = wsRef.current;
      if (ws && (ws.readyState === WS_OPEN || ws.readyState === WS_CONNECTING)) return;
      clearReconnectTimer();
      clearConnectTimeout();
      socketGeneration += 1;
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
      wsRef.current = null;
      reconnectAttempts = 0;
      setReconnectAttempt(0);
      connect();
    };
    retryConnectionRef.current = retryNow;

    const handleOnline = () => {
      if (cancelled) return;
      const ws = wsRef.current;
      if (ws && (ws.readyState === WS_OPEN || ws.readyState === WS_CONNECTING)) return;
      clearReconnectTimer();
      reconnectAttempts = 0;
      setReconnectAttempt(0);
      connect();
    };
    window.addEventListener('online', handleOnline);

    connect();

    return () => {
      cancelled = true;
      socketGeneration += 1;
      clearReconnectTimer();
      clearConnectTimeout();
      clearAllPingTimers();
      window.removeEventListener('online', handleOnline);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
      retryConnectionRef.current = () => {};
      resyncClockRef.current = () => {};
      engine.destroy();
      engineRef.current = null;
    };
  }, [roomCode, pushToast, reportSyncToServer, sendMessage, notifyOffline]);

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
      if (!isSocketOpen()) {
        notifyOffline();
        return;
      }
      await unlockAudio();
      if (!isSocketOpen()) {
        notifyOffline();
        return;
      }
      sendMessage({ type: 'PLAY', trackId, positionSec });
    },
    [unlockAudio, isSocketOpen, notifyOffline, sendMessage]
  );

  const pause = useCallback(() => {
    if (!isSocketOpen()) {
      notifyOffline();
      return;
    }
    const pos = engineRef.current?.getDisplayPositionSec(tracksRef.current);
    sendMessage({ type: 'PAUSE', positionSec: pos });
  }, [isSocketOpen, notifyOffline, sendMessage]);

  const seek = useCallback(
    (positionSec: number) => {
      if (!isSocketOpen()) {
        notifyOffline();
        return;
      }
      sendMessage({ type: 'SEEK', positionSec });
    },
    [isSocketOpen, notifyOffline, sendMessage]
  );

  const selectTrack = useCallback(
    async (trackId: string, autoPlay = true) => {
      if (!isSocketOpen()) {
        notifyOffline();
        return;
      }
      await unlockAudio();
      if (!isSocketOpen()) {
        notifyOffline();
        return;
      }
      sendMessage({ type: 'SELECT_TRACK', trackId, autoPlay });
    },
    [unlockAudio, isSocketOpen, notifyOffline, sendMessage]
  );

  const removeTrack = useCallback(
    (trackId: string) => {
      if (!isSocketOpen()) {
        notifyOffline();
        return;
      }
      sendMessage({ type: 'REMOVE_TRACK', trackId });
    },
    [isSocketOpen, notifyOffline, sendMessage]
  );

  const addDemoTrack = useCallback(
    async (preset: DemoPreset = 'pulse') => {
      if (!isSocketOpen()) {
        notifyOffline();
        return;
      }
      await unlockAudio();
      if (!isSocketOpen()) {
        notifyOffline();
        return;
      }
      sendMessage({ type: 'ADD_DEMO_TRACK', preset });
    },
    [unlockAudio, isSocketOpen, notifyOffline, sendMessage]
  );

  const nextTrack = useCallback(() => {
    if (!isSocketOpen()) {
      notifyOffline();
      return;
    }
    sendMessage({ type: 'NEXT_TRACK' });
  }, [isSocketOpen, notifyOffline, sendMessage]);

  const prevTrack = useCallback(() => {
    if (!isSocketOpen()) {
      notifyOffline();
      return;
    }
    sendMessage({ type: 'PREV_TRACK' });
  }, [isSocketOpen, notifyOffline, sendMessage]);

  const sendChatMessage = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return false;
      if (!isSocketOpen()) {
        notifyOffline();
        return false;
      }
      return sendMessage({ type: 'CHAT_SEND', text: trimmed });
    },
    [isSocketOpen, notifyOffline, sendMessage]
  );

  const toggleShuffle = useCallback(() => {
    if (!isSocketOpen()) {
      notifyOffline();
      return;
    }
    sendMessage({ type: 'SET_SHUFFLE', enabled: !shuffled });
  }, [isSocketOpen, notifyOffline, sendMessage, shuffled]);

  const toggleHostOnly = useCallback(
    (enabled: boolean) => {
      if (!isSocketOpen()) {
        notifyOffline();
        return;
      }
      sendMessage({ type: 'SET_HOST_ONLY', enabled });
    },
    [isSocketOpen, notifyOffline, sendMessage]
  );

  const forceResyncClock = useCallback(() => {
    resyncClockRef.current();
  }, []);

  const retryConnection = useCallback(() => {
    retryConnectionRef.current();
  }, []);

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
      if (!isSocketOpen()) {
        notifyOffline();
        return;
      }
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
    [roomCode, username, pushToast, isSocketOpen, notifyOffline]
  );

  const getDisplayPositionSec = useCallback(() => {
    return engineRef.current?.getDisplayPositionSec(tracksRef.current) ?? playback.trackPositionSec;
  }, [playback.trackPositionSec]);

  const getAnalyser = useCallback(() => {
    return engineRef.current?.getAnalyser() ?? null;
  }, []);

  const getOutputLatencyMs = useCallback(() => {
    return engineRef.current?.getOutputLatencyMs() ?? 0;
  }, []);

  const activeTrack = useMemo(
    () => tracks.find((t) => t.id === playback.trackId) ?? null,
    [tracks, playback.trackId]
  );

  const isHost = Boolean(youId && hostId && youId === hostId);
  const canControl = !hostOnlyControl || isHost;

  return {
    connectionState,
    reconnectAttempt,
    maxReconnectAttempts: DEFAULT_RECONNECT_POLICY.maxAttempts,
    errorMsg,
    youId,
    username,
    isHost,
    hostOnlyControl,
    shuffled,
    chatMessages,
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
    retryConnection,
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
    toggleShuffle,
    sendChatMessage,
    forceResyncClock,
    setVolume,
    toggleMute,
    setCalibrationMs,
    uploadAudioFile,
    getDisplayPositionSec,
    getAnalyser,
    getOutputLatencyMs,
  };
}
