import { emptyGems } from './cards';
import type { GemColor, NobleDef } from './types';

/** 귀족 타일 10장. id는 이미지 파일명(`${id}.png`)과 같다. */
function noble(id: string, colors: GemColor[], each: number): NobleDef {
  const requires = emptyGems();
  for (const c of colors) requires[c] = each;
  return { id, points: 3, requires };
}

export const NOBLES: readonly NobleDef[] = [
  noble('noble-3c-1', ['diamond', 'sapphire', 'emerald'], 4),
  noble('noble-3c-2', ['sapphire', 'emerald', 'ruby'], 4),
  noble('noble-3c-3', ['emerald', 'ruby', 'onyx'], 4),
  noble('noble-3c-4', ['ruby', 'onyx', 'diamond'], 4),
  noble('noble-3c-5', ['onyx', 'diamond', 'sapphire'], 4),
  noble('noble-4c-1', ['diamond', 'sapphire', 'emerald', 'ruby'], 3),
  noble('noble-4c-2', ['sapphire', 'emerald', 'ruby', 'onyx'], 3),
  noble('noble-4c-3', ['emerald', 'ruby', 'onyx', 'diamond'], 3),
  noble('noble-4c-4', ['ruby', 'onyx', 'diamond', 'sapphire'], 3),
  noble('noble-4c-5', ['onyx', 'diamond', 'sapphire', 'ruby'], 3),
];

export const NOBLE_BY_ID: ReadonlyMap<string, NobleDef> = new Map(NOBLES.map((n) => [n.id, n]));

export function getNoble(id: string): NobleDef {
  const n = NOBLE_BY_ID.get(id);
  if (!n) throw new Error(`unknown noble ${id}`);
  return n;
}
