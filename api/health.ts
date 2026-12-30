import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson } from '../server/app.js';
import { loadServerConfig } from '../server/config.js';
import { handleHealth } from '../server/handlers.js';

export default function handler(
  req: IncomingMessage,
  res: ServerResponse
): void {
  const config = loadServerConfig();
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Origin', config.corsOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.end();
    return;
  }

  if (method !== 'GET') {
    sendJson(
      res,
      { status: 405, body: { error: `Method ${method} not allowed. Use GET.` } },
      config.corsOrigin
    );
    return;
  }

  sendJson(res, handleHealth(config), config.corsOrigin);
}
