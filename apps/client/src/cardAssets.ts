import type { GameCard } from './roomClient';

const CARD_VARIANTS_PER_LEVEL = 3;

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function cardTemplateUrl(card: Pick<GameCard, 'id' | 'level'>): string {
  const variant = (hashString(card.id) % CARD_VARIANTS_PER_LEVEL) + 1;
  return `${import.meta.env.BASE_URL}assets/cards/level${card.level}-${variant}.png`;
}
