import type { Server as HttpServer } from 'http';
import crypto from 'crypto';
import WebSocket, { WebSocketServer } from 'ws';
import {
  ROOM_CODE_REGEX,
  sanitizeChatText,
  sanitizeRoomCode,
  sanitizeUsername,
  type ClientMessage,
  type DeviceType,
  type ServerMessage,
} from '../shared/protocol';
import { SCHEDULE_DELAY_MS, roomStore, type ConnectedClient, type Room } from './roomStore';
import { runtimeStats } from './runtimeStats';

interface SocketSession {
  roomCode: string | null;
  clientId: string | null;
}

const VALID_DEVICE_TYPES = new Set<DeviceType>(['desktop', 'mobile', 'tablet']);

function send(ws: WebSocket, message: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

export function attachWebSocketServer(server: HttpServer, wsPath = '/ws'): {
  wss: WebSocketServer;
  broadcast: (roomCode: string, message: ServerMessage) => void;
} {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  server.on('upgrade', (req, socket, head) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    if (reqUrl.pathname === wsPath || reqUrl.pathname === '/') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
    // Leave other upgrade paths (e.g., Next.js HMR /_next/webpack-hmr) untouched
  });

  const broadcast = (roomCode: string, message: ServerMessage) => {
    const room = roomStore.getRoom(roomCode);
    if (!room) return;
    const payload = JSON.stringify(message);
    for (const client of room.clients.values()) {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(payload);
      }
    }
  };

  // Heartbeat to detect dropped mobile connections cleanly
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      const tagged = ws as WebSocket & { isAlive?: boolean };
      if (tagged.isAlive === false) {
        tagged.terminate();
        continue;
      }
      tagged.isAlive = false;
      tagged.ping();
    }
  }, 25000);
  if (heartbeat.unref) heartbeat.unref();

  wss.on('close', () => clearInterval(heartbeat));

  wss.on('connection', (ws) => {
    runtimeStats.wsConnections += 1;
    const tagged = ws as WebSocket & { isAlive?: boolean };
    tagged.isAlive = true;
    tagged.on('pong', () => {
      tagged.isAlive = true;
    });
    ws.on('error', () => {
      // Individual socket errors must not crash the shared server process.
    });
    ws.on('close', () => {
      runtimeStats.wsConnections = Math.max(0, runtimeStats.wsConnections - 1);
    });

    const session: SocketSession = {
      roomCode: null,
      clientId: null,
    };

    const getContext = (): { room: Room; client: ConnectedClient } | null => {
      if (!session.roomCode || !session.clientId) return null;
      const room = roomStore.getRoom(session.roomCode);
      if (!room) return null;
      const client = room.clients.get(session.clientId);
      if (!client) return null;
      return { room, client };
    };

    const checkControlPermission = (room: Room, client: ConnectedClient): boolean => {
      if (!room.hostOnlyControl) return true;
      if (room.hostId === client.id) return true;
      send(ws, {
        type: 'TOAST',
        message: 'Host-only playback mode is active.',
        tone: 'warning',
      });
      return false;
    };

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        send(ws, { type: 'ERROR', code: 'BAD_JSON', message: 'Invalid JSON message.' });
        return;
      }

      if (!msg || typeof msg.type !== 'string') return;

      // Fast-path NTP-style clock sync response (minimal processing delay)
      if (msg.type === 'PING') {
        const serverReceiveTime = Date.now();
        if (typeof msg.clientTime !== 'number' || !Number.isFinite(msg.clientTime)) return;
        send(ws, {
          type: 'PONG',
          clientTime: msg.clientTime,
          serverReceiveTime,
          serverTransmitTime: Date.now(),
        });
        return;
      }

      if (msg.type === 'JOIN_ROOM') {
        const code = sanitizeRoomCode(msg.roomCode || '');
        if (!ROOM_CODE_REGEX.test(code)) {
          send(ws, { type: 'ERROR', code: 'INVALID_ROOM', message: 'Room code must be 4–10 letters or numbers.' });
          return;
        }

        // Leave previous room if switching
        if (session.roomCode && session.clientId) {
          const prevRoom = roomStore.getRoom(session.roomCode);
          if (prevRoom && roomStore.removeClient(prevRoom, session.clientId, ws)) {
            broadcast(prevRoom.code, {
              type: 'DEVICES_UPDATED',
              devices: roomStore.serializeDevices(prevRoom),
              hostId: prevRoom.hostId,
            });
          }
        }

        const room = roomStore.getOrCreateRoom(code);
        const clientId = (typeof msg.clientId === 'string' && msg.clientId.trim().slice(0, 64)) || crypto.randomUUID();
        const username = sanitizeUsername(msg.username || 'Sync Listener');
        const color = typeof msg.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.color) ? msg.color : '#06b6d4';
        const deviceType: DeviceType = VALID_DEVICE_TYPES.has(msg.deviceType) ? msg.deviceType : 'desktop';

        const now = Date.now();
        const client: ConnectedClient = {
          id: clientId,
          username,
          color,
          deviceType,
          ws,
          rttMs: null,
          offsetMs: null,
          audioStatus: 'suspended',
          joinedAt: now,
          lastSeenAt: now,
        };

        const added = roomStore.addClient(room, client);
        if (!added.ok) {
          send(ws, { type: 'ERROR', code: 'ROOM_FULL', message: added.reason });
          return;
        }

        session.roomCode = code;
        session.clientId = clientId;

        send(ws, {
          type: 'ROOM_STATE',
          room: roomStore.serializeRoom(room),
          youId: clientId,
        });

        broadcast(code, {
          type: 'DEVICES_UPDATED',
          devices: roomStore.serializeDevices(room),
          hostId: room.hostId,
        });
        return;
      }

      const ctx = getContext();
      if (!ctx) {
        send(ws, { type: 'ERROR', code: 'NOT_JOINED', message: 'Join a room first.' });
        return;
      }

      const { room, client } = ctx;
      client.lastSeenAt = Date.now();

      switch (msg.type) {
        case 'REPORT_SYNC': {
          client.rttMs = typeof msg.rttMs === 'number' && Number.isFinite(msg.rttMs) ? Math.round(msg.rttMs * 10) / 10 : null;
          client.offsetMs =
            typeof msg.offsetMs === 'number' && Number.isFinite(msg.offsetMs) ? Math.round(msg.offsetMs * 10) / 10 : null;
          if (msg.audioStatus === 'loading' || msg.audioStatus === 'ready' || msg.audioStatus === 'suspended' || msg.audioStatus === 'error') {
            client.audioStatus = msg.audioStatus;
          }
          broadcast(room.code, {
            type: 'DEVICES_UPDATED',
            devices: roomStore.serializeDevices(room),
            hostId: room.hostId,
          });
          break;
        }

        case 'CHAT_SEND': {
          const text = sanitizeChatText(msg.text);
          if (!text) return;
          const message = roomStore.addChatMessage(room, client, text);
          broadcast(room.code, { type: 'CHAT_MESSAGE', message });
          break;
        }

        case 'SET_USERNAME': {
          const nextName = sanitizeUsername(msg.username || '');
          if (nextName === client.username) return;
          client.username = nextName;
          broadcast(room.code, {
            type: 'DEVICES_UPDATED',
            devices: roomStore.serializeDevices(room),
            hostId: room.hostId,
          });
          break;
        }

        case 'SET_SHUFFLE': {
          if (!checkControlPermission(room, client)) return;
          room.shuffled = Boolean(msg.enabled);
          broadcast(room.code, { type: 'SHUFFLE_UPDATED', shuffled: room.shuffled });
          break;
        }

        case 'SET_HOST_ONLY': {
          if (room.hostId !== client.id) {
            send(ws, { type: 'TOAST', message: 'Only the host can change this setting.', tone: 'warning' });
            return;
          }
          room.hostOnlyControl = Boolean(msg.enabled);
          broadcast(room.code, { type: 'SETTINGS_UPDATED', hostOnlyControl: room.hostOnlyControl });
          break;
        }

        case 'ADD_DEMO_TRACK': {
          const preset = msg.preset === 'aurora' ? 'aurora' : 'pulse';
          const track = roomStore.addDemoTrack(room, preset, client.username);
          if (!track) {
            send(ws, { type: 'TOAST', message: 'Playlist is full.', tone: 'warning' });
            return;
          }
          broadcast(room.code, { type: 'TRACKS_UPDATED', tracks: room.tracks });
          broadcast(room.code, {
            type: 'PLAYBACK_UPDATED',
            playback: room.playback,
            serverTimeMs: Date.now(),
          });
          broadcast(room.code, {
            type: 'TOAST',
            message: `${client.username} added "${track.title}"`,
            tone: 'success',
          });
          break;
        }

        case 'SELECT_TRACK': {
          if (!checkControlPermission(room, client)) return;
          const track = room.tracks.find((t) => t.id === msg.trackId);
          if (!track) return;
          const now = Date.now();
          const shouldPlay = Boolean(msg.autoPlay);
          room.playback = {
            status: shouldPlay ? 'playing' : 'paused',
            trackId: track.id,
            trackPositionSec: 0,
            anchorServerTimeMs: shouldPlay ? now + SCHEDULE_DELAY_MS : now,
            playbackRate: 1.0,
            sequence: room.playback.sequence + 1,
          };
          broadcast(room.code, {
            type: 'PLAYBACK_UPDATED',
            playback: room.playback,
            serverTimeMs: now,
          });
          break;
        }

        case 'REMOVE_TRACK': {
          if (!checkControlPermission(room, client)) return;
          const { removed, playbackChanged } = roomStore.removeTrack(room, msg.trackId);
          if (!removed) return;
          broadcast(room.code, { type: 'TRACKS_UPDATED', tracks: room.tracks });
          if (playbackChanged) {
            broadcast(room.code, {
              type: 'PLAYBACK_UPDATED',
              playback: room.playback,
              serverTimeMs: Date.now(),
            });
          }
          break;
        }

        case 'PLAY': {
          if (!checkControlPermission(room, client)) return;
          const targetTrackId = msg.trackId || room.playback.trackId || room.tracks[0]?.id || null;
          if (!targetTrackId) {
            send(ws, { type: 'TOAST', message: 'Upload an audio file or load a demo track first.', tone: 'info' });
            return;
          }
          const track = room.tracks.find((t) => t.id === targetTrackId);
          if (!track) return;

          const now = Date.now();
          let positionSec =
            typeof msg.positionSec === 'number' && Number.isFinite(msg.positionSec)
              ? Math.max(0, msg.positionSec)
              : targetTrackId === room.playback.trackId
                ? roomStore.computeCurrentPosition(room, now)
                : 0;

          if (track.durationSec > 0 && positionSec >= track.durationSec - 0.1) {
            positionSec = 0;
          }

          room.playback = {
            status: 'playing',
            trackId: targetTrackId,
            trackPositionSec: positionSec,
            anchorServerTimeMs: now + SCHEDULE_DELAY_MS,
            playbackRate: 1.0,
            sequence: room.playback.sequence + 1,
          };
          broadcast(room.code, {
            type: 'PLAYBACK_UPDATED',
            playback: room.playback,
            serverTimeMs: now,
          });
          break;
        }

        case 'PAUSE': {
          if (!checkControlPermission(room, client)) return;
          const now = Date.now();
          const pos =
            typeof msg.positionSec === 'number' && Number.isFinite(msg.positionSec)
              ? Math.max(0, msg.positionSec)
              : roomStore.computeCurrentPosition(room, now);
          room.playback = {
            ...room.playback,
            status: room.playback.trackId ? 'paused' : 'idle',
            trackPositionSec: pos,
            anchorServerTimeMs: now,
            sequence: room.playback.sequence + 1,
          };
          broadcast(room.code, {
            type: 'PLAYBACK_UPDATED',
            playback: room.playback,
            serverTimeMs: now,
          });
          break;
        }

        case 'SEEK': {
          if (!checkControlPermission(room, client)) return;
          if (!room.playback.trackId) return;
          if (typeof msg.positionSec !== 'number' || !Number.isFinite(msg.positionSec)) return;

          const track = room.tracks.find((t) => t.id === room.playback.trackId);
          const maxDuration = track && track.durationSec > 0 ? track.durationSec : Number.POSITIVE_INFINITY;
          const clamped = Math.max(0, Math.min(msg.positionSec, maxDuration));
          const now = Date.now();
          const isPlaying = room.playback.status === 'playing';

          room.playback = {
            ...room.playback,
            trackPositionSec: clamped,
            anchorServerTimeMs: isPlaying ? now + SCHEDULE_DELAY_MS : now,
            sequence: room.playback.sequence + 1,
          };
          broadcast(room.code, {
            type: 'PLAYBACK_UPDATED',
            playback: room.playback,
            serverTimeMs: now,
          });
          break;
        }

        case 'NEXT_TRACK':
        case 'PREV_TRACK': {
          if (!checkControlPermission(room, client)) return;
          if (room.tracks.length === 0) return;
          const currentIdx = room.tracks.findIndex((t) => t.id === room.playback.trackId);
          const delta = msg.type === 'NEXT_TRACK' ? 1 : -1;
          let nextIdx = currentIdx === -1 ? 0 : (currentIdx + delta + room.tracks.length) % room.tracks.length;
          if (msg.type === 'NEXT_TRACK' && room.shuffled && room.tracks.length > 1) {
            // Shuffle: jump to a random different track
            const offset = 1 + Math.floor(Math.random() * (room.tracks.length - 1));
            nextIdx = (Math.max(0, currentIdx) + offset) % room.tracks.length;
          }
          const nextTrack = room.tracks[nextIdx];
          const now = Date.now();
          const shouldPlay = room.playback.status === 'playing';
          room.playback = {
            status: shouldPlay ? 'playing' : 'paused',
            trackId: nextTrack.id,
            trackPositionSec: 0,
            anchorServerTimeMs: shouldPlay ? now + SCHEDULE_DELAY_MS : now,
            playbackRate: 1.0,
            sequence: room.playback.sequence + 1,
          };
          broadcast(room.code, {
            type: 'PLAYBACK_UPDATED',
            playback: room.playback,
            serverTimeMs: now,
          });
          break;
        }

        case 'UPDATE_TRACK_DURATION': {
          if (typeof msg.durationSec !== 'number' || !Number.isFinite(msg.durationSec) || msg.durationSec <= 0) return;
          const track = room.tracks.find((t) => t.id === msg.trackId);
          if (track && Math.abs(track.durationSec - msg.durationSec) > 0.25) {
            track.durationSec = Math.round(msg.durationSec * 100) / 100;
            broadcast(room.code, { type: 'TRACKS_UPDATED', tracks: room.tracks });
          }
          break;
        }
      }
    });

    ws.on('close', () => {
      if (session.roomCode && session.clientId) {
        const room = roomStore.getRoom(session.roomCode);
        if (room && roomStore.removeClient(room, session.clientId, ws)) {
          broadcast(room.code, {
            type: 'DEVICES_UPDATED',
            devices: roomStore.serializeDevices(room),
            hostId: room.hostId,
          });
        }
      }
    });
  });

  return { wss, broadcast };
}
