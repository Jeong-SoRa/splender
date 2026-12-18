import { beforeEach, describe, expect, it } from 'vitest';
import { CARDS_BY_LEVEL } from '../cards';
import {
  CardNotFoundError,
  DeckEmptyError,
  NotPlayerTurnError,
  ReservationLimitError,
} from '../errors';
import { reserveBoardCard, reserveFromDeck } from '../reserve';
import { setupGame } from '../setup';
import type { GameState } from '../state';

const identityShuffle = <T>(items: readonly T[]): T[] => [...items];

function makeState(): GameState {
  const players = [
    { id: 'p1', name: 'Player 1' },
    { id: 'p2', name: 'Player 2' },
  ];
  return setupGame(players, { shuffle: identityShuffle });
}

describe('reserveBoardCard', () => {
  let state: GameState;

  beforeEach(() => {
    state = makeState();
  });

  it('reserves a face-up card, refills the slot, and grants a gold token', () => {
    reserveBoardCard(state, 'p1', 'L1-diamond-1');

    const player = state.players[0];
    expect(player.reserved.map((c) => c.id)).toEqual(['L1-diamond-1']);
    expect(player.tokens.gold).toBe(1);
    expect(state.tokens.gold).toBe(4);
    expect(state.board[1][0]?.id).toBe(CARDS_BY_LEVEL[1][4].id);
    expect(state.currentPlayerIndex).toBe(1);
  });

  it('does not grant gold once the bank has none left', () => {
    state.tokens.gold = 0;

    reserveBoardCard(state, 'p1', 'L1-diamond-1');

    expect(state.players[0].tokens.gold).toBe(0);
  });

  it('rejects reserving a 4th card', () => {
    // the level-1 board starts out as all 4 "diamond" bonus cards (L1-diamond-1..4)
    reserveBoardCard(state, 'p1', 'L1-diamond-1');
    state.currentPlayerIndex = 0;
    reserveBoardCard(state, 'p1', 'L1-diamond-2');
    state.currentPlayerIndex = 0;
    reserveBoardCard(state, 'p1', 'L1-diamond-3');
    state.currentPlayerIndex = 0;

    expect(() => reserveBoardCard(state, 'p1', 'L1-diamond-4')).toThrow(ReservationLimitError);
  });

  it('triggers a pending discard if the bonus gold pushes the player over 10 tokens', () => {
    state.players[0].tokens.diamond = 10;

    reserveBoardCard(state, 'p1', 'L1-diamond-1');

    expect(state.pendingDiscard).toEqual({ playerId: 'p1', excess: 1 });
    expect(state.currentPlayerIndex).toBe(0);
  });

  it('throws for an unknown board card id', () => {
    expect(() => reserveBoardCard(state, 'p1', 'not-a-real-card')).toThrow(CardNotFoundError);
  });

  it('rejects acting out of turn', () => {
    expect(() => reserveBoardCard(state, 'p2', 'L1-diamond-1')).toThrow(NotPlayerTurnError);
  });
});

describe('reserveFromDeck', () => {
  let state: GameState;

  beforeEach(() => {
    state = makeState();
  });

  it('reserves the top card of the deck without touching the board', () => {
    const topCard = state.decks[2][0];

    reserveFromDeck(state, 'p1', 2);

    expect(state.players[0].reserved.map((c) => c.id)).toEqual([topCard.id]);
    expect(state.players[0].tokens.gold).toBe(1);
    expect(state.board[2]).toEqual(CARDS_BY_LEVEL[2].slice(0, 4));
    expect(state.decks[2]).toHaveLength(CARDS_BY_LEVEL[2].length - 4 - 1);
  });

  it('throws when the deck for that level is empty', () => {
    state.decks[3] = [];

    expect(() => reserveFromDeck(state, 'p1', 3)).toThrow(DeckEmptyError);
  });
});
