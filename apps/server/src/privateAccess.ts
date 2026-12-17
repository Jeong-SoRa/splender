import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export interface PrivateAccessService {
  verifyPassword(candidate: string): string | null;
  isTokenValid(token: string): boolean;
}

function hashOf(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

export function createPrivateAccessService(password: string): PrivateAccessService {
  const expectedHash = hashOf(password);
  const tokens = new Set<string>();

  return {
    verifyPassword(candidate: string): string | null {
      if (!timingSafeEqual(hashOf(candidate), expectedHash)) {
        return null;
      }

      const token = randomBytes(24).toString('hex');
      tokens.add(token);
      return token;
    },

    isTokenValid(token: string): boolean {
      return tokens.has(token);
    },
  };
}
