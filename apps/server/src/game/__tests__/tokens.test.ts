import { beforeEach, describe, expect, it } from 'vitest';
import {
  InsufficientBankTokensError,
  InvalidDiscardError,
  InvalidTokenSelectionError,
  NotPlayerTurnError,
  PendingDiscardError,
} from '../errors';
import { setupGame } from '../setup';
import type { GameState } from '../state';
import { discardTokens, takeTokens } from '../tokens';

const identityShuffle = <T>(items: readonly T[]): T[] => [...items];

function makeState(playerCount = 2): GameState {
  const players = Array.from({ length: playerCount }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
  }));
  return setupGame(players, { shuffle: identityShuffle });
}

describe('takeTokens', () => {
  let state: GameState;

  beforeEach(() => {
    state = makeState(2);
  });

  it('takes 3 different colors from the bank and advances the turn', () => {
    takeTokens(state, 'p1', ['diamond', 'sapphire', 'emerald']);

    const player = state.players[0];
    expect(player.tokens.diamond).toBe(1);
    expect(player.tokens.sapphire).toBe(1);
    expect(player.tokens.emerald).toBe(1);
    expect(state.tokens.diamond).toBe(3);
    expect(state.currentPlayerIndex).toBe(1);
  });

  it('takes 2 of the same color only when the bank has at least 4', () => {
    takeTokens(state, 'p1', ['emerald', 'emerald']);

    expect(state.players[0].tokens.emerald).toBe(2);
    expect(state.tokens.emerald).toBe(2);
  });

  it('rejects taking 2 of the same color when fewer than 4 remain', () => {
    state.tokens.emerald = 3;

    expect(() => takeTokens(state, 'p1', ['emerald', 'emerald'])).toThrow(
      InsufficientBankTokensError,
    );
  });

  it('rejects a 3-token pick with a duplicate color', () => {
    expect(() => takeTokens(state, 'p1', ['ruby', 'ruby', 'onyx'])).toThrow(
      InvalidTokenSelectionError,
    );
  });

  it('rejects taking a color the bank has none of', () => {
    state.tokens.onyx = 0;

    expect(() => takeTokens(state, 'p1', ['ruby', 'sapphire', 'onyx'])).toThrow(
      InsufficientBankTokensError,
    );
  });

  it('rejects acting out of turn', () => {
    expect(() => takeTokens(state, 'p2', ['ruby', 'sapphire', 'onyx'])).toThrow(
      NotPlayerTurnError,
    );
  });

  it('requires a discard when the resulting hand exceeds 10 tokens, blocking the turn', () => {
    const player = state.players[0];
    player.tokens.diamond = 9;

    takeTokens(state, 'p1', ['ruby', 'sapphire', 'onyx']);

    expect(state.pendingDiscard).toEqual({ playerId: 'p1', excess: 2 });
    expect(state.currentPlayerIndex).toBe(0);
  });

  it('blocks further token-taking while a discard is pending', () => {
    state.pendingDiscard = { playerId: 'p1', excess: 1 };

    expect(() => takeTokens(state, 'p1', ['ruby', 'sapphire', 'onyx'])).toThrow(
      PendingDiscardError,
    );
  });
});

describe('discardTokens', () => {
  let state: GameState;

  beforeEach(() => {
    state = makeState(2);
    state.players[0].tokens.diamond = 9;
    takeTokens(state, 'p1', ['ruby', 'sapphire', 'onyx']);
  });

  it('resolves a pending discard and advances the turn', () => {
    discardTokens(state, 'p1', { ruby: 1, sapphire: 1 });

    const player = state.players[0];
    expect(player.tokens.ruby).toBe(0);
    expect(player.tokens.sapphire).toBe(0);
    expect(state.tokens.ruby).toBe(4);
    expect(state.tokens.sapphire).toBe(4);
    expect(state.pendingDiscard).toBeNull();
    expect(state.currentPlayerIndex).toBe(1);
  });

  it('rejects a discard that does not match the required excess amount', () => {
    expect(() => discardTokens(state, 'p1', { ruby: 1 })).toThrow(InvalidDiscardError);
  });

  it('rejects discarding more tokens of a color than the player holds', () => {
    // player holds only 1 ruby, but 2 ruby still matches the required excess total
    expect(() => discardTokens(state, 'p1', { ruby: 2 })).toThrow(InvalidDiscardError);
  });
});
