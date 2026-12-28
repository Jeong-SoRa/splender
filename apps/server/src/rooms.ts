import { randomUUID } from 'node:crypto';
import {
  applyAction as applyMine,
  createGame as createMine,
  toMineView,
  type GoalContent,
  type MineAction,
  type MineState,
} from '@splender/molemine';
import {
  GAME_KINDS,
  PLAYER_LIMITS,
  START_NOT_READY_ERROR,
  applyAction,
  createGame,
  toGameView,
  type GameAction,
  type GameKind,
  type GameState,
  type RoomStatus,
  type RoomSummary,
  type RoomView,
} from '@splender/shared';

/** 플레이어 캐릭터 이미지 id (클라이언트 public/assets/avatars/{id}.png), 자리 순서대로 비어 있는 첫 캐릭터를 배정 */
export const AVATARS = ['avatar-01', 'avatar-02', 'avatar-03', 'avatar-04', 'avatar-05', 'avatar-06'] as const;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MINE_ROOM_NAMES = ['보물굴 원정대', '두더지를 찾아라', '반짝이는 광산', '황금 굴 탐험', '수상한 땅굴'];
const ROOM_NAMES = ['행복한 보석방', '스플렌더는 사랑', '여유로운 오후', '보석을 찾아서', '반짝이는 상점', '왕국의 보물창고', '귀족의 정원', '황금빛 시장'];

/** 대기방에서 연결이 끊긴 플레이어를 자리에서 빼기까지 기다리는 시간 */
export const WAITING_GRACE_MS = 30_000;
/** 모든 플레이어가 나간 방을 지우기까지 기다리는 시간 */
export const EMPTY_ROOM_TTL_MS = 10 * 60_000;

export interface RoomPlayer {
  id: string;
  token: string;
  name: string;
  avatar: string;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
}

export interface Room {
  code: string;
  name: string;
  hostId: string;
  status: RoomStatus;
  players: RoomPlayer[];
  kind: GameKind;
  game: GameState | null;
  mine: MineState | null;
  createdAt: number;
}

export class RoomError extends Error {}

export function cleanName(raw: unknown, max: number): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export class RoomManager {
  rooms = new Map<string, Room>();
  constructor(
    private now: () => number = Date.now,
    private rng: () => number = Math.random,
  ) {}

  private newCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < 6; i++) code += CODE_CHARS[Math.floor(this.rng() * CODE_CHARS.length)];
      if (!this.rooms.has(code)) return code;
    }
  }

  private newPlayer(room: Room | null, name: string): RoomPlayer {
    const used = new Set(room?.players.map((p) => p.avatar));
    return {
      id: randomUUID(),
      token: randomUUID(),
      name,
      avatar: AVATARS.find((a) => !used.has(a)) ?? AVATARS[0],
      ready: false,
      connected: true,
      disconnectedAt: null,
    };
  }

  get(code: string): Room {
    const room = this.rooms.get(String(code ?? '').trim().toUpperCase());
    if (!room) throw new RoomError('방을 찾을 수 없습니다. 코드를 다시 확인해 주세요.');
    return room;
  }

  create(rawName: unknown, rawRoomName?: unknown, rawKind?: unknown): { room: Room; player: RoomPlayer } {
    const name = cleanName(rawName, 12);
    if (!name) throw new RoomError('닉네임을 입력해 주세요.');
    const kind: GameKind = GAME_KINDS.includes(rawKind as GameKind) ? (rawKind as GameKind) : 'splendor';
    const names = kind === 'mine' ? MINE_ROOM_NAMES : ROOM_NAMES;
    const roomName = cleanName(rawRoomName, 20) || names[Math.floor(this.rng() * names.length)];
    const player = this.newPlayer(null, name);
    const room: Room = { code: this.newCode(), name: roomName, hostId: player.id, status: 'waiting', players: [player], kind, game: null, mine: null, createdAt: this.now() };
    this.rooms.set(room.code, room);
    return { room, player };
  }

  /** 방 입장. 토큰이 맞으면 같은 플레이어로 재접속, 진행 중인 방은 연결이 끊긴 같은 이름의 자리로 재접속. */
  join(code: unknown, rawName: unknown, token?: unknown): { room: Room; player: RoomPlayer; rejoined: boolean } {
    const room = this.get(String(code));
    const byToken = typeof token === 'string' ? room.players.find((p) => p.token === token) : undefined;
    if (byToken) {
      this.markConnected(byToken);
      return { room, player: byToken, rejoined: true };
    }
    const name = cleanName(rawName, 12);
    if (!name) throw new RoomError('닉네임을 입력해 주세요.');
    if (room.status !== 'waiting') {
      const seat = room.players.find((p) => !p.connected && p.name === name);
      if (seat) {
        this.markConnected(seat);
        return { room, player: seat, rejoined: true };
      }
      throw new RoomError('이미 게임이 진행 중인 방입니다.');
    }
    if (room.players.length >= PLAYER_LIMITS[room.kind].max) throw new RoomError('방이 가득 찼습니다.');
    if (room.players.some((p) => p.name === name)) throw new RoomError('같은 이름의 참가자가 이미 있습니다. 다른 닉네임을 써 주세요.');
    const player = this.newPlayer(room, name);
    room.players.push(player);
    return { room, player, rejoined: false };
  }

  private markConnected(p: RoomPlayer) {
    p.connected = true;
    p.disconnectedAt = null;
  }

  disconnect(code: string, playerId: string) {
    const room = this.rooms.get(code);
    const p = room?.players.find((x) => x.id === playerId);
    if (!p) return;
    p.connected = false;
    p.disconnectedAt = this.now();
  }

  /** 직접 나가기: 대기방에서는 자리를 비우고, 진행 중이면 연결 끊김으로만 표시(재접속 가능). */
  leave(code: string, playerId: string) {
    const room = this.rooms.get(code);
    if (!room) return;
    if (room.status === 'playing') return this.disconnect(code, playerId);
    this.removePlayer(room, playerId);
  }

  private removePlayer(room: Room, playerId: string) {
    room.players = room.players.filter((p) => p.id !== playerId);
    if (room.players.length === 0) {
      this.rooms.delete(room.code);
      return;
    }
    if (room.hostId === playerId) {
      const next = room.players.find((p) => p.connected) ?? room.players[0];
      room.hostId = next.id;
      next.ready = false;
    }
  }

  setReady(code: string, playerId: string, ready: boolean) {
    const room = this.get(code);
    if (room.status !== 'waiting') throw new RoomError('대기 중일 때만 준비할 수 있습니다.');
    if (room.hostId === playerId) throw new RoomError('방장은 준비할 필요가 없습니다.');
    const p = room.players.find((x) => x.id === playerId);
    if (!p) throw new RoomError('이 방의 참가자가 아닙니다.');
    p.ready = !!ready;
  }

  start(code: string, playerId: string) {
    const room = this.get(code);
    if (room.hostId !== playerId) throw new RoomError('방장만 게임을 시작할 수 있습니다.');
    if (room.status !== 'waiting') throw new RoomError('이미 게임이 시작되었습니다.');
    const { min } = PLAYER_LIMITS[room.kind];
    if (room.players.length < min) throw new RoomError(`최소 ${min}명이 모여야 시작할 수 있습니다.`);
    if (!room.players.every((p) => p.id === room.hostId || p.ready)) throw new RoomError(START_NOT_READY_ERROR);
    const seats = room.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar }));
    if (room.kind === 'mine') room.mine = createMine(seats, Math.floor(this.rng() * 2 ** 31));
    else room.game = createGame(seats, this.rng);
    room.status = 'playing';
  }

  /** 보물굴 탐험대 행동. 판정은 전부 서버의 규칙 엔진에서. */
  actMine(code: string, playerId: string, action: MineAction): { peek?: { goal: number; content: GoalContent } } {
    const room = this.get(code);
    if (room.kind !== 'mine' || !room.mine || room.status === 'waiting') throw new RoomError('진행 중인 게임이 없습니다.');
    const idx = room.mine.players.findIndex((p) => p.id === playerId);
    if (idx < 0) throw new RoomError('이 방의 참가자가 아닙니다.');
    const res = applyMine(room.mine, idx, action);
    if (!res.ok) throw new RoomError(res.error);
    room.mine = res.state;
    room.status = res.state.phase === 'gameOver' ? 'ended' : 'playing';
    return res.peek ? { peek: res.peek } : {};
  }

  act(code: string, playerId: string, action: GameAction) {
    const room = this.get(code);
    if (room.kind !== 'splendor' || room.status !== 'playing' || !room.game) throw new RoomError('진행 중인 게임이 없습니다.');
    const res = applyAction(room.game, playerId, action);
    if (!res.ok) throw new RoomError(res.error);
    room.game = res.state;
    if (res.state.phase === 'ended') room.status = 'ended';
  }

  /** 게임이 끝난 방을 다시 대기 상태로 (방장만) */
  rematch(code: string, playerId: string) {
    const room = this.get(code);
    if (room.hostId !== playerId) throw new RoomError('방장만 다시 하기를 할 수 있습니다.');
    if (room.status !== 'ended') throw new RoomError('게임이 끝난 뒤에만 다시 할 수 있습니다.');
    room.status = 'waiting';
    room.game = null;
    room.mine = null;
    room.players = room.players.filter((p) => p.connected);
    for (const p of room.players) p.ready = false;
    if (!room.players.some((p) => p.id === room.hostId) && room.players[0]) room.hostId = room.players[0].id;
  }

  /** 주기적 정리. 바뀐 방 코드 목록을 돌려준다. */
  sweep(): string[] {
    const t = this.now();
    const changed: string[] = [];
    for (const room of [...this.rooms.values()]) {
      if (room.status === 'waiting') {
        const stale = room.players.filter((p) => !p.connected && p.disconnectedAt !== null && t - p.disconnectedAt > WAITING_GRACE_MS);
        if (stale.length) {
          for (const p of stale) this.removePlayer(room, p.id);
          changed.push(room.code);
        }
      } else if (room.players.every((p) => !p.connected && p.disconnectedAt !== null && t - p.disconnectedAt > EMPTY_ROOM_TTL_MS)) {
        this.rooms.delete(room.code);
        changed.push(room.code);
      }
    }
    return changed;
  }

  summaries(): RoomSummary[] {
    return [...this.rooms.values()]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((r) => ({
        code: r.code,
        name: r.name,
        hostName: r.players.find((p) => p.id === r.hostId)?.name ?? '',
        playerCount: r.players.length,
        maxPlayers: PLAYER_LIMITS[r.kind].max,
        status: r.status,
        kind: r.kind,
      }));
  }

  view(room: Room, viewerId: string): RoomView {
    return {
      code: room.code,
      name: room.name,
      status: room.status,
      hostId: room.hostId,
      maxPlayers: PLAYER_LIMITS[room.kind].max,
      minPlayers: PLAYER_LIMITS[room.kind].min,
      kind: room.kind,
      you: viewerId,
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        ready: p.ready,
        connected: p.connected,
        isHost: p.id === room.hostId,
      })),
      game: room.game ? toGameView(room.game, viewerId) : null,
      mine: room.mine ? toMineView(room.mine, room.mine.players.findIndex((p) => p.id === viewerId)) : null,
    };
  }
}
