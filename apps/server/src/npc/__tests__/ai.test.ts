import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameManager } from '../../game/manager';
import { setupGame } from '../../game/setup';
import type { Difficulty } from '../difficulty';
import { decideAction, decideDiscard } from '../ai';

const identityShuffle = <T>(items: readonly T[]): T[] => [...items];
const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

const PLAYERS = [
  { id: 'npc1', name: 'NPC 1' },
  { id: 'npc2', name: 'NPC 2' },
];

describe('decideAction', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(DIFFICULTIES)('purchases an affordable board card when one is within reach (%s)', (difficulty) => {
    const state = setupGame(PLAYERS, { shuffle: identityShuffle });
    const player = state.players[0];
    // L1-diamond-1 costs sapphire/emerald/ruby x1 each.
    player.tokens.sapphire = 1;
    player.tokens.emerald = 1;
    player.tokens.ruby = 1;

    const action = decideAction(state, 'npc1', difficulty);

    expect(action).toEqual({ type: 'purchase', cardId: 'L1-diamond-1' });
  });

  it('medium prefers the highest point-per-cost affordable card over a cheap zero-point one', () => {
    const state = setupGame(PLAYERS, { shuffle: identityShuffle });
    const player = state.players[0];
    state.board[1][0] = { id: 'cheap-0pt', level: 1, bonus: 'sapphire', points: 0, cost: { diamond: 1 } };
    state.board[1][1] = { id: 'pricier-3pt', level: 1, bonus: 'sapphire', points: 3, cost: { diamond: 3 } };
    player.tokens.diamond = 3;

    const action = decideAction(state, 'npc1', 'medium');

    expect(action).toEqual({ type: 'purchase', cardId: 'pricier-3pt' });
  });

  it('takes 3 distinct tokens toward the cheapest reachable card when nothing is affordable (medium)', () => {
    const state = setupGame(PLAYERS, { shuffle: identityShuffle });
    // Cheapest board cards (L1) all cost gem tokens; nobody can afford anything yet.
    const action = decideAction(state, 'npc1', 'medium');

    expect(action.type).toBe('takeTokens');
    if (action.type === 'takeTokens') {
      expect(action.colors).toHaveLength(3);
      expect(new Set(action.colors).size).toBe(3);
    }
  });

  it('falls back to reserving a board card when the bank has no tokens left to take', () => {
    const state = setupGame(PLAYERS, { shuffle: identityShuffle });
    for (const color of ['diamond', 'sapphire', 'emerald', 'ruby', 'onyx'] as const) {
      state.tokens[color] = 0;
    }

    const action = decideAction(state, 'npc1', 'medium');

    expect(action.type).toBe('reserveBoard');
  });

  it('easy still returns a legal takeTokens action when nothing is affordable', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const state = setupGame(PLAYERS, { shuffle: identityShuffle });

    const action = decideAction(state, 'npc1', 'easy');

    expect(action.type).toBe('takeTokens');
  });

  it('throws a clear error when truly no legal action exists', () => {
    const state = setupGame(PLAYERS, { shuffle: identityShuffle });
    const player = state.players[0];
    for (const color of ['diamond', 'sapphire', 'emerald', 'ruby', 'onyx'] as const) {
      state.tokens[color] = 0;
    }
    state.board[1] = [null, null, null, null];
    state.board[2] = [null, null, null, null];
    state.board[3] = [null, null, null, null];
    state.decks[1] = [];
    state.decks[2] = [];
    state.decks[3] = [];
    player.reserved = [];

    expect(() => decideAction(state, 'npc1', 'medium')).toThrow(/no legal action/);
  });
});

describe('decideDiscard', () => {
  it('discards from the gem color the player holds the most of before touching gold', () => {
    const state = setupGame(PLAYERS, { shuffle: identityShuffle });
    const player = state.players[0];
    player.tokens.diamond = 5;
    player.tokens.sapphire = 3;
    player.tokens.gold = 3;
    state.pendingDiscard = { playerId: 'npc1', excess: 2 };

    const discard = decideDiscard(state, 'npc1');

    expect(discard).toEqual({ diamond: 2 });
  });

  it('spills into gold only once every gem token has been exhausted', () => {
    const state = setupGame(PLAYERS, { shuffle: identityShuffle });
    const player = state.players[0];
    player.tokens.diamond = 1;
    player.tokens.gold = 2;
    state.pendingDiscard = { playerId: 'npc1', excess: 2 };

    const discard = decideDiscard(state, 'npc1');

    expect(discard).toEqual({ diamond: 1, gold: 1 });
  });
});

describe('NPC vs NPC full games', () => {
  it.each(DIFFICULTIES)('always reaches a finished game without throwing (%s)', (difficulty) => {
    const manager = new GameManager();
    manager.startGame('AB12', PLAYERS);
    let guard = 0;

    while (manager.getState('AB12').status === 'in_progress' && guard < 2000) {
      guard += 1;
      const state = manager.getState('AB12');
      const currentPlayerId = state.players[state.currentPlayerIndex].id;

      if (state.pendingDiscard) {
        manager.discardTokens('AB12', state.pendingDiscard.playerId, decideDiscard(state, state.pendingDiscard.playerId));
        continue;
      }

      const action = decideAction(state, currentPlayerId, difficulty);
      if (action.type === 'purchase') {
        manager.purchaseCard('AB12', currentPlayerId, action.cardId);
      } else if (action.type === 'takeTokens') {
        manager.takeTokens('AB12', currentPlayerId, action.colors);
      } else if (action.type === 'reserveBoard') {
        manager.reserveBoardCard('AB12', currentPlayerId, action.cardId);
      } else {
        manager.reserveFromDeck('AB12', currentPlayerId, action.level);
      }
    }

    const finalState = manager.getState('AB12');
    expect(finalState.status).toBe('finished');
    expect(finalState.winnerId).not.toBeNull();
  });
});
