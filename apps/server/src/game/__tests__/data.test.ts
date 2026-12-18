import { describe, expect, it } from 'vitest';
import { GEM_COLORS } from '../colors';
import { ALL_CARDS, CARDS_BY_LEVEL } from '../cards';
import { ALL_NOBLES } from '../nobles';

describe('development cards', () => {
  it('has the official Splendor-sized deck per level', () => {
    expect(CARDS_BY_LEVEL[1]).toHaveLength(40);
    expect(CARDS_BY_LEVEL[2]).toHaveLength(30);
    expect(CARDS_BY_LEVEL[3]).toHaveLength(20);
    expect(ALL_CARDS).toHaveLength(90);
  });

  it('distributes each level evenly across the 5 bonus colors', () => {
    for (const level of [1, 2, 3] as const) {
      for (const color of GEM_COLORS) {
        const count = CARDS_BY_LEVEL[level].filter((card) => card.bonus === color).length;
        expect(count).toBe(CARDS_BY_LEVEL[level].length / GEM_COLORS.length);
      }
    }
  });

  it('never costs gold tokens and never costs its own bonus color', () => {
    for (const card of ALL_CARDS) {
      expect((card.cost as Record<string, number | undefined>).gold).toBeUndefined();
      expect(card.cost[card.bonus]).toBeUndefined();
      expect(Object.values(card.cost).every((amount) => amount > 0)).toBe(true);
    }
  });

  it('has unique ids and non-negative points that grow with level', () => {
    const ids = new Set(ALL_CARDS.map((card) => card.id));
    expect(ids.size).toBe(ALL_CARDS.length);

    const maxPoints = (level: 1 | 2 | 3) =>
      Math.max(...CARDS_BY_LEVEL[level].map((card) => card.points));
    expect(maxPoints(1)).toBeLessThanOrEqual(1);
    expect(maxPoints(2)).toBeLessThanOrEqual(3);
    expect(maxPoints(3)).toBeLessThanOrEqual(5);
    expect(ALL_CARDS.every((card) => card.points >= 0)).toBe(true);
  });
});

describe('nobles', () => {
  it('has 10 nobles worth 3 points each, requiring only gem colors', () => {
    expect(ALL_NOBLES).toHaveLength(10);
    expect(ALL_NOBLES.every((noble) => noble.points === 3)).toBe(true);

    for (const noble of ALL_NOBLES) {
      expect((noble.requirement as Record<string, number | undefined>).gold).toBeUndefined();
      const totalRequired = Object.values(noble.requirement).reduce((sum, n) => sum + n, 0);
      expect(totalRequired).toBeGreaterThanOrEqual(6);
      expect(totalRequired).toBeLessThanOrEqual(12);
    }
  });

  it('has unique ids', () => {
    const ids = new Set(ALL_NOBLES.map((noble) => noble.id));
    expect(ids.size).toBe(ALL_NOBLES.length);
  });
});
