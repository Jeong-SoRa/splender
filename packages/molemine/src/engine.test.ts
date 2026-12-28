import { describe, expect, it } from 'vitest';
import {
  applyAction,
  blastTargets,
  breakTargets,
  buildDeck,
  createGame,
  distinctRotations,
  key,
  legalPlacements,
  moleCount,
  peekTargets,
  ranking,
  reachable,
  repairTargets,
  toMineView,
  type Card,
  type MineAction,
  type MineState,
  type ShapeKey,
} from './index';

const players = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatar: 'avatar-01' }));

function give(s: MineState, i: number, card: Card) {
  s.players[i].hand.unshift(card);
  return card.id;
}
const path = (shape: ShapeKey, id = `t-${shape}-${Math.random()}`): Card => ({ id, kind: 'path', shape });

function act(s: MineState, a: MineAction, actor = s.current): MineState {
  const r = applyAction(s, actor, a);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}
/** 현재 차례 사람이 길 카드를 놓게 한다 */
function place(s: MineState, shape: ShapeKey, x: number, y: number, rot = 0): MineState {
  const id = give(s, s.current, path(shape));
  return act(s, { type: 'path', cardId: id, x, y, rot });
}
function setGold(s: MineState, goal: number) {
  s.goals.forEach((g, i) => (g.content = i === goal ? 'gold' : 'stone'));
}
function cardsTotal(s: MineState) {
  const onBoard = Object.values(s.board).filter((t) => t.kind === 'path').length;
  return s.deck.length + s.players.reduce((a, p) => a + p.hand.length, 0) + onBoard + s.discards;
}

describe('준비', () => {
  it('덱은 길 36 + 행동 26 = 62장', () => {
    const d = buildDeck();
    expect(d).toHaveLength(62);
    expect(d.filter((c) => c.kind === 'path')).toHaveLength(36);
    expect(new Set(d.map((c) => c.id)).size).toBe(62);
  });
  it.each([3, 4, 5, 6, 7, 8])('%i인: 역할·손패·목표', (n) => {
    const s = createGame(players(n), 42);
    const moles = s.players.filter((p) => p.role === 'mole').length + (s.leftoverRole === 'mole' ? 1 : 0);
    expect(moles).toBe(moleCount(n));
    s.players.forEach((p) => expect(p.hand).toHaveLength(n <= 5 ? 6 : 5));
    expect(s.goals.filter((g) => g.content === 'gold')).toHaveLength(1);
    expect(s.board[key(0, 0)]).toEqual({ kind: 'start' });
    expect(cardsTotal(s)).toBe(62);
  });
  it('인원이 맞지 않으면 시작할 수 없다', () => {
    expect(() => createGame(players(2))).toThrow();
    expect(() => createGame(players(9))).toThrow();
  });
  it('회전해도 같은 모양은 한 번만 센다', () => {
    expect(distinctRotations('cross')).toEqual([0]);
    expect(distinctRotations('straight')).toEqual([0, 1]);
    expect(distinctRotations('corner')).toHaveLength(4);
  });
});

describe('길 연결 판정', () => {
  it('출발 칸 위에 곧은 길은 세로로만 놓인다', () => {
    const s = createGame(players(4), 1);
    expect(legalPlacements(s, 'straight', 0)).toContainEqual({ x: 0, y: 1 });
    expect(legalPlacements(s, 'straight', 1)).not.toContainEqual({ x: 0, y: 1 });
    // 출발 칸 옆(가로 곧은 길)
    expect(legalPlacements(s, 'straight', 1)).toContainEqual({ x: 1, y: 0 });
  });
  it('떨어진 곳이나 면이 안 맞는 곳에는 놓을 수 없다', () => {
    const s = createGame(players(4), 1);
    const id = give(s, s.current, path('cross'));
    expect(applyAction(s, s.current, { type: 'path', cardId: id, x: 0, y: 3, rot: 0 }).ok).toBe(false);
    let t = place(s, 'straight', 0, 1);
    // (1,1) 십자: 왼쪽 면이 곧은 길의 닫힌 오른쪽 면과 맞지 않음
    const id2 = give(t, t.current, path('cross'));
    expect(applyAction(t, t.current, { type: 'path', cardId: id2, x: 1, y: 1, rot: 0 }).ok).toBe(false);
    t = place(t, 'straight', 0, 2);
    expect(reachable(t).has(key(0, 2))).toBe(true);
  });
  it('막다른 길 뒤로는 이어 놓을 수 없다', () => {
    let s = createGame(players(4), 1);
    s = place(s, 'straight-x', 0, 1);
    expect(reachable(s).has(key(0, 1))).toBe(false);
    expect(legalPlacements(s, 'straight', 0)).not.toContainEqual({ x: 0, y: 2 });
  });
  it('판 밖에는 놓을 수 없다', () => {
    let s = createGame(players(4), 1);
    s = place(s, 'straight', 1, 0, 1);
    s = place(s, 'straight', 2, 0, 1);
    s = place(s, 'straight', 3, 0, 1);
    expect(legalPlacements(s, 'straight', 1)).not.toContainEqual({ x: 4, y: 0 });
  });
});

describe('목표·라운드 끝', () => {
  it('보물에 길이 닿으면 탐험대 승리, 찾은 사람 3·나머지 탐험대원 2', () => {
    let s = createGame(players(4), 7);
    setGold(s, 1);
    s.players.forEach((p, i) => (p.role = i === 3 ? 'mole' : 'explorer'));
    for (let y = 1; y <= 5; y++) s = place(s, 'straight', 0, y);
    s.current = 0;
    s = place(s, 'straight', 0, 6);
    expect(s.phase).toBe('roundOver');
    const r = s.results[0];
    expect(r.winner).toBe('explorers');
    expect(r.finder).toBe(0);
    expect(r.gains).toEqual([3, 2, 2, 0]);
    expect(s.players.map((p) => p.coins)).toEqual([3, 2, 2, 0]);
  });
  it('빈 굴에 닿으면 뒤집히고 그 굴을 지나 계속 이어 갈 수 있다', () => {
    let s = createGame(players(4), 7);
    setGold(s, 0);
    for (let y = 1; y <= 6; y++) s = place(s, 'straight', 0, y);
    expect(s.phase).toBe('playing');
    expect(s.goals[1].revealed).toBe(true);
    expect(reachable(s).has(key(0, 7))).toBe(true);
    // 공개된 빈 굴 옆으로 가로 길을 이어 보물(왼쪽)까지
    s = place(s, 'straight', -1, 7, 1);
    expect(s.phase).toBe('roundOver');
    expect(s.results[0].winner).toBe('explorers');
  });
  it('막다른 길로는 목표가 뒤집히지 않는다', () => {
    let s = createGame(players(4), 7);
    setGold(s, 1);
    for (let y = 1; y <= 5; y++) s = place(s, 'straight', 0, y);
    s = place(s, 'straight-x', 0, 6);
    expect(s.goals[1].revealed).toBe(false);
    expect(s.phase).toBe('playing');
  });
  it('덱과 손패가 모두 떨어지면 두더지 승리 (혼자면 5)', () => {
    let s = createGame(players(3), 3);
    s.players.forEach((p, i) => (p.role = i === 1 ? 'mole' : 'explorer'));
    s.deck = [];
    s.players.forEach((p) => (p.hand = p.hand.slice(0, 1)));
    for (let i = 0; i < 3; i++) s = act(s, { type: 'discard', cardId: s.players[s.current].hand[0].id });
    expect(s.phase).toBe('roundOver');
    expect(s.results[0].winner).toBe('moles');
    expect(s.results[0].gains).toEqual([0, 5, 0]);
  });
  it('두더지가 여럿이면 각 3', () => {
    let s = createGame(players(5), 3);
    s.players.forEach((p, i) => (p.role = i < 2 ? 'mole' : 'explorer'));
    s.deck = [];
    s.players.forEach((p) => (p.hand = p.hand.slice(0, 1)));
    for (let i = 0; i < 5; i++) s = act(s, { type: 'discard', cardId: s.players[s.current].hand[0].id });
    expect(s.results[0].gains).toEqual([3, 3, 0, 0, 0]);
  });
  it('덱이 비면 손패 없는 사람은 건너뛴다', () => {
    let s = createGame(players(3), 3);
    s.deck = [];
    s.players[1].hand = [];
    s.current = 0;
    s = act(s, { type: 'discard', cardId: s.players[0].hand[0].id });
    expect(s.current).toBe(2);
  });
  it('3라운드가 끝나면 게임 끝, 다음 라운드는 시작 사람이 한 칸 옮겨진다', () => {
    let s = createGame(players(3), 9);
    for (let round = 1; round <= 3; round++) {
      expect(s.round).toBe(round);
      expect(s.current).toBe((round - 1) % 3);
      s.deck = [];
      s.players.forEach((p) => (p.hand = p.hand.slice(0, 1)));
      for (let i = 0; i < 3; i++) s = act(s, { type: 'discard', cardId: s.players[s.current].hand[0].id });
      if (round < 3) {
        expect(s.phase).toBe('roundOver');
        expect(applyAction(s, 0, { type: 'discard', cardId: 'x' }).ok).toBe(false);
        s = act(s, { type: 'nextRound' }, 0);
        expect(s.players.every((p) => p.broken.length === 0 && p.seen.length === 0)).toBe(true);
      }
    }
    expect(s.phase).toBe('gameOver');
    expect(ranking(s)[0].rank).toBe(1);
  });
});

describe('도구·망원경·폭약', () => {
  it('도구가 망가지면 길을 놓을 수 없고, 고치면 다시 된다', () => {
    let s = createGame(players(4), 5);
    s.current = 0;
    const b = give(s, 0, { id: 'bb', kind: 'break', tool: 'pick' });
    expect(applyAction(s, 0, { type: 'break', cardId: b, target: 0 }).ok).toBe(false); // 자기 자신은 안 됨
    s = act(s, { type: 'break', cardId: b, target: 1 });
    expect(s.players[1].broken).toEqual(['pick']);
    expect(breakTargets(s, 0, 'pick')).not.toContain(1);
    const pid = give(s, 1, path('straight'));
    const r = applyAction(s, 1, { type: 'path', cardId: pid, x: 0, y: 1, rot: 0 });
    expect(r.ok).toBe(false);
    // 같은 도구는 두 번 망가뜨릴 수 없다
    const b2 = give(s, 1, { id: 'bb2', kind: 'break', tool: 'pick' });
    s.players[1].broken = ['pick'];
    expect(applyAction(s, 1, { type: 'break', cardId: b2, target: 1 }).ok).toBe(false);
    // 두 가지 고치기 카드로 자기 곡괭이 고치기
    const rep = give(s, 1, { id: 'rr', kind: 'repair', tools: ['pick', 'rope'] });
    expect(repairTargets(s, ['pick', 'rope'])).toEqual([{ target: 1, tools: ['pick'] }]);
    expect(applyAction(s, 1, { type: 'repair', cardId: rep, target: 1, tool: 'rope' }).ok).toBe(false);
    s = act(s, { type: 'repair', cardId: rep, target: 1, tool: 'pick' });
    expect(s.players[1].broken).toEqual([]);
    s.current = 1;
    s = act(s, { type: 'path', cardId: pid, x: 0, y: 1, rot: 0 });
    expect(s.board[key(0, 1)]?.kind).toBe('path');
  });
  it('망원경은 고른 목표 내용을 본 사람에게만 알려 준다', () => {
    let s = createGame(players(4), 5);
    setGold(s, 2);
    const actor = s.current;
    const id = give(s, actor, { id: 'kk', kind: 'peek' });
    const r = applyAction(s, actor, { type: 'peek', cardId: id, goal: 2 });
    expect(r.ok && r.peek).toEqual({ goal: 2, content: 'gold' });
    s = (r as { state: MineState }).state;
    expect(s.players[actor].seen).toEqual([2]);
    expect(s.goals[2].revealed).toBe(false);
    expect(toMineView(s, actor).goals[2].content).toBe('gold');
    expect(toMineView(s, (actor + 1) % 4).goals[2].content).toBeNull();
    expect(toMineView(s, (actor + 1) % 4).players[actor].hand).toBeNull();
    expect(peekTargets(s)).toEqual([0, 1, 2]);
  });
  it('폭약은 놓인 길 카드만 없애고, 끊긴 길은 출발과 연결이 끊긴다', () => {
    let s = createGame(players(4), 5);
    s = place(s, 'straight', 0, 1);
    s = place(s, 'straight', 0, 2);
    expect(blastTargets(s)).toHaveLength(2);
    const bad = give(s, s.current, { id: 'x0', kind: 'blast' });
    expect(applyAction(s, s.current, { type: 'blast', cardId: bad, x: 0, y: 0 }).ok).toBe(false); // 출발 칸
    expect(applyAction(s, s.current, { type: 'blast', cardId: bad, x: 0, y: 7 }).ok).toBe(false); // 목표
    s = act(s, { type: 'blast', cardId: bad, x: 0, y: 1 });
    expect(s.board[key(0, 1)]).toBeUndefined();
    expect(reachable(s).has(key(0, 2))).toBe(false);
    expect(s.discards).toBe(2); // 폭약 카드 + 날아간 길 카드
  });
  it('남의 차례에는 낼 수 없다', () => {
    const s = createGame(players(4), 5);
    const other = (s.current + 1) % 4;
    expect(applyAction(s, other, { type: 'discard', cardId: s.players[other].hand[0].id }).ok).toBe(false);
  });
});

describe('무작위 판 끝까지', () => {
  function randomMove(s: MineState, rnd: () => number): MineAction {
    const me = s.players[s.current];
    const options: MineAction[] = [];
    for (const c of me.hand) {
      if (c.kind === 'path' && me.broken.length === 0) {
        for (const rot of distinctRotations(c.shape)) {
          // 목표 쪽(위)으로 가는 자리를 조금 더 자주 고르게
          for (const p of legalPlacements(s, c.shape, rot)) options.push({ type: 'path', cardId: c.id, x: p.x, y: p.y, rot });
        }
      } else if (c.kind === 'break') {
        for (const t of breakTargets(s, s.current, c.tool)) options.push({ type: 'break', cardId: c.id, target: t });
      } else if (c.kind === 'repair') {
        for (const r of repairTargets(s, c.tools)) options.push({ type: 'repair', cardId: c.id, target: r.target, tool: r.tools[0] });
      } else if (c.kind === 'peek') {
        for (const g of peekTargets(s)) options.push({ type: 'peek', cardId: c.id, goal: g });
      } else if (c.kind === 'blast' && rnd() < 0.3) {
        for (const b of blastTargets(s)) options.push({ type: 'blast', cardId: c.id, x: b.x, y: b.y });
      }
    }
    const paths = options.filter((o) => o.type === 'path') as Extract<MineAction, { type: 'path' }>[];
    if (paths.length && rnd() < 0.7) {
      paths.sort((a, b) => b.y - a.y);
      return paths[Math.floor(rnd() * Math.min(4, paths.length))];
    }
    if (options.length && rnd() < 0.8) return options[Math.floor(rnd() * options.length)];
    return { type: 'discard', cardId: me.hand[Math.floor(rnd() * me.hand.length)].id };
  }

  it.each([3, 4, 5, 6, 7, 8])('%i인 3라운드를 규칙대로 끝까지', (n) => {
    for (let seed = 1; seed <= 15; seed++) {
      let x = seed * 9973;
      const rnd = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
      let s = createGame(players(n), seed);
      let steps = 0;
      let explorerWins = 0;
      while (s.phase !== 'gameOver') {
        if (s.phase === 'roundOver') {
          if (s.results.at(-1)!.winner === 'explorers') explorerWins++;
          s = act(s, { type: 'nextRound' }, 0);
          continue;
        }
        expect(s.players[s.current].hand.length).toBeGreaterThan(0);
        s = act(s, randomMove(s, rnd));
        expect(cardsTotal(s)).toBe(62);
        expect(++steps).toBeLessThan(1000);
      }
      expect(s.results).toHaveLength(3);
      const total = s.results.reduce((a, r) => a + r.gains.reduce((b, g) => b + g, 0), 0);
      expect(s.players.reduce((a, p) => a + p.coins, 0)).toBe(total);
      void explorerWins;
    }
  });
});
