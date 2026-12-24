import type { GemColor, TokenColor } from './colors';
import { evaluateEndOfTurn } from './endgame';
import { GameNotFoundError } from './errors';
import { visitNoble } from './nobleVisit';
import { purchaseCard as applyPurchaseCard } from './purchase';
import { reserveBoardCard as applyReserveBoardCard, reserveFromDeck as applyReserveFromDeck } from './reserve';
import { setupGame, type SetupOptions } from './setup';
import type { GameState } from './state';
import { discardTokens as applyDiscardTokens, takeTokens as applyTakeTokens } from './tokens';

export class GameManager {
  private readonly games = new Map<string, GameState>();

  startGame(
    code: string,
    players: ReadonlyArray<{ id: string; name: string }>,
    options?: SetupOptions,
  ): GameState {
    const state = setupGame(players, options);
    this.games.set(code, state);
    return state;
  }

  getState(code: string): GameState {
    return this.getStateOrThrow(code);
  }

  hasGame(code: string): boolean {
    return this.games.has(code);
  }

  takeTokens(code: string, playerId: string, colors: readonly GemColor[]): GameState {
    const state = this.getStateOrThrow(code);
    applyTakeTokens(state, playerId, colors);
    evaluateEndOfTurn(state, playerId);
    return state;
  }

  discardTokens(
    code: string,
    playerId: string,
    discard: Partial<Record<TokenColor, number>>,
  ): GameState {
    const state = this.getStateOrThrow(code);
    applyDiscardTokens(state, playerId, discard);
    evaluateEndOfTurn(state, playerId);
    return state;
  }

  purchaseCard(code: string, playerId: string, cardId: string): GameState {
    const state = this.getStateOrThrow(code);
    applyPurchaseCard(state, playerId, cardId);
    visitNoble(state, playerId);
    evaluateEndOfTurn(state, playerId);
    return state;
  }

  reserveBoardCard(code: string, playerId: string, cardId: string): GameState {
    const state = this.getStateOrThrow(code);
    applyReserveBoardCard(state, playerId, cardId);
    evaluateEndOfTurn(state, playerId);
    return state;
  }

  reserveFromDeck(code: string, playerId: string, level: 1 | 2 | 3): GameState {
    const state = this.getStateOrThrow(code);
    applyReserveFromDeck(state, playerId, level);
    evaluateEndOfTurn(state, playerId);
    return state;
  }

  chooseNoble(code: string, playerId: string, nobleId: string): GameState {
    const state = this.getStateOrThrow(code);
    visitNoble(state, playerId, nobleId);
    return state;
  }

  private getStateOrThrow(code: string): GameState {
    const state = this.games.get(code);
    if (!state) {
      throw new GameNotFoundError(code);
    }
    return state;
  }
}
