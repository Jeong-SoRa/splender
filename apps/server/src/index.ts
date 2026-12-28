import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import type { Ack, ClientToServerEvents, ServerToClientEvents } from '@splender/shared';
import { RoomError, RoomManager, type Room } from './rooms';

type SocketData = { code?: string; playerId?: string };
type IO = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type S = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const PORT = Number(process.env.PORT ?? 3001);
/**
 * 웹을 다른 주소(예: Cafe24 정적 호스팅)에서 띄울 때 허용할 주소. 쉼표로 여러 개.
 * 예) CLIENT_ORIGIN=https://mygame.cafe24.com,https://www.mygame.com
 * 비워 두면 모든 주소를 허용한다(개발용).
 */
export const ALLOWED_ORIGINS = parseOrigins(process.env.CLIENT_ORIGIN);
function parseOrigins(raw: string | undefined): string[] | null {
  const list = (raw ?? '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return list.length ? list : null;
}
const originOk = (origin: string | undefined) => !origin || !ALLOWED_ORIGINS || ALLOWED_ORIGINS.includes(origin);

const app = express();
app.set('trust proxy', true);
const http = createServer(app);
const io: IO = new Server(http, {
  cors: { origin: (origin, cb) => cb(null, originOk(origin)), credentials: false },
  // 웹소켓은 브라우저의 CORS 검사를 받지 않으므로 서버에서 직접 Origin 을 확인한다
  allowRequest: (req, cb) => cb(null, originOk(req.headers.origin)),
});
const rooms = new RoomManager();

// 헬스체크(Render) + 다른 주소의 웹에서 부를 수 있게 CORS 헤더
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && originOk(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  next();
});
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.rooms.size });
});

// 프로덕션: 빌드된 클라이언트(apps/client/dist)를 같은 서버에서 제공
const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, '../../client/dist');
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^(?!\/(api|socket\.io)).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

function broadcastLobby() {
  io.to('lobby').emit('lobby:rooms', rooms.summaries());
}

/** 방의 각 참가자에게 자기 시점의 상태를 보낸다 (비공개 정보는 서버에서 가림) */
async function broadcastRoom(code: string) {
  const room = rooms.rooms.get(code);
  if (!room) return;
  const sockets = await io.in(`room:${code}`).fetchSockets();
  for (const s of sockets) {
    if (s.data.playerId) s.emit('room:state', rooms.view(room, s.data.playerId));
  }
}

function handle<T extends object>(ack: Ack<T> | undefined, fn: () => T | void) {
  try {
    const result = fn();
    ack?.({ ok: true, ...(result ?? ({} as T)) } as { ok: true } & T);
  } catch (e) {
    const msg = e instanceof RoomError ? e.message : '서버 오류가 발생했습니다.';
    if (!(e instanceof RoomError)) console.error(e);
    ack?.({ ok: false, error: msg });
  }
}

function attach(socket: S, room: Room, playerId: string) {
  if (socket.data.code && socket.data.code !== room.code) detach(socket, true);
  socket.data.code = room.code;
  socket.data.playerId = playerId;
  socket.join(`room:${room.code}`);
}

function detach(socket: S, leave: boolean) {
  const { code, playerId } = socket.data;
  if (!code || !playerId) return;
  socket.leave(`room:${code}`);
  if (leave) rooms.leave(code, playerId);
  else rooms.disconnect(code, playerId);
  socket.data = {};
  void broadcastRoom(code);
  broadcastLobby();
}

io.on('connection', (socket: S) => {
  socket.on('lobby:subscribe', () => {
    socket.join('lobby');
    socket.emit('lobby:rooms', rooms.summaries());
  });
  socket.on('lobby:unsubscribe', () => {
    socket.leave('lobby');
  });

  socket.on('room:create', (p, ack) =>
    handle(ack, () => {
      const { room, player } = rooms.create(p?.name, p?.roomName, p?.kind);
      attach(socket, room, player.id);
      void broadcastRoom(room.code);
      broadcastLobby();
      return { code: room.code, playerId: player.id, token: player.token };
    }),
  );

  socket.on('room:join', (p, ack) =>
    handle(ack, () => {
      const { room, player } = rooms.join(p?.code, p?.name, p?.token);
      attach(socket, room, player.id);
      void broadcastRoom(room.code);
      broadcastLobby();
      return { code: room.code, playerId: player.id, token: player.token };
    }),
  );

  socket.on('room:leave', (ack) => handle(ack, () => detach(socket, true)));

  socket.on('room:ready', (p, ack) =>
    handle(ack, () => {
      const { code, playerId } = socket.data;
      if (!code || !playerId) throw new RoomError('방에 들어가 있지 않습니다.');
      rooms.setReady(code, playerId, !!p?.ready);
      void broadcastRoom(code);
    }),
  );

  socket.on('room:start', (ack) =>
    handle(ack, () => {
      const { code, playerId } = socket.data;
      if (!code || !playerId) throw new RoomError('방에 들어가 있지 않습니다.');
      rooms.start(code, playerId);
      void broadcastRoom(code);
      broadcastLobby();
    }),
  );

  socket.on('room:rematch', (ack) =>
    handle(ack, () => {
      const { code, playerId } = socket.data;
      if (!code || !playerId) throw new RoomError('방에 들어가 있지 않습니다.');
      rooms.rematch(code, playerId);
      void broadcastRoom(code);
      broadcastLobby();
    }),
  );

  socket.on('game:action', (action, ack) =>
    handle(ack, () => {
      const { code, playerId } = socket.data;
      if (!code || !playerId) throw new RoomError('방에 들어가 있지 않습니다.');
      if (!action || typeof action !== 'object') throw new RoomError('잘못된 요청입니다.');
      const before = rooms.get(code).status;
      rooms.act(code, playerId, action);
      void broadcastRoom(code);
      if (rooms.get(code).status !== before) broadcastLobby();
    }),
  );

  socket.on('mine:action', (action, ack) =>
    handle(ack, () => {
      const { code, playerId } = socket.data;
      if (!code || !playerId) throw new RoomError('방에 들어가 있지 않습니다.');
      if (!action || typeof action !== 'object') throw new RoomError('잘못된 요청입니다.');
      const before = rooms.get(code).status;
      const result = rooms.actMine(code, playerId, action);
      void broadcastRoom(code);
      if (rooms.get(code).status !== before) broadcastLobby();
      return result;
    }),
  );

  socket.on('disconnect', () => detach(socket, false));
});

setInterval(() => {
  const changed = rooms.sweep();
  for (const code of changed) void broadcastRoom(code);
  if (changed.length) broadcastLobby();
}, 5_000).unref();

http.listen(PORT, () => {
  console.log(`Splender server listening on port ${PORT}`);
  console.log(ALLOWED_ORIGINS ? `허용한 웹 주소: ${ALLOWED_ORIGINS.join(', ')}` : '허용한 웹 주소: 전체 (CLIENT_ORIGIN 이 비어 있음)');
});
