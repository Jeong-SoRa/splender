import { io, type Socket } from 'socket.io-client';

export interface Player {
  readonly id: string;
  readonly name: string;
}

export interface Room {
  readonly code: string;
  readonly hostId: string;
  readonly players: readonly Player[];
  readonly started: boolean;
}

export interface RoomClient {
  createRoom(hostName: string): Promise<Room>;
  joinRoom(code: string, playerName: string): Promise<Room>;
  startGame(code: string): Promise<Room>;
}

interface RoomErrorResponse {
  error: string;
}

function isErrorResponse(value: unknown): value is RoomErrorResponse {
  return typeof value === 'object' && value !== null && 'error' in value;
}

export interface SocketRoomClientOptions {
  readonly namespace?: string;
  readonly token?: string;
}

export function createSocketRoomClient(url: string, options: SocketRoomClientOptions = {}): RoomClient {
  const target = options.namespace ? `${url}${options.namespace}` : url;
  const socket: Socket = io(target, options.token ? { auth: { token: options.token } } : undefined);

  return {
    createRoom(hostName: string): Promise<Room> {
      return new Promise((resolve) => {
        socket.emit('room:create', { hostName }, (room: Room) => resolve(room));
      });
    },
    joinRoom(code: string, playerName: string): Promise<Room> {
      return new Promise((resolve, reject) => {
        socket.emit('room:join', { code, playerName }, (result: Room | RoomErrorResponse) => {
          if (isErrorResponse(result)) {
            reject(new Error(result.error));
            return;
          }
          resolve(result);
        });
      });
    },
    startGame(code: string): Promise<Room> {
      return new Promise((resolve, reject) => {
        socket.emit('room:start', { code }, (result: Room | RoomErrorResponse) => {
          if (isErrorResponse(result)) {
            reject(new Error(result.error));
            return;
          }
          resolve(result);
        });
      });
    },
  };
}
