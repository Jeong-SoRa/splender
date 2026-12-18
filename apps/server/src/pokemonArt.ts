import type { GemColor } from './game/colors';

export type CardColor = GemColor;

type PokemonType = 'fairy' | 'water' | 'grass' | 'fire' | 'rock';

const COLOR_TO_POKEMON_TYPE: Record<CardColor, PokemonType> = {
  diamond: 'fairy',
  sapphire: 'water',
  emerald: 'grass',
  ruby: 'fire',
  onyx: 'rock',
};

const TYPE_POKEMON_IDS: Record<PokemonType, readonly number[]> = {
  fairy: [35, 36, 173, 174, 175, 176, 183, 184, 209, 210],
  water: [7, 8, 9, 54, 55, 60, 61, 62, 116, 117],
  grass: [1, 2, 3, 43, 44, 45, 69, 70, 71, 102],
  fire: [4, 5, 6, 37, 38, 58, 59, 126, 136, 146],
  rock: [74, 75, 76, 95, 111, 112, 138, 139, 140, 141],
};

function hashToIndex(value: string, modulo: number): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash % modulo;
}

export function pokemonIdForCard(color: CardColor, cardId: string): number {
  const pool = TYPE_POKEMON_IDS[COLOR_TO_POKEMON_TYPE[color]];
  return pool[hashToIndex(cardId, pool.length)];
}

export function pokemonArtworkUrl(color: CardColor, cardId: string): string {
  const pokemonId = pokemonIdForCard(color, cardId);
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${pokemonId}.png`;
}
