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
});
