import type { GemColor } from './colors';
import { NobleNotQualifiedError } from './errors';
import type { Noble } from './nobles';
import { cardBonusCount, getPlayer, type GameState } from './state';

export function qualifyingNobles(state: GameState, playerId: string): Noble[] {
  const player = getPlayer(state, playerId);

  return state.nobles.filter((noble) =>
    (Object.entries(noble.requirement) as Array<[GemColor, number]>).every(
      ([color, amount]) => cardBonusCount(player, color) >= amount,
    ),
  );
}

export function visitNoble(state: GameState, playerId: string, nobleId?: string): Noble | null {
  const candidates = qualifyingNobles(state, playerId);

  let chosen: Noble | undefined;
  if (nobleId) {
    chosen = candidates.find((noble) => noble.id === nobleId);
    if (!chosen) {
      throw new NobleNotQualifiedError(nobleId);
    }
  } else {
    if (candidates.length === 0) {
      return null;
    }
    chosen = candidates[0];
  }

  const boardIndex = state.nobles.findIndex((noble) => noble.id === chosen?.id);
  state.nobles.splice(boardIndex, 1);

  const player = getPlayer(state, playerId);
  player.nobles.push(chosen);

  return chosen;
}
