import { describe, expect, it } from 'vitest';
import { createPrivateAccessService } from '../privateAccess';

describe('PrivateAccessService', () => {
  it('issues a token when the correct password is provided', () => {
    const service = createPrivateAccessService('friends-only');

    const token = service.verifyPassword('friends-only');

    expect(token).not.toBeNull();
    expect(typeof token).toBe('string');
  });

  it('returns null for an incorrect password', () => {
    const service = createPrivateAccessService('friends-only');

    const token = service.verifyPassword('wrong-password');

    expect(token).toBeNull();
  });

  it('treats a token issued by verifyPassword as valid', () => {
    const service = createPrivateAccessService('friends-only');
    const token = service.verifyPassword('friends-only');

    expect(service.isTokenValid(token as string)).toBe(true);
  });

  it('treats an unknown token as invalid', () => {
    const service = createPrivateAccessService('friends-only');

    expect(service.isTokenValid('not-a-real-token')).toBe(false);
  });
});
