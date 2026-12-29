/**
 * 로또 번호 뽑기 (한국 로또 6/45 방식): 1~45 중 서로 다른 번호 6개 + 보너스 1개.
 * 서버 없이 브라우저 안에서만 돌고, 최근 뽑은 기록은 localStorage에 남긴다.
 */
import type { TokenColor } from '@splender/shared';
import { HIT_COUNTS } from './stats';

export const LOTTO_MAX = 45;
export const LOTTO_PICK = 6;
export const MAX_GAMES = 5;
export const HISTORY_LIMIT = 20;
const HISTORY_KEY = 'lotto.history.v1';
const GAMES_KEY = 'lotto.games.v1';
const MODE_KEY = 'lotto.mode.v1';

/** 뽑기 방식: 무작위 / 많이 나온 번호일수록 잘 뽑힘 / 직접 쏴서 고르는 게임 */
export type LottoMode = 'random' | 'hot' | 'game';
export const LOTTO_MODES: LottoMode[] = ['random', 'hot', 'game'];

/** 0 이상 n 미만의 정수 하나. 기본은 crypto 난수(쏠림 없이 거절 샘플링). */
export type Rng = (n: number) => number;

export const cryptoRng: Rng = (n) => {
  const c = globalThis.crypto;
  if (!c?.getRandomValues) return Math.floor(Math.random() * n);
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) {
    c.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % n;
  }
};

export interface LottoLine {
  /** 뽑힌 순서 그대로의 번호 6개 */
  drawn: number[];
  bonus: number;
}

/** 한 게임: 1~45를 섞어 앞에서 7개를 꺼낸다 (앞 6개 = 번호, 7번째 = 보너스) */
export function drawLine(rng: Rng = cryptoRng): LottoLine {
  const pool = Array.from({ length: LOTTO_MAX }, (_, i) => i + 1);
  const out: number[] = [];
  for (let i = 0; i <= LOTTO_PICK; i++) {
    const k = i + rng(pool.length - i);
    [pool[i], pool[k]] = [pool[k], pool[i]];
    out.push(pool[i]);
  }
  return { drawn: out.slice(0, LOTTO_PICK), bonus: out[LOTTO_PICK] };
}

/**
 * '많이 나온 번호' 가중치: 지금까지 나온 횟수가 많을수록 더 잘 뽑히게 한다.
 * 횟수 차이가 크지 않아서(167~218회) 그대로 쓰면 무작위와 거의 같으므로 4제곱으로 키운다.
 * 그래서 가장 많이 나온 번호는 가장 적게 나온 번호보다 약 3배 잘 뽑힌다. (실제 당첨 확률과는 상관없다)
 */
export const HOT_POWER = 4;
export function hotWeights(counts: readonly number[] = HIT_COUNTS): number[] {
  const min = Math.min(...counts);
  return counts.map((c) => Math.max(1, Math.round((c / min) ** HOT_POWER * 100)));
}

/** 가중치대로 겹치지 않게 7개 (앞 6개 번호 + 보너스) */
export function drawWeightedLine(weights: readonly number[] = hotWeights(), rng: Rng = cryptoRng): LottoLine {
  const w = [...weights];
  const out: number[] = [];
  for (let k = 0; k <= LOTTO_PICK; k++) {
    const total = w.reduce((a, b) => a + b, 0);
    let r = rng(total);
    let i = 0;
    while (r >= w[i]) r -= w[i++];
    out.push(i + 1);
    w[i] = 0;
  }
  return { drawn: out.slice(0, LOTTO_PICK), bonus: out[LOTTO_PICK] };
}

export const clampGames = (count: number) => Math.min(MAX_GAMES, Math.max(1, Math.floor(count) || 1));

export function drawGames(count: number, rng: Rng = cryptoRng, mode: Exclude<LottoMode, 'game'> = 'random'): LottoLine[] {
  const weights = mode === 'hot' ? hotWeights() : null;
  return Array.from({ length: clampGames(count) }, () => (weights ? drawWeightedLine(weights, rng) : drawLine(rng)));
}

/** 쏘기 게임: 이미 고른 번호를 뺀 나머지에서 보너스 1개를 무작위로 */
export function drawBonus(picked: number[], rng: Rng = cryptoRng): number {
  const rest = Array.from({ length: LOTTO_MAX }, (_, i) => i + 1).filter((n) => !picked.includes(n));
  return rest[rng(rest.length)];
}

export const sorted = (nums: number[]) => [...nums].sort((a, b) => a - b);

/** 실제 로또 공 색 구간을 보석 색으로: 1~10 노랑, 11~20 파랑, 21~30 빨강, 31~40 회색, 41~45 초록 */
export function ballColor(n: number): TokenColor {
  if (n <= 10) return 'gold';
  if (n <= 20) return 'sapphire';
  if (n <= 30) return 'ruby';
  if (n <= 40) return 'onyx';
  return 'emerald';
}

/** 복사용 한 줄: "03 11 24 30 38 45 + 07" */
export function formatLine(line: LottoLine): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${sorted(line.drawn).map(pad).join(' ')} + ${pad(line.bonus)}`;
}

export interface LottoDraw {
  id: string;
  at: number;
  lines: LottoLine[];
  /** 예전 기록에는 없다 (무작위로 본다) */
  mode?: LottoMode;
}

function isLine(v: unknown): v is LottoLine {
  const l = v as LottoLine;
  const ok = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= LOTTO_MAX;
  return !!l && Array.isArray(l.drawn) && l.drawn.length === LOTTO_PICK && l.drawn.every(ok) && ok(l.bonus);
}

export function loadHistory(): LottoDraw[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((d) => d && typeof d.id === 'string' && typeof d.at === 'number' && Array.isArray(d.lines) && d.lines.length > 0 && d.lines.every(isLine))
      .slice(0, HISTORY_LIMIT);
  } catch {
    return [];
  }
}

function saveHistory(list: LottoDraw[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {
    /* 저장 못 해도 이번 화면에서는 보인다 */
  }
}

/** 새 기록을 맨 앞에 넣고 최근 20회까지만 남긴다 */
export function addHistory(list: LottoDraw[], lines: LottoLine[], at = Date.now(), mode: LottoMode = 'random'): LottoDraw[] {
  const next = [{ id: `${at.toString(36)}-${Math.random().toString(36).slice(2, 7)}`, at, lines, mode }, ...list].slice(0, HISTORY_LIMIT);
  saveHistory(next);
  return next;
}

export function removeHistory(list: LottoDraw[], id: string): LottoDraw[] {
  const next = list.filter((d) => d.id !== id);
  saveHistory(next);
  return next;
}

export function clearHistory(): LottoDraw[] {
  saveHistory([]);
  return [];
}

export function loadGameCount(): number {
  try {
    const n = Number(localStorage.getItem(GAMES_KEY));
    return n >= 1 && n <= MAX_GAMES ? n : 1;
  } catch {
    return 1;
  }
}

export function saveGameCount(n: number) {
  try {
    localStorage.setItem(GAMES_KEY, String(n));
  } catch {
    /* 무시 */
  }
}

export function loadMode(): LottoMode {
  try {
    const v = localStorage.getItem(MODE_KEY);
    return v === 'hot' || v === 'game' ? v : 'random';
  } catch {
    return 'random';
  }
}

export function saveMode(m: LottoMode) {
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch {
    /* 무시 */
  }
}
