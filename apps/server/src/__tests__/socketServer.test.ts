import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GameManager } from '../game/manager';
import { createReconnectRegistry } from '../reconnect';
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
    attachRoomHandlers(io, new RoomManager(), new GameManager(), createReconnectRegistry(), {
      npcThinkDelayMs: 0,
    });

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

  it('returns the current room list on request', async () => {
    const host = connect();
    await new Promise((resolve) => host.emit('room:create', { hostName: '호스트' }, resolve));

    const rooms = await new Promise<Array<{ code: string }>>((resolve) =>
      host.emit('room:list', {}, resolve),
    );

    expect(rooms).toHaveLength(1);
  });

  it('broadcasts the updated room list to everyone when a room is created', async () => {
    const host = connect();
    const listUpdate = new Promise<Array<{ code: string }>>((resolve) =>
      host.once('room:listUpdate', resolve),
    );

    await new Promise((resolve) => host.emit('room:create', { hostName: '호스트' }, resolve));

    const rooms = await listUpdate;
    expect(rooms).toHaveLength(1);
  });

  it('broadcasts the updated room list to everyone when a second player joins', async () => {
    const host = connect();
    const guest = connect();
    const created = await new Promise<{ code: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );

    const listUpdate = new Promise<Array<{ code: string; players: unknown[] }>>((resolve) =>
      host.once('room:listUpdate', resolve),
    );
    guest.emit('room:join', { code: created.code, playerName: '참가자' }, () => undefined);

    const rooms = await listUpdate;
    expect(rooms[0]?.players).toHaveLength(2);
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
    await new Promise((resolve) => guest.emit('room:setReady', { ready: true }, resolve));

    const started = await new Promise<{ started: boolean }>((resolve) =>
      host.emit('room:start', { code: created.code }, resolve),
    );

    expect(started.started).toBe(true);
  });

  it('reports PLAYERS_NOT_READY when a non-host player has not readied up', async () => {
    const host = connect();
    const created = await new Promise<{ code: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );
    const guest = connect();
    await new Promise((resolve) =>
      guest.emit('room:join', { code: created.code, playerName: '참가자' }, resolve),
    );

    const result = await new Promise<{ error: string }>((resolve) =>
      host.emit('room:start', { code: created.code }, resolve),
    );

    expect(result.error).toBe('PLAYERS_NOT_READY');
  });

  it('lets a non-host player toggle their own ready state, broadcast to the room', async () => {
    const host = connect();
    const created = await new Promise<{ code: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );
    const guest = connect();
    await new Promise((resolve) =>
      guest.emit('room:join', { code: created.code, playerName: '참가자' }, resolve),
    );

    // Register the listener before triggering setReady, but filter for the
    // specific update it causes — an earlier (e.g. join) broadcast may still
    // be in flight and would otherwise be mistaken for the one we want.
    const hostSawReadyUpdate = new Promise<{ players: Array<{ ready: boolean }> }>((resolve) => {
      function handleUpdate(update: { players: Array<{ ready: boolean }> }): void {
        if (update.players[1]?.ready) {
          host.off('room:update', handleUpdate);
          resolve(update);
        }
      }
      host.on('room:update', handleUpdate);
    });
    const ack = await new Promise<{ players: Array<{ ready: boolean }> }>((resolve) =>
      guest.emit('room:setReady', { ready: true }, resolve),
    );

    expect(ack.players[1].ready).toBe(true);
    const update = await hostSawReadyUpdate;
    expect(update.players[1].ready).toBe(true);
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

  it('broadcasts room:update to every socket already in the room when someone else joins', async () => {
    const host = connect();
    const created = await new Promise<{ code: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );

    const hostSawUpdate = new Promise<{ players: Array<{ name: string }> }>((resolve) =>
      host.on('room:update', resolve),
    );
    const guest = connect();
    await new Promise((resolve) =>
      guest.emit('room:join', { code: created.code, playerName: '참가자' }, resolve),
    );

    const update = await hostSawUpdate;
    expect(update.players.map((p) => p.name)).toEqual(['호스트', '참가자']);
  });

  it('broadcasts the initial game:state to everyone once the game starts', async () => {
    const host = connect();
    const guest = connect();
    const created = await new Promise<{ code: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );
    await new Promise((resolve) =>
      guest.emit('room:join', { code: created.code, playerName: '참가자' }, resolve),
    );
    await new Promise((resolve) => guest.emit('room:setReady', { ready: true }, resolve));

    const guestSawState = new Promise<{ players: unknown[] }>((resolve) =>
      guest.on('game:state', resolve),
    );
    host.emit('room:start', { code: created.code }, () => undefined);

    const state = await guestSawState;
    expect(state.players).toHaveLength(2);
  });

  it('lets the player whose turn it is take tokens and broadcasts the result to the room', async () => {
    const host = connect();
    const guest = connect();
    const created = await new Promise<{ code: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );
    await new Promise((resolve) =>
      guest.emit('room:join', { code: created.code, playerName: '참가자' }, resolve),
    );
    await new Promise((resolve) => guest.emit('room:setReady', { ready: true }, resolve));
    await new Promise((resolve) => host.emit('room:start', { code: created.code }, resolve));
    // drain the initial game:state broadcast triggered by room:start before listening
    // for the one produced by the action below
    await new Promise((resolve) => guest.once('game:state', resolve));

    const guestSawState = new Promise<{ tokens: Record<string, number>; players: Array<{ tokens: Record<string, number> }> }>(
      (resolve) => guest.once('game:state', resolve),
    );
    const ack = await new Promise<{ ok?: boolean; error?: string }>((resolve) =>
      host.emit('game:takeTokens', { colors: ['diamond', 'sapphire', 'emerald'] }, resolve),
    );

    expect(ack.error).toBeUndefined();
    const state = await guestSawState;
    expect(state.players[0].tokens.diamond).toBe(1);
  });

  it('rejects taking tokens when it is not that socket-bound player\'s turn', async () => {
    const host = connect();
    const guest = connect();
    const created = await new Promise<{ code: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );
    await new Promise((resolve) =>
      guest.emit('room:join', { code: created.code, playerName: '참가자' }, resolve),
    );
    await new Promise((resolve) => guest.emit('room:setReady', { ready: true }, resolve));
    await new Promise((resolve) => host.emit('room:start', { code: created.code }, resolve));

    const result = await new Promise<{ error: string }>((resolve) =>
      guest.emit('game:takeTokens', { colors: ['diamond', 'sapphire', 'emerald'] }, resolve),
    );

    expect(result.error).toBe('NOT_PLAYER_TURN');
  });

  it('rejects game actions from a socket that has not joined any room', async () => {
    const stranger = connect();

    const result = await new Promise<{ error: string }>((resolve) =>
      stranger.emit('game:takeTokens', { colors: ['diamond', 'sapphire', 'emerald'] }, resolve),
    );

    expect(result.error).toBe('NOT_IN_ROOM');
  });

  it('issues a reconnectToken on create/join that is not leaked to other sockets in the room', async () => {
    const host = connect();
    const created = await new Promise<{ code: string; playerId: string; reconnectToken: string }>(
      (resolve) => host.emit('room:create', { hostName: '호스트' }, resolve),
    );
    expect(typeof created.reconnectToken).toBe('string');
    expect(typeof created.playerId).toBe('string');

    const hostSawUpdate = new Promise<Record<string, unknown>>((resolve) =>
      host.on('room:update', resolve),
    );
    const guest = connect();
    const joined = await new Promise<{ reconnectToken: string }>((resolve) =>
      guest.emit('room:join', { code: created.code, playerName: '참가자' }, resolve),
    );
    expect(typeof joined.reconnectToken).toBe('string');
    expect(joined.reconnectToken).not.toBe(created.reconnectToken);

    const update = await hostSawUpdate;
    expect(update.reconnectToken).toBeUndefined();
    expect(update.playerId).toBeUndefined();
  });

  it('restores a disconnected player\'s identity via room:rejoin so they can act on their own turn', async () => {
    const host = connect();
    const guest = connect();
    const created = await new Promise<{ code: string; reconnectToken: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );
    await new Promise((resolve) =>
      guest.emit('room:join', { code: created.code, playerName: '참가자' }, resolve),
    );
    await new Promise((resolve) => guest.emit('room:setReady', { ready: true }, resolve));
    await new Promise((resolve) => host.emit('room:start', { code: created.code }, resolve));

    host.disconnect();
    const reconnectedHost = connect();
    const rejoinAck = await new Promise<{ code?: string; error?: string }>((resolve) =>
      reconnectedHost.emit(
        'room:rejoin',
        { reconnectToken: created.reconnectToken },
        resolve,
      ),
    );
    expect(rejoinAck.error).toBeUndefined();
    expect(rejoinAck.code).toBe(created.code);

    const actionAck = await new Promise<{ ok?: boolean; error?: string }>((resolve) =>
      reconnectedHost.emit(
        'game:takeTokens',
        { colors: ['diamond', 'sapphire', 'emerald'] },
        resolve,
      ),
    );
    expect(actionAck.error).toBeUndefined();
    expect(actionAck.ok).toBe(true);
  });

  it('pushes the current game:state privately to the reconnecting socket, preserving prior progress', async () => {
    const host = connect();
    const guest = connect();
    const created = await new Promise<{ code: string; reconnectToken: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );
    await new Promise((resolve) =>
      guest.emit('room:join', { code: created.code, playerName: '참가자' }, resolve),
    );
    await new Promise((resolve) => guest.emit('room:setReady', { ready: true }, resolve));
    await new Promise((resolve) => host.emit('room:start', { code: created.code }, resolve));
    await new Promise((resolve) =>
      host.emit('game:takeTokens', { colors: ['diamond', 'sapphire', 'emerald'] }, resolve),
    );

    host.disconnect();
    const reconnectedHost = connect();
    const pushedState = new Promise<{ players: Array<{ tokens: Record<string, number> }> }>(
      (resolve) => reconnectedHost.on('game:state', resolve),
    );
    await new Promise((resolve) =>
      reconnectedHost.emit('room:rejoin', { reconnectToken: created.reconnectToken }, resolve),
    );

    const state = await pushedState;
    expect(state.players[0].tokens.diamond).toBe(1);
  });

  it('rejects room:rejoin with an unknown token', async () => {
    const stranger = connect();

    const result = await new Promise<{ error: string }>((resolve) =>
      stranger.emit('room:rejoin', { reconnectToken: 'not-a-real-token' }, resolve),
    );

    expect(result.error).toBe('INVALID_RECONNECT_TOKEN');
  });

  it('room:createSinglePlayer immediately starts a game with the host and the requested NPCs', async () => {
    const host = connect();

    const room = await new Promise<{
      started: boolean;
      players: Array<{ name: string; isNpc: boolean; difficulty?: string; ready: boolean }>;
    }>((resolve) =>
      host.emit(
        'room:createSinglePlayer',
        { hostName: '호스트', npcCount: 2, difficulty: 'hard' },
        resolve,
      ),
    );

    expect(room.started).toBe(true);
    expect(room.players).toHaveLength(3);
    expect(room.players[0]).toMatchObject({ name: '호스트', isNpc: false });
    expect(room.players[1]).toMatchObject({ isNpc: true, difficulty: 'hard', ready: true });
    expect(room.players[2]).toMatchObject({ isNpc: true, difficulty: 'hard', ready: true });
  });

  it('broadcasts the initial game:state as soon as a singleplayer room is created', async () => {
    const host = connect();

    const statePromise = new Promise<{ players: unknown[] }>((resolve) =>
      host.on('game:state', resolve),
    );
    host.emit(
      'room:createSinglePlayer',
      { hostName: '호스트', npcCount: 1, difficulty: 'easy' },
      () => undefined,
    );

    const state = await statePromise;
    expect(state.players).toHaveLength(2);
  });

  it("automatically plays the NPC's turn once the human player acts", async () => {
    const host = connect();
    // Register before triggering anything: broadcasts for the socket's own room
    // can arrive before its own ack callback fires, so a listener added after
    // awaiting an ack can miss events racing ahead of it.
    type GameStateShape = { currentPlayerIndex: number; players: Array<{ tokens: Record<string, number> }> };
    const gameStates: GameStateShape[] = [];
    const thirdState = new Promise<GameStateShape>((resolve) => {
      host.on('game:state', (state: GameStateShape) => {
        gameStates.push(state);
        if (gameStates.length === 3) {
          resolve(state);
        }
      });
    });

    await new Promise((resolve) =>
      host.emit(
        'room:createSinglePlayer',
        { hostName: '호스트', npcCount: 1, difficulty: 'medium' },
        resolve,
      ),
    );
    await new Promise((resolve) =>
      host.emit('game:takeTokens', { colors: ['diamond', 'sapphire', 'emerald'] }, resolve),
    );

    // game:state #1 = initial state from room creation, #2 = after the human's
    // move, #3 = after the NPC automatically takes its own turn.
    const state = await thirdState;
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.players[1].tokens).not.toEqual({
      diamond: 0,
      sapphire: 0,
      emerald: 0,
      ruby: 0,
      onyx: 0,
      gold: 0,
    });
  });
});
