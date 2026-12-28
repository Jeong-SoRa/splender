import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientToServerEvents, GameAction, GameKind, JoinResult, ServerToClientEvents } from '@splender/shared';
import type { GoalContent, MineAction } from '@splender/molemine';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * 게임 서버 주소: config.js 의 serverUrl → 빌드 때 넣은 VITE_SERVER_URL → 비어 있으면 같은 주소.
 * (웹은 Cafe24 정적 호스팅, 서버는 Render 처럼 따로 올릴 때 serverUrl 에 서버 주소를 넣는다. https 주소면 wss 로 붙는다)
 * 개발 중에는 비워 두면 Vite 프록시가 /socket.io 를 서버로 넘겨준다.
 */
export const SERVER_URL: string =
  ((globalThis as { SPLENDER_CONFIG?: { serverUrl?: string } }).SPLENDER_CONFIG?.serverUrl || import.meta.env.VITE_SERVER_URL || '').replace(/\/+$/, '');
const PREVIEW = /demo[-=](lobby|waiting|game)/.test(location.hash + location.search);
const opts = { autoConnect: !PREVIEW && import.meta.env.VITE_STANDALONE !== '1', reconnection: true };
export const socket: GameSocket = SERVER_URL ? io(SERVER_URL, opts) : io(opts);

type Res<T> = ({ ok: true } & T) | { ok: false; error: string };

function call<T extends object>(fn: (ack: Ack<T>) => void): Promise<Res<T>> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ ok: false, error: '서버 응답이 없습니다. 연결을 확인해 주세요.' }), 8000);
    fn((res) => {
      clearTimeout(timer);
      resolve(res);
    });
  });
}

export const api = {
  createRoom: (name: string, roomName?: string, kind?: GameKind) => call<JoinResult>((ack) => socket.emit('room:create', { name, roomName, kind }, ack)),
  joinRoom: (code: string, name: string, token?: string) => call<JoinResult>((ack) => socket.emit('room:join', { code, name, token }, ack)),
  leaveRoom: () => call((ack) => socket.emit('room:leave', ack)),
  setReady: (ready: boolean) => call((ack) => socket.emit('room:ready', { ready }, ack)),
  start: () => call((ack) => socket.emit('room:start', ack)),
  rematch: () => call((ack) => socket.emit('room:rematch', ack)),
  act: (action: GameAction) => call((ack) => socket.emit('game:action', action, ack)),
  mineAct: (action: MineAction) => call<{ peek?: { goal: number; content: GoalContent } }>((ack) => socket.emit('mine:action', action, ack)),
};
