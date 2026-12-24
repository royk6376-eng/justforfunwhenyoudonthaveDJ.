/**
 * Resolves WebSocket and HTTP API URLs for both local dev (separate :3000 / :3001),
 * split deployment (Vercel + Render), and unified single-port deployment.
 */
export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');

  if (typeof window === 'undefined') return 'http://localhost:3000';
  return window.location.origin;
}

export function getWsUrl(): string {
  const configured = process.env.NEXT_PUBLIC_WS_URL?.trim();
  if (configured) return configured;

  if (typeof window === 'undefined') return 'ws://localhost:3000/ws';

  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${window.location.host}/ws`;
}

export function resolveTrackUrl(urlPath: string): string {
  if (/^https?:\/\//.test(urlPath)) return urlPath;
  return `${getApiBaseUrl()}${urlPath.startsWith('/') ? '' : '/'}${urlPath}`;
}
