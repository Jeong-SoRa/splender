import type { Namespace, Server } from 'socket.io';
import {
  NotEnoughPlayersError,
  RoomFullError,
  RoomNotFoundError,
  type RoomManager,
} from './rooms';

interface CreateRoomPayload {
  hostName: string;
}

interface JoinRoomPayload {
  code: string;
  playerName: string;
}

interface StartGamePayload {
  code: string;
}

const ERROR_CODES = [
  [RoomNotFoundError, 'ROOM_NOT_FOUND'],
  [RoomFullError, 'ROOM_FULL'],
  [NotEnoughPlayersError, 'NOT_ENOUGH_PLAYERS'],
] as const;

function toErrorCode(error: unknown): string {
  for (const [ErrorClass, code] of ERROR_CODES) {
    if (error instanceof ErrorClass) {
      return code;
    }
  }
  throw error;
}

export function attachRoomHandlers(io: Server | Namespace, roomManager: RoomManager): void {
  io.on('connection', (socket) => {
    socket.on('room:create', (payload: CreateRoomPayload, ack: (room: unknown) => void) => {
      const room = roomManager.createRoom(payload.hostName);
      ack(room);
    });

    socket.on('room:join', (payload: JoinRoomPayload, ack: (result: unknown) => void) => {
      try {
        const room = roomManager.joinRoom(payload.code, payload.playerName);
        ack(room);
      } catch (error) {
        ack({ error: toErrorCode(error) });
      }
    });

    socket.on('room:start', (payload: StartGamePayload, ack: (result: unknown) => void) => {
      try {
        const room = roomManager.startGame(payload.code);
        ack(room);
      } catch (error) {
        ack({ error: toErrorCode(error) });
      }
    });
  });
}
