import { getCurrentPlayer, getPlayer, type GameState, type PlayerGameState } from './state';

const WINNING_POINTS = 15;

export function playerPoints(player: PlayerGameState): number {
  const cardPoints = player.purchased.reduce((sum, card) => sum + card.points, 0);
  const noblePoints = player.nobles.reduce((sum, noble) => sum + noble.points, 0);
  return cardPoints + noblePoints;
}

function comparePlayers(a: PlayerGameState, b: PlayerGameState): number {
  const pointsDiff = playerPoints(a) - playerPoints(b);
  if (pointsDiff !== 0) {
    return pointsDiff;
  }
  return b.purchased.length - a.purchased.length;
}

export function determineWinner(state: GameState): string {
  let winner = state.players[0];
  for (const player of state.players.slice(1)) {
    if (comparePlayers(player, winner) > 0) {
      winner = player;
    }
  }
  return winner.id;
}

function finishGame(state: GameState): void {
  state.status = 'finished';
  state.winnerId = determineWinner(state);
}

export function evaluateEndOfTurn(state: GameState, playerId: string): void {
  if (state.status !== 'in_progress') {
    return;
  }

  const player = getPlayer(state, playerId);
  if (state.finalRoundTriggeredBy === null && playerPoints(player) >= WINNING_POINTS) {
    state.finalRoundTriggeredBy = playerId;
  }

  if (state.finalRoundTriggeredBy !== null && getCurrentPlayer(state).id === state.finalRoundTriggeredBy) {
    finishGame(state);
  }
}
