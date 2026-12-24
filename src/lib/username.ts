import type { DeviceType } from '@shared/protocol';

const ADJECTIVES = [
  'Neon', 'Midnight', 'Cosmic', 'Velvet', 'Electric', 'Solar',
  'Turbo', 'Pulse', 'Crystal', 'Echo', 'Hyper', 'Lunar',
  'Prism', 'Sonic', 'Obsidian', 'Aurora', 'Pixel', 'Analog',
  'Subzero', 'Golden', 'Vortex', 'Stereo', 'Orbit', 'Vapor',
];

const NOUNS = [
  'Bass', 'Synth', 'Kick', 'Wave', 'Drift', 'Beat',
  'Chord', 'Echo', 'Spark', 'Groove', 'Tempo', 'Vinyl',
  'Signal', 'Treble', 'Reverb', 'Sub', 'Drop', 'Arp',
  'Beacon', 'Speaker', 'Rhythm', 'Delay', 'Loop', 'Pulse',
];

const AVATAR_COLORS = [
  '#06b6d4', // cyan
  '#6366f1', // indigo
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#10b981', // emerald
  '#f59e0b', // amber
  '#38bdf8', // sky
  '#fb7185', // rose
  '#a78bfa', // lavender
  '#34d399', // mint
];

const CLIENT_ID_KEY = 'syncbeat_tab_client_id';
const USERNAME_KEY = 'syncbeat_tab_username';
const COLOR_KEY = 'syncbeat_tab_color';

export function generateRandomUsername(exclude?: string): string {
  for (let i = 0; i < 8; i++) {
    const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
    const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
    const candidate = `${adj} ${noun}`;
    if (!exclude || candidate !== exclude) return candidate;
  }
  return `Pulse ${Math.floor(100 + Math.random() * 900)}`;
}

export function generateRandomColor(): string {
  return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Omit confusing O/0/I/1
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/**
 * Per-tab identity stored in sessionStorage so opening two tabs in the same browser
 * cleanly simulates two independent devices with distinct usernames.
 */
export function getOrCreateClientIdentity(): {
  clientId: string;
  username: string;
  color: string;
  deviceType: DeviceType;
} {
  if (typeof window === 'undefined') {
    return {
      clientId: 'ssr',
      username: 'Sync Listener',
      color: '#06b6d4',
      deviceType: 'desktop',
    };
  }

  let clientId = sessionStorage.getItem(CLIENT_ID_KEY);
  if (!clientId) {
    clientId = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(CLIENT_ID_KEY, clientId);
  }

  let username = sessionStorage.getItem(USERNAME_KEY);
  if (!username) {
    username = generateRandomUsername();
    sessionStorage.setItem(USERNAME_KEY, username);
  }

  let color = sessionStorage.getItem(COLOR_KEY);
  if (!color) {
    color = generateRandomColor();
    sessionStorage.setItem(COLOR_KEY, color);
  }

  return {
    clientId,
    username,
    color,
    deviceType: detectDeviceType(),
  };
}

export function persistUsername(username: string): void {
  if (typeof window !== 'undefined') {
    sessionStorage.setItem(USERNAME_KEY, username);
  }
}

export function detectDeviceType(): DeviceType {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (/ipad|tablet|(android(?!.*mobile))/.test(ua)) return 'tablet';
  if (/mobi|iphone|ipod|android|blackberry|iemobile|opera mini/.test(ua)) return 'mobile';
  return 'desktop';
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
