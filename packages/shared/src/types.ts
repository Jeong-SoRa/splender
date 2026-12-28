import type { MineView } from '@splender/molemine';
/** 보석 색상 (보너스/코스트에 쓰이는 5색) */
export const GEM_COLORS = ['diamond', 'sapphire', 'emerald', 'ruby', 'onyx'] as const;
export type GemColor = (typeof GEM_COLORS)[number];
/** 토큰 종류 = 5색 + 골드(조커) */
export const TOKEN_COLORS = [...GEM_COLORS, 'gold'] as const;
export type TokenColor = (typeof TOKEN_COLORS)[number];

export type GemMap = Record<GemColor, number>;
export type TokenMap = Record<TokenColor, number>;

export type CardLevel = 1 | 2 | 3;
export const CARD_LEVELS: readonly CardLevel[] = [1, 2, 3];

export interface CardDef {
  id: string; // 예: "1-onyx-01"
  level: CardLevel;
  bonus: GemColor;
  points: number;
  cost: GemMap;
}

export interface NobleDef {
  id: string; // 예: "noble-3c-1" (이미지 파일명과 동일)
  points: number;
  requires: GemMap;
}

export interface ReservedCard {
  cardId: string;
  /** 덱에서 비공개로 예약했는지 (상대에게는 레벨만 보임) */
  fromDeck: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  avatar: string;
  tokens: TokenMap;
  cards: string[];
  reserved: ReservedCard[];
  nobles: string[];
}

export type GamePhase = 'action' | 'discard' | 'noble' | 'ended';

export interface LogEntry {
  turn: number;
  playerId: string | null;
  text: string;
}

export interface GameState {
  players: PlayerState[];
  bank: TokenMap;
  board: Record<CardLevel, (string | null)[]>;
  decks: Record<CardLevel, string[]>;
  nobles: string[];
  currentPlayer: number;
  phase: GamePhase;
  /** noble 단계에서 고를 수 있는 귀족 */
  pendingNobles: string[];
  /** 누군가 15점에 도달해 마지막 라운드가 진행 중인지 */
  finalRound: boolean;
  winners: string[];
  turn: number;
  log: LogEntry[];
}

export type CardSource =
  | { from: 'board'; level: CardLevel; index: number }
  | { from: 'reserved'; cardId: string };

export type GameAction =
  | { type: 'takeDifferent'; colors: GemColor[] }
  | { type: 'takeSame'; color: GemColor }
  | { type: 'reserve'; source: { from: 'board'; level: CardLevel; index: number } | { from: 'deck'; level: CardLevel } }
  | { type: 'buy'; source: CardSource }
  | { type: 'returnTokens'; tokens: Partial<TokenMap> }
  | { type: 'chooseNoble'; nobleId: string }
  | { type: 'pass' };

export type ActionResult = { ok: true; state: GameState } | { ok: false; error: string };

/* ---------- 클라이언트로 보내는 공개 뷰 ---------- */

export type ReservedView = { cardId: string; fromDeck: boolean } | { hidden: true; level: CardLevel };

export interface PlayerView extends Omit<PlayerState, 'reserved'> {
  reserved: ReservedView[];
  points: number;
  bonuses: GemMap;
}

export interface GameView {
  players: PlayerView[];
  bank: TokenMap;
  board: Record<CardLevel, (string | null)[]>;
  deckCounts: Record<CardLevel, number>;
  nobles: string[];
  currentPlayer: number;
  phase: GamePhase;
  pendingNobles: string[];
  finalRound: boolean;
  winners: string[];
  turn: number;
  log: LogEntry[];
}

/* ---------- 방 / 로비 ---------- */

export type RoomStatus = 'waiting' | 'playing' | 'ended';

/** 방에서 고를 수 있는 게임 */
export type GameKind = 'splendor' | 'mine';
export const GAME_KINDS: GameKind[] = ['splendor', 'mine'];
export const GAME_NAMES: Record<GameKind, string> = { splendor: '스플렌더', mine: '보물굴 탐험대' };
/** 게임별 인원 (보물굴 탐험대는 @splender/molemine 의 MIN/MAX_PLAYERS 와 같음) */
export const PLAYER_LIMITS: Record<GameKind, { min: number; max: number }> = { splendor: { min: 2, max: 4 }, mine: { min: 3, max: 8 } };

export interface RoomSummary {
  code: string;
  name: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  status: RoomStatus;
  kind: GameKind;
}

export interface RoomPlayerView {
  id: string;
  name: string;
  avatar: string;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
}

export interface RoomView {
  code: string;
  name: string;
  status: RoomStatus;
  hostId: string;
  players: RoomPlayerView[];
  maxPlayers: number;
  minPlayers: number;
  kind: GameKind;
  you: string;
  game: GameView | null;
  /** 보물굴 탐험대: 이 플레이어 시점의 뷰 (남의 역할·손패, 안 뒤집힌 목표는 가려짐) */
  mine: MineView | null;
}

export const MAX_PLAYERS = 4;
export const MIN_PLAYERS = 2;
export const WIN_POINTS = 15;
export const MAX_TOKENS = 10;
export const MAX_RESERVED = 3;
export const BOARD_SLOTS = 4;
