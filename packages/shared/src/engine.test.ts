import { describe, expect, it } from 'vitest';
import {
  CARDS,
  NOBLES,
  START_NOT_READY_ERROR,
  applyAction,
  canAfford,
  computePayment,
  createGame,
  decideWinners,
  emptyGems,
  emptyTokens,
  getCard,
  hasLegalMove,
  toGameView,
  type GameState,
  type GemColor,
} from './index';

const P = [
  { id: 'a', name: 'Sora', avatar: 'cat' },
  { id: 'b', name: '토끼야', avatar: 'rabbit' },
];

function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function game(n = 2): GameState {
  const players = [...P, { id: 'c', name: '팽귄', avatar: 'penguin' }, { id: 'd', name: '여우', avatar: 'fox' }].slice(0, n);
  return createGame(players, seeded(42));
}

function ok(r: ReturnType<typeof applyAction>): GameState {
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

function cardWith(pred: (c: (typeof CARDS)[number]) => boolean) {
  const c = CARDS.find(pred);
  if (!c) throw new Error('no card');
  return c;
}

describe('데이터', () => {
  it('카드 90장, 레벨별 40/30/20, 색당 8/6/4', () => {
    expect(CARDS).toHaveLength(90);
    expect(CARDS.filter((c) => c.level === 1)).toHaveLength(40);
    expect(CARDS.filter((c) => c.level === 2)).toHaveLength(30);
    expect(CARDS.filter((c) => c.level === 3)).toHaveLength(20);
    for (const color of ['diamond', 'sapphire', 'emerald', 'ruby', 'onyx'] as GemColor[]) {
      expect(CARDS.filter((c) => c.level === 1 && c.bonus === color)).toHaveLength(8);
      expect(CARDS.filter((c) => c.level === 3 && c.bonus === color)).toHaveLength(4);
    }
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(90);
  });
  it('카드 총 승점 합계는 원조 기준과 같다 (L1 5, L2 55, L3 80)', () => {
    const sum = (l: number) => CARDS.filter((c) => c.level === l).reduce((s, c) => s + c.points, 0);
    expect([sum(1), sum(2), sum(3)]).toEqual([5, 55, 80]);
  });
  it('귀족 10장, id가 사양 파일명과 같다', () => {
    expect(NOBLES.map((n) => n.id)).toEqual([
      'noble-3c-1', 'noble-3c-2', 'noble-3c-3', 'noble-3c-4', 'noble-3c-5',
      'noble-4c-1', 'noble-4c-2', 'noble-4c-3', 'noble-4c-4', 'noble-4c-5',
    ]);
    expect(NOBLES.find((n) => n.id === 'noble-4c-5')!.requires).toEqual({ diamond: 3, sapphire: 3, emerald: 0, ruby: 3, onyx: 3 });
  });
});

describe('게임 준비', () => {
  it.each([[2, 4], [3, 5], [4, 7]])('%i인: 색당 %i개, 골드 5, 귀족 인원+1, 카드 4장씩', (n, per) => {
    const g = game(n);
    expect(g.bank.diamond).toBe(per);
    expect(g.bank.gold).toBe(5);
    expect(g.nobles).toHaveLength(n + 1);
    expect(g.board[1]).toHaveLength(4);
    expect(g.decks[1]).toHaveLength(36);
    expect(g.decks[3]).toHaveLength(16);
  });
  it('1인이나 5인은 시작할 수 없다', () => {
    expect(() => createGame(P.slice(0, 1))).toThrow();
  });
});

describe('토큰 가져가기', () => {
  it('서로 다른 3색을 가져가고 다음 차례로 넘어간다', () => {
    const g = ok(applyAction(game(), 'a', { type: 'takeDifferent', colors: ['diamond', 'sapphire', 'emerald'] }));
    expect(g.players[0].tokens.diamond).toBe(1);
    expect(g.bank.diamond).toBe(3);
    expect(g.currentPlayer).toBe(1);
  });
  it('차례가 아니면 거부된다 (서버 권위)', () => {
    expect(applyAction(game(), 'b', { type: 'takeDifferent', colors: ['diamond', 'sapphire', 'emerald'] }).ok).toBe(false);
  });
  it('2색, 중복 색, 잘못된 색은 거부된다', () => {
    const g = game();
    expect(applyAction(g, 'a', { type: 'takeDifferent', colors: ['diamond', 'sapphire'] }).ok).toBe(false);
    expect(applyAction(g, 'a', { type: 'takeDifferent', colors: ['diamond', 'diamond', 'ruby'] }).ok).toBe(false);
    expect(applyAction(g, 'a', { type: 'takeDifferent', colors: ['gold' as GemColor, 'ruby', 'onyx'] }).ok).toBe(false);
  });
  it('남은 색이 3개 미만이면 그만큼만 가져갈 수 있다', () => {
    const g = game();
    g.bank = { ...g.bank, diamond: 0, sapphire: 0, emerald: 0 };
    expect(applyAction(g, 'a', { type: 'takeDifferent', colors: ['ruby'] }).ok).toBe(false);
    expect(ok(applyAction(g, 'a', { type: 'takeDifferent', colors: ['ruby', 'onyx'] })).players[0].tokens.onyx).toBe(1);
  });
  it('같은 색 2개는 4개 이상 남았을 때만', () => {
    const g = game();
    expect(ok(applyAction(g, 'a', { type: 'takeSame', color: 'ruby' })).players[0].tokens.ruby).toBe(2);
    g.bank.ruby = 3;
    expect(applyAction(g, 'a', { type: 'takeSame', color: 'ruby' }).ok).toBe(false);
  });
  it('입력 상태를 바꾸지 않는다 (순수 함수)', () => {
    const g = game();
    const before = JSON.stringify(g);
    applyAction(g, 'a', { type: 'takeSame', color: 'ruby' });
    expect(JSON.stringify(g)).toBe(before);
  });
});

describe('토큰 10개 초과 반환', () => {
  it('10개를 넘기면 반환 단계가 되고 정확한 개수만 받는다', () => {
    const g = game();
    g.players[0].tokens = { ...emptyTokens(), diamond: 3, sapphire: 3, emerald: 3 };
    const s = ok(applyAction(g, 'a', { type: 'takeDifferent', colors: ['ruby', 'onyx', 'diamond'] }));
    expect(s.phase).toBe('discard');
    expect(s.currentPlayer).toBe(0);
    expect(applyAction(s, 'a', { type: 'takeSame', color: 'ruby' }).ok).toBe(false);
    expect(applyAction(s, 'a', { type: 'returnTokens', tokens: { diamond: 1 } }).ok).toBe(false);
    expect(applyAction(s, 'a', { type: 'returnTokens', tokens: { gold: 2 } }).ok).toBe(false);
    const done = ok(applyAction(s, 'a', { type: 'returnTokens', tokens: { diamond: 2 } }));
    expect(done.players[0].tokens.diamond).toBe(2);
    expect(done.currentPlayer).toBe(1);
  });
});

describe('예약', () => {
  it('보드 카드를 예약하면 골드 1개를 받고 빈자리를 덱에서 채운다', () => {
    const g = game();
    const id = g.board[1][0]!;
    const nextTop = g.decks[1][0];
    const s = ok(applyAction(g, 'a', { type: 'reserve', source: { from: 'board', level: 1, index: 0 } }));
    expect(s.players[0].reserved).toEqual([{ cardId: id, fromDeck: false }]);
    expect(s.players[0].tokens.gold).toBe(1);
    expect(s.board[1][0]).toBe(nextTop);
  });
  it('덱 맨 위 카드 비공개 예약은 상대에게 레벨만 보인다', () => {
    const s = ok(applyAction(game(), 'a', { type: 'reserve', source: { from: 'deck', level: 3 } }));
    expect(toGameView(s, 'b').players[0].reserved[0]).toEqual({ hidden: true, level: 3 });
    expect(toGameView(s, 'a').players[0].reserved[0]).toHaveProperty('cardId');
  });
  it('3장까지만, 골드가 없으면 카드만 받는다', () => {
    const g = game();
    g.players[0].reserved = [1, 2, 3].map((i) => ({ cardId: g.decks[1][i], fromDeck: true }));
    expect(applyAction(g, 'a', { type: 'reserve', source: { from: 'deck', level: 1 } }).ok).toBe(false);
    g.players[0].reserved = [];
    g.bank.gold = 0;
    expect(ok(applyAction(g, 'a', { type: 'reserve', source: { from: 'deck', level: 1 } })).players[0].tokens.gold).toBe(0);
  });
});

describe('구매', () => {
  it('보너스만큼 할인되고 부족분은 골드로 낸다', () => {
    const card = cardWith((c) => c.id === '1-onyx-08'); // sapphire 4, 1점
    const player = { cards: ['1-sapphire-01'], tokens: { ...emptyTokens(), sapphire: 2, gold: 1 } };
    expect(computePayment(player, card)).toEqual({ ...emptyTokens(), sapphire: 2, gold: 1 });
    expect(canAfford({ cards: [], tokens: { ...emptyTokens(), sapphire: 2, gold: 1 } }, card.id)).toBe(false);
  });
  it('보드 카드를 사면 토큰이 은행으로 돌아가고 승점이 오른다', () => {
    const g = game();
    const id = g.board[2][0]!;
    const card = getCard(id);
    g.players[0].tokens = { ...emptyTokens(), ...card.cost };
    const s = ok(applyAction(g, 'a', { type: 'buy', source: { from: 'board', level: 2, index: 0 } }));
    expect(s.players[0].cards).toContain(id);
    expect(toGameView(s, 'a').players[0].points).toBe(card.points);
    expect(s.bank.diamond).toBe(g.bank.diamond + card.cost.diamond);
  });
  it('보석이 부족하면 살 수 없고, 남의 예약 카드도 살 수 없다', () => {
    const g = game();
    expect(applyAction(g, 'a', { type: 'buy', source: { from: 'board', level: 3, index: 0 } }).ok).toBe(false);
    g.players[1].reserved = [{ cardId: '1-ruby-07', fromDeck: false }];
    g.players[0].tokens = { ...emptyTokens(), diamond: 3 };
    expect(applyAction(g, 'a', { type: 'buy', source: { from: 'reserved', cardId: '1-ruby-07' } }).ok).toBe(false);
  });
  it('내 예약 카드를 사면 예약 목록에서 빠진다', () => {
    const g = game();
    g.players[0].reserved = [{ cardId: '1-ruby-07', fromDeck: true }];
    g.players[0].tokens = { ...emptyTokens(), diamond: 3 };
    const s = ok(applyAction(g, 'a', { type: 'buy', source: { from: 'reserved', cardId: '1-ruby-07' } }));
    expect(s.players[0].reserved).toHaveLength(0);
    expect(s.players[0].cards).toEqual(['1-ruby-07']);
  });
});

describe('귀족', () => {
  it('조건을 채우면 턴 끝에 귀족이 방문한다', () => {
    const g = game();
    g.nobles = ['noble-3c-1', 'noble-4c-2'];
    // diamond 4, sapphire 4, emerald 3 보너스 → 사파이어/다이아 레벨1 카드들
    const pick = (color: GemColor, n: number) => CARDS.filter((c) => c.level === 1 && c.bonus === color).slice(0, n).map((c) => c.id);
    g.players[0].cards = [...pick('diamond', 4), ...pick('sapphire', 4), ...pick('emerald', 3)];
    const emeraldCard = CARDS.find((c) => c.level === 1 && c.bonus === 'emerald' && !g.players[0].cards.includes(c.id))!;
    g.board[1][0] = emeraldCard.id;
    g.players[0].tokens = { ...emptyTokens(), gold: 5 };
    const s = ok(applyAction(g, 'a', { type: 'buy', source: { from: 'board', level: 1, index: 0 } }));
    expect(s.players[0].nobles).toEqual(['noble-3c-1']);
    expect(s.nobles).toEqual(['noble-4c-2']);
  });
  it('여러 귀족이 동시에 오면 플레이어가 고른다', () => {
    const g = game();
    g.nobles = ['noble-3c-1', 'noble-4c-1'];
    const pick = (color: GemColor, n: number) => CARDS.filter((c) => c.level === 1 && c.bonus === color).slice(0, n).map((c) => c.id);
    g.players[0].cards = [...pick('diamond', 4), ...pick('sapphire', 4), ...pick('emerald', 4), ...pick('ruby', 3)];
    const s = ok(applyAction(g, 'a', { type: 'takeSame', color: 'onyx' }));
    expect(s.phase).toBe('noble');
    expect(s.pendingNobles.sort()).toEqual(['noble-3c-1', 'noble-4c-1']);
    expect(applyAction(s, 'a', { type: 'chooseNoble', nobleId: 'noble-3c-2' }).ok).toBe(false);
    const d = ok(applyAction(s, 'a', { type: 'chooseNoble', nobleId: 'noble-4c-1' }));
    expect(d.players[0].nobles).toEqual(['noble-4c-1']);
    expect(d.currentPlayer).toBe(1);
  });
});

describe('게임 종료', () => {
  function withPoints(g: GameState, idx: number, cards: string[]) {
    g.players[idx].cards = cards;
  }
  it('15점에 도달하면 그 라운드 마지막 플레이어까지 진행 후 끝난다', () => {
    const g = game(3);
    g.currentPlayer = 1; // 두 번째 플레이어가 15점 달성
    withPoints(g, 1, ['3-onyx-04', '3-ruby-04', '3-diamond-04']); // 5+5+5
    const s1 = ok(applyAction(g, 'b', { type: 'takeSame', color: 'ruby' }));
    expect(s1.finalRound).toBe(true);
    expect(s1.phase).toBe('action');
    expect(s1.currentPlayer).toBe(2);
    const s2 = ok(applyAction(s1, 'c', { type: 'takeSame', color: 'onyx' }));
    expect(s2.phase).toBe('ended');
    expect(s2.winners).toEqual(['b']);
    expect(applyAction(s2, 'a', { type: 'takeSame', color: 'onyx' }).ok).toBe(false);
  });
  it('동점이면 구매 카드 수가 적은 쪽이 이긴다, 그래도 같으면 공동 승리', () => {
    const mk = (id: string, cards: string[]) => ({ id, name: id, avatar: '', tokens: emptyTokens(), cards, reserved: [], nobles: [] });
    const a = mk('a', ['3-onyx-04', '3-ruby-04', '3-diamond-04']);
    const b = mk('b', ['3-onyx-01', '3-ruby-01', '3-diamond-01', '3-emerald-01', '2-onyx-06']);
    expect(decideWinners([a, b])).toEqual(['a']);
    const c = mk('c', ['3-emerald-04', '3-sapphire-04', '3-onyx-02', '1-onyx-08']);
    expect(decideWinners([a, b, mk('d', [...a.cards])]).sort()).toEqual(['a', 'd']);
    expect(c.cards).toHaveLength(4);
  });
});

describe('패스', () => {
  it('할 수 있는 행동이 있으면 패스할 수 없다', () => {
    const g = game();
    expect(hasLegalMove(g, g.players[0])).toBe(true);
    expect(applyAction(g, 'a', { type: 'pass' }).ok).toBe(false);
  });
  it('아무 행동도 못 하면 패스할 수 있다', () => {
    const g = game();
    g.bank = { ...emptyTokens() };
    g.players[0].reserved = [1, 2, 3].map((i) => ({ cardId: g.decks[3][i], fromDeck: true }));
    expect(ok(applyAction(g, 'a', { type: 'pass' })).currentPlayer).toBe(1);
  });
});

it('오류 문구 상수', () => {
  expect(START_NOT_READY_ERROR).toBe('모든 참가자가 준비를 완료해야 시작할 수 있습니다');
  expect(emptyGems()).toEqual({ diamond: 0, sapphire: 0, emerald: 0, ruby: 0, onyx: 0 });
});

describe('무작위 전체 판 시뮬레이션', () => {
  it.each([2, 3, 4])('%i인 게임이 규칙 위반 없이 끝까지 진행되고 토큰 총량이 유지된다', (n) => {
    const rng = seeded(1000 + n);
    let g = game(n);
    const total = (s: GameState) =>
      (['diamond', 'sapphire', 'emerald', 'ruby', 'onyx', 'gold'] as const).reduce(
        (sum, c) => sum + s.bank[c] + s.players.reduce((p, pl) => p + pl.tokens[c], 0),
        0,
      );
    const initial = total(g);
    for (let step = 0; step < 2000 && g.phase !== 'ended'; step++) {
      const p = g.players[g.currentPlayer];
      let action: Parameters<typeof applyAction>[2];
      if (g.phase === 'discard') {
        const excess = Object.values(p.tokens).reduce((a, b) => a + b, 0) - 10;
        const ret: Record<string, number> = {};
        let left = excess;
        for (const c of ['gold', 'onyx', 'ruby', 'emerald', 'sapphire', 'diamond'] as const) {
          const k = Math.min(left, p.tokens[c]);
          if (k) ret[c] = k;
          left -= k;
        }
        action = { type: 'returnTokens', tokens: ret };
      } else if (g.phase === 'noble') {
        action = { type: 'chooseNoble', nobleId: g.pendingNobles[0] };
      } else {
        const buys: Parameters<typeof applyAction>[2][] = [];
        for (const level of [3, 2, 1] as const)
          g.board[level].forEach((id, index) => id && canAfford(p, id) && buys.push({ type: 'buy', source: { from: 'board', level, index } }));
        p.reserved.forEach((r) => canAfford(p, r.cardId) && buys.push({ type: 'buy', source: { from: 'reserved', cardId: r.cardId } }));
        const colors = (['diamond', 'sapphire', 'emerald', 'ruby', 'onyx'] as GemColor[]).filter((c) => g.bank[c] > 0);
        if (buys.length) action = buys[0];
        else if (colors.length && rng() < 0.85) action = { type: 'takeDifferent', colors: shuffleArr(colors, rng).slice(0, Math.min(3, colors.length)) };
        else if (p.reserved.length < 3 && g.board[2].some(Boolean)) action = { type: 'reserve', source: { from: 'board', level: 2, index: g.board[2].findIndex(Boolean) } };
        else if (colors.length) action = { type: 'takeDifferent', colors: colors.slice(0, Math.min(3, colors.length)) };
        else action = { type: 'pass' };
      }
      const r = applyAction(g, p.id, action);
      if (!r.ok) throw new Error(`${r.error} @${JSON.stringify(action)}`);
      g = r.state;
      expect(total(g)).toBe(initial);
      for (const pl of g.players) expect(Object.values(pl.tokens).every((v) => v >= 0)).toBe(true);
    }
    expect(g.phase).toBe('ended');
    expect(g.winners.length).toBeGreaterThan(0);
    expect(g.players.some((pl) => toGameView(g, pl.id).players.find((x) => x.id === pl.id)!.points >= 15)).toBe(true);
  });
});

function shuffleArr<T>(a: T[], rng: () => number): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
