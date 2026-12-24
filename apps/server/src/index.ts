import { createServer as createHttpServer, type Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { GameManager } from './game/manager';
import { createHttpRequestHandler } from './httpRouter';
import { createPrivateAccessService } from './privateAccess';
import { createReconnectRegistry } from './reconnect';
import { RoomManager } from './rooms';
import { attachRoomHandlers } from './socketServer';

export interface App {
  readonly httpServer: HttpServer;
  readonly io: SocketIOServer;
  readonly roomManager: RoomManager;
  readonly privateRoomManager: RoomManager;
  readonly gameManager: GameManager;
  readonly privateGameManager: GameManager;
}

export interface CreateAppOptions {
  readonly privatePassword?: string;
  readonly npcThinkDelayMs?: number;
}

export function createApp(options: CreateAppOptions = {}): App {
  const privatePassword = options.privatePassword ?? process.env.PRIVATE_PAGE_PASSWORD;
  const privateAccess = privatePassword ? createPrivateAccessService(privatePassword) : null;
  const npcThinkDelayMs = options.npcThinkDelayMs;

  const httpServer = createHttpServer(createHttpRequestHandler(privateAccess));
  const io = new SocketIOServer(httpServer, { cors: { origin: '*' } });

  const roomManager = new RoomManager();
  const gameManager = new GameManager();
  attachRoomHandlers(io, roomManager, gameManager, createReconnectRegistry(), { npcThinkDelayMs });

  const privateRoomManager = new RoomManager();
  const privateGameManager = new GameManager();
  const privateNamespace = io.of('/private');
  privateNamespace.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (privateAccess && typeof token === 'string' && privateAccess.isTokenValid(token)) {
      next();
      return;
    }
    next(new Error('UNAUTHORIZED'));
  });
  attachRoomHandlers(
    privateNamespace,
    privateRoomManager,
    privateGameManager,
    createReconnectRegistry(),
    { npcThinkDelayMs },
  );

  return { httpServer, io, roomManager, privateRoomManager, gameManager, privateGameManager };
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
