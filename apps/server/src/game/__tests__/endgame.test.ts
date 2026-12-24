import { beforeEach, describe, expect, it } from 'vitest';
import { determineWinner, evaluateEndOfTurn, isSupplyExhausted } from '../endgame';
import { setupGame } from '../setup';
import type { GameState, PlayerGameState } from '../state';

const identityShuffle = <T>(items: readonly T[]): T[] => [...items];

function makeState(): GameState {
  const players = [
    { id: 'p1', name: 'Player 1' },
    { id: 'p2', name: 'Player 2' },
  ];
  return setupGame(players, { shuffle: identityShuffle });
}

function giveFakePoints(player: PlayerGameState, points: number): void {
  player.purchased.push({
    id: `fake-points-${player.purchased.length}`,
    level: 3,
    bonus: 'diamond',
    points,
    cost: {},
  });
}

describe('evaluateEndOfTurn', () => {
  let state: GameState;

  beforeEach(() => {
    state = makeState();
  });

  it('does nothing while nobody has reached 15 points', () => {
    state.currentPlayerIndex = 1;

    evaluateEndOfTurn(state, 'p1');

    expect(state.finalRoundTriggeredBy).toBeNull();
    expect(state.status).toBe('in_progress');
  });

  it('triggers the final round without ending the game immediately', () => {
    giveFakePoints(state.players[0], 15);
    state.currentPlayerIndex = 1; // the action that scored this already advanced the turn

    evaluateEndOfTurn(state, 'p1');

    expect(state.finalRoundTriggeredBy).toBe('p1');
    expect(state.status).toBe('in_progress');
  });

  it('ends the game once turn order wraps back around to the triggering player', () => {
    giveFakePoints(state.players[0], 15);
    state.currentPlayerIndex = 1;
    evaluateEndOfTurn(state, 'p1');

    state.currentPlayerIndex = 0; // p2's turn just advanced back around to p1
    evaluateEndOfTurn(state, 'p2');

    expect(state.status).toBe('finished');
    expect(state.winnerId).toBe('p1');
  });

  it('ends the game once the board and every deck are empty, even without a 15-point trigger', () => {
    state.board[1] = [null, null, null, null];
    state.board[2] = [null, null, null, null];
    state.board[3] = [null, null, null, null];
    state.decks[1] = [];
    state.decks[2] = [];
    state.decks[3] = [];
    giveFakePoints(state.players[0], 5);
    giveFakePoints(state.players[1], 3);

    evaluateEndOfTurn(state, 'p1');

    expect(state.status).toBe('finished');
    expect(state.winnerId).toBe('p1');
  });

  it('does not end the game early just because the player has not reached 15 points while supply remains', () => {
    evaluateEndOfTurn(state, 'p1');

    expect(state.status).toBe('in_progress');
  });
});

describe('isSupplyExhausted', () => {
  let state: GameState;

  beforeEach(() => {
    state = makeState();
  });

  it('is false at the start of a fresh game', () => {
    expect(isSupplyExhausted(state)).toBe(false);
  });

  it('is true only once the board and every deck are empty', () => {
    state.board[1] = [null, null, null, null];
    state.board[2] = [null, null, null, null];
    state.decks[1] = [];
    state.decks[2] = [];
    state.decks[3] = [];
    // level-3 board still has cards
    expect(isSupplyExhausted(state)).toBe(false);

    state.board[3] = [null, null, null, null];
    expect(isSupplyExhausted(state)).toBe(true);
  });
});

describe('determineWinner', () => {
  let state: GameState;

  beforeEach(() => {
    state = makeState();
  });

  it('awards the win to whoever has the most points', () => {
    giveFakePoints(state.players[0], 10);
    giveFakePoints(state.players[1], 16);

    expect(determineWinner(state)).toBe('p2');
  });

  it('breaks a points tie by fewest purchased development cards', () => {
    giveFakePoints(state.players[0], 15); // 1 card, 15 points
    giveFakePoints(state.players[1], 8);
    giveFakePoints(state.players[1], 7); // 2 cards, 15 points

    expect(determineWinner(state)).toBe('p1');
  });
});
