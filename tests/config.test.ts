import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SPLIT_BACKEND_URL,
  enforceSecureWebSocket,
  resolveBackendUrls,
} from '../src/lib/config';

test('localhost defaults to same-origin HTTP + WS', () => {
  const urls = resolveBackendUrls({
    isBrowser: true,
    pageProtocol: 'http:',
    pageHost: 'localhost:3000',
  });
  assert.equal(urls.apiBaseUrl, 'http://localhost:3000');
  assert.equal(urls.wsUrl, 'ws://localhost:3000/ws');
});

test('Vercel frontend falls back to the Render backend instead of same-origin WS', () => {
  const urls = resolveBackendUrls({
    isBrowser: true,
    pageProtocol: 'https:',
    pageHost: 'krishnasproject.vercel.app',
  });
  assert.equal(urls.apiBaseUrl, DEFAULT_SPLIT_BACKEND_URL);
  assert.equal(urls.wsUrl, 'wss://krishnasproject.onrender.com/ws');
});

test('unified Render deployment uses same-origin secure WS', () => {
  const urls = resolveBackendUrls({
    isBrowser: true,
    pageProtocol: 'https:',
    pageHost: 'krishnasproject.onrender.com',
  });
  assert.equal(urls.apiBaseUrl, 'https://krishnasproject.onrender.com');
  assert.equal(urls.wsUrl, 'wss://krishnasproject.onrender.com/ws');
});

test('misconfigured Vercel WS/API env values are ignored', () => {
  const urls = resolveBackendUrls({
    isBrowser: true,
    pageProtocol: 'https:',
    pageHost: 'krishnasproject.vercel.app',
    configuredWsUrl: 'wss://krishnasproject.vercel.app/ws',
    configuredApiUrl: 'https://krishnasproject.vercel.app/',
  });
  assert.equal(urls.apiBaseUrl, DEFAULT_SPLIT_BACKEND_URL);
  assert.equal(urls.wsUrl, 'wss://krishnasproject.onrender.com/ws');
});

test('ws:// is upgraded to wss:// on HTTPS pages', () => {
  const urls = resolveBackendUrls({
    isBrowser: true,
    pageProtocol: 'https:',
    pageHost: 'krishnasproject.vercel.app',
    configuredWsUrl: 'ws://sync.example.com/ws',
    configuredApiUrl: 'https://sync.example.com/',
  });
  assert.equal(urls.apiBaseUrl, 'https://sync.example.com');
  assert.equal(urls.wsUrl, 'wss://sync.example.com/ws');
  assert.equal(enforceSecureWebSocket('ws://abc/ws', 'https:'), 'wss://abc/ws');
  assert.equal(enforceSecureWebSocket('ws://abc/ws', 'http:'), 'ws://abc/ws');
});

test('explicit env overrides work for local dev on HTTP', () => {
  const urls = resolveBackendUrls({
    isBrowser: true,
    pageProtocol: 'http:',
    pageHost: 'localhost:3000',
    configuredWsUrl: 'ws://localhost:3001/ws',
    configuredApiUrl: 'http://localhost:3001/',
  });
  assert.equal(urls.apiBaseUrl, 'http://localhost:3001');
  assert.equal(urls.wsUrl, 'ws://localhost:3001/ws');
});

test('WS URL is derived from configured API URL when only API is set', () => {
  const urls = resolveBackendUrls({
    isBrowser: true,
    pageProtocol: 'https:',
    pageHost: 'my-frontend.example.com',
    configuredApiUrl: 'https://api.example.com/',
  });
  assert.equal(urls.apiBaseUrl, 'https://api.example.com');
  assert.equal(urls.wsUrl, 'wss://api.example.com/ws');
});

test('SSR defaults resolve to localhost', () => {
  const urls = resolveBackendUrls({ isBrowser: false });
  assert.equal(urls.apiBaseUrl, 'http://localhost:3000');
  assert.equal(urls.wsUrl, 'ws://localhost:3000/ws');
});
