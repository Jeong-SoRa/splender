const GEM_ICON_FILES: Record<string, string> = {
  diamond: 'card-diamond.png',
  sapphire: 'card-sapphire.png',
  emerald: 'card-emerald.png',
  ruby: 'card-ruby.png',
  onyx: 'card-onyx.png',
  gold: 'card-gold.png',
};

export function gemIconUrl(color: string): string | undefined {
  const file = GEM_ICON_FILES[color];
  return file ? `${import.meta.env.BASE_URL}assets/gems/${file}` : undefined;
}
