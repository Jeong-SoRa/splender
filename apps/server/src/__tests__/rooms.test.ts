import { describe, expect, it } from 'vitest';
import {
  NotEnoughPlayersError,
  PlayersNotReadyError,
  RoomFullError,
  RoomManager,
  RoomNotFoundError,
} from '../rooms';

describe('RoomManager', () => {
  it('creates a room with a shareable code and the host as its only player', () => {
    const manager = new RoomManager();

    const room = manager.createRoom('호스트');

    expect(room.code).toMatch(/^[A-Z0-9]{4,6}$/);
    expect(room.players).toHaveLength(1);
    expect(room.players[0]?.name).toBe('호스트');
    expect(room.hostId).toBe(room.players[0]?.id);
  });

  it('lets another participant join the same room using only the code', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');

    const joined = manager.joinRoom(created.code, '참가자');

    expect(joined.code).toBe(created.code);
    expect(joined.players).toHaveLength(2);
    expect(joined.players.map((p) => p.name)).toEqual(['호스트', '참가자']);
  });

  it('throws when joining a code that does not exist', () => {
    const manager = new RoomManager();

    expect(() => manager.joinRoom('ZZZZ', '참가자')).toThrow(RoomNotFoundError);
  });

  it('rejects a 5th player once the room already holds 4 players', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');
    manager.joinRoom(created.code, '참가자1');
    manager.joinRoom(created.code, '참가자2');
    manager.joinRoom(created.code, '참가자3');

    expect(() => manager.joinRoom(created.code, '참가자4')).toThrow(RoomFullError);
  });

  it('starts the game once 2 or more players have joined and everyone is ready', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');
    const joined = manager.joinRoom(created.code, '참가자1');
    manager.setReady(created.code, joined.players[1].id, true);

    const started = manager.startGame(created.code);

    expect(started.started).toBe(true);
  });

  it('refuses to start the game with fewer than 2 players', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');

    expect(() => manager.startGame(created.code)).toThrow(NotEnoughPlayersError);
  });

  it('new non-host players join as not ready', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');

    const joined = manager.joinRoom(created.code, '참가자1');

    expect(joined.players[1].ready).toBe(false);
  });

  it('setReady toggles a non-host player\'s ready state', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');
    const joined = manager.joinRoom(created.code, '참가자1');

    const ready = manager.setReady(created.code, joined.players[1].id, true);
    expect(ready.players[1].ready).toBe(true);

    const unready = manager.setReady(created.code, joined.players[1].id, false);
    expect(unready.players[1].ready).toBe(false);
  });

  it('refuses to start until every non-host player is ready', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');
    manager.joinRoom(created.code, '참가자1');
    const joined = manager.joinRoom(created.code, '참가자2');
    manager.setReady(created.code, joined.players[1].id, true);
    // players[2] (참가자2) never readies up

    expect(() => manager.startGame(created.code)).toThrow(PlayersNotReadyError);
  });

  it('does not require the host to be ready to start', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');
    const joined = manager.joinRoom(created.code, '참가자1');
    manager.setReady(created.code, joined.players[1].id, true);

    expect(() => manager.startGame(created.code)).not.toThrow();
  });

  it('getRoom returns the current snapshot of an existing room', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');
    manager.joinRoom(created.code, '참가자');

    const fetched = manager.getRoom(created.code);

    expect(fetched.players.map((p) => p.name)).toEqual(['호스트', '참가자']);
  });

  it('getRoom throws for an unknown code', () => {
    const manager = new RoomManager();

    expect(() => manager.getRoom('ZZZZ')).toThrow(RoomNotFoundError);
  });

  it('listRooms returns every room created on this manager', () => {
    const manager = new RoomManager();
    const first = manager.createRoom('호스트1');
    const second = manager.createRoom('호스트2');

    const rooms = manager.listRooms();

    expect(rooms.map((r) => r.code).sort()).toEqual([first.code, second.code].sort());
  });

  it('addNpc adds a ready NPC player with the chosen difficulty', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');

    const withNpc = manager.addNpc(created.code, 'NPC 1', 'hard');

    expect(withNpc.players).toHaveLength(2);
    expect(withNpc.players[1]).toMatchObject({ name: 'NPC 1', ready: true, isNpc: true, difficulty: 'hard' });
  });

  it('lets a singleplayer room start immediately since the NPC is already ready', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');
    manager.addNpc(created.code, 'NPC 1', 'easy');

    expect(() => manager.startGame(created.code)).not.toThrow();
  });

  it('rejects a 5th NPC once the room already holds 4 players', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');
    manager.addNpc(created.code, 'NPC 1', 'easy');
    manager.addNpc(created.code, 'NPC 2', 'easy');
    manager.addNpc(created.code, 'NPC 3', 'easy');

    expect(() => manager.addNpc(created.code, 'NPC 4', 'easy')).toThrow(RoomFullError);
  });

  it('addNpc throws when the room code does not exist', () => {
    const manager = new RoomManager();

    expect(() => manager.addNpc('ZZZZ', 'NPC 1', 'easy')).toThrow(RoomNotFoundError);
  });

  it('human players are never marked as NPCs', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');
    const joined = manager.joinRoom(created.code, '참가자');

    expect(joined.players[0].isNpc).toBe(false);
    expect(joined.players[1].isNpc).toBe(false);
  });

  it('listRooms on one manager instance never sees rooms from another instance', () => {
    const managerA = new RoomManager();
    const managerB = new RoomManager();
    managerA.createRoom('공개방 호스트');

    expect(managerA.listRooms()).toHaveLength(1);
    expect(managerB.listRooms()).toHaveLength(0);
  });
});
