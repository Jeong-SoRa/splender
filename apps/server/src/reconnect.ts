import { randomBytes } from 'node:crypto';

export interface ReconnectTarget {
  readonly code: string;
  readonly playerId: string;
}

export interface ReconnectRegistry {
  issueToken(code: string, playerId: string): string;
  resolve(token: string): ReconnectTarget | null;
}

export function createReconnectRegistry(): ReconnectRegistry {
  const tokens = new Map<string, ReconnectTarget>();

  return {
    issueToken(code: string, playerId: string): string {
      const token = randomBytes(24).toString('hex');
      tokens.set(token, { code, playerId });
      return token;
    },

    resolve(token: string): ReconnectTarget | null {
      return tokens.get(token) ?? null;
    },
  };
}
