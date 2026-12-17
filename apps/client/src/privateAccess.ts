export const PRIVATE_TOKEN_STORAGE_KEY = 'splender:private-token';

export function getStoredPrivateToken(): string | null {
  return window.localStorage.getItem(PRIVATE_TOKEN_STORAGE_KEY);
}

export function setStoredPrivateToken(token: string): void {
  window.localStorage.setItem(PRIVATE_TOKEN_STORAGE_KEY, token);
}

export async function verifyPrivatePassword(serverUrl: string, password: string): Promise<string> {
  const response = await fetch(`${serverUrl}/api/private/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });

  if (!response.ok) {
    throw new Error('INVALID_PASSWORD');
  }

  const data = (await response.json()) as { token: string };
  return data.token;
}
