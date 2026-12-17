import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RoomManager } from '../rooms';
import { attachRoomHandlers } from '../socketServer';

describe('room socket handlers', () => {
  let httpServer: ReturnType<typeof createServer>;
  let io: Server;
  let baseUrl: string;
  const clients: ClientSocket[] = [];

  beforeEach(async () => {
    httpServer = createServer();
    io = new Server(httpServer);
    attachRoomHandlers(io, new RoomManager());

    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const { port } = httpServer.address() as AddressInfo;
    baseUrl = `http://localhost:${port}`;
  });

  afterEach(async () => {
    for (const client of clients.splice(0)) {
      client.disconnect();
    }
    io.close();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  function connect(): ClientSocket {
    const client = ioClient(baseUrl, { transports: ['websocket'] });
    clients.push(client);
    return client;
  }

  it('issues a shareable room code when the host creates a room', async () => {
    const host = connect();

    const room = await new Promise<{ code: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );

    expect(room.code).toMatch(/^[A-Z0-9]{4,6}$/);
  });

  it('lets a second socket join the same room using the shared code', async () => {
    const host = connect();
    const guest = connect();

    const created = await new Promise<{ code: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );

    const joined = await new Promise<{ code: string; players: Array<{ name: string }> }>(
      (resolve) => guest.emit('room:join', { code: created.code, playerName: '참가자' }, resolve),
    );

    expect(joined.code).toBe(created.code);
    expect(joined.players.map((p) => p.name)).toEqual(['호스트', '참가자']);
  });

  it('reports an error when joining an unknown room code', async () => {
    const guest = connect();

    const result = await new Promise<{ error: string }>((resolve) =>
      guest.emit('room:join', { code: 'ZZZZ', playerName: '참가자' }, resolve),
    );

    expect(result.error).toBe('ROOM_NOT_FOUND');
  });

  it('reports ROOM_FULL once a 5th player tries to join', async () => {
    const host = connect();
    const created = await new Promise<{ code: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );
    for (const name of ['참가자1', '참가자2', '참가자3']) {
      await new Promise((resolve) =>
        connect().emit('room:join', { code: created.code, playerName: name }, resolve),
      );
    }

    const result = await new Promise<{ error: string }>((resolve) =>
      connect().emit('room:join', { code: created.code, playerName: '참가자4' }, resolve),
    );

    expect(result.error).toBe('ROOM_FULL');
  });

  it('starts the game once 2 or more players have joined', async () => {
    const host = connect();
    const created = await new Promise<{ code: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );
    const guest = connect();
    await new Promise((resolve) =>
      guest.emit('room:join', { code: created.code, playerName: '참가자' }, resolve),
    );

    const started = await new Promise<{ started: boolean }>((resolve) =>
      host.emit('room:start', { code: created.code }, resolve),
    );

    expect(started.started).toBe(true);
  });

  it('reports NOT_ENOUGH_PLAYERS when starting with only the host present', async () => {
    const host = connect();
    const created = await new Promise<{ code: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );

    const result = await new Promise<{ error: string }>((resolve) =>
      host.emit('room:start', { code: created.code }, resolve),
    );

    expect(result.error).toBe('NOT_ENOUGH_PLAYERS');
  });
});
