import type { DiscoverRoom } from '@shared/protocol';
import { getApiBaseUrl } from './config';

async function fetchJson(path: string): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${getApiBaseUrl()}${path}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Number of devices currently connected to any room ("people listening now"). */
export async function fetchActiveRooms(): Promise<number | null> {
  const data = await fetchJson('/api/active-rooms');
  if (data === null) return null;
  return typeof data === 'number' && Number.isFinite(data) && data > 0 ? Math.floor(data) : 0;
}

/** Public rooms that are currently playing music ("Playing Now"). */
export async function fetchDiscoverRooms(): Promise<DiscoverRoom[] | null> {
  const data = await fetchJson('/api/discover');
  if (!Array.isArray(data)) return null;
  return (data as DiscoverRoom[]).filter(
    (room) => room && typeof room.roomId === 'string' && Array.isArray(room.clients)
  );
}
