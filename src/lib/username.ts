import type { DeviceType } from '@shared/protocol';

/**
 * Friendly adjective-animal usernames (e.g. "careful-hare").
 * Word lists adapted from the MIT-licensed Beatsync project
 * (https://github.com/freeman-jiang/beatsync — lib/randomNames.ts).
 */
const ADJECTIVES = [
  'adaptable', 'adventurous', 'affectionate', 'agreeable', 'ambitious', 'amiable',
  'amusing', 'ardent', 'attentive', 'audacious', 'awesome', 'brave', 'bright',
  'brilliant', 'calm', 'careful', 'charming', 'cheerful', 'clever', 'convivial',
  'courageous', 'courteous', 'creative', 'curious', 'daring', 'delightful',
  'determined', 'diligent', 'dynamic', 'eager', 'easygoing', 'efficient', 'energetic',
  'enthusiastic', 'epic', 'excellent', 'exceptional', 'extraordinary', 'fabulous',
  'fair', 'faithful', 'fantastic', 'fearless', 'friendly', 'funny', 'generous',
  'gentle', 'genuine', 'gifted', 'glad', 'goodhearted', 'graceful', 'gracious',
  'happy', 'harmonious', 'helpful', 'honest', 'hopeful', 'humorous', 'imaginative',
  'ingenious', 'innovative', 'inspiring', 'intelligent', 'interesting', 'joyful',
  'jovial', 'keen', 'kind', 'lively', 'lovely', 'loving', 'loyal', 'lucky',
  'magnificent', 'mindful', 'modest', 'motivated', 'noble', 'optimistic', 'passionate',
  'patient', 'peaceful', 'pleasant', 'playful', 'polite', 'positive', 'powerful',
  'practical', 'precious', 'prestigious', 'proactive', 'productive', 'prominent',
  'proud', 'witty', 'radiant', 'reliable', 'resilient', 'resourceful',
];

const ANIMALS = [
  'aardvark', 'albatross', 'alligator', 'alpaca', 'anteater', 'antelope', 'armadillo',
  'baboon', 'badger', 'bat', 'bear', 'beaver', 'bison', 'boar', 'buffalo', 'butterfly',
  'camel', 'capybara', 'caribou', 'cat', 'caterpillar', 'cheetah', 'chicken', 'chimpanzee',
  'chinchilla', 'cicada', 'cobra', 'cockatoo', 'cricket', 'crocodile', 'crow', 'deer',
  'dingo', 'dog', 'dolphin', 'donkey', 'dove', 'dragonfly', 'duck', 'eagle', 'earthworm',
  'eel', 'elephant', 'elk', 'emu', 'falcon', 'ferret', 'finch', 'flamingo', 'fox', 'frog',
  'gazelle', 'gerbil', 'giraffe', 'goat', 'goose', 'gorilla', 'grasshopper', 'hamster',
  'hare', 'hawk', 'hedgehog', 'heron', 'hippo', 'horse', 'hummingbird', 'hyena', 'ibex',
  'iguana', 'impala', 'jaguar', 'jellyfish', 'kangaroo', 'koala', 'krill', 'lemur',
  'leopard', 'lion', 'lizard', 'llama', 'lobster', 'lynx', 'meerkat', 'mink', 'mole',
  'mongoose', 'monkey', 'moose', 'mosquito', 'mouse', 'narwhal', 'newt', 'octopus',
  'okapi', 'opossum', 'orangutan', 'ostrich', 'otter', 'owl', 'ox',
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

/** Generates a Beatsync-style adjective-animal name such as "careful-hare". */
export function generateName(): string {
  const adjective = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
  return `${adjective}-${animal}`.toLowerCase();
}

export function generateRandomUsername(exclude?: string): string {
  for (let i = 0; i < 10; i++) {
    const candidate = generateName();
    if (!exclude || candidate !== exclude) return candidate;
  }
  return `${generateName()}-${Math.floor(10 + Math.random() * 90)}`;
}

export function generateRandomColor(): string {
  return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
}

/** Legacy 6-character alphanumeric room code (still accepted by the server). */
export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Omit confusing O/0/I/1
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/** 6-digit numeric room code, matching the Beatsync room code format. */
export function generateNumericRoomCode(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return String(100000 + (buf[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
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

/** Beatsync-style two-digit minutes, e.g. 01:05. */
export function formatTimePadded(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function trimFileName(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '');
}
