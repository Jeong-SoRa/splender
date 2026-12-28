/**
 * 보물굴 탐험대: 숨은 역할 광산 길잇기 게임의 공유 타입.
 * 좌표는 출발 칸이 (0,0), 위쪽(N)이 y+1, 목표 카드 3장은 y=GOAL_Y 줄에 있다.
 */
export type Tool = 'pick' | 'lantern' | 'rope';
export type Role = 'explorer' | 'mole';
/** 0=N(위, 목표 쪽) 1=E 2=S 3=W */
export type Dir = 0 | 1 | 2 | 3;
export type Edges = [boolean, boolean, boolean, boolean];

/** 길 모양. -x 가 붙은 것은 가운데가 막힌 막다른 길 */
export type ShapeKey =
  | 'cross'
  | 'tee'
  | 'straight'
  | 'corner'
  | 'cross-x'
  | 'tee-x'
  | 'straight-x'
  | 'corner-x'
  | 'stub-x';

export type Card =
  | { id: string; kind: 'path'; shape: ShapeKey }
  | { id: string; kind: 'break'; tool: Tool }
  | { id: string; kind: 'repair'; tools: Tool[] }
  | { id: string; kind: 'peek' }
  | { id: string; kind: 'blast' };

export type Tile =
  | { kind: 'start' }
  | { kind: 'path'; shape: ShapeKey; rot: number; cardId: string }
  | { kind: 'goal'; goal: number };

export type GoalContent = 'gold' | 'stone';

export interface Goal {
  x: number;
  y: number;
  content: GoalContent;
  revealed: boolean;
}

export interface MinePlayer {
  id: string;
  name: string;
  avatar: string;
  role: Role;
  hand: Card[];
  broken: Tool[];
  coins: number;
  /** 이번 라운드에 망원경으로 본 목표 번호 */
  seen: number[];
}

export interface LogEntry {
  round: number;
  text: string;
}

export interface RoundResult {
  round: number;
  winner: 'explorers' | 'moles';
  /** 보물에 길을 이은 사람 (두더지 승리면 null) */
  finder: number | null;
  gains: number[];
  roles: Role[];
  leftoverRole: Role;
}

export type MinePhase = 'playing' | 'roundOver' | 'gameOver';

export interface MineState {
  version: 1;
  players: MinePlayer[];
  round: number;
  totalRounds: number;
  deck: Card[];
  discards: number;
  board: Record<string, Tile>;
  goals: Goal[];
  current: number;
  roundStarter: number;
  phase: MinePhase;
  /** 아무에게도 안 나눠 준 역할 카드 한 장 (라운드 끝에 공개) */
  leftoverRole: Role;
  rng: number;
  log: LogEntry[];
  results: RoundResult[];
}

export type MineAction =
  | { type: 'path'; cardId: string; x: number; y: number; rot: number }
  | { type: 'break'; cardId: string; target: number }
  | { type: 'repair'; cardId: string; target: number; tool: Tool }
  | { type: 'peek'; cardId: string; goal: number }
  | { type: 'blast'; cardId: string; x: number; y: number }
  | { type: 'discard'; cardId: string }
  | { type: 'nextRound' };

export type MineResult =
  | { ok: true; state: MineState; peek?: { goal: number; content: GoalContent } }
  | { ok: false; error: string };
