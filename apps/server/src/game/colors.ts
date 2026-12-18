export type GemColor = 'diamond' | 'sapphire' | 'emerald' | 'ruby' | 'onyx';

export const GEM_COLORS: readonly GemColor[] = ['diamond', 'sapphire', 'emerald', 'ruby', 'onyx'];

export const GOLD = 'gold' as const;

export type TokenColor = GemColor | typeof GOLD;

export const TOKEN_COLORS: readonly TokenColor[] = [...GEM_COLORS, GOLD];
