const AVATAR_COUNT = 6;

export function avatarUrl(index: number): string {
  const n = ((index % AVATAR_COUNT) + AVATAR_COUNT) % AVATAR_COUNT;
  return `${import.meta.env.BASE_URL}assets/characters/avatar-${String(n + 1).padStart(2, '0')}.png`;
}

export function lobbyMascotUrl(): string {
  return `${import.meta.env.BASE_URL}assets/characters/lobby-mascot.png`;
}
