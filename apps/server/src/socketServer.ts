import type { Namespace, Server } from 'socket.io';
import type { GemColor, TokenColor } from './game/colors';
import {
  CardNotFoundError,
  DeckEmptyError,
  GameFinishedError,
  GameNotFoundError,
  InsufficientBankTokensError,
  InsufficientFundsError,
  InvalidDiscardError,
  InvalidTokenSelectionError,
  NobleNotQualifiedError,
  NotPlayerTurnError,
  PendingDiscardError,
  ReservationLimitError,
} from './game/errors';
import type { GameManager } from './game/manager';
import { decideAction, decideDiscard } from './npc/ai';
import { DIFFICULTIES, type Difficulty } from './npc/difficulty';
import type { ReconnectRegistry } from './reconnect';
import {
  NotEnoughPlayersError,
  PlayerNotFoundError,
  PlayersNotReadyError,
  RoomFullError,
  RoomNotFoundError,
  type RoomManager,
} from './rooms';

const MAX_NPCS = 3;
const DEFAULT_NPC_THINK_DELAY_MS = 600;

interface CreateRoomPayload {
  hostName: string;
}

interface CreateSinglePlayerRoomPayload {
  hostName: string;
  npcCount: number;
  difficulty: Difficulty;
}

interface JoinRoomPayload {
  code: string;
  playerName: string;
}

interface StartGamePayload {
  code: string;
}

interface SetReadyPayload {
  ready: boolean;
}

interface RejoinRoomPayload {
  reconnectToken: string;
}

interface TakeTokensPayload {
  colors: GemColor[];
}

interface DiscardTokensPayload {
  discard: Partial<Record<TokenColor, number>>;
}

interface PurchaseCardPayload {
  cardId: string;
}

interface ReserveBoardCardPayload {
  cardId: string;
}

interface ReserveFromDeckPayload {
  level: 1 | 2 | 3;
}

interface ChooseNoblePayload {
  nobleId: string;
}

const ERROR_CODES = [
  [RoomNotFoundError, 'ROOM_NOT_FOUND'],
  [RoomFullError, 'ROOM_FULL'],
  [NotEnoughPlayersError, 'NOT_ENOUGH_PLAYERS'],
  [PlayersNotReadyError, 'PLAYERS_NOT_READY'],
  [PlayerNotFoundError, 'PLAYER_NOT_FOUND'],
  [GameNotFoundError, 'GAME_NOT_FOUND'],
  [GameFinishedError, 'GAME_FINISHED'],
  [NotPlayerTurnError, 'NOT_PLAYER_TURN'],
  [InvalidTokenSelectionError, 'INVALID_TOKEN_SELECTION'],
  [InsufficientBankTokensError, 'INSUFFICIENT_BANK_TOKENS'],
  [PendingDiscardError, 'PENDING_DISCARD'],
  [InvalidDiscardError, 'INVALID_DISCARD'],
  [CardNotFoundError, 'CARD_NOT_FOUND'],
  [InsufficientFundsError, 'INSUFFICIENT_FUNDS'],
  [ReservationLimitError, 'RESERVATION_LIMIT'],
  [DeckEmptyError, 'DECK_EMPTY'],
  [NobleNotQualifiedError, 'NOBLE_NOT_QUALIFIED'],
] as const;

function toErrorCode(error: unknown): string {
  for (const [ErrorClass, code] of ERROR_CODES) {
    if (error instanceof ErrorClass) {
      return code;
    }
  }
  throw error;
}

export interface RoomHandlerOptions {
  readonly npcThinkDelayMs?: number;
}

export function attachRoomHandlers(
  io: Server | Namespace,
  roomManager: RoomManager,
  gameManager: GameManager,
  reconnectRegistry: ReconnectRegistry,
  options: RoomHandlerOptions = {},
): void {
  const npcThinkDelayMs = options.npcThinkDelayMs ?? DEFAULT_NPC_THINK_DELAY_MS;

  function broadcastRoomList(): void {
    io.emit('room:listUpdate', roomManager.listRooms());
  }

  function applyNpcAction(code: string, playerId: string, difficulty: Difficulty): void {
    const state = gameManager.getState(code);
    if (state.pendingDiscard && state.pendingDiscard.playerId === playerId) {
      gameManager.discardTokens(code, playerId, decideDiscard(state, playerId));
      return;
    }

    const action = decideAction(state, playerId, difficulty);
    switch (action.type) {
      case 'purchase':
        gameManager.purchaseCard(code, playerId, action.cardId);
        break;
      case 'takeTokens':
        gameManager.takeTokens(code, playerId, action.colors);
        break;
      case 'reserveBoard':
        gameManager.reserveBoardCard(code, playerId, action.cardId);
        break;
      case 'reserveDeck':
        gameManager.reserveFromDeck(code, playerId, action.level);
        break;
    }
  }

  function maybeRunNpcTurn(code: string): void {
    if (!gameManager.hasGame(code)) {
      return;
    }
    const state = gameManager.getState(code);
    if (state.status !== 'in_progress') {
      return;
    }

    const activePlayerId = state.pendingDiscard
      ? state.pendingDiscard.playerId
      : state.players[state.currentPlayerIndex].id;
    const room = roomManager.getRoom(code);
    const npc = room.players.find((p) => p.id === activePlayerId);
    if (!npc?.isNpc || !npc.difficulty) {
      return;
    }

    setTimeout(() => {
      if (!gameManager.hasGame(code) || gameManager.getState(code).status !== 'in_progress') {
        return;
      }
      try {
        applyNpcAction(code, activePlayerId, npc.difficulty as Difficulty);
      } catch (error) {
        console.error(`[npc] turn failed for room ${code}, player ${activePlayerId}`, error);
        return;
      }
      io.to(code).emit('game:state', gameManager.getState(code));
      maybeRunNpcTurn(code);
    }, npcThinkDelayMs);
  }

  io.on('connection', (socket) => {
    socket.on('room:create', (payload: CreateRoomPayload, ack: (room: unknown) => void) => {
      const room = roomManager.createRoom(payload.hostName);
      const playerId = room.players[0].id;
      socket.data.playerId = playerId;
      socket.data.roomCode = room.code;
      void socket.join(room.code);
      const reconnectToken = reconnectRegistry.issueToken(room.code, playerId);
      ack({ ...room, playerId, reconnectToken });
      io.to(room.code).emit('room:update', room);
      broadcastRoomList();
    });

    socket.on(
      'room:createSinglePlayer',
      (payload: CreateSinglePlayerRoomPayload, ack: (room: unknown) => void) => {
        const npcCount = Math.min(MAX_NPCS, Math.max(1, Math.trunc(payload.npcCount)));
        const difficulty: Difficulty = DIFFICULTIES.includes(payload.difficulty)
          ? payload.difficulty
          : 'medium';

        const created = roomManager.createRoom(payload.hostName);
        const hostId = created.players[0].id;
        for (let i = 0; i < npcCount; i += 1) {
          roomManager.addNpc(created.code, `NPC ${i + 1}`, difficulty);
        }

        const room = roomManager.startGame(created.code);
        const gameState = gameManager.startGame(room.code, room.players);

        socket.data.playerId = hostId;
        socket.data.roomCode = room.code;
        void socket.join(room.code);
        const reconnectToken = reconnectRegistry.issueToken(room.code, hostId);
        ack({ ...room, playerId: hostId, reconnectToken });
        io.to(room.code).emit('room:update', room);
        io.to(room.code).emit('game:state', gameState);
        broadcastRoomList();
        maybeRunNpcTurn(room.code);
      },
    );

    socket.on('room:join', (payload: JoinRoomPayload, ack: (result: unknown) => void) => {
      try {
        const room = roomManager.joinRoom(payload.code, payload.playerName);
        const joinedPlayer = room.players[room.players.length - 1];
        socket.data.playerId = joinedPlayer.id;
        socket.data.roomCode = room.code;
        void socket.join(room.code);
        const reconnectToken = reconnectRegistry.issueToken(room.code, joinedPlayer.id);
        ack({ ...room, playerId: joinedPlayer.id, reconnectToken });
        io.to(room.code).emit('room:update', room);
        broadcastRoomList();
      } catch (error) {
        ack({ error: toErrorCode(error) });
      }
    });

    socket.on('room:rejoin', (payload: RejoinRoomPayload, ack: (result: unknown) => void) => {
      const resolved = reconnectRegistry.resolve(payload.reconnectToken);
      if (!resolved) {
        ack({ error: 'INVALID_RECONNECT_TOKEN' });
        return;
      }

      try {
        const room = roomManager.getRoom(resolved.code);
        socket.data.playerId = resolved.playerId;
        socket.data.roomCode = resolved.code;
        void socket.join(resolved.code);
        ack({ ...room, playerId: resolved.playerId, reconnectToken: payload.reconnectToken });
        if (gameManager.hasGame(resolved.code)) {
          socket.emit('game:state', gameManager.getState(resolved.code));
        }
      } catch (error) {
        ack({ error: toErrorCode(error) });
      }
    });

    socket.on('room:start', (payload: StartGamePayload, ack: (result: unknown) => void) => {
      try {
        const room = roomManager.startGame(payload.code);
        const gameState = gameManager.startGame(room.code, room.players);
        ack(room);
        io.to(room.code).emit('room:update', room);
        io.to(room.code).emit('game:state', gameState);
        broadcastRoomList();
        maybeRunNpcTurn(room.code);
      } catch (error) {
        ack({ error: toErrorCode(error) });
      }
    });

    socket.on('room:setReady', (payload: SetReadyPayload, ack: (result: unknown) => void) => {
      const identity = boundIdentity();
      if (!identity) {
        ack({ error: 'NOT_IN_ROOM' });
        return;
      }

      try {
        const room = roomManager.setReady(identity.roomCode, identity.playerId, payload.ready);
        ack(room);
        io.to(room.code).emit('room:update', room);
      } catch (error) {
        ack({ error: toErrorCode(error) });
      }
    });

    socket.on('room:list', (_payload: unknown, ack: (rooms: unknown) => void) => {
      ack(roomManager.listRooms());
    });

    function boundIdentity(): { playerId: string; roomCode: string } | null {
      const { playerId, roomCode } = socket.data as { playerId?: string; roomCode?: string };
      if (typeof playerId !== 'string' || typeof roomCode !== 'string') {
        return null;
      }
      return { playerId, roomCode };
    }

    function handleGameAction(
      ack: (result: unknown) => void,
      run: (identity: { playerId: string; roomCode: string }) => void,
    ): void {
      const identity = boundIdentity();
      if (!identity) {
        ack({ error: 'NOT_IN_ROOM' });
        return;
      }

      try {
        run(identity);
        ack({ ok: true });
        io.to(identity.roomCode).emit('game:state', gameManager.getState(identity.roomCode));
        maybeRunNpcTurn(identity.roomCode);
      } catch (error) {
        ack({ error: toErrorCode(error) });
      }
    }

    socket.on('game:takeTokens', (payload: TakeTokensPayload, ack: (result: unknown) => void) => {
      handleGameAction(ack, ({ playerId, roomCode }) => {
        gameManager.takeTokens(roomCode, playerId, payload.colors);
      });
    });

    socket.on(
      'game:discardTokens',
      (payload: DiscardTokensPayload, ack: (result: unknown) => void) => {
        handleGameAction(ack, ({ playerId, roomCode }) => {
          gameManager.discardTokens(roomCode, playerId, payload.discard);
        });
      },
    );

    socket.on(
      'game:purchaseCard',
      (payload: PurchaseCardPayload, ack: (result: unknown) => void) => {
        handleGameAction(ack, ({ playerId, roomCode }) => {
          gameManager.purchaseCard(roomCode, playerId, payload.cardId);
        });
      },
    );

    socket.on(
      'game:reserveBoardCard',
      (payload: ReserveBoardCardPayload, ack: (result: unknown) => void) => {
        handleGameAction(ack, ({ playerId, roomCode }) => {
          gameManager.reserveBoardCard(roomCode, playerId, payload.cardId);
        });
      },
    );

    socket.on(
      'game:reserveFromDeck',
      (payload: ReserveFromDeckPayload, ack: (result: unknown) => void) => {
        handleGameAction(ack, ({ playerId, roomCode }) => {
          gameManager.reserveFromDeck(roomCode, playerId, payload.level);
        });
      },
    );

    socket.on('game:chooseNoble', (payload: ChooseNoblePayload, ack: (result: unknown) => void) => {
      handleGameAction(ack, ({ playerId, roomCode }) => {
        gameManager.chooseNoble(roomCode, playerId, payload.nobleId);
      });
    });
  });
}
