import type { IncomingMessage, ServerResponse } from 'node:http';
import type { PrivateAccessService } from './privateAccess';

function setCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function handleVerify(
  req: IncomingMessage,
  res: ServerResponse,
  privateAccess: PrivateAccessService | null,
): void {
  let body = '';
  req.on('data', (chunk: Buffer) => {
    body += chunk.toString('utf8');
  });
  req.on('end', () => {
    try {
      const { password } = JSON.parse(body || '{}') as { password?: unknown };
      const token =
        privateAccess && typeof password === 'string' ? privateAccess.verifyPassword(password) : null;

      if (!token) {
        sendJson(res, 401, { error: 'INVALID_PASSWORD' });
        return;
      }

      sendJson(res, 200, { token });
    } catch {
      sendJson(res, 400, { error: 'BAD_REQUEST' });
    }
  });
}

export function createHttpRequestHandler(
  privateAccess: PrivateAccessService | null,
): (req: IncomingMessage, res: ServerResponse) => void {
  return function handleRequest(req: IncomingMessage, res: ServerResponse): void {
    if (req.url?.startsWith('/socket.io')) {
      return;
    }

    if (req.url === '/api/private/verify') {
      setCorsHeaders(res);

      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }

      if (req.method === 'POST') {
        handleVerify(req, res, privateAccess);
        return;
      }
    }

    res.statusCode = 404;
    res.end();
  };
}
