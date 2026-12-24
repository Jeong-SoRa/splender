import { describe, expect, it } from 'vitest';
import {
  bonusCounts,
  formatCost,
  getMyPendingDiscard,
  getMyPlayer,
  isMyTurn,
  parseDiscardAmounts,
  playerScore,
} from '../gameBoardLogic';
import type { GameState } from '../roomClient';

function emptyTokens(): Record<string, number> {
  return { diamond: 0, sapphire: 0, emerald: 0, ruby: 0, onyx: 0, gold: 0 };
}

function makeState(overrides: Partial<GameState> = {}): GameState {
  return {
    players: [
      { id: 'p1', name: '호스트', tokens: emptyTokens(), reserved: [], purchased: [], nobles: [] },
      { id: 'p2', name: '참가자', tokens: emptyTokens(), reserved: [], purchased: [], nobles: [] },
    ],
    tokens: emptyTokens(),
    board: { 1: [null, null, null, null], 2: [null, null, null, null], 3: [null, null, null, null] },
    decks: { 1: [], 2: [], 3: [] },
    nobles: [],
    currentPlayerIndex: 0,
    finalRoundTriggeredBy: null,
    winnerId: null,
    status: 'in_progress',
    pendingDiscard: null,
    ...overrides,
  };
}

describe('gameBoardLogic', () => {
  it('isMyTurn is true when the current player index matches myPlayerId', () => {
    const state = makeState({ currentPlayerIndex: 0 });
    expect(isMyTurn(state, 'p1')).toBe(true);
    expect(isMyTurn(state, 'p2')).toBe(false);
  });

  it('getMyPendingDiscard returns the discard only when it belongs to myPlayerId', () => {
    const state = makeState({ pendingDiscard: { playerId: 'p1', excess: 2 } });
    expect(getMyPendingDiscard(state, 'p1')).toEqual({ playerId: 'p1', excess: 2 });
    expect(getMyPendingDiscard(state, 'p2')).toBeNull();
  });

  it('getMyPendingDiscard returns null when there is no pending discard', () => {
    const state = makeState({ pendingDiscard: null });
    expect(getMyPendingDiscard(state, 'p1')).toBeNull();
  });

  it('getMyPlayer finds the player by id', () => {
    const state = makeState();
    expect(getMyPlayer(state, 'p2')?.name).toBe('참가자');
    expect(getMyPlayer(state, 'unknown')).toBeUndefined();
  });

  it('formatCost joins each cost color and amount', () => {
    const card = { id: 'L1-diamond-1', level: 1 as const, bonus: 'diamond', points: 0, cost: { sapphire: 1, emerald: 2 } };
    expect(formatCost(card)).toBe('sapphire 1, emerald 2');
  });

  it('parseDiscardAmounts keeps only positive numeric amounts', () => {
    const result = parseDiscardAmounts({ ruby: '1', diamond: '0', sapphire: '', onyx: 'abc', gold: '3' });
    expect(result).toEqual({ ruby: 1, gold: 3 });
  });

  it('playerScore sums purchased card points and noble points', () => {
    const player = {
      id: 'p1',
      name: '호스트',
      tokens: emptyTokens(),
      reserved: [],
      purchased: [
        { id: 'c1', level: 1 as const, bonus: 'diamond', points: 2, cost: {} },
        { id: 'c2', level: 2 as const, bonus: 'ruby', points: 3, cost: {} },
      ],
      nobles: [{ id: 'noble-1', points: 3, requirement: {} }],
    };

    expect(playerScore(player)).toBe(8);
  });

  it('bonusCounts tallies purchased cards by bonus color', () => {
    const player = {
      id: 'p1',
      name: '호스트',
      tokens: emptyTokens(),
      reserved: [],
      purchased: [
        { id: 'c1', level: 1 as const, bonus: 'diamond', points: 0, cost: {} },
        { id: 'c2', level: 1 as const, bonus: 'diamond', points: 0, cost: {} },
        { id: 'c3', level: 1 as const, bonus: 'ruby', points: 0, cost: {} },
      ],
      nobles: [],
    };

    expect(bonusCounts(player)).toEqual({ diamond: 2, ruby: 1 });
  });
});
