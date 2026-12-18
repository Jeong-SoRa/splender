import { beforeEach, describe, expect, it } from 'vitest';
import { CARDS_BY_LEVEL } from '../cards';
import { CardNotFoundError, InsufficientFundsError, NotPlayerTurnError } from '../errors';
import { purchaseCard } from '../purchase';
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

describe('purchaseCard', () => {
  let state: GameState;

  beforeEach(() => {
    state = makeState();
  });

  it('buys a board card by paying exact tokens, gains the bonus, and refills the slot', () => {
    // L1-diamond-1 costs { sapphire: 1, emerald: 1, ruby: 1 }
    const player = state.players[0];
    player.tokens.sapphire = 1;
    player.tokens.emerald = 1;
    player.tokens.ruby = 1;

    purchaseCard(state, 'p1', 'L1-diamond-1');

    expect(player.tokens.sapphire).toBe(0);
    expect(player.tokens.emerald).toBe(0);
    expect(player.tokens.ruby).toBe(0);
    expect(state.tokens.sapphire).toBe(5);
    expect(player.purchased.some((c) => c.id === 'L1-diamond-1')).toBe(true);
    expect(state.board[1][0]?.id).toBe(CARDS_BY_LEVEL[1][4].id);
    expect(state.decks[1]).toHaveLength(CARDS_BY_LEVEL[1].length - 4 - 1);
    expect(state.currentPlayerIndex).toBe(1);
  });

  it('covers a shortfall with gold wildcard tokens', () => {
    // L1-diamond-4 costs { sapphire: 3 }
    const player = state.players[0];
    player.tokens.sapphire = 1;
    player.tokens.gold = 2;

    purchaseCard(state, 'p1', 'L1-diamond-4');

    expect(player.tokens.sapphire).toBe(0);
    expect(player.tokens.gold).toBe(0);
    expect(state.tokens.sapphire).toBe(5);
    expect(state.tokens.gold).toBe(7);
  });

  it('applies bonus-card discounts before charging tokens', () => {
    const player = state.players[0];
    player.purchased.push({ id: 'fake-sapphire', level: 1, bonus: 'sapphire', points: 0, cost: {} });
    player.tokens.sapphire = 2; // discounted cost is 3 - 1 = 2

    purchaseCard(state, 'p1', 'L1-diamond-4');

    expect(player.tokens.sapphire).toBe(0);
    expect(player.tokens.gold).toBe(0);
  });

  it('throws when the player cannot afford the card', () => {
    expect(() => purchaseCard(state, 'p1', 'L1-diamond-4')).toThrow(InsufficientFundsError);
  });

  it('buys a reserved card and removes it from the reservation list', () => {
    const player = state.players[0];
    const reservedCard = CARDS_BY_LEVEL[2][10]; // not one of the 4 cards dealt to the board
    player.reserved.push(reservedCard);
    player.tokens.gold = 10;

    purchaseCard(state, 'p1', reservedCard.id);

    expect(player.reserved).toHaveLength(0);
    expect(player.purchased.some((c) => c.id === reservedCard.id)).toBe(true);
    expect(state.board[2]).toEqual(CARDS_BY_LEVEL[2].slice(0, 4));
  });

  it('throws for a card id that is neither on the board nor reserved by this player', () => {
    expect(() => purchaseCard(state, 'p1', 'not-a-real-card')).toThrow(CardNotFoundError);
  });

  it('rejects acting out of turn', () => {
    expect(() => purchaseCard(state, 'p2', 'L1-diamond-1')).toThrow(NotPlayerTurnError);
  });
});
