// Mirrors the --gem-* custom properties in ../index.css. Three.js materials
// take raw color values, not CSS variables, so this table is a deliberate,
// small duplication — keep the two in sync by hand if the palette changes.
const GEM_HEX_COLORS: Record<string, string> = {
  diamond: '#f5f5f0',
  sapphire: '#2b5fab',
  emerald: '#2f9e5c',
  ruby: '#c0392b',
  onyx: '#2b2b2b',
  gold: '#d4a017',
};

const FALLBACK_COLOR = '#999999';

export function gemHexColor(color: string): string {
  return GEM_HEX_COLORS[color] ?? FALLBACK_COLOR;
}
