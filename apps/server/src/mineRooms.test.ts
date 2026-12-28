import { describe, expect, it } from 'vitest';
import { blastTargets, breakTargets, distinctRotations, legalPlacements, peekTargets, repairTargets, type MineAction, type MineState } from '@splender/molemine';
import { RoomManager } from './rooms';

function setup(n: number) {
  const m = new RoomManager(() => 1000);
  const { room, player } = m.create('방장', undefined, 'mine');
  const ids = [player.id];
  for (let i = 1; i < n; i++) {
    const j = m.join(room.code, `P${i}`);
    ids.push(j.player.id);
    m.setReady(room.code, j.player.id, true);
  }
  return { m, room, ids };
}

/** 지금 차례인 사람이 할 수 있는 아무 행동 (길을 위로 이어 가는 쪽을 자주 고름) */
function someMove(s: MineState, rnd: () => number): MineAction {
  const me = s.players[s.current];
  const opts: MineAction[] = [];
  for (const c of me.hand) {
    if (c.kind === 'path' && !me.broken.length)
      for (const rot of distinctRotations(c.shape)) for (const p of legalPlacements(s, c.shape, rot)) opts.push({ type: 'path', cardId: c.id, x: p.x, y: p.y, rot });
    if (c.kind === 'break') for (const t of breakTargets(s, s.current, c.tool)) opts.push({ type: 'break', cardId: c.id, target: t });
    if (c.kind === 'repair') for (const r of repairTargets(s, c.tools)) opts.push({ type: 'repair', cardId: c.id, target: r.target, tool: r.tools[0] });
    if (c.kind === 'peek') for (const g of peekTargets(s)) opts.push({ type: 'peek', cardId: c.id, goal: g });
    if (c.kind === 'blast' && rnd() < 0.2) for (const b of blastTargets(s)) opts.push({ type: 'blast', cardId: c.id, x: b.x, y: b.y });
  }
  const paths = opts.filter((o) => o.type === 'path') as Extract<MineAction, { type: 'path' }>[];
  if (paths.length && rnd() < 0.75) return paths.sort((a, b) => b.y - a.y)[Math.floor(rnd() * Math.min(3, paths.length))];
  if (opts.length && rnd() < 0.8) return opts[Math.floor(rnd() * opts.length)];
  return { type: 'discard', cardId: me.hand[0].id };
}

describe('보물굴 탐험대 방', () => {
  it('게임 종류와 인원(3~8명)이 방 목록·뷰에 나온다', () => {
    const { m, room } = setup(1);
    expect(m.summaries()[0]).toMatchObject({ kind: 'mine', maxPlayers: 8 });
    expect(m.view(room, room.hostId)).toMatchObject({ kind: 'mine', minPlayers: 3, maxPlayers: 8, mine: null });
    m.join(room.code, 'B');
    expect(() => m.start(room.code, room.hostId)).toThrow(/준비|최소 3명/);
  });
  it('8명까지 들어오고 9번째는 거부, 스플렌더 방은 그대로 4명', () => {
    const { m, room } = setup(8);
    expect(() => m.join(room.code, 'X')).toThrow('가득');
    const s = m.create('A');
    expect(s.room.kind).toBe('splendor');
    for (const n of ['B', 'C', 'D']) m.join(s.room.code, n);
    expect(() => m.join(s.room.code, 'E')).toThrow('가득');
  });
  it('2명이면 시작할 수 없고, 3명이 준비하면 시작된다', () => {
    const two = setup(2);
    expect(() => two.m.start(two.room.code, two.room.hostId)).toThrow('최소 3명');
    const { m, room } = setup(3);
    m.start(room.code, room.hostId);
    expect(room.status).toBe('playing');
    expect(room.mine?.players).toHaveLength(3);
    expect(room.game).toBeNull();
  });
  it('각자 뷰에는 자기 역할·손패만, 남의 것과 안 뒤집힌 목표는 들어 있지 않다', () => {
    const { m, room, ids } = setup(4);
    m.start(room.code, room.hostId);
    const st = room.mine!;
    ids.forEach((id, i) => {
      const v = m.view(room, id).mine!;
      const json = JSON.stringify(v);
      expect(v.you).toBe(i);
      expect(v.players[i].hand?.map((c) => c.id)).toEqual(st.players[i].hand.map((c) => c.id));
      expect(v.players[i].role).toBe(st.players[i].role);
      v.players.forEach((p, j) => {
        if (j === i) return;
        expect(p.hand).toBeNull();
        expect(p.role).toBeNull();
        expect(p.handCount).toBe(st.players[j].hand.length);
        // 남의 카드 id 가 어디에도 실려 있지 않다
        for (const c of st.players[j].hand) expect(json).not.toContain(`"${c.id}"`);
      });
      expect(v.goals.every((g) => g.content === null)).toBe(true);
      expect(json).not.toContain('"deck"');
      expect(json).not.toContain('"rng"');
      expect(json).not.toContain('gold');
      expect(v.leftoverRole).toBeNull();
    });
  });
  it('망원경 결과는 본 사람 뷰에만 실린다', () => {
    const { m, room, ids } = setup(3);
    m.start(room.code, room.hostId);
    const st = room.mine!;
    const cur = st.current;
    st.players[cur].hand.unshift({ id: 'peek-test', kind: 'peek' });
    const res = m.actMine(room.code, ids[cur], { type: 'peek', cardId: 'peek-test', goal: 1 });
    expect(res.peek?.goal).toBe(1);
    expect(res.peek?.content).toBe(room.mine!.goals[1].content);
    expect(m.view(room, ids[cur]).mine!.goals[1].content).toBe(room.mine!.goals[1].content);
    for (const [i, id] of ids.entries()) if (i !== cur) expect(m.view(room, id).mine!.goals[1].content).toBeNull();
  });
  it('차례가 아닌 사람, 다른 게임의 행동은 거부된다', () => {
    const { m, room, ids } = setup(3);
    m.start(room.code, room.hostId);
    const st = room.mine!;
    const other = (st.current + 1) % 3;
    expect(() => m.actMine(room.code, ids[other], { type: 'discard', cardId: st.players[other].hand[0].id })).toThrow('내 차례가 아니에요');
    expect(() => m.act(room.code, ids[st.current], { type: 'pass' } as never)).toThrow('진행 중인 게임이 없습니다');
  });
  it('서버를 거쳐 3라운드를 끝까지 하고, 방장이 다시 하기로 대기방에 돌아간다', () => {
    const { m, room, ids } = setup(5);
    m.start(room.code, room.hostId);
    let x = 7;
    const rnd = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
    let steps = 0;
    while (room.status !== 'ended') {
      const st = room.mine!;
      if (st.phase === 'roundOver') m.actMine(room.code, ids[2], { type: 'nextRound' });
      else m.actMine(room.code, ids[st.current], someMove(st, rnd));
      expect(++steps).toBeLessThan(2000);
    }
    expect(room.mine!.results).toHaveLength(3);
    // 끝나면 모두의 역할이 공개된다
    expect(m.view(room, ids[0]).mine!.players.every((p) => p.role)).toBe(true);
    expect(() => m.rematch(room.code, ids[1])).toThrow('방장만');
    m.rematch(room.code, room.hostId);
    expect(room.status).toBe('waiting');
    expect(room.mine).toBeNull();
  });
});
