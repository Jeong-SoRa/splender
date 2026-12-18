import { describe, expect, it } from 'vitest';
import { evaluateEndOfTurn } from '../endgame';
import { qualifyingNobles, visitNoble } from '../nobleVisit';
import { purchaseCard } from '../purchase';
import { reserveBoardCard } from '../reserve';
import { setupGame } from '../setup';
import { takeTokens } from '../tokens';

const identityShuffle = <T>(items: readonly T[]): T[] => [...items];

describe('Splendor rules engine — composed turn sequence', () => {
  it('lets a player take tokens, buy a card with them, reserve another, and get noble-checked', () => {
    const state = setupGame(
      [
        { id: 'p1', name: 'Alice' },
        { id: 'p2', name: 'Bob' },
      ],
      { shuffle: identityShuffle },
    );

    // P1: take the exact 3 gem colors L1-diamond-1 costs (sapphire, emerald, ruby)
    takeTokens(state, 'p1', ['sapphire', 'emerald', 'ruby']);
    expect(state.currentPlayerIndex).toBe(1);

    // P2 takes a turn of their own so play comes back to P1
    takeTokens(state, 'p2', ['diamond', 'ruby', 'onyx']);
    expect(state.currentPlayerIndex).toBe(0);

    // P1 buys L1-diamond-1 using exactly the tokens just collected
    purchaseCard(state, 'p1', 'L1-diamond-1');
    const alice = state.players[0];
    expect(alice.purchased.map((c) => c.id)).toEqual(['L1-diamond-1']);
    expect(alice.tokens.sapphire).toBe(0);
    expect(alice.tokens.emerald).toBe(0);
    expect(alice.tokens.ruby).toBe(0);
    expect(state.currentPlayerIndex).toBe(1);

    // P2 reserves a board card and receives a gold wildcard for it
    // (the level-1 board starts out as all 4 "diamond" bonus cards)
    reserveBoardCard(state, 'p2', 'L1-diamond-2');
    const bob = state.players[1];
    expect(bob.reserved.map((c) => c.id)).toEqual(['L1-diamond-2']);
    expect(bob.tokens.gold).toBe(1);
    expect(state.currentPlayerIndex).toBe(0);

    // Nobody qualifies for a noble yet, and the game isn't over
    expect(qualifyingNobles(state, 'p1')).toHaveLength(0);
    expect(visitNoble(state, 'p1')).toBeNull();
    evaluateEndOfTurn(state, 'p1');
    expect(state.status).toBe('in_progress');
    expect(state.winnerId).toBeNull();
  });
});
