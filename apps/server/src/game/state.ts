import { GOLD, TOKEN_COLORS, type TokenColor } from './colors';
import type { DevelopmentCard } from './cards';
import type { Noble } from './nobles';

export type TokenBank = Record<TokenColor, number>;

export interface PlayerGameState {
  readonly id: string;
  readonly name: string;
  readonly tokens: TokenBank;
  readonly reserved: DevelopmentCard[];
  readonly purchased: DevelopmentCard[];
  readonly nobles: Noble[];
}

export interface PendingDiscard {
  readonly playerId: string;
  readonly excess: number;
}

export interface GameState {
  readonly players: PlayerGameState[];
  readonly tokens: TokenBank;
  readonly decks: Record<1 | 2 | 3, DevelopmentCard[]>;
  readonly board: Record<1 | 2 | 3, Array<DevelopmentCard | null>>;
  readonly nobles: Noble[];
  currentPlayerIndex: number;
  finalRoundTriggeredBy: string | null;
  winnerId: string | null;
  status: 'in_progress' | 'finished';
  pendingDiscard: PendingDiscard | null;
}

export const MAX_TOKENS_IN_HAND = 10;

export function getPlayer(state: GameState, playerId: string): PlayerGameState {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    throw new Error(`Unknown player: ${playerId}`);
  }
  return player;
}

export function getCurrentPlayer(state: GameState): PlayerGameState {
  return state.players[state.currentPlayerIndex];
}

export function advanceTurn(state: GameState): void {
  state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
}

export function emptyTokenBank(): TokenBank {
  const bank = {} as TokenBank;
  TOKEN_COLORS.forEach((color) => {
    bank[color] = 0;
  });
  return bank;
}

export function tokenTotal(tokens: TokenBank): number {
  return TOKEN_COLORS.reduce((sum, color) => sum + tokens[color], 0);
}

export function cardBonusCount(player: PlayerGameState, color: Exclude<TokenColor, typeof GOLD>): number {
  return player.purchased.filter((card) => card.bonus === color).length;
}
