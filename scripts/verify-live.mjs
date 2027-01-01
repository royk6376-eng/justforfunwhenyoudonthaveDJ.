#!/usr/bin/env node
/**
 * Zero-dependency production verification for SyncBeat.
 * Checks:
 *  1. Backend /health is OK and reports the new version/wsClients fields.
 *  2. Frontend (Vercel) serves the app and its client bundle references the
 *     configured backend host (catches same-origin wss://<vercel>/ws regressions).
 *  3. A real WebSocket join -> ROOM_STATE -> PING -> PONG round trip succeeds.
 *
 * Also acts as a Render keep-alive when run from GitHub Actions every 10 minutes.
 */
const FRONTEND_URL = (process.env.SYNCBEAT_FRONTEND_URL || 'https://krishnasproject.vercel.app').replace(/\/+$/, '');
const BACKEND_URL = (process.env.SYNCBEAT_BACKEND_URL || 'https://krishnasproject.onrender.com').replace(/\/+$/, '');
const WS_URL = process.env.SYNCBEAT_WS_URL || `${BACKEND_URL.replace(/^http/, 'ws')}/ws`;
const EXPECTED_BACKEND_HOST = new URL(BACKEND_URL).host;

function log(ok, message) {
  console.log(`${ok ? '✅' : '❌'} ${message}`);
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWithRetry(url, options = {}, { attempts = 3, timeoutMs = 30000, delayMs = 3000 } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetchWithTimeout(url, options, timeoutMs);
      if (res.ok || attempt === attempts) return res;
      lastError = new Error(`HTTP ${res.status} from ${url}`);
    } catch (err) {
      lastError = err;
    }
    if (attempt < attempts) await new Promise((r) => setTimeout(r, delayMs));
  }
  throw lastError;
}

function probeWebSocket() {
  return new Promise((resolve, reject) => {
    const roomCode = 'QAPROBE1';
    const clientId = `verify-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const ws = new WebSocket(WS_URL);
    let stage = 'connect';
    let joined = false;
    let pingStart = 0;
    let settled = false;

    const finish = (err, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close(1000, 'probe done');
      } catch {
        // ignore
      }
      if (err) reject(err);
      else resolve(result);
    };

    const timer = setTimeout(
      () => finish(new Error(`WebSocket probe timed out while trying to ${stage}`)),
      25000
    );

    ws.addEventListener('open', () => {
      stage = 'join room';
      ws.send(
        JSON.stringify({
          type: 'JOIN_ROOM',
          roomCode,
          clientId,
          username: 'Verify Bot',
          color: '#06b6d4',
          deviceType: 'desktop',
        })
      );
    });

    ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (msg.type === 'ROOM_STATE' && msg.youId === clientId) {
        joined = true;
        stage = 'receive PONG';
        pingStart = performance.now();
        ws.send(JSON.stringify({ type: 'PING', clientTime: Date.now() }));
      } else if (msg.type === 'PONG' && joined) {
        const rttMs = Math.round(performance.now() - pingStart);
        finish(null, { rttMs, roomCode, serverTime: msg.serverTransmitTime });
      } else if (msg.type === 'ERROR') {
        finish(new Error(`Server error during probe: ${msg.code} — ${msg.message}`));
      }
    });

    ws.addEventListener('error', () => {
      if (stage === 'connect') {
        finish(new Error(`WebSocket connection failed: ${WS_URL}`));
      }
    });

    ws.addEventListener('close', (event) => {
      if (!settled) {
        finish(new Error(`WebSocket closed unexpectedly during ${stage} (code ${event.code})`));
      }
    });
  });
}

async function main() {
  // 1. Backend health (allow Render free-tier cold start)
  const healthRes = await fetchWithRetry(`${BACKEND_URL}/health`, {}, { attempts: 3, timeoutMs: 75000, delayMs: 4000 });
  if (healthRes.status !== 200) {
    throw new Error(`Backend /health returned HTTP ${healthRes.status}`);
  }
  const health = await healthRes.json();
  if (health.status !== 'ok' || health.service !== 'syncbeat-server') {
    throw new Error(`Unexpected /health payload: ${JSON.stringify(health)}`);
  }
  log(true, `Backend health OK (version ${health.version ?? 'unknown'}, wsClients ${health.wsClients ?? 'n/a'}, rooms ${health.rooms ?? 'n/a'}, uptime ${health.uptimeSec}s)`);
  if (typeof health.wsClients !== 'number') {
    throw new Error('Backend /health is missing wsClients — old build still deployed');
  }

  // 2. Frontend reachable + room page bundle references the backend host
  const homeRes = await fetchWithRetry(`${FRONTEND_URL}/`, {}, { attempts: 2, timeoutMs: 30000, delayMs: 2000 });
  if (homeRes.status !== 200) throw new Error(`Frontend / returned HTTP ${homeRes.status}`);
  const homeHtml = await homeRes.text();
  if (!/Beatsync|SyncBeat/i.test(homeHtml)) throw new Error('Frontend HTML does not look like Beatsync');
  log(true, `Frontend reachable: ${FRONTEND_URL}`);

  const roomRes = await fetchWithRetry(`${FRONTEND_URL}/room/QAPROBE1`, {}, { attempts: 2, timeoutMs: 30000, delayMs: 2000 });
  if (roomRes.status !== 200) throw new Error(`Frontend /room/QAPROBE1 returned HTTP ${roomRes.status}`);
  const roomHtml = await roomRes.text();
  const scriptPaths = [...new Set([...roomHtml.matchAll(/\/_next\/static\/[^"'\s\\]+\.js/g)].map((m) => m[0]))];
  const bundleTexts = await Promise.all(
    scriptPaths.map(async (path) => {
      try {
        const res = await fetchWithTimeout(`${FRONTEND_URL}${path}`, {}, 20000);
        return res.ok ? await res.text() : '';
      } catch {
        return '';
      }
    })
  );
  const combinedBundle = `${roomHtml}\n${bundleTexts.join('\n')}`;
  if (!combinedBundle.includes(EXPECTED_BACKEND_HOST)) {
    throw new Error(
      `Frontend bundle does not reference backend host "${EXPECTED_BACKEND_HOST}" — Vercel may be using same-origin /ws again`
    );
  }
  log(true, `Frontend room bundle references backend host ${EXPECTED_BACKEND_HOST}`);

  // 3. Real WebSocket join + clock ping
  const probe = await probeWebSocket();
  if (probe.rttMs > 10000) {
    throw new Error(`WebSocket probe RTT too high: ${probe.rttMs}ms`);
  }
  log(true, `WebSocket JOIN + PING/PONG OK via ${WS_URL} (RTT ${probe.rttMs}ms, room ${probe.roomCode})`);

  console.log('SyncBeat / Beatsync production verification passed.');
}

main().catch((err) => {
  console.error(`❌ Production verification failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
