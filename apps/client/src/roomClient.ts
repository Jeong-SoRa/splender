import { io, type Socket } from 'socket.io-client';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface Player {
  readonly id: string;
  readonly name: string;
  readonly ready: boolean;
  readonly isNpc?: boolean;
  readonly difficulty?: Difficulty;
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

export interface RejoinResult {
  readonly room: Room;
  readonly playerId: string;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting';

export interface RoomClient {
  createRoom(hostName: string): Promise<Room>;
  joinRoom(code: string, playerName: string): Promise<Room>;
  rejoinRoom(code: string): Promise<RejoinResult | null>;
  leaveRoom(code: string): void;
  createSinglePlayerRoom(hostName: string, npcCount: number, difficulty: Difficulty): Promise<Room>;
  startGame(code: string): Promise<Room>;
  setReady(ready: boolean): Promise<Room>;
  onRoomUpdate(listener: (room: Room) => void): () => void;
  onGameState(listener: (state: GameState) => void): () => void;
  onConnectionStatus(listener: (status: ConnectionStatus) => void): () => void;
  listRooms(): Promise<Room[]>;
  onRoomListUpdate(listener: (rooms: Room[]) => void): () => void;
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

interface JoinedRoomAck extends Room {
  readonly playerId: string;
  readonly reconnectToken: string;
}

interface StoredReconnect {
  readonly playerId: string;
  readonly reconnectToken: string;
}

function reconnectStorageKey(code: string): string {
  return `splender:reconnect:${code}`;
}

function readStoredReconnect(code: string): StoredReconnect | null {
  const raw = window.localStorage.getItem(reconnectStorageKey(code));
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as StoredReconnect;
  } catch {
    return null;
  }
}

function writeStoredReconnect(code: string, stored: StoredReconnect): void {
  window.localStorage.setItem(reconnectStorageKey(code), JSON.stringify(stored));
}

function clearStoredReconnect(code: string): void {
  window.localStorage.removeItem(reconnectStorageKey(code));
}

export interface SocketRoomClientOptions {
  readonly namespace?: string;
  readonly token?: string;
}

export function createSocketRoomClient(url: string, options: SocketRoomClientOptions = {}): RoomClient {
  const target = options.namespace ? `${url}${options.namespace}` : url;
  const socket: Socket = io(target, options.token ? { auth: { token: options.token } } : undefined);

  let activeRoomCode: string | null = null;
  let lastGameState: GameState | null = null;
  let connectionStatus: ConnectionStatus = socket.connected ? 'connected' : 'connecting';
  const connectionStatusListeners = new Set<(status: ConnectionStatus) => void>();
  let lastRoomList: Room[] = [];

  function fetchRoomList(): Promise<Room[]> {
    return new Promise((resolve) => {
      socket.emit('room:list', {}, (rooms: Room[]) => {
        lastRoomList = rooms;
        resolve(rooms);
      });
    });
  }

  function setConnectionStatus(next: ConnectionStatus): void {
    connectionStatus = next;
    connectionStatusListeners.forEach((listener) => listener(next));
  }

  socket.on('game:state', (state: GameState) => {
    lastGameState = state;
  });

  socket.on('connect', () => {
    setConnectionStatus('connected');
    if (!activeRoomCode) {
      return;
    }
    const stored = readStoredReconnect(activeRoomCode);
    if (!stored) {
      return;
    }
    socket.emit('room:rejoin', { reconnectToken: stored.reconnectToken }, () => undefined);
  });

  socket.on('disconnect', () => {
    setConnectionStatus('reconnecting');
  });

  socket.on('room:listUpdate', (rooms: Room[]) => {
    lastRoomList = rooms;
  });

  function handleJoinedAck(ack: JoinedRoomAck | RoomErrorResponse): Room {
    if (isErrorResponse(ack)) {
      throw new Error(ack.error);
    }
    const { playerId, reconnectToken, ...room } = ack;
    activeRoomCode = room.code;
    writeStoredReconnect(room.code, { playerId, reconnectToken });
    return room;
  }

  return {
    createRoom(hostName: string): Promise<Room> {
      return new Promise((resolve) => {
        socket.emit('room:create', { hostName }, (ack: JoinedRoomAck) => {
          resolve(handleJoinedAck(ack));
        });
      });
    },
    joinRoom(code: string, playerName: string): Promise<Room> {
      return new Promise((resolve, reject) => {
        socket.emit('room:join', { code, playerName }, (ack: JoinedRoomAck | RoomErrorResponse) => {
          try {
            resolve(handleJoinedAck(ack));
          } catch (error) {
            reject(error);
          }
        });
      });
    },
    rejoinRoom(code: string): Promise<RejoinResult | null> {
      const stored = readStoredReconnect(code);
      if (!stored) {
        return Promise.resolve(null);
      }
      return new Promise((resolve) => {
        socket.emit(
          'room:rejoin',
          { reconnectToken: stored.reconnectToken },
          (ack: JoinedRoomAck | RoomErrorResponse) => {
            if (isErrorResponse(ack)) {
              clearStoredReconnect(code);
              resolve(null);
              return;
            }
            const { playerId, reconnectToken, ...room } = ack;
            activeRoomCode = room.code;
            writeStoredReconnect(room.code, { playerId, reconnectToken });
            resolve({ room, playerId });
          },
        );
      });
    },
    leaveRoom(code: string): void {
      clearStoredReconnect(code);
      if (activeRoomCode === code) {
        activeRoomCode = null;
      }
    },
    createSinglePlayerRoom(hostName: string, npcCount: number, difficulty: Difficulty): Promise<Room> {
      return new Promise((resolve) => {
        socket.emit(
          'room:createSinglePlayer',
          { hostName, npcCount, difficulty },
          (ack: JoinedRoomAck) => {
            resolve(handleJoinedAck(ack));
          },
        );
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
    setReady(ready: boolean): Promise<Room> {
      return new Promise((resolve, reject) => {
        socket.emit('room:setReady', { ready }, (result: Room | RoomErrorResponse) => {
          if (isErrorResponse(result)) {
            reject(new Error(result.error));
            return;
          }
          resolve(result);
        });
      });
    },
    onRoomUpdate(listener: (room: Room) => void): () => void {
      socket.on('room:update', listener);
      return () => {
        socket.off('room:update', listener);
      };
    },
    onGameState(listener: (state: GameState) => void): () => void {
      socket.on('game:state', listener);
      if (lastGameState) {
        listener(lastGameState);
      }
      return () => {
        socket.off('game:state', listener);
      };
    },
    onConnectionStatus(listener: (status: ConnectionStatus) => void): () => void {
      listener(connectionStatus);
      connectionStatusListeners.add(listener);
      return () => {
        connectionStatusListeners.delete(listener);
      };
    },
    listRooms(): Promise<Room[]> {
      return fetchRoomList();
    },
    onRoomListUpdate(listener: (rooms: Room[]) => void): () => void {
      socket.on('room:listUpdate', listener);
      listener(lastRoomList);
      void fetchRoomList().then(listener);
      return () => {
        socket.off('room:listUpdate', listener);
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
