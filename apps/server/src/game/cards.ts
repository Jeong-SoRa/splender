import { GEM_COLORS, type GemColor } from './colors';

export interface DevelopmentCard {
  readonly id: string;
  readonly level: 1 | 2 | 3;
  readonly bonus: GemColor;
  readonly points: number;
  readonly cost: Partial<Record<GemColor, number>>;
}

interface CardShape {
  readonly points: number;
  readonly costBySlot: readonly number[];
}

const LEVEL_SHAPES: Record<1 | 2 | 3, readonly CardShape[]> = {
  1: [
    { points: 0, costBySlot: [1, 1, 1, 0] },
    { points: 0, costBySlot: [1, 2, 0, 0] },
    { points: 0, costBySlot: [2, 0, 2, 0] },
    { points: 0, costBySlot: [3, 0, 0, 0] },
    { points: 1, costBySlot: [4, 0, 0, 0] },
    { points: 0, costBySlot: [1, 1, 1, 1] },
    { points: 0, costBySlot: [0, 2, 1, 0] },
    { points: 0, costBySlot: [2, 0, 1, 1] },
  ],
  2: [
    { points: 1, costBySlot: [3, 2, 0, 0] },
    { points: 1, costBySlot: [2, 0, 0, 3] },
    { points: 2, costBySlot: [5, 0, 0, 0] },
    { points: 2, costBySlot: [0, 4, 1, 0] },
    { points: 2, costBySlot: [3, 0, 2, 2] },
    { points: 3, costBySlot: [6, 0, 0, 0] },
  ],
  3: [
    { points: 3, costBySlot: [3, 3, 3, 0] },
    { points: 4, costBySlot: [7, 0, 0, 0] },
    { points: 4, costBySlot: [3, 0, 3, 3] },
    { points: 5, costBySlot: [0, 3, 3, 3] },
  ],
};

function otherColorsInOrder(bonus: GemColor): readonly GemColor[] {
  const bonusIndex = GEM_COLORS.indexOf(bonus);
  return [...GEM_COLORS.slice(bonusIndex + 1), ...GEM_COLORS.slice(0, bonusIndex)];
}

function buildCost(bonus: GemColor, costBySlot: readonly number[]): Partial<Record<GemColor, number>> {
  const others = otherColorsInOrder(bonus);
  const cost: Partial<Record<GemColor, number>> = {};
  costBySlot.forEach((amount, slot) => {
    if (amount > 0) {
      cost[others[slot]] = amount;
    }
  });
  return cost;
}

function generateLevel(level: 1 | 2 | 3): DevelopmentCard[] {
  const shapes = LEVEL_SHAPES[level];
  const cards: DevelopmentCard[] = [];

  GEM_COLORS.forEach((bonus) => {
    shapes.forEach((shape, index) => {
      cards.push({
        id: `L${level}-${bonus}-${index + 1}`,
        level,
        bonus,
        points: shape.points,
        cost: buildCost(bonus, shape.costBySlot),
      });
    });
  });

  return cards;
}

export const CARDS_BY_LEVEL: Record<1 | 2 | 3, readonly DevelopmentCard[]> = {
  1: generateLevel(1),
  2: generateLevel(2),
  3: generateLevel(3),
};

export const ALL_CARDS: readonly DevelopmentCard[] = [
  ...CARDS_BY_LEVEL[1],
  ...CARDS_BY_LEVEL[2],
  ...CARDS_BY_LEVEL[3],
];
