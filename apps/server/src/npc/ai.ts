import type { DevelopmentCard } from '../game/cards';
import { GEM_COLORS, GOLD, type GemColor, type TokenColor } from '../game/colors';
import { computePayment } from '../game/purchase';
import { cardBonusCount, getPlayer, type GameState, type PlayerGameState } from '../game/state';
import type { Difficulty } from './difficulty';

export type NpcAction =
  | { readonly type: 'purchase'; readonly cardId: string }
  | { readonly type: 'takeTokens'; readonly colors: GemColor[] }
  | { readonly type: 'reserveBoard'; readonly cardId: string }
  | { readonly type: 'reserveDeck'; readonly level: 1 | 2 | 3 };

function boardCards(state: GameState): DevelopmentCard[] {
  return ([1, 2, 3] as const).flatMap((level) =>
    state.board[level].filter((card): card is DevelopmentCard => card !== null),
  );
}

function affordableCards(state: GameState, player: PlayerGameState): DevelopmentCard[] {
  return [...boardCards(state), ...player.reserved].filter(
    (card) => computePayment(player, card) !== null,
  );
}

function cardCostTotal(card: DevelopmentCard): number {
  return GEM_COLORS.reduce((sum, color) => sum + (card.cost[color] ?? 0), 0);
}

function scoreAffordableCard(card: DevelopmentCard, difficulty: Difficulty): number {
  if (difficulty === 'easy') {
    return Math.random();
  }
  const base = card.points * 4 - cardCostTotal(card);
  return difficulty === 'hard' && card.points >= 3 ? base + 2 : base;
}

function pickBestAffordableCard(
  cards: readonly DevelopmentCard[],
  difficulty: Difficulty,
): DevelopmentCard {
  return cards.reduce((best, card) =>
    scoreAffordableCard(card, difficulty) > scoreAffordableCard(best, difficulty) ? card : best,
  );
}

/** How many more units of `color` this player still needs to afford `card`. */
function remainingNeed(player: PlayerGameState, card: DevelopmentCard, color: GemColor): number {
  const cost = card.cost[color] ?? 0;
  if (cost === 0) {
    return 0;
  }
  const discounted = Math.max(0, cost - cardBonusCount(player, color));
  return Math.max(0, discounted - player.tokens[color]);
}

function cheapestTargetCards(
  state: GameState,
  player: PlayerGameState,
  count: number,
): DevelopmentCard[] {
  return [...boardCards(state), ...player.reserved]
    .slice()
    .sort((a, b) => cardCostTotal(a) - cardCostTotal(b))
    .slice(0, count);
}

function colorsByNeed(
  state: GameState,
  player: PlayerGameState,
  targets: readonly DevelopmentCard[],
): GemColor[] {
  const need: Record<GemColor, number> = {
    diamond: 0,
    sapphire: 0,
    emerald: 0,
    ruby: 0,
    onyx: 0,
  };
  targets.forEach((card) => {
    GEM_COLORS.forEach((color) => {
      need[color] += remainingNeed(player, card, color);
    });
  });

  return [...GEM_COLORS]
    .filter((color) => state.tokens[color] > 0)
    .sort((a, b) => need[b] - need[a] || GEM_COLORS.indexOf(a) - GEM_COLORS.indexOf(b));
}

function pickTokenColors(state: GameState, player: PlayerGameState, difficulty: Difficulty): GemColor[] | null {
  const available = [...GEM_COLORS].filter((color) => state.tokens[color] > 0);

  let ordered: GemColor[];
  if (difficulty === 'easy') {
    ordered = [...available].sort(() => Math.random() - 0.5);
  } else {
    const targetCount = difficulty === 'hard' ? 2 : 1;
    ordered = colorsByNeed(state, player, cheapestTargetCards(state, player, targetCount));
  }

  if (ordered.length >= 3) {
    return ordered.slice(0, 3);
  }

  const twoSameCandidates = (difficulty === 'easy' ? available : ordered).filter(
    (color) => state.tokens[color] >= 4,
  );
  if (twoSameCandidates.length > 0) {
    const color = twoSameCandidates[0];
    return [color, color];
  }

  return null;
}

function pickReserveAction(state: GameState, player: PlayerGameState): NpcAction | null {
  if (player.reserved.length >= 3) {
    return null;
  }

  const cards = boardCards(state);
  if (cards.length > 0) {
    const best = cards.reduce((a, b) => (b.points > a.points ? b : a));
    return { type: 'reserveBoard', cardId: best.id };
  }

  const level = ([1, 2, 3] as const).find((lvl) => state.decks[lvl].length > 0);
  if (level) {
    return { type: 'reserveDeck', level };
  }

  return null;
}

/**
 * Decides the NPC's action for its turn. Falls back purchase -> take tokens -> reserve,
 * which always finds a legal move except in the vanishingly rare case where the board,
 * every deck, and every take-tokens combination are simultaneously exhausted.
 */
export function decideAction(state: GameState, playerId: string, difficulty: Difficulty): NpcAction {
  const player = getPlayer(state, playerId);

  const affordable = affordableCards(state, player);
  if (affordable.length > 0) {
    return { type: 'purchase', cardId: pickBestAffordableCard(affordable, difficulty).id };
  }

  const colors = pickTokenColors(state, player, difficulty);
  if (colors) {
    return { type: 'takeTokens', colors };
  }

  const reserveAction = pickReserveAction(state, player);
  if (reserveAction) {
    return reserveAction;
  }

  throw new Error(`NPC ${playerId} has no legal action available`);
}

export function decideDiscard(
  state: GameState,
  playerId: string,
): Partial<Record<TokenColor, number>> {
  const player = getPlayer(state, playerId);
  const excess = state.pendingDiscard?.excess ?? 0;

  const order: TokenColor[] = [...[...GEM_COLORS].sort((a, b) => player.tokens[b] - player.tokens[a]), GOLD];

  const discard: Partial<Record<TokenColor, number>> = {};
  let remaining = excess;
  for (const color of order) {
    if (remaining <= 0) {
      break;
    }
    const take = Math.min(player.tokens[color], remaining);
    if (take > 0) {
      discard[color] = take;
      remaining -= take;
    }
  }

  return discard;
}
