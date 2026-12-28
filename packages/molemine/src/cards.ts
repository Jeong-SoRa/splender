import type { Card, Edges, ShapeKey, Tool } from './types';

export const TOOLS: Tool[] = ['pick', 'lantern', 'rope'];
export const TOOL_NAMES: Record<Tool, string> = { pick: '곡괭이', lantern: '랜턴', rope: '밧줄' };
export const TOOL_ICONS: Record<Tool, string> = { pick: '⛏️', lantern: '🏮', rope: '🪢' };

/** 회전 0일 때 열린 면 [N, E, S, W] */
const BASE: Record<string, Edges> = {
  cross: [true, true, true, true],
  tee: [true, true, false, true],
  straight: [true, false, true, false],
  corner: [true, true, false, false],
  stub: [true, false, false, false],
};

export const SHAPES: Record<ShapeKey, { edges: Edges; through: boolean; name: string }> = {
  cross: { edges: BASE.cross, through: true, name: '네 갈래 길' },
  tee: { edges: BASE.tee, through: true, name: '세 갈래 길' },
  straight: { edges: BASE.straight, through: true, name: '곧은 길' },
  corner: { edges: BASE.corner, through: true, name: '굽은 길' },
  'cross-x': { edges: BASE.cross, through: false, name: '막힌 네 갈래' },
  'tee-x': { edges: BASE.tee, through: false, name: '막힌 세 갈래' },
  'straight-x': { edges: BASE.straight, through: false, name: '막힌 곧은 길' },
  'corner-x': { edges: BASE.corner, through: false, name: '막힌 굽은 길' },
  'stub-x': { edges: BASE.stub, through: false, name: '막다른 굴' },
};

/** 이 게임만의 카드 구성 (길 36장 + 행동 26장 = 62장) */
export const DECK_RECIPE = {
  path: { cross: 4, tee: 8, straight: 7, corner: 8, 'cross-x': 1, 'tee-x': 2, 'straight-x': 2, 'corner-x': 2, 'stub-x': 2 } as Record<ShapeKey, number>,
  break: { pick: 3, lantern: 3, rope: 3 } as Record<Tool, number>,
  repair: [
    { tools: ['pick'] as Tool[], count: 2 },
    { tools: ['lantern'] as Tool[], count: 2 },
    { tools: ['rope'] as Tool[], count: 2 },
    { tools: ['pick', 'lantern'] as Tool[], count: 1 },
    { tools: ['lantern', 'rope'] as Tool[], count: 1 },
    { tools: ['pick', 'rope'] as Tool[], count: 1 },
  ],
  peek: 5,
  blast: 3,
};

export function buildDeck(): Card[] {
  const out: Card[] = [];
  let n = 0;
  const id = (p: string) => `${p}${++n}`;
  for (const [shape, count] of Object.entries(DECK_RECIPE.path) as [ShapeKey, number][]) {
    for (let i = 0; i < count; i++) out.push({ id: id('p'), kind: 'path', shape });
  }
  for (const [tool, count] of Object.entries(DECK_RECIPE.break) as [Tool, number][]) {
    for (let i = 0; i < count; i++) out.push({ id: id('b'), kind: 'break', tool });
  }
  for (const r of DECK_RECIPE.repair) for (let i = 0; i < r.count; i++) out.push({ id: id('r'), kind: 'repair', tools: [...r.tools] });
  for (let i = 0; i < DECK_RECIPE.peek; i++) out.push({ id: id('k'), kind: 'peek' });
  for (let i = 0; i < DECK_RECIPE.blast; i++) out.push({ id: id('x'), kind: 'blast' });
  return out;
}

/** 시계 방향으로 rot × 90도 돌린 열린 면 */
export function edgesOf(shape: ShapeKey, rot: number): Edges {
  const base = SHAPES[shape].edges;
  const r = ((rot % 4) + 4) % 4;
  const out: Edges = [false, false, false, false];
  for (let d = 0; d < 4; d++) out[(d + r) % 4] = base[d];
  return out;
}

/** 돌려도 모양이 같은 회전은 하나로 (UI 회전 버튼·자리 계산용) */
export function distinctRotations(shape: ShapeKey): number[] {
  const seen = new Set<string>();
  const out: number[] = [];
  for (let r = 0; r < 4; r++) {
    const k = edgesOf(shape, r).map((e) => (e ? 1 : 0)).join('');
    if (!seen.has(k)) {
      seen.add(k);
      out.push(r);
    }
  }
  return out;
}

export function cardName(c: Card): string {
  switch (c.kind) {
    case 'path':
      return SHAPES[c.shape].name;
    case 'break':
      return `${TOOL_NAMES[c.tool]} 망가뜨리기`;
    case 'repair':
      return `${c.tools.map((t) => TOOL_NAMES[t]).join('·')} 고치기`;
    case 'peek':
      return '망원경';
    case 'blast':
      return '폭약';
  }
}
