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

export interface GameCard {
  readonly id: string;
  readonly level: 1 | 2 | 3;
  readonly bonus: string;
  readonly points: number;
  readonly cost: Record<string, number>;
}

export interface GameNoble {
  readonly id: string;
  readonly points: number;
  readonly requirement: Record<string, number>;
}

export interface GamePlayerState {
  readonly id: string;
  readonly name: string;
  readonly tokens: Record<string, number>;
  readonly reserved: readonly GameCard[];
  readonly purchased: readonly GameCard[];
  readonly nobles: readonly GameNoble[];
}

export interface GameState {
  readonly players: readonly GamePlayerState[];
  readonly tokens: Record<string, number>;
  readonly board: Record<1 | 2 | 3, ReadonlyArray<GameCard | null>>;
  readonly decks: Record<1 | 2 | 3, readonly GameCard[]>;
  readonly nobles: readonly GameNoble[];
  readonly currentPlayerIndex: number;
  readonly finalRoundTriggeredBy: string | null;
  readonly winnerId: string | null;
  readonly status: 'in_progress' | 'finished';
  readonly pendingDiscard: { readonly playerId: string; readonly excess: number } | null;
}

export interface RoomClient {
  createRoom(hostName: string): Promise<Room>;
  joinRoom(code: string, playerName: string): Promise<Room>;
  startGame(code: string): Promise<Room>;
  onGameState(listener: (state: GameState) => void): () => void;
  takeTokens(colors: string[]): Promise<void>;
  discardTokens(discard: Record<string, number>): Promise<void>;
  purchaseCard(cardId: string): Promise<void>;
  reserveBoardCard(cardId: string): Promise<void>;
  reserveFromDeck(level: 1 | 2 | 3): Promise<void>;
  chooseNoble(nobleId: string): Promise<void>;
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
    onGameState(listener: (state: GameState) => void): () => void {
      socket.on('game:state', listener);
      return () => {
        socket.off('game:state', listener);
      };
    },
    takeTokens(colors: string[]): Promise<void> {
      return emitGameAction(socket, 'game:takeTokens', { colors });
    },
    discardTokens(discard: Record<string, number>): Promise<void> {
      return emitGameAction(socket, 'game:discardTokens', { discard });
    },
    purchaseCard(cardId: string): Promise<void> {
      return emitGameAction(socket, 'game:purchaseCard', { cardId });
    },
    reserveBoardCard(cardId: string): Promise<void> {
      return emitGameAction(socket, 'game:reserveBoardCard', { cardId });
    },
    reserveFromDeck(level: 1 | 2 | 3): Promise<void> {
      return emitGameAction(socket, 'game:reserveFromDeck', { level });
    },
    chooseNoble(nobleId: string): Promise<void> {
      return emitGameAction(socket, 'game:chooseNoble', { nobleId });
    },
  };
}

interface GameActionAck {
  readonly ok?: boolean;
  readonly error?: string;
}

function emitGameAction(socket: Socket, event: string, payload: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.emit(event, payload, (result: GameActionAck) => {
      if (result.error) {
        reject(new Error(result.error));
        return;
      }
      resolve();
    });
  });
}
