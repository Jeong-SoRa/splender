import { describe, expect, it } from 'vitest';
import { createReconnectRegistry } from '../reconnect';

describe('ReconnectRegistry', () => {
  it('resolves a token back to the room code and player id it was issued for', () => {
    const registry = createReconnectRegistry();

    const token = registry.issueToken('AB12', 'player-1');

    expect(registry.resolve(token)).toEqual({ code: 'AB12', playerId: 'player-1' });
  });

  it('returns null for an unknown token', () => {
    const registry = createReconnectRegistry();

    expect(registry.resolve('not-a-real-token')).toBeNull();
  });

  it('issues distinct tokens for different players', () => {
    const registry = createReconnectRegistry();

    const tokenA = registry.issueToken('AB12', 'player-1');
    const tokenB = registry.issueToken('AB12', 'player-2');

    expect(tokenA).not.toBe(tokenB);
    expect(registry.resolve(tokenA)).toEqual({ code: 'AB12', playerId: 'player-1' });
    expect(registry.resolve(tokenB)).toEqual({ code: 'AB12', playerId: 'player-2' });
  });

  it('keeps resolving the same token across repeated reconnects', () => {
    const registry = createReconnectRegistry();
    const token = registry.issueToken('AB12', 'player-1');

    expect(registry.resolve(token)).toEqual({ code: 'AB12', playerId: 'player-1' });
    expect(registry.resolve(token)).toEqual({ code: 'AB12', playerId: 'player-1' });
  });
});
