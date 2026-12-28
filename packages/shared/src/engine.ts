/**
 * 스플렌더 원조 규칙 엔진 — 모든 함수는 순수 함수다(입력 상태를 바꾸지 않고 새 상태를 돌려준다).
 * 서버가 이 엔진으로 모든 판정을 하고(서버 권위), 클라이언트는 표시·버튼 활성화 판단에만 쓴다.
 */
import { CARDS, emptyGems, getCard } from './cards';
import { NOBLES, getNoble } from './nobles';
import {
  BOARD_SLOTS,
  GEM_COLORS,
  MAX_PLAYERS,
  MAX_RESERVED,
  MAX_TOKENS,
  MIN_PLAYERS,
  TOKEN_COLORS,
  WIN_POINTS,
  type ActionResult,
  type CardDef,
  type CardLevel,
  type GameAction,
  type GameState,
  type GemColor,
  type GemMap,
  type PlayerState,
  type TokenColor,
  type TokenMap,
} from './types';

export const GEM_NAMES_KO: Record<TokenColor, string> = {
  diamond: '다이아몬드',
  sapphire: '사파이어',
  emerald: '에메랄드',
  ruby: '루비',
  onyx: '오닉스',
  gold: '골드',
};

export type Rng = () => number;

export interface NewPlayer {
  id: string;
  name: string;
  avatar: string;
}

export function emptyTokens(): TokenMap {
  return { ...emptyGems(), gold: 0 };
}

/** 인원수별 보석 토큰 수 (2인 4개, 3인 5개, 4인 7개, 골드는 항상 5개) */
export function tokensPerColor(playerCount: number): number {
  return playerCount === 2 ? 4 : playerCount === 3 ? 5 : 7;
}

export function shuffle<T>(arr: readonly T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createGame(players: NewPlayer[], rng: Rng = Math.random): GameState {
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new Error(`플레이어는 ${MIN_PLAYERS}~${MAX_PLAYERS}명이어야 합니다.`);
  }
  const per = tokensPerColor(players.length);
  const bank = emptyTokens();
  for (const c of GEM_COLORS) bank[c] = per;
  bank.gold = 5;

  const decks = {} as Record<CardLevel, string[]>;
  const board = {} as Record<CardLevel, (string | null)[]>;
  for (const level of [1, 2, 3] as CardLevel[]) {
    const deck = shuffle(CARDS.filter((c) => c.level === level).map((c) => c.id), rng);
    board[level] = deck.splice(0, BOARD_SLOTS);
    decks[level] = deck;
  }
  const nobles = shuffle(NOBLES.map((n) => n.id), rng).slice(0, players.length + 1);

  return {
    players: players.map((p) => ({ ...p, tokens: emptyTokens(), cards: [], reserved: [], nobles: [] })),
    bank,
    board,
    decks,
    nobles,
    currentPlayer: 0,
    phase: 'action',
    pendingNobles: [],
    finalRound: false,
    winners: [],
    turn: 1,
    log: [{ turn: 1, playerId: null, text: '게임이 시작되었습니다.' }],
  };
}

/* ---------------- 계산 헬퍼 ---------------- */

export function bonusesOf(player: Pick<PlayerState, 'cards'>): GemMap {
  const b = emptyGems();
  for (const id of player.cards) b[getCard(id).bonus] += 1;
  return b;
}

export function pointsOf(player: Pick<PlayerState, 'cards' | 'nobles'>): number {
  let p = 0;
  for (const id of player.cards) p += getCard(id).points;
  for (const id of player.nobles) p += getNoble(id).points;
  return p;
}

export function totalTokens(tokens: TokenMap): number {
  return TOKEN_COLORS.reduce((s, c) => s + tokens[c], 0);
}

/** 카드를 사는 데 필요한 지불액(보너스 차감, 부족분은 골드). 살 수 없으면 null. */
export function computePayment(player: Pick<PlayerState, 'cards' | 'tokens'>, card: CardDef): TokenMap | null {
  const bonus = bonusesOf(player);
  const pay = emptyTokens();
  let shortfall = 0;
  for (const c of GEM_COLORS) {
    const need = Math.max(0, card.cost[c] - bonus[c]);
    const use = Math.min(need, player.tokens[c]);
    pay[c] = use;
    shortfall += need - use;
  }
  if (shortfall > player.tokens.gold) return null;
  pay.gold = shortfall;
  return pay;
}

export function canAfford(player: Pick<PlayerState, 'cards' | 'tokens'>, cardId: string): boolean {
  return computePayment(player, getCard(cardId)) !== null;
}

export function qualifyingNobles(state: GameState, player: PlayerState): string[] {
  const bonus = bonusesOf(player);
  return state.nobles.filter((id) => {
    const n = getNoble(id);
    return GEM_COLORS.every((c) => bonus[c] >= n.requires[c]);
  });
}

/** 현재 플레이어가 할 수 있는 행동이 하나라도 있는지 (없으면 패스 허용) */
export function hasLegalMove(state: GameState, player: PlayerState): boolean {
  if (GEM_COLORS.some((c) => state.bank[c] > 0)) return true;
  if (player.reserved.length < MAX_RESERVED) {
    for (const level of [1, 2, 3] as CardLevel[]) {
      if (state.decks[level].length > 0 || state.board[level].some(Boolean)) return true;
    }
  }
  for (const level of [1, 2, 3] as CardLevel[]) {
    for (const id of state.board[level]) if (id && canAfford(player, id)) return true;
  }
  return player.reserved.some((r) => canAfford(player, r.cardId));
}

/* ---------------- 행동 적용 ---------------- */

function fail(error: string): ActionResult {
  return { ok: false, error };
}

function addLog(state: GameState, playerId: string | null, text: string) {
  state.log.push({ turn: state.turn, playerId, text });
  if (state.log.length > 100) state.log.splice(0, state.log.length - 100);
}

function refill(state: GameState, level: CardLevel, index: number) {
  state.board[level][index] = state.decks[level].shift() ?? null;
}

function gemList(colors: TokenColor[]): string {
  return colors.map((c) => GEM_NAMES_KO[c]).join('·');
}

/** 메인 행동이 끝난 뒤: 토큰 10개 초과 → 반환 단계, 아니면 귀족 확인 */
function afterMainAction(state: GameState) {
  const player = state.players[state.currentPlayer];
  if (totalTokens(player.tokens) > MAX_TOKENS) {
    state.phase = 'discard';
    return;
  }
  checkNobles(state);
}

function checkNobles(state: GameState) {
  const player = state.players[state.currentPlayer];
  const q = qualifyingNobles(state, player);
  if (q.length === 0) return endTurn(state);
  if (q.length === 1) {
    awardNoble(state, q[0]);
    return endTurn(state);
  }
  state.phase = 'noble';
  state.pendingNobles = q;
}

function awardNoble(state: GameState, nobleId: string) {
  const player = state.players[state.currentPlayer];
  state.nobles = state.nobles.filter((id) => id !== nobleId);
  player.nobles.push(nobleId);
  state.pendingNobles = [];
  addLog(state, player.id, `${player.name} 님에게 귀족이 방문했습니다. (+${getNoble(nobleId).points}점)`);
}

function endTurn(state: GameState) {
  const n = state.players.length;
  const player = state.players[state.currentPlayer];
  if (!state.finalRound && pointsOf(player) >= WIN_POINTS) {
    state.finalRound = true;
    addLog(state, player.id, `${player.name} 님이 ${WIN_POINTS}점에 도달했습니다! 이번 라운드가 마지막입니다.`);
  }
  const next = (state.currentPlayer + 1) % n;
  if (state.finalRound && next === 0) {
    state.phase = 'ended';
    state.winners = decideWinners(state.players);
    const names = state.players.filter((p) => state.winners.includes(p.id)).map((p) => p.name);
    addLog(state, null, `게임 종료! 승자: ${names.join(', ')}`);
    return;
  }
  state.currentPlayer = next;
  state.phase = 'action';
  state.turn += 1;
}

/** 최고 점수, 동점이면 구매한 카드 수가 적은 쪽. 그래도 같으면 공동 승리. */
export function decideWinners(players: PlayerState[]): string[] {
  const ranked = players.map((p) => ({ id: p.id, pts: pointsOf(p), cards: p.cards.length }));
  const maxPts = Math.max(...ranked.map((r) => r.pts));
  const top = ranked.filter((r) => r.pts === maxPts);
  const minCards = Math.min(...top.map((r) => r.cards));
  return top.filter((r) => r.cards === minCards).map((r) => r.id);
}

export function applyAction(prev: GameState, playerId: string, action: GameAction): ActionResult {
  if (prev.phase === 'ended') return fail('게임이 이미 끝났습니다.');
  const current = prev.players[prev.currentPlayer];
  if (current.id !== playerId) return fail('지금은 내 차례가 아닙니다.');

  const state: GameState = structuredClone(prev);
  const player = state.players[state.currentPlayer];

  if (state.phase === 'discard') {
    if (action.type !== 'returnTokens') return fail('먼저 토큰을 10개로 맞춰 반납해야 합니다.');
    return doReturn(state, player, action.tokens);
  }
  if (state.phase === 'noble') {
    if (action.type !== 'chooseNoble') return fail('방문할 귀족을 먼저 골라야 합니다.');
    if (!state.pendingNobles.includes(action.nobleId)) return fail('선택할 수 없는 귀족입니다.');
    awardNoble(state, action.nobleId);
    endTurn(state);
    return { ok: true, state };
  }

  switch (action.type) {
    case 'takeDifferent':
      return doTakeDifferent(state, player, action.colors);
    case 'takeSame':
      return doTakeSame(state, player, action.color);
    case 'reserve':
      return doReserve(state, player, action.source);
    case 'buy':
      return doBuy(state, player, action.source);
    case 'pass':
      if (hasLegalMove(state, player)) return fail('할 수 있는 행동이 있으면 패스할 수 없습니다.');
      addLog(state, player.id, `${player.name} 님이 할 수 있는 행동이 없어 차례를 넘겼습니다.`);
      endTurn(state);
      return { ok: true, state };
    default:
      return fail('지금 할 수 없는 행동입니다.');
  }
}

function isGem(c: unknown): c is GemColor {
  return typeof c === 'string' && (GEM_COLORS as readonly string[]).includes(c);
}

function isLevel(l: unknown): l is CardLevel {
  return l === 1 || l === 2 || l === 3;
}

function doTakeDifferent(state: GameState, player: PlayerState, colors: GemColor[]): ActionResult {
  if (!Array.isArray(colors) || !colors.every(isGem)) return fail('잘못된 보석 색입니다.');
  if (new Set(colors).size !== colors.length) return fail('서로 다른 색을 골라야 합니다.');
  const available = GEM_COLORS.filter((c) => state.bank[c] > 0).length;
  const required = Math.min(3, available);
  if (required === 0) return fail('가져갈 수 있는 보석이 없습니다.');
  if (colors.length !== required) return fail(`서로 다른 색 보석 ${required}개를 골라야 합니다.`);
  for (const c of colors) if (state.bank[c] <= 0) return fail(`${GEM_NAMES_KO[c]} 토큰이 남아 있지 않습니다.`);
  for (const c of colors) {
    state.bank[c] -= 1;
    player.tokens[c] += 1;
  }
  addLog(state, player.id, `${player.name} 님이 보석을 가져갔습니다. (${gemList(colors)})`);
  afterMainAction(state);
  return { ok: true, state };
}

function doTakeSame(state: GameState, player: PlayerState, color: GemColor): ActionResult {
  if (!isGem(color)) return fail('잘못된 보석 색입니다.');
  if (state.bank[color] < 4) return fail('같은 색 2개는 그 색이 4개 이상 남아 있을 때만 가져갈 수 있습니다.');
  state.bank[color] -= 2;
  player.tokens[color] += 2;
  addLog(state, player.id, `${player.name} 님이 보석을 가져갔습니다. (${GEM_NAMES_KO[color]} 2개)`);
  afterMainAction(state);
  return { ok: true, state };
}

function doReserve(
  state: GameState,
  player: PlayerState,
  source: { from: 'board'; level: CardLevel; index: number } | { from: 'deck'; level: CardLevel },
): ActionResult {
  if (player.reserved.length >= MAX_RESERVED) return fail(`카드는 최대 ${MAX_RESERVED}장까지 예약할 수 있습니다.`);
  if (!source || !isLevel(source.level)) return fail('잘못된 카드 위치입니다.');
  let cardId: string | undefined;
  if (source.from === 'deck') {
    cardId = state.decks[source.level].shift();
    if (!cardId) return fail('덱에 남은 카드가 없습니다.');
    player.reserved.push({ cardId, fromDeck: true });
  } else if (source.from === 'board') {
    const id = state.board[source.level]?.[source.index];
    if (!id) return fail('그 자리에 카드가 없습니다.');
    cardId = id;
    player.reserved.push({ cardId, fromDeck: false });
    refill(state, source.level, source.index);
  } else {
    return fail('잘못된 카드 위치입니다.');
  }
  let gold = false;
  if (state.bank.gold > 0) {
    state.bank.gold -= 1;
    player.tokens.gold += 1;
    gold = true;
  }
  const where = source.from === 'deck' ? `레벨 ${source.level} 덱` : `레벨 ${source.level}`;
  addLog(state, player.id, `${player.name} 님이 ${where} 카드를 예약했습니다.${gold ? ' (골드 +1)' : ''}`);
  afterMainAction(state);
  return { ok: true, state };
}

function doBuy(
  state: GameState,
  player: PlayerState,
  source: { from: 'board'; level: CardLevel; index: number } | { from: 'reserved'; cardId: string },
): ActionResult {
  let cardId: string;
  if (source?.from === 'board') {
    if (!isLevel(source.level)) return fail('잘못된 카드 위치입니다.');
    const id = state.board[source.level]?.[source.index];
    if (!id) return fail('그 자리에 카드가 없습니다.');
    cardId = id;
  } else if (source?.from === 'reserved') {
    if (!player.reserved.some((r) => r.cardId === source.cardId)) return fail('내가 예약한 카드가 아닙니다.');
    cardId = source.cardId;
  } else {
    return fail('잘못된 카드 위치입니다.');
  }
  const card = getCard(cardId);
  const pay = computePayment(player, card);
  if (!pay) return fail('보석이 부족해 이 카드를 살 수 없습니다.');
  for (const c of TOKEN_COLORS) {
    player.tokens[c] -= pay[c];
    state.bank[c] += pay[c];
  }
  player.cards.push(cardId);
  if (source.from === 'board') refill(state, source.level, source.index);
  else player.reserved = player.reserved.filter((r) => r.cardId !== cardId);
  const extra = card.points > 0 ? ` (+${card.points}점)` : '';
  addLog(state, player.id, `${player.name} 님이 카드를 구매했습니다.${extra}`);
  afterMainAction(state);
  return { ok: true, state };
}

function doReturn(state: GameState, player: PlayerState, tokens: Partial<TokenMap>): ActionResult {
  const excess = totalTokens(player.tokens) - MAX_TOKENS;
  let sum = 0;
  for (const [c, v] of Object.entries(tokens ?? {})) {
    if (!(TOKEN_COLORS as readonly string[]).includes(c)) return fail('잘못된 토큰 색입니다.');
    if (!Number.isInteger(v) || (v as number) < 0) return fail('잘못된 반납 개수입니다.');
    if ((v as number) > player.tokens[c as TokenColor]) return fail('가지고 있는 것보다 많이 반납할 수 없습니다.');
    sum += v as number;
  }
  if (sum !== excess) return fail(`토큰 ${excess}개를 반납해야 합니다.`);
  const returned: TokenColor[] = [];
  for (const [c, v] of Object.entries(tokens) as [TokenColor, number][]) {
    player.tokens[c] -= v;
    state.bank[c] += v;
    if (v > 0) returned.push(c);
  }
  addLog(state, player.id, `${player.name} 님이 토큰 ${excess}개를 반납했습니다. (${gemList(returned)})`);
  checkNobles(state);
  return { ok: true, state };
}
