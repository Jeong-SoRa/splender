import type { CardDef, CardLevel, GemColor, GemMap } from './types';

/**
 * 스플렌더 원조 개발 카드 90장 (레벨1 40 / 레벨2 30 / 레벨3 20).
 * 코스트 표기: w=diamond u=sapphire g=emerald r=ruby k=onyx
 */
type Row = [points: number, cost: string];

const RAW: Record<CardLevel, Record<GemColor, Row[]>> = {
  1: {
    onyx: [[0, 'w1u1g1r1'], [0, 'w1u2g1r1'], [0, 'w2u2r1'], [0, 'g1r3k1'], [0, 'g2r1'], [0, 'w2g2'], [0, 'g3'], [1, 'u4']],
    sapphire: [[0, 'w1g1r1k1'], [0, 'w1g1r2k1'], [0, 'w1g2r2'], [0, 'u1g3r1'], [0, 'w1k2'], [0, 'g2k2'], [0, 'k3'], [1, 'r4']],
    diamond: [[0, 'u1g1r1k1'], [0, 'u1g2r1k1'], [0, 'u2g2k1'], [0, 'w3u1k1'], [0, 'r2k1'], [0, 'u2k2'], [0, 'u3'], [1, 'g4']],
    emerald: [[0, 'w1u1r1k1'], [0, 'w1u1r1k2'], [0, 'u1r2k2'], [0, 'w1u3g1'], [0, 'w2u1'], [0, 'u2r2'], [0, 'r3'], [1, 'k4']],
    ruby: [[0, 'w1u1g1k1'], [0, 'w2u1g1k1'], [0, 'w2g1k2'], [0, 'w1r1k3'], [0, 'u2g1'], [0, 'w2r2'], [0, 'w3'], [1, 'w4']],
  },
  2: {
    onyx: [[1, 'w3u2g2'], [1, 'w3g3k2'], [2, 'u1g4r2'], [2, 'g5r3'], [2, 'w5'], [3, 'k6']],
    sapphire: [[1, 'u2g2r3'], [1, 'u2g3k3'], [2, 'w5u3'], [2, 'w2r1k4'], [2, 'u5'], [3, 'u6']],
    diamond: [[1, 'g3r2k2'], [1, 'w2u3r3'], [2, 'g1r4k2'], [2, 'r5k3'], [2, 'r5'], [3, 'w6']],
    emerald: [[1, 'w3g2r3'], [1, 'w2u3k2'], [2, 'w4u2k1'], [2, 'u5g3'], [2, 'g5'], [3, 'g6']],
    ruby: [[1, 'w2r2k3'], [1, 'u3r2k3'], [2, 'w1u4g2'], [2, 'w3k5'], [2, 'k5'], [3, 'r6']],
  },
  3: {
    onyx: [[3, 'w3u3g5r3'], [4, 'r7'], [4, 'g3r6k3'], [5, 'r7k3']],
    sapphire: [[3, 'w3g3r3k5'], [4, 'w7'], [4, 'w6u3k3'], [5, 'w7u3']],
    diamond: [[3, 'u3g3r5k3'], [4, 'k7'], [4, 'w3r3k6'], [5, 'w3k7']],
    emerald: [[3, 'w5u3r3k3'], [4, 'u7'], [4, 'w3u6g3'], [5, 'u7g3']],
    ruby: [[3, 'w3u5g3k3'], [4, 'g7'], [4, 'u3g6r3'], [5, 'g7r3']],
  },
};

const LETTER: Record<string, GemColor> = { w: 'diamond', u: 'sapphire', g: 'emerald', r: 'ruby', k: 'onyx' };

export function emptyGems(): GemMap {
  return { diamond: 0, sapphire: 0, emerald: 0, ruby: 0, onyx: 0 };
}

export function parseCost(code: string): GemMap {
  const cost = emptyGems();
  for (const m of code.matchAll(/([wugrk])(\d+)/g)) cost[LETTER[m[1]]] += Number(m[2]);
  return cost;
}

function build(): CardDef[] {
  const out: CardDef[] = [];
  for (const level of [1, 2, 3] as CardLevel[]) {
    for (const [bonus, rows] of Object.entries(RAW[level]) as [GemColor, Row[]][]) {
      rows.forEach(([points, cost], i) => {
        out.push({ id: `${level}-${bonus}-${String(i + 1).padStart(2, '0')}`, level, bonus, points, cost: parseCost(cost) });
      });
    }
  }
  return out;
}

export const CARDS: readonly CardDef[] = build();
export const CARD_BY_ID: ReadonlyMap<string, CardDef> = new Map(CARDS.map((c) => [c.id, c]));

export function getCard(id: string): CardDef {
  const c = CARD_BY_ID.get(id);
  if (!c) throw new Error(`unknown card ${id}`);
  return c;
}
