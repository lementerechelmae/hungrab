import type { IncomingMessage, ServerResponse } from 'node:http';
import { readJsonBody, sendJson } from './app.js';
import { loadServerConfig } from './config.js';
import type { ApiResponse } from './handlers.js';

type PostHandler = (payload: unknown) => ApiResponse;

/**
 * Shared Vercel/Node POST endpoint adapter with CORS, method validation, and JSON parsing.
 */
export async function handleVercelPost(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
  handler: PostHandler
): Promise<void> {
  const config = loadServerConfig();
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Origin', config.corsOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.end();
    return;
  }

  if (method !== 'POST') {
    sendJson(
      res,
      { status: 405, body: { error: `Method ${method} not allowed. Use POST.` } },
      config.corsOrigin
    );
    return;
  }

  try {
    const body = await readJsonBody(req);
    sendJson(res, handler(body), config.corsOrigin);
  } catch (err) {
    const isTooLarge = err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE';
    sendJson(
      res,
      {
        status: isTooLarge ? 413 : 400,
        body: {
          error: isTooLarge
            ? 'Request payload exceeds 256 KB limit.'
            : 'Invalid JSON request body.',
        },
      },
      config.corsOrigin
    );
  }
}
