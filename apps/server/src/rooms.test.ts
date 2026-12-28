import { describe, expect, it } from 'vitest';
import { START_NOT_READY_ERROR } from '@splender/shared';
import { RoomManager, WAITING_GRACE_MS } from './rooms';

function mgr() {
  let t = 1000;
  const m = new RoomManager(() => t);
  return { m, tick: (ms: number) => (t += ms) };
}

describe('방 관리', () => {
  it('방을 만들면 6자리 코드가 나오고 코드로 입장할 수 있다 (REQ-001)', () => {
    const { m } = mgr();
    const { room, player } = m.create('Sora');
    expect(room.code).toMatch(/^[A-Z2-9]{6}$/);
    expect(room.hostId).toBe(player.id);
    const j = m.join(room.code.toLowerCase(), '토끼야');
    expect(j.room.players.map((p) => p.avatar)).toEqual(['avatar-01', 'avatar-02']);
  });
  it('없는 코드, 5번째 입장, 빈 닉네임은 거부된다 (REQ-002)', () => {
    const { m } = mgr();
    const { room } = m.create('A');
    expect(() => m.join('ZZZZZZ', 'B')).toThrow('방을 찾을 수 없습니다');
    m.join(room.code, 'B');
    m.join(room.code, 'C');
    m.join(room.code, 'D');
    expect(() => m.join(room.code, 'E')).toThrow('가득');
    expect(() => m.create('  ')).toThrow();
  });
  it('방장 제외 전원 준비 + 2명 이상일 때만 시작 (REQ-013)', () => {
    const { m } = mgr();
    const { room, player: host } = m.create('A');
    expect(() => m.start(room.code, host.id)).toThrow('최소 2명');
    const b = m.join(room.code, 'B').player;
    const c = m.join(room.code, 'C').player;
    expect(() => m.start(room.code, b.id)).toThrow('방장만');
    m.setReady(room.code, b.id, true);
    expect(() => m.start(room.code, host.id)).toThrow(START_NOT_READY_ERROR);
    expect(() => m.setReady(room.code, host.id, true)).toThrow('방장');
    m.setReady(room.code, c.id, true);
    m.start(room.code, host.id);
    expect(room.status).toBe('playing');
    expect(room.game!.players).toHaveLength(3);
  });
  it('진행 중에 끊긴 플레이어는 토큰이나 같은 이름으로 다시 들어온다 (REQ-005)', () => {
    const { m } = mgr();
    const { room, player: host } = m.create('A');
    const b = m.join(room.code, 'B').player;
    m.setReady(room.code, b.id, true);
    m.start(room.code, host.id);
    m.act(room.code, host.id, { type: 'takeSame', color: 'ruby' });
    m.disconnect(room.code, b.id);
    expect(() => m.join(room.code, 'X')).toThrow('진행 중');
    const back = m.join(room.code, 'B');
    expect(back.player.id).toBe(b.id);
    expect(back.rejoined).toBe(true);
    m.disconnect(room.code, host.id);
    expect(m.join(room.code, 'whatever', host.token).player.id).toBe(host.id);
    expect(m.view(room, b.id).game!.players[0].tokens.ruby).toBe(2);
  });
  it('남의 차례 행동은 서버가 거부한다 (REQ-004)', () => {
    const { m } = mgr();
    const { room, player: host } = m.create('A');
    const b = m.join(room.code, 'B').player;
    m.setReady(room.code, b.id, true);
    m.start(room.code, host.id);
    expect(() => m.act(room.code, b.id, { type: 'takeSame', color: 'ruby' })).toThrow('차례');
  });
  it('방장이 나가면 다음 사람이 방장이 되고, 대기방에서 오래 끊긴 사람은 빠진다', () => {
    const { m, tick } = mgr();
    const { room, player: host } = m.create('A');
    const b = m.join(room.code, 'B').player;
    const c = m.join(room.code, 'C').player;
    m.leave(room.code, host.id);
    expect(room.hostId).toBe(b.id);
    m.disconnect(room.code, c.id);
    tick(WAITING_GRACE_MS + 1);
    expect(m.sweep()).toEqual([room.code]);
    expect(room.players.map((p) => p.name)).toEqual(['B']);
    m.leave(room.code, b.id);
    expect(m.rooms.size).toBe(0);
  });
  it('로비 요약에 이름, 방장, 인원, 상태가 나온다 (REQ-011)', () => {
    const { m } = mgr();
    const { room } = m.create('Sora', '행복한 보석방');
    m.join(room.code, '토끼야');
    expect(m.summaries()).toEqual([{ code: room.code, name: '행복한 보석방', hostName: 'Sora', playerCount: 2, maxPlayers: 4, status: 'waiting', kind: 'splendor' }]);
  });
});
