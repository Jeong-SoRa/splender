import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { applyAction, createGame, toGameView, type RoomView } from '@splender/shared';

vi.mock('../socket', () => ({ socket: { connected: false, on: vi.fn(), off: vi.fn(), emit: vi.fn() }, api: {} }));
vi.mock('../storage', () => ({ storage: { getName: () => 'Sora', getRecent: () => [], setName: () => {} } }));

const { Lobby } = await import('./Lobby');
const { WaitingRoom } = await import('./WaitingRoom');
const { Game } = await import('./Game');

const players = [
  { id: 'a', name: 'Sora', avatar: 'cat' },
  { id: 'b', name: '토끼야', avatar: 'rabbit' },
  { id: 'c', name: '팽귄', avatar: 'penguin' },
];

function roomWith(status: RoomView['status'], game: RoomView['game']): RoomView {
  return {
    code: 'ABC123',
    name: '행복한 보석방',
    status,
    hostId: 'a',
    minPlayers: 2,
    kind: 'splendor',
    mine: null,
    maxPlayers: 4,
    you: 'a',
    players: players.map((p, i) => ({ ...p, ready: i === 1, connected: true, isHost: i === 0 })),
    game,
  };
}

describe('화면 렌더링 (스모크)', () => {
  it('로비: 방 목록과 버튼', () => {
    const html = renderToString(
      <Lobby rooms={[{ code: 'ABC123', name: '행복한 보석방', hostName: 'Sora', playerCount: 2, maxPlayers: 4, status: 'waiting', kind: 'splendor' }]} onEnter={async () => true} busy={false} />,
    );
    expect(html).toContain('방 만들기');
    expect(html).toContain('행복한 보석방');
    expect(html).toContain('대기중');
    expect(html).toContain('/assets/mascot/lobby-mascot.png');
  });
  it('대기방: 슬롯 4개와 시작하기', () => {
    const html = renderToString(<WaitingRoom room={roomWith('waiting', null)} onLeave={() => {}} notify={() => {}} />);
    expect(html).toContain('대기 중');
    expect(html).toContain('준비완료');
    expect(html).toContain('빈자리');
    expect(html).toContain('시작하기');
  });
  it('게임: 보드 12장, 귀족 4장, 액션 버튼', () => {
    let g = createGame(players, () => 0.3);
    const r = applyAction(g, 'a', { type: 'reserve', source: { from: 'deck', level: 2 } });
    if (r.ok) g = r.state;
    const html = renderToString(<Game room={roomWith('playing', toGameView(g, 'a'))} onLeave={() => {}} notify={() => {}} />);
    expect(html.match(/class="card card--l/g)?.length).toBe(12 + 1); // 보드 12 + 내 예약 1
    expect(html.match(/\/assets\/nobles\/noble-/g)?.length).toBe(4);
    expect(html).toContain('토끼야 님이 행동하는 중');
    expect(html).toContain('/assets/avatars/avatar-02.png');
    expect(html.indexOf('card-back--l3')).toBeLessThan(html.indexOf('card-back--l1')); // 레벨3 위, 레벨1 아래
    expect(html).not.toContain('+1</i>');
    expect(html.match(/class="noble__req"/g)?.length).toBeGreaterThanOrEqual(4 * 3); // 귀족 4장 × 요구 보석 3~4개
    expect(html).toMatch(/noble__img[^>]*>(<span class="noble__points">.*?<\/span>)<span class="noble__reqs"/); // 요구 보석은 그림 위에 겹침
    expect(html.indexOf('table__cards')).toBeLessThan(html.indexOf('bank-tray')); // 보석 트레이는 카드 아래
    expect(html).toContain('bank-tray');
    expect(html).toContain('토끼야의 차례입니다.');
  });
  it('게임 종료 화면', () => {
    const g = createGame(players, () => 0.3);
    g.phase = 'ended';
    g.winners = ['a'];
    const html = renderToString(<Game room={roomWith('ended', toGameView(g, 'a'))} onLeave={() => {}} notify={() => {}} />);
    expect(html).toContain('게임 종료');
    expect(html).toContain('같은 방에서 다시 하기');
  });
});

describe('한 화면 모드', () => {
  it('시작 화면: 인원 선택과 이름 칸', async () => {
    const { LocalGame } = await import('./LocalGame');
    const html = renderToString(<LocalGame notify={() => {}} />);
    expect(html).toContain('한 화면에서 함께 하기');
    expect(html).toContain('2인');
    expect(html).toContain('4인');
    expect(html).toContain('게임 시작');
    expect(html).toContain('/assets/mascot/lobby-mascot.png'); // 폰에서 여는 한 화면 시작 화면에도 마스코트
  });
  it('로컬 게임 화면: 현재 차례 이름이 보이고 "(나)" 표시는 없다', () => {
    const g = createGame(players, () => 0.3);
    const room = { ...roomWith('playing', toGameView(g, 'a')) };
    const html = renderToString(<Game room={room} onLeave={() => {}} notify={() => {}} local={{ act: async () => ({ ok: true }), rematch: () => {} }} />);
    expect(html).toContain('Sora의 차례입니다.');
    expect(html).not.toContain('(나)');
    expect(html).toContain('Sora 님의 예약 카드');
    expect(html).toContain('보석을 누르면 가져오고, 카드를 누르면 사거나 예약할 수 있어요.');
    expect(html).not.toContain('카드 구매하기');
  });
});

describe('로또 번호 뽑기', () => {
  it('시작 화면: 같은 로고·마스코트·추첨기와 게임 수 버튼, 전환 버튼에 세 게임', async () => {
    const { LottoApp } = await import('../lotto/LottoApp');
    const html = renderToString(<LottoApp onSwitchGame={() => {}} />);
    expect(html).toContain('Lotto');
    expect(html).toContain('행운의 번호 뽑기');
    expect(html).toContain('/assets/mascot/lobby-mascot.png');
    expect(html).toContain('drum__glass');
    expect(html).toContain('번호 뽑기');
    expect(html).toContain('게임 수');
    expect(html).toContain('💎 스플렌더');
    expect(html).toContain('⛏️ 사보타지');
    expect(html).toContain('🍀 로또');
    expect(html).toContain('아직 기록이 없어요');
    expect(html).toContain('🎲 랜덤');
    expect(html).toContain('📊 확률');
    expect(html).toContain('🏹 게임');
  });
  it('로비 전환 버튼: 로또로 가는 길이 있을 때만 로또 버튼이 보인다', () => {
    const rooms: never[] = [];
    expect(renderToString(<Lobby rooms={rooms} onEnter={async () => true} busy={false} />)).not.toContain('🍀 로또');
    expect(renderToString(<Lobby rooms={rooms} onEnter={async () => true} busy={false} onLotto={() => {}} />)).toContain('🍀 로또');
  });
});
