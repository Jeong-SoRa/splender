import { beforeEach, describe, expect, it } from 'vitest';
import { PLAYER_NAME_STORAGE_KEY, getStoredPlayerName, setStoredPlayerName } from '../playerName';

describe('playerName', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('returns null when no name has been stored yet', () => {
    expect(getStoredPlayerName()).toBeNull();
  });

  it('stores and retrieves the player name via localStorage', () => {
    setStoredPlayerName('호스트');

    expect(getStoredPlayerName()).toBe('호스트');
    expect(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)).toBe('호스트');
  });
});
