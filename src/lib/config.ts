/**
 * Resolves WebSocket and HTTP API URLs for local dev (separate :3000 / :3001),
 * split deployment (Vercel frontend + Render backend), and unified single-port
 * deployment (Render `npm start`).
 *
 * Vercel serverless functions cannot accept WebSocket upgrades, so when the
 * page is served from *.vercel.app and no valid backend URL is configured we
 * default to the SyncBeat Render backend instead of same-origin `wss://<vercel>/ws`
 * (which always fails with 404 and left rooms stuck on "Reconnecting").
 */

export const DEFAULT_SPLIT_BACKEND_URL = 'https://krishnasproject.onrender.com';

export interface BackendUrlOptions {
  configuredWsUrl?: string;
  configuredApiUrl?: string;
  pageProtocol?: string;
  pageHost?: string;
  isBrowser?: boolean;
}

export interface BackendUrls {
  apiBaseUrl: string;
  wsUrl: string;
}

function normalizeConfiguredUrl(raw: string | undefined): string {
  return (raw ?? '').trim().replace(/\/+$/, '');
}

function isVercelHost(hostOrUrl: string): boolean {
  try {
    const hostname = hostOrUrl.includes('://') ? new URL(hostOrUrl).hostname : hostOrUrl.split(':')[0];
    return /(^|\.)vercel\.app$/i.test(hostname);
  } catch {
    return false;
  }
}

/** Vercel serverless cannot upgrade WebSockets; ignore such configured URLs. */
function isUsableBackendUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'ws:' || parsed.protocol === 'wss:';
  } catch {
    return false;
  }
}

function toWebSocketUrl(baseUrl: string): string {
  try {
    const parsed = new URL(baseUrl);
    const proto = parsed.protocol === 'https:' || parsed.protocol === 'wss:' ? 'wss:' : 'ws:';
    return `${proto}//${parsed.host}/ws`;
  } catch {
    return '';
  }
}

/** Upgrade ws:// to wss:// when the page itself is served over HTTPS (mixed-content guard). */
export function enforceSecureWebSocket(wsUrl: string, pageProtocol?: string): string {
  if (pageProtocol === 'https:' && wsUrl.startsWith('ws://')) {
    return `wss://${wsUrl.slice(5)}`;
  }
  return wsUrl;
}

export function resolveBackendUrls(options: BackendUrlOptions = {}): BackendUrls {
  const isBrowser =
    options.isBrowser ?? (typeof window !== 'undefined' && typeof window.location !== 'undefined');
  const protocol =
    options.pageProtocol ?? (isBrowser ? window.location.protocol : 'http:');
  const host = options.pageHost ?? (isBrowser ? window.location.host : 'localhost:3000');
  const onVercel = isVercelHost(host);

  const configuredApi = normalizeConfiguredUrl(options.configuredApiUrl);
  const configuredWs = (options.configuredWsUrl ?? '').trim();

  let apiBaseUrl: string;
  if (configuredApi && isUsableBackendUrl(configuredApi) && !isVercelHost(configuredApi)) {
    apiBaseUrl = configuredApi;
  } else if (!isBrowser) {
    apiBaseUrl = 'http://localhost:3000';
  } else if (onVercel) {
    apiBaseUrl = DEFAULT_SPLIT_BACKEND_URL;
  } else {
    apiBaseUrl = `${protocol}//${host}`;
  }
  apiBaseUrl = apiBaseUrl.replace(/\/+$/, '');

  let wsUrl = '';
  if (configuredWs && isUsableBackendUrl(configuredWs) && !isVercelHost(configuredWs)) {
    wsUrl = configuredWs;
  } else {
    wsUrl = toWebSocketUrl(apiBaseUrl);
    if (!wsUrl && isBrowser) {
      const proto = protocol === 'https:' ? 'wss:' : 'ws:';
      wsUrl = `${proto}//${host}/ws`;
    }
    if (!wsUrl) wsUrl = 'ws://localhost:3000/ws';
  }

  return {
    apiBaseUrl,
    wsUrl: enforceSecureWebSocket(wsUrl, protocol),
  };
}

export function getApiBaseUrl(): string {
  return resolveBackendUrls({
    configuredApiUrl: process.env.NEXT_PUBLIC_API_URL,
    configuredWsUrl: process.env.NEXT_PUBLIC_WS_URL,
  }).apiBaseUrl;
}

export function getWsUrl(): string {
  return resolveBackendUrls({
    configuredApiUrl: process.env.NEXT_PUBLIC_API_URL,
    configuredWsUrl: process.env.NEXT_PUBLIC_WS_URL,
  }).wsUrl;
}

export function resolveTrackUrl(urlPath: string): string {
  if (/^https?:\/\//.test(urlPath)) return urlPath;
  return `${getApiBaseUrl()}${urlPath.startsWith('/') ? '' : '/'}${urlPath}`;
}
