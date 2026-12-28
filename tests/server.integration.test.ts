import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import WebSocket, { WebSocketServer } from 'ws';
import { handleApiRequest, type BroadcastFn } from '../server/httpHandler';
import { attachWebSocketServer } from '../server/wsHandler';

interface QueuedWaiter {
  predicate: (msg: any) => boolean;
  resolve: (msg: any) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

class TestClient {
  ws: WebSocket;
  private queue: any[] = [];
  private waiters: QueuedWaiter[] = [];

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.on('message', (raw) => {
      let msg: any;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      const idx = this.waiters.findIndex((w) => w.predicate(msg));
      if (idx >= 0) {
        const [waiter] = this.waiters.splice(idx, 1);
        clearTimeout(waiter.timer);
        waiter.resolve(msg);
      } else {
        this.queue.push(msg);
      }
    });
  }

  open(): Promise<void> {
    if (this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    return new Promise((resolve, reject) => {
      this.ws.once('open', () => resolve());
      this.ws.once('error', (err) => reject(err));
    });
  }

  send(msg: unknown): void {
    this.ws.send(JSON.stringify(msg));
  }

  waitFor<T = any>(predicate: (msg: any) => boolean, timeoutMs = 4000): Promise<T> {
    const idx = this.queue.findIndex(predicate);
    if (idx >= 0) {
      const [msg] = this.queue.splice(idx, 1);
      return Promise.resolve(msg as T);
    }
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        const i = this.waiters.findIndex((w) => w.timer === timer);
        if (i >= 0) this.waiters.splice(i, 1);
        reject(new Error('Timed out waiting for WebSocket message'));
      }, timeoutMs);
      this.waiters.push({ predicate, resolve: resolve as (m: any) => void, reject, timer });
    });
  }

  close(): Promise<void> {
    return new Promise((resolve) => {
      if (this.ws.readyState === WebSocket.CLOSED) return resolve();
      this.ws.once('close', () => resolve());
      this.ws.close();
    });
  }

  terminate(): void {
    this.ws.terminate();
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForHealth(baseUrl: string, check: (body: any) => boolean, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs;
  let last: any = null;
  while (Date.now() < deadline) {
    const res = await fetch(`${baseUrl}/health`);
    last = await res.json();
    if (check(last)) return last;
    await sleep(50);
  }
  throw new Error(`Health condition not met; last=${JSON.stringify(last)}`);
}

test('SyncBeat server integration', async (t) => {
  const clients: TestClient[] = [];
  let broadcast: BroadcastFn = () => {};
  const server = http.createServer((req, res) => {
    if (handleApiRequest(req, res, broadcast)) return;
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });
  const { wss, broadcast: attachedBroadcast } = attachWebSocketServer(server, '/ws');
  broadcast = attachedBroadcast;

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  t.after(async () => {
    for (const c of clients) {
      try {
        c.terminate();
      } catch {
        // ignore
      }
    }
    await new Promise<void>((resolve) => wss.close(() => resolve()));
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  const connectClient = async () => {
    const c = new TestClient(wsUrl);
    clients.push(c);
    await c.open();
    return c;
  };

  await t.test('health endpoint reports version, CORS and websocket count', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const body = (await res.json()) as any;
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'syncbeat-server');
    assert.equal(body.version, '1.1.0');
    assert.equal(typeof body.wsClients, 'number');
    assert.equal(typeof body.rooms, 'number');
  });

  await t.test('rejects malformed room codes and commands before join', async () => {
    const c = await connectClient();
    c.send({ type: 'PING', clientTime: 1 });
    const pong = await c.waitFor((m) => m.type === 'PONG');
    assert.equal(pong.clientTime, 1);
    c.send({ type: 'JOIN_ROOM', roomCode: 'A!', clientId: 'bad', username: 'Bad', color: '#06b6d4', deviceType: 'desktop' });
    const err = await c.waitFor((m) => m.type === 'ERROR');
    assert.equal(err.code, 'INVALID_ROOM');
    // PING works without joining; other commands require a room
    c.send({ type: 'PLAY' });
    const notJoined = await c.waitFor((m) => m.type === 'ERROR' && m.code === 'NOT_JOINED');
    assert.equal(notJoined.code, 'NOT_JOINED');
    await c.close();
    await waitForHealth(baseUrl, (b) => b.wsClients === 0);
  });

  const roomCode = 'QATEST1';
  let c1: TestClient;
  let c2: TestClient;
  let demoTrackId = '';

  await t.test('join, clock ping, demo track, play and host-only controls', async () => {
    c1 = await connectClient();
    const health = await waitForHealth(baseUrl, (b) => b.wsClients === 1);
    assert.equal(health.wsClients, 1);

    c1.send({
      type: 'JOIN_ROOM',
      roomCode,
      clientId: 'qa-client-1',
      username: 'QA One',
      color: '#06b6d4',
      deviceType: 'desktop',
    });
    const state = await c1.waitFor((m) => m.type === 'ROOM_STATE');
    assert.equal(state.youId, 'qa-client-1');
    assert.equal(state.room.code, roomCode);
    assert.equal(state.room.hostId, 'qa-client-1');
    assert.equal(state.room.devices.length, 1);

    c1.send({ type: 'PING', clientTime: 123456 });
    const pong = await c1.waitFor((m) => m.type === 'PONG');
    assert.equal(pong.clientTime, 123456);
    assert.ok(pong.serverReceiveTime <= pong.serverTransmitTime);

    c1.send({ type: 'ADD_DEMO_TRACK', preset: 'pulse' });
    const tracksMsg = await c1.waitFor((m) => m.type === 'TRACKS_UPDATED');
    assert.equal(tracksMsg.tracks.length, 1);
    assert.match(tracksMsg.tracks[0].title, /Neon Pulse/);
    demoTrackId = tracksMsg.tracks[0].id;
    const addedPlayback = await c1.waitFor(
      (m) => m.type === 'PLAYBACK_UPDATED' && m.playback.trackId === demoTrackId
    );
    assert.equal(addedPlayback.playback.status, 'paused');

    c1.send({ type: 'SELECT_TRACK', trackId: demoTrackId, autoPlay: true });
    const playing = await c1.waitFor(
      (m) =>
        m.type === 'PLAYBACK_UPDATED' &&
        m.playback.trackId === demoTrackId &&
        m.playback.status === 'playing'
    );
    assert.ok(playing.playback.anchorServerTimeMs > 0);
    const playingSequence = playing.playback.sequence;

    // Second device joins
    c2 = await connectClient();
    c2.send({
      type: 'JOIN_ROOM',
      roomCode,
      clientId: 'qa-client-2',
      username: 'QA Two',
      color: '#6366f1',
      deviceType: 'mobile',
    });
    const c2State = await c2.waitFor((m) => m.type === 'ROOM_STATE');
    assert.equal(c2State.youId, 'qa-client-2');
    assert.equal(c2State.room.devices.length, 2);
    assert.equal(c2State.room.hostId, 'qa-client-1');
    assert.equal(c2State.room.playback.trackId, demoTrackId);
    assert.equal(c2State.room.playback.status, 'playing');

    await c1.waitFor((m) => m.type === 'DEVICES_UPDATED' && m.devices.length === 2);

    // Non-host cannot change host-only setting or play while host-only is enabled
    c2.send({ type: 'SET_HOST_ONLY', enabled: true });
    const denied = await c2.waitFor((m) => m.type === 'TOAST' && /Only the host/i.test(m.message));
    assert.match(denied.message, /Only the host/i);

    c1.send({ type: 'SET_HOST_ONLY', enabled: true });
    const settings = await c2.waitFor((m) => m.type === 'SETTINGS_UPDATED');
    assert.equal(settings.hostOnlyControl, true);

    c2.send({ type: 'PLAY' });
    const hostOnlyToast = await c2.waitFor((m) => m.type === 'TOAST' && /Host-only playback/i.test(m.message));
    assert.match(hostOnlyToast.message, /Host-only playback/i);

    // Host can pause
    c1.send({ type: 'PAUSE', positionSec: 12.5 });
    const paused = await c1.waitFor(
      (m) => m.type === 'PLAYBACK_UPDATED' && m.playback.sequence > playingSequence
    );
    assert.equal(paused.playback.status, 'paused');
    assert.equal(paused.playback.trackPositionSec, 12.5);
  });

  await t.test('host leaves, room state survives, client reconnects cleanly', async () => {
    await c1.close();
    // Wait until the server has processed c1 leaving and handed host to c2
    const afterLeave = await c2.waitFor(
      (m) => m.type === 'DEVICES_UPDATED' && m.devices.length === 1 && m.hostId === 'qa-client-2'
    );
    assert.equal(afterLeave.devices[0].id, 'qa-client-2');
    await waitForHealth(baseUrl, (b) => b.wsClients === 1);

    // Reconnecting client rejoins on the same clientId
    const c1Again = await connectClient();
    clients.push(c1Again);
    c1Again.send({
      type: 'JOIN_ROOM',
      roomCode,
      clientId: 'qa-client-1',
      username: 'QA One',
      color: '#06b6d4',
      deviceType: 'desktop',
    });
    const state = await c1Again.waitFor((m) => m.type === 'ROOM_STATE');
    assert.equal(state.youId, 'qa-client-1');
    assert.equal(state.room.devices.length, 2);
    assert.equal(state.room.hostId, 'qa-client-2');
    assert.equal(state.room.playback.trackId, demoTrackId);
    assert.equal(state.room.playback.status, 'paused');
    assert.equal(state.room.playback.trackPositionSec, 12.5);

    await c2.close();
    const updated = await c1Again.waitFor(
      (m) => m.type === 'DEVICES_UPDATED' && m.devices.length === 1 && m.hostId === 'qa-client-1'
    );
    assert.equal(updated.devices[0].id, 'qa-client-1');

    await c1Again.close();
    await waitForHealth(baseUrl, (b) => b.wsClients === 0);
  });
});
