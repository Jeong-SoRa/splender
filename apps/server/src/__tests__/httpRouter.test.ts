import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createHttpRequestHandler } from '../httpRouter';
import { createPrivateAccessService } from '../privateAccess';

describe('createHttpRequestHandler', () => {
  let server: ReturnType<typeof createServer>;
  let baseUrl: string;

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  function start(privateAccess: ReturnType<typeof createPrivateAccessService> | null): Promise<void> {
    server = createServer(createHttpRequestHandler(privateAccess));
    return new Promise<void>((resolve) => {
      server.listen(0, () => {
        const { port } = server.address() as AddressInfo;
        baseUrl = `http://localhost:${port}`;
        resolve();
      });
    });
  }

  it('issues a token for the correct password', async () => {
    await start(createPrivateAccessService('friends-only'));

    const response = await fetch(`${baseUrl}/api/private/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'friends-only' }),
    });
    const body = (await response.json()) as { token: string };

    expect(response.status).toBe(200);
    expect(typeof body.token).toBe('string');
  });

  it('rejects an incorrect password with 401', async () => {
    await start(createPrivateAccessService('friends-only'));

    const response = await fetch(`${baseUrl}/api/private/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'wrong' }),
    });

    expect(response.status).toBe(401);
  });

  it('rejects verification when no private password is configured', async () => {
    await start(null);

    const response = await fetch(`${baseUrl}/api/private/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'anything' }),
    });

    expect(response.status).toBe(401);
  });

  it('returns 404 for unknown routes', async () => {
    await start(createPrivateAccessService('friends-only'));

    const response = await fetch(`${baseUrl}/unknown`);

    expect(response.status).toBe(404);
  });

  it('answers the CORS preflight for the verify endpoint', async () => {
    await start(createPrivateAccessService('friends-only'));

    const response = await fetch(`${baseUrl}/api/private/verify`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://buildpig.cafe24.com',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type',
      },
    });

    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    expect(response.headers.get('Access-Control-Allow-Headers')).toContain('Content-Type');
  });

  it('includes the Access-Control-Allow-Origin header on the verify response', async () => {
    await start(createPrivateAccessService('friends-only'));

    const response = await fetch(`${baseUrl}/api/private/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'friends-only' }),
    });

    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });
});
