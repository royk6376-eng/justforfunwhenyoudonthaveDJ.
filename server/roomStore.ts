import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { WebSocket } from 'ws';
import {
  MAX_CHAT_HISTORY,
  type AudioReadyStatus,
  type ChatMessage,
  type DemoPreset,
  type DeviceInfo,
  type DeviceType,
  type DiscoverRoom,
  type PlaybackState,
  type RoomSnapshot,
  type Track,
} from '../shared/protocol';
import { DEMO_TRACKS, getDemoTrackBuffer } from './demoAudio';

export interface ConnectedClient {
  id: string;
  username: string;
  color: string;
  deviceType: DeviceType;
  ws: WebSocket;
  rttMs: number | null;
  offsetMs: number | null;
  audioStatus: AudioReadyStatus;
  joinedAt: number;
  lastSeenAt: number;
}

export interface Room {
  code: string;
  createdAt: number;
  hostId: string | null;
  hostOnlyControl: boolean;
  shuffled: boolean;
  tracks: Track[];
  playback: PlaybackState;
  clients: Map<string, ConnectedClient>;
  chat: ChatMessage[];
  emptySince: number | null;
}

export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'tmp', 'uploads'));
export const MAX_UPLOAD_MB = Math.max(1, Number(process.env.MAX_UPLOAD_MB || 30));
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
export const SCHEDULE_DELAY_MS = Math.max(150, Number(process.env.SCHEDULE_DELAY_MS || 400));
const ROOM_EMPTY_TTL_MS = 15 * 60 * 1000; // 15 minutes after last client leaves
const MAX_CLIENTS_PER_ROOM = 64;
const MAX_TRACKS_PER_ROOM = 50;

export function ensureUploadDir(): void {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

class RoomStore {
  private rooms = new Map<string, Room>();
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor() {
    ensureUploadDir();
    this.cleanupTimer = setInterval(() => this.cleanupExpiredRooms(), 60 * 1000);
    if (this.cleanupTimer.unref) this.cleanupTimer.unref();
  }

  getOrCreateRoom(code: string): Room {
    let room = this.rooms.get(code);
    if (!room) {
      room = {
        code,
        createdAt: Date.now(),
        hostId: null,
        hostOnlyControl: false,
        shuffled: false,
        tracks: [],
        playback: {
          status: 'idle',
          trackId: null,
          trackPositionSec: 0,
          anchorServerTimeMs: Date.now(),
          playbackRate: 1.0,
          sequence: 0,
        },
        clients: new Map(),
        chat: [],
        emptySince: Date.now(),
      };
      this.rooms.set(code, room);
    }
    return room;
  }

  getRoom(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  addClient(room: Room, client: ConnectedClient): { ok: true } | { ok: false; reason: string } {
    if (!room.clients.has(client.id) && room.clients.size >= MAX_CLIENTS_PER_ROOM) {
      return { ok: false, reason: 'Room has reached the maximum number of connected devices.' };
    }
    room.clients.set(client.id, client);
    room.emptySince = null;
    if (!room.hostId || !room.clients.has(room.hostId)) {
      room.hostId = client.id;
    }
    return { ok: true };
  }

  removeClient(room: Room, clientId: string, expectedWs?: WebSocket): boolean {
    const existing = room.clients.get(clientId);
    if (!existing) return false;
    // Guard against stale socket close replacing a newer reconnect with the same clientId
    if (expectedWs && existing.ws !== expectedWs) return false;

    room.clients.delete(clientId);
    if (room.hostId === clientId) {
      // Transfer host to earliest-joined remaining device
      let nextHost: ConnectedClient | null = null;
      for (const c of room.clients.values()) {
        if (!nextHost || c.joinedAt < nextHost.joinedAt) {
          nextHost = c;
        }
      }
      room.hostId = nextHost ? nextHost.id : null;
    }
    if (room.clients.size === 0) {
      room.emptySince = Date.now();
      // Pause playback when everyone leaves so returning listeners don't resume mid-silence
      if (room.playback.status === 'playing') {
        const pos = this.computeCurrentPosition(room, Date.now());
        room.playback = {
          ...room.playback,
          status: 'paused',
          trackPositionSec: pos,
          anchorServerTimeMs: Date.now(),
          sequence: room.playback.sequence + 1,
        };
      }
    }
    return true;
  }

  canAddTrack(room: Room): boolean {
    return room.tracks.length < MAX_TRACKS_PER_ROOM;
  }

  addDemoTrack(room: Room, preset: DemoPreset, uploadedBy: string): Track | null {
    if (!this.canAddTrack(room)) return null;
    const meta = DEMO_TRACKS[preset];
    const buffer = getDemoTrackBuffer(preset);
    const id = `demo-${preset}-${crypto.randomBytes(4).toString('hex')}`;
    const track: Track = {
      id,
      title: meta.title,
      artist: meta.artist,
      filename: `${preset}.wav`,
      mimeType: 'audio/wav',
      sizeBytes: buffer.length,
      durationSec: meta.durationSec,
      uploadedBy,
      uploadedAt: Date.now(),
      isDemo: true,
      demoPreset: preset,
      urlPath: `/api/rooms/${room.code}/tracks/${id}`,
    };
    room.tracks.push(track);
    if (!room.playback.trackId) {
      room.playback = {
        ...room.playback,
        status: 'paused',
        trackId: track.id,
        trackPositionSec: 0,
        anchorServerTimeMs: Date.now(),
        sequence: room.playback.sequence + 1,
      };
    }
    return track;
  }

  addUploadedTrack(room: Room, track: Track): void {
    room.tracks.push(track);
    if (!room.playback.trackId) {
      room.playback = {
        ...room.playback,
        status: 'paused',
        trackId: track.id,
        trackPositionSec: 0,
        anchorServerTimeMs: Date.now(),
        sequence: room.playback.sequence + 1,
      };
    }
  }

  removeTrack(room: Room, trackId: string): { removed: Track | null; playbackChanged: boolean } {
    const idx = room.tracks.findIndex((t) => t.id === trackId);
    if (idx === -1) return { removed: null, playbackChanged: false };

    const [removed] = room.tracks.splice(idx, 1);
    this.deleteTrackFile(room.code, removed);

    let playbackChanged = false;
    if (room.playback.trackId === trackId) {
      const nextTrack = room.tracks[idx] ?? room.tracks[0] ?? null;
      const now = Date.now();
      room.playback = {
        status: nextTrack ? 'paused' : 'idle',
        trackId: nextTrack ? nextTrack.id : null,
        trackPositionSec: 0,
        anchorServerTimeMs: now,
        playbackRate: 1.0,
        sequence: room.playback.sequence + 1,
      };
      playbackChanged = true;
    }

    return { removed, playbackChanged };
  }

  getTrackFilePath(roomCode: string, track: Track): string {
    const safeRoom = path.basename(roomCode);
    const safeFile = path.basename(track.filename);
    return path.join(UPLOAD_DIR, safeRoom, safeFile);
  }

  private deleteTrackFile(roomCode: string, track: Track): void {
    if (track.isDemo) return;
    const filePath = this.getTrackFilePath(roomCode, track);
    fs.promises.unlink(filePath).catch(() => {
      // Ignore already-deleted files
    });
  }

  computeCurrentPosition(room: Room, serverNowMs: number): number {
    const pb = room.playback;
    const track = pb.trackId ? room.tracks.find((t) => t.id === pb.trackId) : undefined;
    const maxDuration = track && track.durationSec > 0 ? track.durationSec : Number.POSITIVE_INFINITY;

    if (pb.status !== 'playing') {
      return Math.max(0, Math.min(pb.trackPositionSec, maxDuration));
    }

    const elapsedSec = ((serverNowMs - pb.anchorServerTimeMs) / 1000) * pb.playbackRate;
    const pos = elapsedSec > 0 ? pb.trackPositionSec + elapsedSec : pb.trackPositionSec;
    return Math.max(0, Math.min(pos, maxDuration));
  }

  serializeDevices(room: Room): DeviceInfo[] {
    return Array.from(room.clients.values())
      .map((c) => ({
        id: c.id,
        username: c.username,
        color: c.color,
        deviceType: c.deviceType,
        isHost: c.id === room.hostId,
        rttMs: c.rttMs,
        offsetMs: c.offsetMs,
        audioStatus: c.audioStatus,
        joinedAt: c.joinedAt,
        lastSeenAt: c.lastSeenAt,
      }))
      .sort((a, b) => {
        if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
        return a.joinedAt - b.joinedAt;
      });
  }

  serializeRoom(room: Room): RoomSnapshot {
    return {
      code: room.code,
      createdAt: room.createdAt,
      hostId: room.hostId,
      hostOnlyControl: room.hostOnlyControl,
      shuffled: room.shuffled,
      tracks: room.tracks,
      playback: room.playback,
      devices: this.serializeDevices(room),
      serverTimeMs: Date.now(),
      chat: room.chat.slice(-MAX_CHAT_HISTORY),
    };
  }

  addChatMessage(room: Room, client: Pick<ConnectedClient, 'id' | 'username' | 'color'>, text: string): ChatMessage {
    const message: ChatMessage = {
      id: crypto.randomUUID(),
      clientId: client.id,
      username: client.username,
      color: client.color,
      text,
      sentAt: Date.now(),
    };
    room.chat.push(message);
    if (room.chat.length > MAX_CHAT_HISTORY) {
      room.chat.splice(0, room.chat.length - MAX_CHAT_HISTORY);
    }
    return message;
  }

  /** Number of devices currently connected across all rooms. */
  getActiveUserCount(): number {
    let count = 0;
    for (const room of this.rooms.values()) {
      count += room.clients.size;
    }
    return count;
  }

  /** Public "Playing Now" rooms: active listeners + a valid track currently playing. */
  getDiscoverRooms(): DiscoverRoom[] {
    const discover: Array<{ room: Room; entry: DiscoverRoom }> = [];
    for (const room of this.rooms.values()) {
      if (room.clients.size === 0) continue;
      if (room.playback.status !== 'playing' || !room.playback.trackId) continue;
      const track = room.tracks.find((t) => t.id === room.playback.trackId);
      if (!track) continue;

      const clients = Array.from(room.clients.values())
        .map((c) => ({
          clientId: c.id,
          username: c.username,
          color: c.color,
          joinedAt: c.joinedAt,
          isHost: c.id === room.hostId,
        }))
        .sort((a, b) => a.joinedAt - b.joinedAt);

      discover.push({
        room,
        entry: {
          roomId: room.code,
          clients,
          audioSources: room.tracks.map((t) => ({ id: t.id, title: t.title, durationSec: t.durationSec })),
          playbackState: { type: room.playback.status, audioSource: track.title },
        },
      });
    }
    return discover
      .sort((a, b) => b.entry.clients.length - a.entry.clients.length || b.room.createdAt - a.room.createdAt)
      .slice(0, 50)
      .map((item) => item.entry);
  }

  getActiveStats(): { roomCount: number; deviceCount: number } {
    let deviceCount = 0;
    for (const room of this.rooms.values()) {
      deviceCount += room.clients.size;
    }
    return { roomCount: this.rooms.size, deviceCount };
  }

  private cleanupExpiredRooms(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      if (room.clients.size === 0 && room.emptySince !== null && now - room.emptySince > ROOM_EMPTY_TTL_MS) {
        const roomDir = path.join(UPLOAD_DIR, path.basename(code));
        fs.promises.rm(roomDir, { recursive: true, force: true }).catch(() => {});
        this.rooms.delete(code);
      }
    }
  }
}

export const roomStore = new RoomStore();
