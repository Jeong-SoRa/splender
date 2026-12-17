import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PRIVATE_TOKEN_STORAGE_KEY,
  getStoredPrivateToken,
  setStoredPrivateToken,
  verifyPrivatePassword,
} from '../privateAccess';

describe('privateAccess', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves with the issued token on a successful verification', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ token: 'token-abc' }),
      }),
    );

    const token = await verifyPrivatePassword('http://localhost:4000', 'friends-only');

    expect(token).toBe('token-abc');
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/api/private/verify',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('rejects when the server responds with a non-ok status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        json: () => Promise.resolve({ error: 'INVALID_PASSWORD' }),
      }),
    );

    await expect(verifyPrivatePassword('http://localhost:4000', 'wrong')).rejects.toThrow();
  });

  it('stores and retrieves the private token via localStorage', () => {
    expect(getStoredPrivateToken()).toBeNull();

    setStoredPrivateToken('token-xyz');

    expect(getStoredPrivateToken()).toBe('token-xyz');
    expect(window.localStorage.getItem(PRIVATE_TOKEN_STORAGE_KEY)).toBe('token-xyz');
  });
});
