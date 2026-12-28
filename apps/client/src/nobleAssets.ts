export function nobleArtworkUrl(nobleId: string): string {
  return `${import.meta.env.BASE_URL}assets/nobles/${nobleId}.png`;
}
