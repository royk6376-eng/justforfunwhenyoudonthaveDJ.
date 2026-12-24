import http from 'http';
import { handleApiRequest } from './httpHandler';
import { attachWebSocketServer } from './wsHandler';

const PORT = Number(process.env.PORT || process.env.WS_PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';

let broadcastFn: Parameters<typeof handleApiRequest>[2] = () => {};

const server = http.createServer((req, res) => {
  const handled = handleApiRequest(req, res, broadcastFn);
  if (!handled) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ service: 'syncbeat-server', error: 'Not found' }));
  }
});

const { broadcast } = attachWebSocketServer(server, '/ws');
broadcastFn = broadcast;

server.listen(PORT, HOST, () => {
  console.log(`[SyncBeat WS+Audio Server] Listening on http://${HOST}:${PORT} (ws path: /ws)`);
});
