import { GEM_COLORS, type GemColor } from './colors';

export interface Noble {
  readonly id: string;
  readonly points: number;
  readonly requirement: Partial<Record<GemColor, number>>;
}

function colorsFrom(startIndex: number, count: number): GemColor[] {
  const result: GemColor[] = [];
  for (let i = 0; i < count; i += 1) {
    result.push(GEM_COLORS[(startIndex + i) % GEM_COLORS.length]);
  }
  return result;
}

function buildRequirement(
  colors: readonly GemColor[],
  amount: number,
): Partial<Record<GemColor, number>> {
  const requirement: Partial<Record<GemColor, number>> = {};
  colors.forEach((color) => {
    requirement[color] = amount;
  });
  return requirement;
}

const THREE_COLOR_NOBLES: readonly Noble[] = GEM_COLORS.map((_, index) => ({
  id: `noble-3c-${index + 1}`,
  points: 3,
  requirement: buildRequirement(colorsFrom(index, 3), 4),
}));

const FOUR_COLOR_NOBLES: readonly Noble[] = GEM_COLORS.map((_, index) => ({
  id: `noble-4c-${index + 1}`,
  points: 3,
  requirement: buildRequirement(colorsFrom(index, 4), 3),
}));

export const ALL_NOBLES: readonly Noble[] = [...THREE_COLOR_NOBLES, ...FOUR_COLOR_NOBLES];
