import { beforeEach, describe, expect, it } from 'vitest';
import { GameNotFoundError } from '../errors';
import { GameManager } from '../manager';

const identityShuffle = <T>(items: readonly T[]): T[] => [...items];

const PLAYERS = [
  { id: 'p1', name: 'Player 1' },
  { id: 'p2', name: 'Player 2' },
];

describe('GameManager', () => {
  let manager: GameManager;

  beforeEach(() => {
    manager = new GameManager();
  });

  it('starts a game and returns it via getState', () => {
    const started = manager.startGame('AB12', PLAYERS, { shuffle: identityShuffle });

    expect(manager.getState('AB12')).toBe(started);
    expect(started.players.map((p) => p.id)).toEqual(['p1', 'p2']);
  });

  it('hasGame reports whether a room currently has an active game', () => {
    expect(manager.hasGame('AB12')).toBe(false);

    manager.startGame('AB12', PLAYERS, { shuffle: identityShuffle });

    expect(manager.hasGame('AB12')).toBe(true);
    expect(manager.hasGame('ZZZZ')).toBe(false);
  });

  it('throws GameNotFoundError for a room with no active game', () => {
    expect(() => manager.getState('ZZZZ')).toThrow(GameNotFoundError);
    expect(() => manager.takeTokens('ZZZZ', 'p1', ['diamond', 'sapphire', 'emerald'])).toThrow(
      GameNotFoundError,
    );
  });

  it('takeTokens mutates the stored state for the room', () => {
    manager.startGame('AB12', PLAYERS, { shuffle: identityShuffle });

    manager.takeTokens('AB12', 'p1', ['diamond', 'sapphire', 'emerald']);

    const state = manager.getState('AB12');
    expect(state.players[0].tokens.diamond).toBe(1);
    expect(state.currentPlayerIndex).toBe(1);
  });

  it('purchaseCard automatically visits a qualifying noble and evaluates end-of-turn', () => {
    manager.startGame('AB12', PLAYERS, { shuffle: identityShuffle });
    const state = manager.getState('AB12');
    const player = state.players[0];

    // noble-3c-1 needs diamond/sapphire/emerald x4; give 3 colors already, then buy
    // L1-diamond-1 (bonus: diamond, cost: sapphire/emerald/ruby 1 each) to complete diamond x4.
    for (let i = 0; i < 4; i += 1) {
      player.purchased.push({ id: `fake-sapphire-${i}`, level: 1, bonus: 'sapphire', points: 0, cost: {} });
    }
    for (let i = 0; i < 4; i += 1) {
      player.purchased.push({ id: `fake-emerald-${i}`, level: 1, bonus: 'emerald', points: 0, cost: {} });
    }
    for (let i = 0; i < 3; i += 1) {
      player.purchased.push({ id: `fake-diamond-${i}`, level: 1, bonus: 'diamond', points: 0, cost: {} });
    }
    player.tokens.sapphire = 1;
    player.tokens.emerald = 1;
    player.tokens.ruby = 1;

    manager.purchaseCard('AB12', 'p1', 'L1-diamond-1');

    expect(player.nobles.map((n) => n.id)).toEqual(['noble-3c-1']);
    expect(state.nobles.some((n) => n.id === 'noble-3c-1')).toBe(false);
  });

  it('purchaseCard marks the final round trigger once a player reaches 15 points', () => {
    manager.startGame('AB12', PLAYERS, { shuffle: identityShuffle });
    const state = manager.getState('AB12');
    const player = state.players[0];
    player.purchased.push({ id: 'fake-15pt', level: 3, bonus: 'onyx', points: 15, cost: {} });
    player.tokens.sapphire = 1;
    player.tokens.emerald = 1;
    player.tokens.ruby = 1;

    manager.purchaseCard('AB12', 'p1', 'L1-diamond-1');

    expect(state.finalRoundTriggeredBy).toBe('p1');
  });
});
