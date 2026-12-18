import { describe, expect, it } from 'vitest';
import { GEM_COLORS, GOLD } from '../colors';
import { CARDS_BY_LEVEL } from '../cards';
import { setupGame } from '../setup';

const identityShuffle = <T>(items: readonly T[]): T[] => [...items];

function players(count: number) {
  return Array.from({ length: count }, (_, i) => ({ id: `p${i + 1}`, name: `Player ${i + 1}` }));
}

describe('setupGame', () => {
  it('assigns gem token counts based on player count, gold always 5', () => {
    const counts: Record<number, number> = { 2: 4, 3: 5, 4: 7 };
    for (const [count, expected] of Object.entries(counts)) {
      const state = setupGame(players(Number(count)), { shuffle: identityShuffle });
      for (const color of GEM_COLORS) {
        expect(state.tokens[color]).toBe(expected);
      }
      expect(state.tokens[GOLD]).toBe(5);
    }
  });

  it('throws for an unsupported player count', () => {
    expect(() => setupGame(players(1))).toThrow();
    expect(() => setupGame(players(5))).toThrow();
  });

  it('deals 4 face-up cards per level and keeps the rest face-down', () => {
    const state = setupGame(players(4), { shuffle: identityShuffle });

    for (const level of [1, 2, 3] as const) {
      expect(state.board[level]).toHaveLength(4);
      expect(state.board[level]).toEqual(CARDS_BY_LEVEL[level].slice(0, 4));
      expect(state.decks[level]).toHaveLength(CARDS_BY_LEVEL[level].length - 4);
    }
  });

  it('reveals player count + 1 nobles', () => {
    expect(setupGame(players(2), { shuffle: identityShuffle }).nobles).toHaveLength(3);
    expect(setupGame(players(4), { shuffle: identityShuffle }).nobles).toHaveLength(5);
  });

  it('gives every player empty tokens and no cards', () => {
    const state = setupGame(players(3), { shuffle: identityShuffle });

    for (const player of state.players) {
      for (const color of GEM_COLORS) {
        expect(player.tokens[color]).toBe(0);
      }
      expect(player.tokens[GOLD]).toBe(0);
      expect(player.reserved).toHaveLength(0);
      expect(player.purchased).toHaveLength(0);
      expect(player.nobles).toHaveLength(0);
    }
    expect(state.status).toBe('in_progress');
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.winnerId).toBeNull();
  });
});
