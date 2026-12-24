import type { Difficulty } from './npc/difficulty';

export interface Player {
  readonly id: string;
  readonly name: string;
  readonly ready: boolean;
  readonly isNpc: boolean;
  readonly difficulty?: Difficulty;
}

export interface Room {
  readonly code: string;
  readonly hostId: string;
  readonly players: readonly Player[];
  readonly started: boolean;
}

export class RoomNotFoundError extends Error {
  constructor(code: string) {
    super(`Room not found: ${code}`);
    this.name = 'RoomNotFoundError';
  }
}

export class RoomFullError extends Error {
  constructor(code: string) {
    super(`Room is full: ${code}`);
    this.name = 'RoomFullError';
  }
}

export class NotEnoughPlayersError extends Error {
  constructor(code: string) {
    super(`Not enough players to start room: ${code}`);
    this.name = 'NotEnoughPlayersError';
  }
}

export class PlayersNotReadyError extends Error {
  constructor(code: string) {
    super(`Not every player is ready in room: ${code}`);
    this.name = 'PlayersNotReadyError';
  }
}

export class PlayerNotFoundError extends Error {
  constructor(code: string, playerId: string) {
    super(`Player ${playerId} not found in room: ${code}`);
    this.name = 'PlayerNotFoundError';
  }
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 4;
const MIN_PLAYERS_TO_START = 2;
const MAX_PLAYERS = 4;

function generateCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

function generatePlayerId(): string {
  return `player-${Math.random().toString(36).slice(2, 10)}`;
}

interface MutableRoom {
  code: string;
  hostId: string;
  players: Player[];
  started: boolean;
}

export class RoomManager {
  private readonly rooms = new Map<string, MutableRoom>();

  createRoom(hostName: string): Room {
    let code = generateCode();
    while (this.rooms.has(code)) {
      code = generateCode();
    }

    const host: Player = { id: generatePlayerId(), name: hostName, ready: false, isNpc: false };
    const room: MutableRoom = { code, hostId: host.id, players: [host], started: false };
    this.rooms.set(code, room);

    return this.toRoom(room);
  }

  joinRoom(code: string, playerName: string): Room {
    const room = this.getRoomOrThrow(code);

    if (room.players.length >= MAX_PLAYERS) {
      throw new RoomFullError(code);
    }

    room.players.push({ id: generatePlayerId(), name: playerName, ready: false, isNpc: false });

    return this.toRoom(room);
  }

  addNpc(code: string, name: string, difficulty: Difficulty): Room {
    const room = this.getRoomOrThrow(code);

    if (room.players.length >= MAX_PLAYERS) {
      throw new RoomFullError(code);
    }

    room.players.push({ id: generatePlayerId(), name, ready: true, isNpc: true, difficulty });

    return this.toRoom(room);
  }

  setReady(code: string, playerId: string, ready: boolean): Room {
    const room = this.getRoomOrThrow(code);
    const player = room.players.find((p) => p.id === playerId);
    if (!player) {
      throw new PlayerNotFoundError(code, playerId);
    }

    room.players = room.players.map((p) => (p.id === playerId ? { ...p, ready } : p));

    return this.toRoom(room);
  }

  startGame(code: string): Room {
    const room = this.getRoomOrThrow(code);

    if (room.players.length < MIN_PLAYERS_TO_START) {
      throw new NotEnoughPlayersError(code);
    }

    const nonHostPlayersNotReady = room.players.some(
      (p) => p.id !== room.hostId && !p.ready,
    );
    if (nonHostPlayersNotReady) {
      throw new PlayersNotReadyError(code);
    }

    room.started = true;

    return this.toRoom(room);
  }

  getRoom(code: string): Room {
    return this.toRoom(this.getRoomOrThrow(code));
  }

  listRooms(): Room[] {
    return [...this.rooms.values()].map((room) => this.toRoom(room));
  }

  private getRoomOrThrow(code: string): MutableRoom {
    const room = this.rooms.get(code);
    if (!room) {
      throw new RoomNotFoundError(code);
    }
    return room;
  }

  private toRoom(room: MutableRoom): Room {
    return {
      code: room.code,
      hostId: room.hostId,
      players: [...room.players],
      started: room.started,
    };
  }
}
