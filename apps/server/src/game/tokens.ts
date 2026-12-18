import type { GemColor } from './colors';
import {
  GameFinishedError,
  InsufficientBankTokensError,
  InvalidDiscardError,
  InvalidTokenSelectionError,
  NotPlayerTurnError,
  PendingDiscardError,
} from './errors';
import {
  MAX_TOKENS_IN_HAND,
  advanceTurn,
  getCurrentPlayer,
  getPlayer,
  tokenTotal,
  type GameState,
} from './state';

const SAME_COLOR_MINIMUM_BANK = 4;

function requireInProgress(state: GameState): void {
  if (state.status !== 'in_progress') {
    throw new GameFinishedError();
  }
}

function requirePlayerTurn(state: GameState, playerId: string): void {
  if (getCurrentPlayer(state).id !== playerId) {
    throw new NotPlayerTurnError(playerId);
  }
}

function requireNoPendingDiscard(state: GameState): void {
  if (state.pendingDiscard) {
    throw new PendingDiscardError();
  }
}

export function takeTokens(state: GameState, playerId: string, colors: readonly GemColor[]): GameState {
  requireInProgress(state);
  requireNoPendingDiscard(state);
  requirePlayerTurn(state, playerId);

  if (colors.length === 3) {
    const unique = new Set(colors);
    if (unique.size !== 3) {
      throw new InvalidTokenSelectionError('Taking 3 tokens requires 3 different colors');
    }
    for (const color of colors) {
      if (state.tokens[color] < 1) {
        throw new InsufficientBankTokensError(`Bank has no ${color} tokens left`);
      }
    }
  } else if (colors.length === 2) {
    const [a, b] = colors;
    if (a !== b) {
      throw new InvalidTokenSelectionError('Taking 2 tokens requires the same color twice');
    }
    if (state.tokens[a] < SAME_COLOR_MINIMUM_BANK) {
      throw new InsufficientBankTokensError(
        `Bank must have at least ${SAME_COLOR_MINIMUM_BANK} ${a} tokens to take 2`,
      );
    }
  } else {
    throw new InvalidTokenSelectionError('Must take exactly 3 different colors or 2 of the same color');
  }

  const player = getPlayer(state, playerId);
  for (const color of colors) {
    state.tokens[color] -= 1;
    player.tokens[color] += 1;
  }

  const excess = tokenTotal(player.tokens) - MAX_TOKENS_IN_HAND;
  if (excess > 0) {
    state.pendingDiscard = { playerId, excess };
  } else {
    advanceTurn(state);
  }

  return state;
}

export function discardTokens(
  state: GameState,
  playerId: string,
  discard: Partial<Record<GemColor | 'gold', number>>,
): GameState {
  requireInProgress(state);

  if (!state.pendingDiscard || state.pendingDiscard.playerId !== playerId) {
    throw new InvalidDiscardError('No pending discard for this player');
  }

  const player = getPlayer(state, playerId);
  const entries = Object.entries(discard) as Array<[GemColor | 'gold', number]>;
  const totalDiscarded = entries.reduce((sum, [, amount]) => sum + amount, 0);

  if (totalDiscarded !== state.pendingDiscard.excess) {
    throw new InvalidDiscardError(
      `Must discard exactly ${state.pendingDiscard.excess} tokens, got ${totalDiscarded}`,
    );
  }

  for (const [color, amount] of entries) {
    if (amount < 0 || player.tokens[color] < amount) {
      throw new InvalidDiscardError(`Cannot discard ${amount} ${color} tokens`);
    }
  }

  for (const [color, amount] of entries) {
    player.tokens[color] -= amount;
    state.tokens[color] += amount;
  }

  state.pendingDiscard = null;
  advanceTurn(state);

  return state;
}

