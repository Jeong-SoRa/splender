import { beforeEach, describe, expect, it } from 'vitest';
import type { GemColor } from '../colors';
import { NobleNotQualifiedError } from '../errors';
import { qualifyingNobles, visitNoble } from '../nobleVisit';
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

function giveBonuses(player: PlayerGameState, color: GemColor, count: number): void {
  for (let i = 0; i < count; i += 1) {
    player.purchased.push({ id: `fake-${color}-${i}`, level: 1, bonus: color, points: 0, cost: {} });
  }
}

describe('qualifyingNobles / visitNoble', () => {
  let state: GameState;

  beforeEach(() => {
    state = makeState();
    // 2-player board nobles: noble-3c-1 (diamond,sapphire,emerald x4),
    // noble-3c-2 (sapphire,emerald,ruby x4), noble-3c-3 (emerald,ruby,onyx x4)
  });

  it('returns an empty list when no noble requirement is met', () => {
    expect(qualifyingNobles(state, 'p1')).toHaveLength(0);
  });

  it('returns only the nobles whose full requirement is met', () => {
    const player = state.players[0];
    giveBonuses(player, 'diamond', 4);
    giveBonuses(player, 'sapphire', 4);
    giveBonuses(player, 'emerald', 4);

    const qualified = qualifyingNobles(state, 'p1');

    expect(qualified.map((n) => n.id)).toEqual(['noble-3c-1']);
  });

  it('visiting the single qualifying noble removes it from the board and credits the player', () => {
    const player = state.players[0];
    giveBonuses(player, 'diamond', 4);
    giveBonuses(player, 'sapphire', 4);
    giveBonuses(player, 'emerald', 4);

    const visited = visitNoble(state, 'p1');

    expect(visited?.id).toBe('noble-3c-1');
    expect(player.nobles.map((n) => n.id)).toEqual(['noble-3c-1']);
    expect(state.nobles.some((n) => n.id === 'noble-3c-1')).toBe(false);
  });

  it('returns null when nobody qualifies', () => {
    expect(visitNoble(state, 'p1')).toBeNull();
  });

  it('lets the caller choose among multiple qualifying nobles', () => {
    const player = state.players[0];
    giveBonuses(player, 'diamond', 4);
    giveBonuses(player, 'sapphire', 4);
    giveBonuses(player, 'emerald', 4);
    giveBonuses(player, 'ruby', 4);

    expect(qualifyingNobles(state, 'p1').map((n) => n.id).sort()).toEqual([
      'noble-3c-1',
      'noble-3c-2',
    ]);

    const visited = visitNoble(state, 'p1', 'noble-3c-2');

    expect(visited?.id).toBe('noble-3c-2');
  });

  it('defaults to the first qualifying noble when none is specified', () => {
    const player = state.players[0];
    giveBonuses(player, 'diamond', 4);
    giveBonuses(player, 'sapphire', 4);
    giveBonuses(player, 'emerald', 4);
    giveBonuses(player, 'ruby', 4);

    const visited = visitNoble(state, 'p1');

    expect(visited?.id).toBe('noble-3c-1');
  });

  it('throws when the player does not actually qualify for the chosen noble', () => {
    expect(() => visitNoble(state, 'p1', 'noble-3c-1')).toThrow(NobleNotQualifiedError);
  });
});
