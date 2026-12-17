import { createServer as createHttpServer, type Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { RoomManager } from './rooms';
import { attachRoomHandlers } from './socketServer';

export interface App {
  readonly httpServer: HttpServer;
  readonly io: SocketIOServer;
  readonly roomManager: RoomManager;
}

export function createApp(): App {
  const httpServer = createHttpServer();
  const io = new SocketIOServer(httpServer, { cors: { origin: '*' } });
  const roomManager = new RoomManager();

  attachRoomHandlers(io, roomManager);

  return { httpServer, io, roomManager };
}

function main(): void {
  const port = Number(process.env.PORT ?? 4000);
  const { httpServer } = createApp();
  httpServer.listen(port, () => {
    console.log(`[@splender/server] listening on port ${port}`);
  });
}

if (require.main === module) {
  main();
}
