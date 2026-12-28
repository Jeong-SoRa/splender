import { applyAction, createGame, emptyTokens, toGameView, type GameAction, type GameState, type RoomSummary, type RoomView } from '@splender/shared';

/**
 * 화면 미리보기용 가짜 데이터 (주소 끝에 #demo-lobby, #demo-waiting, #demo-game).
 * 서버 없이 화면 모양만 확인할 때 쓴다. 실제 게임에는 영향 없음.
 */
export type DemoKind = 'lobby' | 'waiting' | 'game';

export function demoKind(): DemoKind | null {
  const m = /demo[-=](lobby|waiting|game)/.exec(location.hash + location.search);
  return (m?.[1] as DemoKind) ?? null;
}

export const DEMO_ROOMS: RoomSummary[] = [
  { code: 'GEM777', name: '행복한 보석방', hostName: 'Sora', playerCount: 2, maxPlayers: 4, status: 'waiting', kind: 'splendor' },
  { code: 'LUV4SP', name: '스플렌더는 사랑', hostName: '토끼야', playerCount: 3, maxPlayers: 4, status: 'waiting', kind: 'splendor' },
  { code: 'NOON12', name: '여유로운 오후', hostName: '팽귄', playerCount: 1, maxPlayers: 4, status: 'waiting', kind: 'splendor' },
  { code: 'FIND88', name: '보물굴 원정대', hostName: '고양이', playerCount: 5, maxPlayers: 8, status: 'playing', kind: 'mine' },
];

const PLAYERS = [
  { id: 'sora', name: 'Sora', avatar: 'avatar-01' },
  { id: 'rabbit', name: '토끼야', avatar: 'avatar-02' },
  { id: 'penguin', name: '팽귄', avatar: 'avatar-03' },
];

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function demoGame(): GameState {
  let g = createGame(PLAYERS, seeded(7));
  const step = (id: string, a: GameAction) => {
    const r = applyAction(g, id, a);
    if (r.ok) g = r.state;
  };
  step('sora', { type: 'takeDifferent', colors: ['diamond', 'sapphire', 'ruby'] });
  step('rabbit', { type: 'reserve', source: { from: 'board', level: 2, index: 1 } });
  step('penguin', { type: 'takeSame', color: 'onyx' });
  // 중반 느낌이 나도록 보유 카드/토큰을 채운다
  g.players[0].cards = ['1-sapphire-07', '1-ruby-07', '1-diamond-07', '2-onyx-01', '1-emerald-05', '2-sapphire-06', '3-emerald-02'];
  g.players[1].cards = ['1-sapphire-02', '1-ruby-06', '2-ruby-06', '2-diamond-06'];
  g.players[2].cards = ['1-onyx-07', '1-diamond-04', '2-emerald-06'];
  g.players[0].tokens = { ...emptyTokens(), sapphire: 2, ruby: 1, diamond: 1, gold: 1 };
  g.players[0].reserved = [{ cardId: '2-ruby-03', fromDeck: false }];
  g.log.push({ turn: g.turn, playerId: 'rabbit', text: '토끼야 님이 보석을 가져갔습니다. (루비·에메랄드·오닉스)' });
  g.log.push({ turn: g.turn, playerId: 'penguin', text: '팽귄 님이 카드를 구매했습니다.' });
  g.currentPlayer = 0;
  return g;
}

export function demoRoom(kind: DemoKind): RoomView | null {
  if (kind === 'lobby') return null;
  const game = kind === 'game' ? demoGame() : null;
  return {
    code: 'GEM777',
    name: '행복한 보석방',
    status: kind === 'game' ? 'playing' : 'waiting',
    hostId: 'sora',
    minPlayers: 2,
    kind: 'splendor',
    mine: null,
    maxPlayers: 4,
    you: 'sora',
    players: PLAYERS.map((p, i) => ({ ...p, ready: i > 0, connected: true, isHost: i === 0 })),
    game: game ? toGameView(game, 'sora') : null,
  };
}
