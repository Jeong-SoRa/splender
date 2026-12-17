import { describe, expect, it } from 'vitest';
import { pokemonArtworkUrl } from '../pokemonArt';

describe('pokemonArtworkUrl', () => {
  it('deterministically returns the same artwork URL for the same color and card id', () => {
    const first = pokemonArtworkUrl('ruby', 'card-042');
    const second = pokemonArtworkUrl('ruby', 'card-042');

    expect(first).toBe(second);
    expect(first).toMatch(
      /^https:\/\/raw\.githubusercontent\.com\/PokeAPI\/sprites\/master\/sprites\/pokemon\/other\/official-artwork\/\d+\.png$/,
    );
  });

  it('maps different colors to pokemon from different type pools for the same card id', () => {
    const ruby = pokemonArtworkUrl('ruby', 'card-042');
    const sapphire = pokemonArtworkUrl('sapphire', 'card-042');

    expect(ruby).not.toBe(sapphire);
  });
});
