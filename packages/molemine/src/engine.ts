import { TOOL_NAMES, buildDeck, cardName, edgesOf, SHAPES } from './cards';
import type { Card, Dir, Edges, GoalContent, MineAction, MinePlayer, MineResult, MineState, Role, ShapeKey, Tile, Tool } from './types';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
export const TOTAL_ROUNDS = 3;
/** 판 범위 (출발 칸 0,0) */
export const BOUNDS = { xMin: -3, xMax: 3, yMin: -1, yMax: 8 };
export const GOAL_Y = 7;
export const GOAL_XS = [-2, 0, 2];

/** 보상: 탐험대 승리면 보물을 찾은 탐험대원 3, 나머지 탐험대원 2 / 두더지 승리면 혼자 5, 여럿이면 각 3 */
export const REWARD = { finder: 3, explorer: 2, loneMole: 5, mole: 3 };

const DX = [0, 1, 0, -1];
const DY = [1, 0, -1, 0];
export const key = (x: number, y: number) => `${x},${y}`;
export const parseKey = (k: string) => k.split(',').map(Number) as [number, number];
/** 받침 유무에 따라 을/를, 이/가 */
function hasBatchim(w: string): boolean {
  const c = w.charCodeAt(w.length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
}
export const eul = (w: string) => w + (hasBatchim(w) ? '을' : '를');
export const iga = (w: string) => w + (hasBatchim(w) ? '이' : '가');
const opp = (d: number) => ((d + 2) % 4) as Dir;

export function moleCount(n: number): number {
  return Math.floor((n + 1) / 3);
}
export function handSize(n: number): number {
  return n <= 5 ? 6 : 5;
}

// ---------- 난수 (상태 안에 시드를 넣어 순수 함수로 유지) ----------
function rand(s: MineState): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(s: MineState, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------- 생성·라운드 ----------
export function createGame(players: { id: string; name: string; avatar: string }[], seed = Date.now()): MineState {
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) throw new Error(`${MIN_PLAYERS}~${MAX_PLAYERS}명이 필요합니다.`);
  const s: MineState = {
    version: 1,
    players: players.map((p) => ({ ...p, role: 'explorer', hand: [], broken: [], coins: 0, seen: [] })),
    round: 1,
    totalRounds: TOTAL_ROUNDS,
    deck: [],
    discards: 0,
    board: {},
    goals: [],
    current: 0,
    roundStarter: 0,
    phase: 'playing',
    leftoverRole: 'explorer',
    rng: seed | 0,
    log: [],
    results: [],
  };
  startRound(s);
  return s;
}

function startRound(s: MineState) {
  const n = s.players.length;
  const roles: Role[] = [];
  const m = moleCount(n);
  for (let i = 0; i < n + 1; i++) roles.push(i < m ? 'mole' : 'explorer');
  shuffle(s, roles);
  s.leftoverRole = roles[n];
  s.deck = shuffle(s, buildDeck());
  s.discards = 0;
  const hs = handSize(n);
  s.players.forEach((p, i) => {
    p.role = roles[i];
    p.broken = [];
    p.seen = [];
    p.hand = s.deck.splice(0, hs);
  });
  const contents = shuffle<GoalContent>(s, ['gold', 'stone', 'stone']);
  s.goals = GOAL_XS.map((x, i) => ({ x, y: GOAL_Y, content: contents[i], revealed: false }));
  s.board = { [key(0, 0)]: { kind: 'start' } };
  s.goals.forEach((g, i) => (s.board[key(g.x, g.y)] = { kind: 'goal', goal: i }));
  s.current = s.roundStarter;
  s.phase = 'playing';
  s.log.push({ round: s.round, text: `${s.round}라운드 시작! 두더지는 최대 ${m}명이에요.` });
}

// ---------- 판 계산 ----------
export function tileEdges(t: Tile): Edges {
  if (t.kind === 'path') return edgesOf(t.shape, t.rot);
  return [true, true, true, true];
}
function isThrough(t: Tile, s: MineState): boolean {
  if (t.kind === 'start') return true;
  if (t.kind === 'goal') return s.goals[t.goal].revealed;
  return SHAPES[t.shape].through;
}
export function inBounds(x: number, y: number): boolean {
  return x >= BOUNDS.xMin && x <= BOUNDS.xMax && y >= BOUNDS.yMin && y <= BOUNDS.yMax;
}

/** 출발 칸에서 끊기지 않고 이어진 '통과 가능한' 칸들 */
export function reachable(s: MineState): Set<string> {
  const seen = new Set<string>([key(0, 0)]);
  const q: [number, number][] = [[0, 0]];
  while (q.length) {
    const [x, y] = q.shift()!;
    const t = s.board[key(x, y)];
    const e = tileEdges(t);
    for (let d = 0; d < 4; d++) {
      if (!e[d]) continue;
      const nx = x + DX[d];
      const ny = y + DY[d];
      const nk = key(nx, ny);
      if (seen.has(nk)) continue;
      const nt = s.board[nk];
      if (!nt || !isThrough(nt, s)) continue;
      if (!tileEdges(nt)[opp(d)]) continue;
      seen.add(nk);
      q.push([nx, ny]);
    }
  }
  return seen;
}

/** 길 카드를 (x,y)에 rot 회전으로 놓을 수 있는가 (reach는 미리 계산한 값을 넘겨 재사용 가능) */
export function canPlacePath(s: MineState, shape: ShapeKey, rot: number, x: number, y: number, reach = reachable(s)): boolean {
  if (!inBounds(x, y) || s.board[key(x, y)]) return false;
  const e = edgesOf(shape, rot);
  let connected = false;
  for (let d = 0; d < 4; d++) {
    const nk = key(x + DX[d], y + DY[d]);
    const nt = s.board[nk];
    if (!nt) continue;
    if (nt.kind === 'goal') {
      // 목표 카드와는 면을 맞추지 않아도 된다. 공개된 목표를 거쳐 이어질 수는 있다.
      if (e[d] && s.goals[nt.goal].revealed && reach.has(nk)) connected = true;
      continue;
    }
    const ne = tileEdges(nt)[opp(d)];
    if (ne !== e[d]) return false;
    if (e[d] && reach.has(nk)) connected = true;
  }
  return connected;
}

export function legalPlacements(s: MineState, shape: ShapeKey, rot: number): { x: number; y: number }[] {
  const reach = reachable(s);
  const out: { x: number; y: number }[] = [];
  for (let y = BOUNDS.yMin; y <= BOUNDS.yMax; y++)
    for (let x = BOUNDS.xMin; x <= BOUNDS.xMax; x++) if (canPlacePath(s, shape, rot, x, y, reach)) out.push({ x, y });
  return out;
}

export function blastTargets(s: MineState): { x: number; y: number }[] {
  return Object.entries(s.board)
    .filter(([, t]) => t.kind === 'path')
    .map(([k]) => {
      const [x, y] = parseKey(k);
      return { x, y };
    });
}

export function canBuild(p: MinePlayer): boolean {
  return p.broken.length === 0;
}
/** 이 도구를 망가뜨릴 수 있는 다른 사람들 */
export function breakTargets(s: MineState, actor: number, tool: Tool): number[] {
  return s.players.map((p, i) => i).filter((i) => i !== actor && !s.players[i].broken.includes(tool));
}
/** 고치기 카드로 고칠 수 있는 사람(자기 포함)과 고칠 수 있는 도구 */
export function repairTargets(s: MineState, tools: Tool[]): { target: number; tools: Tool[] }[] {
  return s.players
    .map((p, i) => ({ target: i, tools: tools.filter((t) => p.broken.includes(t)) }))
    .filter((r) => r.tools.length > 0);
}
export function peekTargets(s: MineState): number[] {
  return s.goals.map((g, i) => i).filter((i) => !s.goals[i].revealed);
}

export const GOAL_LABELS = ['왼쪽', '가운데', '오른쪽'];

// ---------- 행동 ----------
export function applyAction(state: MineState, actor: number, action: MineAction): MineResult {
  const s: MineState = structuredClone(state);
  if (action.type === 'nextRound') {
    if (s.phase !== 'roundOver') return { ok: false, error: '아직 라운드가 끝나지 않았어요.' };
    s.round += 1;
    s.roundStarter = (s.roundStarter + 1) % s.players.length;
    startRound(s);
    return { ok: true, state: s };
  }
  if (s.phase !== 'playing') return { ok: false, error: '지금은 카드를 낼 수 없어요.' };
  if (actor !== s.current) return { ok: false, error: '내 차례가 아니에요.' };
  const me = s.players[actor];
  const idx = me.hand.findIndex((c) => c.id === action.cardId);
  if (idx < 0) return { ok: false, error: '손에 없는 카드예요.' };
  const card = me.hand[idx];
  let peek: { goal: number; content: GoalContent } | undefined;
  let found = false;

  switch (action.type) {
    case 'discard':
      s.log.push({ round: s.round, text: `${me.name} 님이 카드 한 장을 버렸어요.` });
      break;
    case 'path': {
      if (card.kind !== 'path') return { ok: false, error: '길 카드가 아니에요.' };
      if (!canBuild(me)) return { ok: false, error: '망가진 도구가 있어서 길을 놓을 수 없어요.' };
      if (!canPlacePath(s, card.shape, action.rot, action.x, action.y)) return { ok: false, error: '그 자리에는 놓을 수 없어요.' };
      s.board[key(action.x, action.y)] = { kind: 'path', shape: card.shape, rot: ((action.rot % 4) + 4) % 4, cardId: card.id };
      s.log.push({ round: s.round, text: `${me.name} 님이 ${eul(SHAPES[card.shape].name)} 놓았어요.` });
      found = revealReachedGoals(s, me.name);
      break;
    }
    case 'break': {
      if (card.kind !== 'break') return { ok: false, error: '망가뜨리기 카드가 아니에요.' };
      const t = s.players[action.target];
      if (!t || action.target === actor) return { ok: false, error: '다른 사람에게만 쓸 수 있어요.' };
      if (t.broken.includes(card.tool)) return { ok: false, error: `이미 ${iga(TOOL_NAMES[card.tool])} 망가져 있어요.` };
      t.broken.push(card.tool);
      s.log.push({ round: s.round, text: `${me.name} 님이 ${t.name} 님의 ${eul(TOOL_NAMES[card.tool])} 망가뜨렸어요.` });
      break;
    }
    case 'repair': {
      if (card.kind !== 'repair') return { ok: false, error: '고치기 카드가 아니에요.' };
      const t = s.players[action.target];
      if (!t) return { ok: false, error: '대상을 골라 주세요.' };
      if (!card.tools.includes(action.tool) || !t.broken.includes(action.tool)) return { ok: false, error: '고칠 수 있는 도구가 아니에요.' };
      t.broken = t.broken.filter((x) => x !== action.tool);
      const whom = action.target === actor ? '자기' : `${t.name} 님의`;
      s.log.push({ round: s.round, text: `${me.name} 님이 ${whom} ${eul(TOOL_NAMES[action.tool])} 고쳤어요.` });
      break;
    }
    case 'peek': {
      if (card.kind !== 'peek') return { ok: false, error: '망원경 카드가 아니에요.' };
      const g = s.goals[action.goal];
      if (!g || g.revealed) return { ok: false, error: '아직 뒤집히지 않은 목표를 골라 주세요.' };
      if (!me.seen.includes(action.goal)) me.seen.push(action.goal);
      peek = { goal: action.goal, content: g.content };
      s.log.push({ round: s.round, text: `${me.name} 님이 망원경으로 ${GOAL_LABELS[action.goal]} 목표를 몰래 봤어요.` });
      break;
    }
    case 'blast': {
      if (card.kind !== 'blast') return { ok: false, error: '폭약 카드가 아니에요.' };
      const k = key(action.x, action.y);
      const t = s.board[k];
      if (!t || t.kind !== 'path') return { ok: false, error: '놓인 길 카드만 날릴 수 있어요.' };
      delete s.board[k];
      s.discards += 1;
      s.log.push({ round: s.round, text: `${me.name} 님이 폭약으로 ${eul(SHAPES[t.shape].name)} 날렸어요.` });
      break;
    }
  }

  me.hand.splice(idx, 1);
  if (action.type === 'discard' || card.kind !== 'path') s.discards += 1;
  if (s.deck.length) me.hand.push(s.deck.shift()!);

  if (found) {
    endRound(s, 'explorers', actor);
    return { ok: true, state: s, peek };
  }
  // 다음 차례: 손에 카드가 남은 사람
  const n = s.players.length;
  for (let step = 1; step <= n; step++) {
    const i = (actor + step) % n;
    if (s.players[i].hand.length) {
      s.current = i;
      return { ok: true, state: s, peek };
    }
  }
  endRound(s, 'moles', null);
  return { ok: true, state: s, peek };
}

/** 이어진 목표 카드를 뒤집는다. 보물이면 true */
function revealReachedGoals(s: MineState, who: string): boolean {
  let changed = true;
  let gold = false;
  while (changed) {
    changed = false;
    const reach = reachable(s);
    s.goals.forEach((g, gi) => {
      if (g.revealed) return;
      for (let d = 0; d < 4; d++) {
        const nx = g.x + DX[d];
        const ny = g.y + DY[d];
        const nk = key(nx, ny);
        const nt = s.board[nk];
        if (!nt || nt.kind !== 'path' || !reach.has(nk)) continue;
        if (!tileEdges(nt)[opp(d)]) continue;
        g.revealed = true;
        changed = true;
        if (g.content === 'gold') {
          gold = true;
          s.log.push({ round: s.round, text: `${who} 님의 길이 ${GOAL_LABELS[gi]} 목표에 닿았어요. 보물이에요!` });
        } else {
          s.log.push({ round: s.round, text: `${who} 님의 길이 ${GOAL_LABELS[gi]} 목표에 닿았지만 빈 굴이었어요.` });
        }
        return;
      }
    });
  }
  return gold;
}

function endRound(s: MineState, winner: 'explorers' | 'moles', finder: number | null) {
  const gains = s.players.map(() => 0);
  if (winner === 'explorers') {
    s.players.forEach((p, i) => {
      if (p.role === 'explorer') gains[i] = i === finder ? REWARD.finder : REWARD.explorer;
    });
    s.goals.forEach((g) => (g.revealed = true));
  } else {
    const moles = s.players.filter((p) => p.role === 'mole').length;
    s.players.forEach((p, i) => {
      if (p.role === 'mole') gains[i] = moles === 1 ? REWARD.loneMole : REWARD.mole;
    });
    s.goals.forEach((g) => (g.revealed = true));
  }
  s.players.forEach((p, i) => (p.coins += gains[i]));
  s.results.push({
    round: s.round,
    winner,
    finder: winner === 'explorers' ? finder : null,
    gains,
    roles: s.players.map((p) => p.role),
    leftoverRole: s.leftoverRole,
  });
  s.log.push({
    round: s.round,
    text: winner === 'explorers' ? `${s.round}라운드는 탐험대가 이겼어요.` : `카드가 다 떨어져서 ${s.round}라운드는 두더지가 이겼어요.`,
  });
  s.phase = s.round >= s.totalRounds ? 'gameOver' : 'roundOver';
}

/** 최종 순위 (동점은 같은 등수) */
export function ranking(s: MineState): { index: number; coins: number; rank: number }[] {
  const list = s.players.map((p, i) => ({ index: i, coins: p.coins, rank: 0 })).sort((a, b) => b.coins - a.coins);
  list.forEach((r, i) => (r.rank = i > 0 && list[i - 1].coins === r.coins ? list[i - 1].rank : i + 1));
  return list;
}

export function describeCard(c: Card): string {
  return cardName(c);
}
