export type DeviceType = 'desktop' | 'mobile' | 'tablet';

export type AudioReadyStatus = 'loading' | 'ready' | 'suspended' | 'error';

export type PlaybackStatus = 'idle' | 'playing' | 'paused';

export type DemoPreset = 'pulse' | 'aurora';

export interface Track {
  id: string;
  title: string;
  artist?: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  uploadedBy: string;
  uploadedAt: number;
  isDemo?: boolean;
  demoPreset?: DemoPreset;
  /** Relative path served by the audio HTTP server, e.g. /api/rooms/ABC123/tracks/<id> */
  urlPath: string;
}

export interface DeviceInfo {
  id: string;
  username: string;
  color: string;
  deviceType: DeviceType;
  isHost: boolean;
  rttMs: number | null;
  offsetMs: number | null;
  audioStatus: AudioReadyStatus;
  joinedAt: number;
  lastSeenAt: number;
}

export interface PlaybackState {
  status: PlaybackStatus;
  trackId: string | null;
  /** Position in seconds at anchorServerTimeMs */
  trackPositionSec: number;
  /** Server timestamp (ms) when trackPositionSec was/will be active */
  anchorServerTimeMs: number;
  playbackRate: number;
  /** Monotonic sequence counter for discarding stale updates */
  sequence: number;
}

export interface ChatMessage {
  id: string;
  clientId: string;
  username: string;
  color: string;
  text: string;
  sentAt: number;
}

export interface DiscoverRoomClient {
  clientId: string;
  username: string;
  color: string;
  joinedAt: number;
  isHost: boolean;
}

export interface DiscoverRoom {
  roomId: string;
  clients: DiscoverRoomClient[];
  audioSources: Array<{ id: string; title: string; durationSec: number }>;
  playbackState: {
    type: PlaybackStatus;
    audioSource: string | null;
  };
}

export interface RoomSnapshot {
  code: string;
  createdAt: number;
  hostId: string | null;
  hostOnlyControl: boolean;
  /** When true, NEXT_TRACK jumps to a random track (optional for older servers). */
  shuffled?: boolean;
  tracks: Track[];
  playback: PlaybackState;
  devices: DeviceInfo[];
  serverTimeMs: number;
  /** Recent room chat history (optional for backwards compatibility with older servers). */
  chat?: ChatMessage[];
}

export type ClientMessage =
  | {
      type: 'JOIN_ROOM';
      roomCode: string;
      clientId: string;
      username: string;
      color: string;
      deviceType: DeviceType;
    }
  | {
      type: 'PING';
      clientTime: number;
    }
  | {
      type: 'REPORT_SYNC';
      rttMs: number | null;
      offsetMs: number | null;
      audioStatus: AudioReadyStatus;
    }
  | {
      type: 'SET_USERNAME';
      username: string;
    }
  | {
      type: 'SET_HOST_ONLY';
      enabled: boolean;
    }
  | {
      type: 'SET_SHUFFLE';
      enabled: boolean;
    }
  | {
      type: 'SELECT_TRACK';
      trackId: string;
      autoPlay?: boolean;
    }
  | {
      type: 'REMOVE_TRACK';
      trackId: string;
    }
  | {
      type: 'ADD_DEMO_TRACK';
      preset: DemoPreset;
    }
  | {
      type: 'PLAY';
      trackId?: string;
      positionSec?: number;
    }
  | {
      type: 'PAUSE';
      positionSec?: number;
    }
  | {
      type: 'SEEK';
      positionSec: number;
    }
  | {
      type: 'NEXT_TRACK';
    }
  | {
      type: 'PREV_TRACK';
    }
  | {
      type: 'UPDATE_TRACK_DURATION';
      trackId: string;
      durationSec: number;
    }
  | {
      type: 'CHAT_SEND';
      text: string;
    };

export type ServerMessage =
  | {
      type: 'ROOM_STATE';
      room: RoomSnapshot;
      youId: string;
    }
  | {
      type: 'PONG';
      clientTime: number;
      serverReceiveTime: number;
      serverTransmitTime: number;
    }
  | {
      type: 'DEVICES_UPDATED';
      devices: DeviceInfo[];
      hostId: string | null;
    }
  | {
      type: 'TRACKS_UPDATED';
      tracks: Track[];
    }
  | {
      type: 'PLAYBACK_UPDATED';
      playback: PlaybackState;
      serverTimeMs: number;
    }
  | {
      type: 'SETTINGS_UPDATED';
      hostOnlyControl: boolean;
    }
  | {
      type: 'SHUFFLE_UPDATED';
      shuffled: boolean;
    }
  | {
      type: 'TOAST';
      message: string;
      tone: 'info' | 'success' | 'warning' | 'error';
    }
  | {
      type: 'ERROR';
      code: string;
      message: string;
    }
  | {
      type: 'CHAT_MESSAGE';
      message: ChatMessage;
    };

export const ROOM_CODE_REGEX = /^[A-Z0-9]{4,10}$/;

export function sanitizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
}

export function sanitizeUsername(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 28);
  return cleaned || 'Sync Listener';
}

export const MAX_CHAT_MESSAGE_LENGTH = 500;
export const MAX_CHAT_HISTORY = 100;

/** Normalizes chat text: strips control characters, trims, and caps length. */
export function sanitizeChatText(raw: string): string {
  if (typeof raw !== 'string') return '';
  // Keep newlines/tabs, drop other C0 control characters
  const cleaned = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  return cleaned.slice(0, MAX_CHAT_MESSAGE_LENGTH);
}
