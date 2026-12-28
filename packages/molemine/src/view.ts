import type { Card, GoalContent, MineState, Role } from './types';

/**
 * 온라인으로 옮길 때 쓸 플레이어별 공개 뷰: 남의 역할·손패, 덱 내용, 안 뒤집힌 목표 내용을 숨긴다.
 * (한 화면 버전은 가림 화면으로 대신한다)
 */
export interface MineView extends Omit<MineState, 'players' | 'deck' | 'goals' | 'rng' | 'leftoverRole'> {
  you: number;
  deckCount: number;
  leftoverRole: Role | null;
  goals: { x: number; y: number; revealed: boolean; content: GoalContent | null }[];
  players: { id: string; name: string; avatar: string; coins: number; broken: MineState['players'][number]['broken']; handCount: number; role: Role | null; hand: Card[] | null; seen: number[] }[];
}

export function toMineView(s: MineState, you: number): MineView {
  const over = s.phase !== 'playing';
  const { deck, rng, players, goals, leftoverRole, ...rest } = s;
  void rng;
  return {
    ...rest,
    you,
    deckCount: deck.length,
    leftoverRole: over ? leftoverRole : null,
    goals: goals.map((g, i) => ({ x: g.x, y: g.y, revealed: g.revealed, content: g.revealed || players[you]?.seen.includes(i) ? g.content : null })),
    players: players.map((p, i) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      coins: p.coins,
      broken: p.broken,
      handCount: p.hand.length,
      role: i === you || over ? p.role : null,
      hand: i === you ? p.hand : null,
      seen: i === you ? p.seen : [],
    })),
  };
}
