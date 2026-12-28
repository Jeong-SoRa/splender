import type { MineAction, GoalContent } from '@splender/molemine';
import type { GameAction, GameKind, RoomSummary, RoomView } from './types';

/** Socket.IO 이벤트 계약 (클라이언트 ↔ 서버) */
export type Ack<T = object> = (res: ({ ok: true } & T) | { ok: false; error: string }) => void;

export interface JoinResult {
  code: string;
  playerId: string;
  token: string;
}

export interface ClientToServerEvents {
  'lobby:subscribe': () => void;
  'lobby:unsubscribe': () => void;
  'room:create': (p: { name: string; roomName?: string; kind?: GameKind }, ack: Ack<JoinResult>) => void;
  'room:join': (p: { code: string; name: string; token?: string }, ack: Ack<JoinResult>) => void;
  'room:leave': (ack?: Ack) => void;
  'room:ready': (p: { ready: boolean }, ack?: Ack) => void;
  'room:start': (ack: Ack) => void;
  'room:rematch': (ack?: Ack) => void;
  'game:action': (action: GameAction, ack: Ack) => void;
  /** 보물굴 탐험대 행동. 망원경이면 본 목표 내용을 그 사람에게만 ack 로 돌려준다 */
  'mine:action': (action: MineAction, ack: Ack<{ peek?: { goal: number; content: GoalContent } }>) => void;
}

export interface ServerToClientEvents {
  'lobby:rooms': (rooms: RoomSummary[]) => void;
  'room:state': (room: RoomView) => void;
  'room:closed': (reason: string) => void;
}

export const START_NOT_READY_ERROR = '모든 참가자가 준비를 완료해야 시작할 수 있습니다';
