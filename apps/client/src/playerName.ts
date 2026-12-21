export const PLAYER_NAME_STORAGE_KEY = 'splender:playerName';

export function getStoredPlayerName(): string | null {
  return window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY);
}

export function setStoredPlayerName(name: string): void {
  window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, name);
}
