import { describe, expect, it } from 'vitest';
import {
  NotEnoughPlayersError,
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

  it('starts the game once 2 or more players have joined', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');
    manager.joinRoom(created.code, '참가자1');

    const started = manager.startGame(created.code);

    expect(started.started).toBe(true);
  });

  it('refuses to start the game with fewer than 2 players', () => {
    const manager = new RoomManager();
    const created = manager.createRoom('호스트');

    expect(() => manager.startGame(created.code)).toThrow(NotEnoughPlayersError);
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

  it('listRooms on one manager instance never sees rooms from another instance', () => {
    const managerA = new RoomManager();
    const managerB = new RoomManager();
    managerA.createRoom('공개방 호스트');

    expect(managerA.listRooms()).toHaveLength(1);
    expect(managerB.listRooms()).toHaveLength(0);
  });
});
