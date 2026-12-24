import type { DevelopmentCard } from './cards';
import { GEM_COLORS } from './colors';
import {
  CardNotFoundError,
  GameFinishedError,
  InsufficientFundsError,
  NotPlayerTurnError,
  PendingDiscardError,
} from './errors';
import {
  advanceTurn,
  cardBonusCount,
  getCurrentPlayer,
  getPlayer,
  type GameState,
  type PlayerGameState,
  type TokenBank,
} from './state';

type CardLocation =
  | { readonly source: 'board'; readonly level: 1 | 2 | 3; readonly slotIndex: number; readonly card: DevelopmentCard }
  | { readonly source: 'reserved'; readonly index: number; readonly card: DevelopmentCard };

function findCardLocation(state: GameState, player: PlayerGameState, cardId: string): CardLocation | null {
  for (const level of [1, 2, 3] as const) {
    const slotIndex = state.board[level].findIndex((card) => card?.id === cardId);
    if (slotIndex !== -1) {
      const card = state.board[level][slotIndex];
      if (card) {
        return { source: 'board', level, slotIndex, card };
      }
    }
  }

  const index = player.reserved.findIndex((card) => card.id === cardId);
  if (index !== -1) {
    return { source: 'reserved', index, card: player.reserved[index] };
  }

  return null;
}

export function computePayment(player: PlayerGameState, card: DevelopmentCard): Partial<TokenBank> | null {
  const payment: Partial<TokenBank> = {};
  let goldNeeded = 0;

  for (const color of GEM_COLORS) {
    const cost = card.cost[color] ?? 0;
    if (cost === 0) {
      continue;
    }

    const discounted = Math.max(0, cost - cardBonusCount(player, color));
    if (discounted === 0) {
      continue;
    }

    const fromColor = Math.min(player.tokens[color], discounted);
    if (fromColor > 0) {
      payment[color] = fromColor;
    }
    goldNeeded += discounted - fromColor;
  }

  if (goldNeeded > player.tokens.gold) {
    return null;
  }
  if (goldNeeded > 0) {
    payment.gold = goldNeeded;
  }

  return payment;
}

export function purchaseCard(state: GameState, playerId: string, cardId: string): GameState {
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
  const location = findCardLocation(state, player, cardId);
  if (!location) {
    throw new CardNotFoundError(cardId);
  }

  const payment = computePayment(player, location.card);
  if (!payment) {
    throw new InsufficientFundsError(cardId);
  }

  for (const [color, amount] of Object.entries(payment) as Array<[keyof TokenBank, number]>) {
    player.tokens[color] -= amount;
    state.tokens[color] += amount;
  }

  if (location.source === 'board') {
    const deck = state.decks[location.level];
    state.board[location.level][location.slotIndex] = deck.shift() ?? null;
  } else {
    player.reserved.splice(location.index, 1);
  }

  player.purchased.push(location.card);

  advanceTurn(state);

  return state;
}
