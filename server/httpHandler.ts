import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { IncomingMessage, ServerResponse } from 'http';
import Busboy from 'busboy';
import {
  ROOM_CODE_REGEX,
  sanitizeRoomCode,
  sanitizeUsername,
  type ServerMessage,
  type Track,
} from '../shared/protocol';
import { getDemoTrackBuffer } from './demoAudio';
import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_MB,
  UPLOAD_DIR,
  roomStore,
} from './roomStore';
import { SERVER_VERSION, runtimeStats } from './runtimeStats';

const ALLOWED_EXTENSIONS = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.webm', '.opus']);
const MIME_BY_EXT: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.webm': 'audio/webm',
  '.opus': 'audio/opus',
};

const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

export type BroadcastFn = (roomCode: string, message: ServerMessage) => void;

function setCorsHeaders(res: ServerResponse, req: IncomingMessage): void {
  if (CORS_ORIGIN === '*') {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else {
    const allowed = CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean);
    const origin = req.headers.origin;
    if (origin && allowed.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function cleanTrackTitle(originalName: string): string {
  const base = path.basename(originalName, path.extname(originalName));
  const spaced = base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (spaced || 'Untitled Track').slice(0, 80);
}

/**
 * Handles SyncBeat API routes (`/health`, `/api/rooms/:code/upload`, `/api/rooms/:code/tracks/:trackId`).
 * Returns `true` if the request was handled, `false` otherwise (allowing Next.js fallback in unified mode).
 */
export function handleApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
  broadcast: BroadcastFn
): boolean {
  const rawUrl = req.url || '/';
  const url = new URL(rawUrl, 'http://localhost');
  const pathname = url.pathname;

  const isApiPath =
    pathname === '/health' ||
    pathname === '/api/active-rooms' ||
    pathname === '/api/discover' ||
    pathname.startsWith('/api/rooms/');
  if (!isApiPath) return false;

  setCorsHeaders(res, req);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return true;
  }

  // Health check endpoint (used by Render / Railway / uptime monitors)
  if (pathname === '/health' && req.method === 'GET') {
    const stats = roomStore.getActiveStats();
    res.setHeader('Cache-Control', 'no-store');
    sendJson(res, 200, {
      status: 'ok',
      service: 'syncbeat-server',
      version: SERVER_VERSION,
      uptimeSec: Math.round(process.uptime()),
      rooms: stats.roomCount,
      devices: stats.deviceCount,
      wsClients: runtimeStats.wsConnections,
      timestamp: Date.now(),
    });
    return true;
  }

  // GET /api/active-rooms — number of listeners currently connected (public home counter)
  if (pathname === '/api/active-rooms' && req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    sendJson(res, 200, roomStore.getActiveUserCount());
    return true;
  }

  // GET /api/discover — public rooms that are currently playing music
  if (pathname === '/api/discover' && req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    sendJson(res, 200, roomStore.getDiscoverRooms());
    return true;
  }

  // POST /api/rooms/:code/upload
  const uploadMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/upload$/);
  if (uploadMatch && req.method === 'POST') {
    const roomCode = sanitizeRoomCode(decodeURIComponent(uploadMatch[1]));
    if (!ROOM_CODE_REGEX.test(roomCode)) {
      sendJson(res, 400, { error: 'Invalid room code.' });
      return true;
    }
    const room = roomStore.getOrCreateRoom(roomCode);
    if (!roomStore.canAddTrack(room)) {
      sendJson(res, 400, { error: 'Playlist limit reached for this room.' });
      return true;
    }

    handleAudioUpload(req, res, roomCode, broadcast);
    return true;
  }

  // GET /api/rooms/:code/tracks/:trackId
  const trackMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/tracks\/([^/]+)$/);
  if (trackMatch && req.method === 'GET') {
    const roomCode = sanitizeRoomCode(decodeURIComponent(trackMatch[1]));
    const trackId = decodeURIComponent(trackMatch[2]);
    if (!ROOM_CODE_REGEX.test(roomCode)) {
      sendJson(res, 400, { error: 'Invalid room code.' });
      return true;
    }
    const room = roomStore.getRoom(roomCode);
    const track = room?.tracks.find((t) => t.id === trackId);
    if (!room || !track) {
      sendJson(res, 404, { error: 'Track not found.' });
      return true;
    }

    if (track.isDemo && track.demoPreset) {
      const buf = getDemoTrackBuffer(track.demoPreset);
      serveBufferWithRange(req, res, buf, track.mimeType);
      return true;
    }

    const filePath = roomStore.getTrackFilePath(room.code, track);
    serveFileWithRange(req, res, filePath, track.mimeType);
    return true;
  }

  sendJson(res, 404, { error: 'Not found.' });
  return true;
}

function handleAudioUpload(
  req: IncomingMessage,
  res: ServerResponse,
  roomCode: string,
  broadcast: BroadcastFn
): void {
  const room = roomStore.getOrCreateRoom(roomCode);
  const roomDir = path.join(UPLOAD_DIR, path.basename(roomCode));
  fs.mkdirSync(roomDir, { recursive: true });

  let uploadedBy = 'Sync Listener';
  let customTitle = '';
  let durationSec = 0;
  let handledFile = false;
  let rejectedReason: string | null = null;
  let sizeBytes = 0;
  let savedFilename = '';
  let savedMime = 'audio/mpeg';
  let originalFilename = 'track.mp3';
  let savedPath = '';
  let fileWriteStream: fs.WriteStream | null = null;
  let writeDone: Promise<void> | null = null;
  let responded = false;

  const cleanupSavedFile = () => {
    if (savedPath) {
      fs.promises.unlink(savedPath).catch(() => {});
    }
  };

  const fail = (status: number, message: string) => {
    if (responded) return;
    responded = true;
    rejectedReason = message;
    if (fileWriteStream) {
      fileWriteStream.destroy();
    }
    cleanupSavedFile();
    sendJson(res, status, { error: message });
  };

  let busboy: Busboy.Busboy;
  try {
    busboy = Busboy({
      headers: req.headers,
      limits: {
        fileSize: MAX_UPLOAD_BYTES,
        files: 1,
        fields: 10,
      },
    });
  } catch {
    fail(400, 'Expected multipart/form-data upload.');
    return;
  }

  busboy.on('field', (name, val) => {
    if (name === 'uploadedBy') uploadedBy = sanitizeUsername(val);
    if (name === 'title') customTitle = val.trim().slice(0, 80);
    if (name === 'durationSec') {
      const parsed = Number(val);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed < 24 * 3600) {
        durationSec = parsed;
      }
    }
  });

  busboy.on('file', (name, file, info) => {
    if (name !== 'file' || handledFile || rejectedReason) {
      file.resume();
      return;
    }

    const ext = path.extname(info.filename || '').toLowerCase();
    const isAllowedExt = ALLOWED_EXTENSIONS.has(ext);
    const isAllowedMime = info.mimeType?.startsWith('audio/') || info.mimeType === 'video/webm' || info.mimeType === 'application/octet-stream';

    if (!isAllowedExt || !isAllowedMime) {
      rejectedReason = `Unsupported audio format (${ext || info.mimeType}). Allowed: MP3, WAV, OGG, M4A, AAC, FLAC, WebM.`;
      file.resume();
      return;
    }

    handledFile = true;
    originalFilename = info.filename || `audio${ext}`;
    savedMime = MIME_BY_EXT[ext] || info.mimeType || 'audio/mpeg';
    const trackId = crypto.randomUUID();
    savedFilename = `${trackId}${ext}`;
    savedPath = path.join(roomDir, savedFilename);

    fileWriteStream = fs.createWriteStream(savedPath);
    writeDone = new Promise<void>((resolve, reject) => {
      fileWriteStream!.on('finish', () => resolve());
      fileWriteStream!.on('error', (err) => reject(err));
    });

    file.on('data', (chunk: Buffer) => {
      sizeBytes += chunk.length;
    });

    file.on('limit', () => {
      fail(413, `File exceeds maximum allowed size (${MAX_UPLOAD_MB} MB).`);
    });

    file.on('error', () => {
      fail(400, 'Upload stream interrupted.');
    });

    file.pipe(fileWriteStream);
  });

  busboy.on('error', () => {
    fail(400, 'Malformed upload request.');
  });

  busboy.on('finish', async () => {
    if (responded) return;
    if (rejectedReason) {
      fail(400, rejectedReason);
      return;
    }
    if (!handledFile || !writeDone) {
      fail(400, 'No audio file provided.');
      return;
    }

    try {
      await writeDone;
    } catch {
      fail(500, 'Failed to save uploaded audio.');
      return;
    }

    if (sizeBytes === 0) {
      fail(400, 'Uploaded audio file is empty.');
      return;
    }

    const trackId = path.basename(savedFilename, path.extname(savedFilename));
    const track: Track = {
      id: trackId,
      title: customTitle || cleanTrackTitle(originalFilename),
      filename: savedFilename,
      mimeType: savedMime,
      sizeBytes,
      durationSec,
      uploadedBy,
      uploadedAt: Date.now(),
      isDemo: false,
      urlPath: `/api/rooms/${roomCode}/tracks/${trackId}`,
    };

    roomStore.addUploadedTrack(room, track);
    broadcast(roomCode, { type: 'TRACKS_UPDATED', tracks: room.tracks });
    broadcast(roomCode, {
      type: 'PLAYBACK_UPDATED',
      playback: room.playback,
      serverTimeMs: Date.now(),
    });
    broadcast(roomCode, {
      type: 'TOAST',
      message: `${uploadedBy} added "${track.title}"`,
      tone: 'success',
    });

    responded = true;
    sendJson(res, 201, { track });
  });

  req.pipe(busboy);
}

function serveBufferWithRange(req: IncomingMessage, res: ServerResponse, buffer: Buffer, mimeType: string): void {
  const total = buffer.length;
  const range = req.headers.range;

  if (range) {
    const match = range.match(/bytes=(\d*)-(\d*)/);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      if (start >= 0 && start <= end && end < total) {
        res.writeHead(206, {
          'Content-Type': mimeType,
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Content-Length': end - start + 1,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'public, max-age=3600',
        });
        res.end(buffer.subarray(start, end + 1));
        return;
      }
    }
  }

  res.writeHead(200, {
    'Content-Type': mimeType,
    'Content-Length': total,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=3600',
  });
  res.end(buffer);
}

function serveFileWithRange(req: IncomingMessage, res: ServerResponse, filePath: string, mimeType: string): void {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      sendJson(res, 404, { error: 'Audio file missing.' });
      return;
    }

    const total = stat.size;
    const range = req.headers.range;

    if (range) {
      const match = range.match(/bytes=(\d*)-(\d*)/);
      if (match) {
        const start = match[1] ? Number(match[1]) : 0;
        const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
        if (start >= 0 && start <= end && end < total) {
          res.writeHead(206, {
            'Content-Type': mimeType,
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Content-Length': end - start + 1,
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'private, max-age=300',
          });
          fs.createReadStream(filePath, { start, end }).pipe(res);
          return;
        }
      }
    }

    res.writeHead(200, {
      'Content-Type': mimeType,
      'Content-Length': total,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=300',
    });
    fs.createReadStream(filePath).pipe(res);
  });
}
