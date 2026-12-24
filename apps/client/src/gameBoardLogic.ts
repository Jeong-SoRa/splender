import type { GameCard, GamePlayerState, GameState } from './roomClient';

export function isMyTurn(state: GameState, myPlayerId: string): boolean {
  return state.players[state.currentPlayerIndex]?.id === myPlayerId;
}

export function getMyPendingDiscard(
  state: GameState,
  myPlayerId: string,
): { playerId: string; excess: number } | null {
  return state.pendingDiscard && state.pendingDiscard.playerId === myPlayerId
    ? state.pendingDiscard
    : null;
}

export function getMyPlayer(state: GameState, myPlayerId: string): GamePlayerState | undefined {
  return state.players.find((p) => p.id === myPlayerId);
}

export function formatCost(card: GameCard): string {
  return Object.entries(card.cost)
    .map(([color, amount]) => `${color} ${amount}`)
    .join(', ');
}

export function parseDiscardAmounts(discardAmounts: Record<string, string>): Record<string, number> {
  const discard: Record<string, number> = {};
  for (const [color, amount] of Object.entries(discardAmounts)) {
    const parsed = Number(amount);
    if (parsed > 0) {
      discard[color] = parsed;
    }
  }
  return discard;
}

export function playerScore(player: GamePlayerState): number {
  const cardPoints = player.purchased.reduce((sum, card) => sum + card.points, 0);
  const noblePoints = player.nobles.reduce((sum, noble) => sum + noble.points, 0);
  return cardPoints + noblePoints;
}

export function bonusCounts(player: GamePlayerState): Record<string, number> {
  const counts: Record<string, number> = {};
  player.purchased.forEach((card) => {
    counts[card.bonus] = (counts[card.bonus] ?? 0) + 1;
  });
  return counts;
}
