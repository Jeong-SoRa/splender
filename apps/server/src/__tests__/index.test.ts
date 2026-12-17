import type { AddressInfo } from 'node:net';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../index';

describe('createApp', () => {
  let app: ReturnType<typeof createApp> | undefined;
  const clients: ClientSocket[] = [];

  afterEach(async () => {
    for (const client of clients.splice(0)) {
      client.disconnect();
    }
    if (app) {
      app.io.close();
      await new Promise<void>((resolve) => app?.httpServer.close(() => resolve()));
      app = undefined;
    }
  });

  it('serves room:create over a real socket connection end to end', async () => {
    app = createApp();
    await new Promise<void>((resolve) => app?.httpServer.listen(0, resolve));
    const { port } = app.httpServer.address() as AddressInfo;

    const client = ioClient(`http://localhost:${port}`, { transports: ['websocket'] });
    clients.push(client);

    const room = await new Promise<{ code: string }>((resolve) =>
      client.emit('room:create', { hostName: '호스트' }, resolve),
    );

    expect(room.code).toMatch(/^[A-Z0-9]{4,6}$/);
  });

  it('issues a token via HTTP and lets the /private namespace accept it', async () => {
    app = createApp({ privatePassword: 'friends-only' });
    await new Promise<void>((resolve) => app?.httpServer.listen(0, resolve));
    const { port } = app.httpServer.address() as AddressInfo;
    const baseUrl = `http://localhost:${port}`;

    const verifyResponse = await fetch(`${baseUrl}/api/private/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'friends-only' }),
    });
    const { token } = (await verifyResponse.json()) as { token: string };

    const client = ioClient(`${baseUrl}/private`, {
      transports: ['websocket'],
      auth: { token },
    });
    clients.push(client);

    const room = await new Promise<{ code: string }>((resolve) =>
      client.emit('room:create', { hostName: '호스트' }, resolve),
    );

    expect(room.code).toMatch(/^[A-Z0-9]{4,6}$/);
  });

  it('rejects a /private namespace connection without a valid token', async () => {
    app = createApp({ privatePassword: 'friends-only' });
    await new Promise<void>((resolve) => app?.httpServer.listen(0, resolve));
    const { port } = app.httpServer.address() as AddressInfo;

    const client = ioClient(`http://localhost:${port}/private`, {
      transports: ['websocket'],
      auth: { token: 'not-a-real-token' },
    });
    clients.push(client);

    const connectError = await new Promise<Error>((resolve) => {
      client.on('connect_error', resolve);
    });

    expect(connectError.message).toBe('UNAUTHORIZED');
  });
});
