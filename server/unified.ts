import http from 'http';
import next from 'next';
import { handleApiRequest } from './httpHandler';
import { attachWebSocketServer } from './wsHandler';

/**
 * Unified production server: serves both the Next.js frontend and the
 * WebSocket + audio upload/stream API from a single port (ideal for single-service
 * deployments on Render, Railway, Fly.io, or a VPS).
 */
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const dev = process.env.NODE_ENV !== 'production';

async function main() {
  const app = next({ dev, hostname: HOST, port: PORT });
  const handleNext = app.getRequestHandler();

  await app.prepare();

  let broadcastFn: Parameters<typeof handleApiRequest>[2] = () => {};

  const server = http.createServer((req, res) => {
    if (handleApiRequest(req, res, broadcastFn)) return;
    handleNext(req, res);
  });

  const { broadcast } = attachWebSocketServer(server, '/ws');
  broadcastFn = broadcast;

  server.listen(PORT, HOST, () => {
    console.log(`[SyncBeat Unified Server] Ready on http://${HOST}:${PORT} (ws path: /ws)`);
  });
}

main().catch((err) => {
  console.error('[SyncBeat] Failed to start unified server:', err);
  process.exit(1);
});
