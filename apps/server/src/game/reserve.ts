import type { DevelopmentCard } from './cards';
import { GOLD } from './colors';
import {
  CardNotFoundError,
  DeckEmptyError,
  GameFinishedError,
  NotPlayerTurnError,
  PendingDiscardError,
  ReservationLimitError,
} from './errors';
import {
  MAX_TOKENS_IN_HAND,
  advanceTurn,
  getCurrentPlayer,
  getPlayer,
  tokenTotal,
  type GameState,
  type PlayerGameState,
} from './state';

const MAX_RESERVED_CARDS = 3;

function requireCanReserve(state: GameState, playerId: string): PlayerGameState {
  if (state.status !== 'in_progress') {
    throw new GameFinishedError();
  }
  if (state.pendingDiscard) {
    throw new PendingDiscardError();
  }
  if (getCurrentPlayer(state).id !== playerId) {
    throw new NotPlayerTurnError(playerId);
  }

  const player = getPlayer(state, playerId);
  if (player.reserved.length >= MAX_RESERVED_CARDS) {
    throw new ReservationLimitError();
  }
  return player;
}

function finishReservation(state: GameState, player: PlayerGameState, card: DevelopmentCard): void {
  player.reserved.push(card);

  if (state.tokens[GOLD] > 0) {
    state.tokens[GOLD] -= 1;
    player.tokens[GOLD] += 1;
  }

  const excess = tokenTotal(player.tokens) - MAX_TOKENS_IN_HAND;
  if (excess > 0) {
    state.pendingDiscard = { playerId: player.id, excess };
  } else {
    advanceTurn(state);
  }
}

export function reserveBoardCard(state: GameState, playerId: string, cardId: string): GameState {
  const player = requireCanReserve(state, playerId);

  for (const level of [1, 2, 3] as const) {
    const slotIndex = state.board[level].findIndex((card) => card?.id === cardId);
    if (slotIndex !== -1) {
      const card = state.board[level][slotIndex];
      if (!card) {
        break;
      }
      const deck = state.decks[level];
      state.board[level][slotIndex] = deck.shift() ?? null;
      finishReservation(state, player, card);
      return state;
    }
  }

  throw new CardNotFoundError(cardId);
}

export function reserveFromDeck(state: GameState, playerId: string, level: 1 | 2 | 3): GameState {
  const player = requireCanReserve(state, playerId);

  const deck = state.decks[level];
  const card = deck.shift();
  if (!card) {
    throw new DeckEmptyError(level);
  }

  finishReservation(state, player, card);
  return state;
}
