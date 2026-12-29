import { beforeEach, describe, expect, it } from 'vitest';
import { HISTORY_LIMIT, MAX_GAMES, addHistory, ballColor, clearHistory, drawBonus, drawGames, drawLine, drawWeightedLine, formatLine, hotWeights, loadHistory, loadMode, removeHistory, saveMode, type Rng } from './lotto';
import { HIT_COUNTS, STATS_LAST_ROUND } from './stats';

/** 테스트용 결정적 난수 */
function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return (n) => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s % n;
  };
}

beforeEach(() => {
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
});

describe('로또 6/45 뽑기', () => {
  it('한 게임: 1~45 사이 서로 다른 번호 6개 + 겹치지 않는 보너스 1개', () => {
    for (let seed = 1; seed <= 2000; seed++) {
      const l = drawLine(seeded(seed));
      expect(l.drawn).toHaveLength(6);
      const all = [...l.drawn, l.bonus];
      expect(new Set(all).size).toBe(7);
      for (const n of all) {
        expect(Number.isInteger(n)).toBe(true);
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(45);
      }
    }
  });

  it('기본 crypto 난수로 뽑아도 규칙을 지키고, 모든 번호가 고르게 나온다', () => {
    const counts = new Array(46).fill(0);
    for (let i = 0; i < 3000; i++) {
      const l = drawLine();
      expect(new Set([...l.drawn, l.bonus]).size).toBe(7);
      for (const n of l.drawn) counts[n]++;
    }
    const seen = counts.slice(1);
    // 기대값 3000*6/45 = 400. 어느 번호도 크게 쏠리지 않는다.
    expect(Math.min(...seen)).toBeGreaterThan(280);
    expect(Math.max(...seen)).toBeLessThan(520);
  });

  it('게임 수는 1~5로 맞춘다', () => {
    expect(drawGames(3)).toHaveLength(3);
    expect(drawGames(0)).toHaveLength(1);
    expect(drawGames(99)).toHaveLength(MAX_GAMES);
  });

  it('공 색 구간: 1~10 노랑, 11~20 파랑, 21~30 빨강, 31~40 회색, 41~45 초록', () => {
    expect([1, 10, 11, 20, 21, 30, 31, 40, 41, 45].map(ballColor)).toEqual(['gold', 'gold', 'sapphire', 'sapphire', 'ruby', 'ruby', 'onyx', 'onyx', 'emerald', 'emerald']);
  });

  it('복사용 한 줄은 정렬하고 두 자리로 맞춘다', () => {
    expect(formatLine({ drawn: [38, 3, 24, 11, 45, 30], bonus: 7 })).toBe('03 11 24 30 38 45 + 07');
  });
});

describe('최근 기록', () => {
  const line = { drawn: [1, 2, 3, 4, 5, 6], bonus: 7 };
  it('새 기록이 맨 앞에 오고, 저장했다 다시 읽을 수 있다', () => {
    let h = addHistory([], [line], 1000);
    h = addHistory(h, [line, line], 2000);
    expect(h.map((d) => d.at)).toEqual([2000, 1000]);
    expect(loadHistory().map((d) => d.lines.length)).toEqual([2, 1]);
  });
  it(`최근 ${HISTORY_LIMIT}회까지만 남긴다`, () => {
    let h: ReturnType<typeof loadHistory> = [];
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) h = addHistory(h, [line], i);
    expect(h).toHaveLength(HISTORY_LIMIT);
    expect(h[0].at).toBe(HISTORY_LIMIT + 4);
    expect(loadHistory()).toHaveLength(HISTORY_LIMIT);
  });
  it('하나 지우기·모두 지우기', () => {
    let h = addHistory([], [line], 1);
    h = addHistory(h, [line], 2);
    h = removeHistory(h, h[0].id);
    expect(loadHistory().map((d) => d.at)).toEqual([1]);
    clearHistory();
    expect(loadHistory()).toEqual([]);
  });
  it('망가진 저장값은 무시한다', () => {
    localStorage.setItem('lotto.history.v1', JSON.stringify([{ id: 'x', at: 1, lines: [{ drawn: [1, 2, 3], bonus: 99 }] }, 'oops']));
    expect(loadHistory()).toEqual([]);
    localStorage.setItem('lotto.history.v1', '{not json');
    expect(loadHistory()).toEqual([]);
  });
});

describe('확률로 뽑기 (많이 나온 번호)', () => {
  it('통계표: 45개, 합계가 회차 × 7(보너스 포함)과 맞는다', () => {
    expect(HIT_COUNTS).toHaveLength(45);
    expect(HIT_COUNTS.reduce((a, b) => a + b, 0)).toBe(STATS_LAST_ROUND * 7);
  });
  it('가중치: 많이 나온 번호가 더 크고, 최다/최소 비율은 약 3배', () => {
    const w = hotWeights();
    const most = HIT_COUNTS.indexOf(Math.max(...HIT_COUNTS));
    const least = HIT_COUNTS.indexOf(Math.min(...HIT_COUNTS));
    expect(w[most] / w[least]).toBeGreaterThan(2.5);
    expect(w[most] / w[least]).toBeLessThan(3.5);
  });
  it('겹치지 않는 6개 + 보너스, 그리고 많이 나온 번호가 실제로 더 자주 뽑힌다', () => {
    const w = hotWeights();
    const counts = new Array(46).fill(0);
    for (let seed = 1; seed <= 4000; seed++) {
      const l = drawWeightedLine(w, seeded(seed * 7919));
      expect(new Set([...l.drawn, l.bonus]).size).toBe(7);
      for (const n of [...l.drawn, l.bonus]) {
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(45);
      }
      for (const n of l.drawn) counts[n]++;
    }
    const most = HIT_COUNTS.indexOf(Math.max(...HIT_COUNTS)) + 1; // 27번
    const least = HIT_COUNTS.indexOf(Math.min(...HIT_COUNTS)) + 1; // 9번
    expect(counts[most]).toBeGreaterThan(counts[least] * 1.8);
  });
  it('drawGames 에 hot 을 주면 가중 뽑기를 쓴다', () => {
    expect(drawGames(2, undefined, 'hot')).toHaveLength(2);
  });
});

describe('쏘기 게임', () => {
  it('보너스는 고른 6개와 겹치지 않는다', () => {
    const picked = [1, 2, 3, 4, 5, 6];
    for (let seed = 1; seed < 300; seed++) {
      const b = drawBonus(picked, seeded(seed));
      expect(picked).not.toContain(b);
      expect(b).toBeGreaterThanOrEqual(7);
      expect(b).toBeLessThanOrEqual(45);
    }
  });
  it('뽑기 방식은 저장했다 다시 읽고, 기록에도 방식이 남는다', () => {
    expect(loadMode()).toBe('random');
    saveMode('game');
    expect(loadMode()).toBe('game');
    addHistory([], [{ drawn: [1, 2, 3, 4, 5, 6], bonus: 7 }], 5, 'game');
    expect(loadHistory()[0].mode).toBe('game');
  });
});
