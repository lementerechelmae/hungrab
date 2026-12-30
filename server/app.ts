import fs from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { loadServerConfig, type ServerConfig } from './config.js';
import {
  handleCalculateDistance,
  handleHealth,
  handleOrderQuote,
  handleStoreStatus,
  type ApiResponse,
} from './handlers.js';

const MAX_BODY_BYTES = 256 * 1024; // 256 KB

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
};

export function sendJson(
  res: ServerResponse,
  response: ApiResponse,
  corsOrigin = '*'
): void {
  res.statusCode = response.status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', corsOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.end(JSON.stringify(response.body));
}

/**
 * Reads a JSON request body from Node IncomingMessage (or returns Vercel pre-parsed req.body).
 */
export async function readJsonBody(
  req: IncomingMessage & { body?: unknown }
): Promise<unknown> {
  if (req.body !== undefined) {
    return req.body;
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

async function tryServeStatic(
  pathname: string,
  staticDir: string,
  res: ServerResponse
): Promise<boolean> {
  const rootDir = path.resolve(staticDir);
  const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  let targetPath = path.resolve(rootDir, relativePath);

  if (!targetPath.startsWith(rootDir)) {
    return false;
  }

  try {
    const stat = await fs.stat(targetPath);
    if (stat.isDirectory()) {
      targetPath = path.join(targetPath, 'index.html');
    }
    const content = await fs.readFile(targetPath);
    const ext = path.extname(targetPath).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    res.end(content);
    return true;
  } catch {
    // SPA fallback for client-side React Router routes
    try {
      const indexHtml = await fs.readFile(path.join(rootDir, 'index.html'));
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(indexHtml);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Creates the HTTP request handler for the HunGrab API (and optional static SPA).
 */
export function createApiHandler(overrides: Partial<ServerConfig> = {}) {
  const config = loadServerConfig(overrides);

  return async (
    req: IncomingMessage & { body?: unknown },
    res: ServerResponse
  ): Promise<void> => {
    const method = (req.method || 'GET').toUpperCase();
    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname;

    if (method === 'OPTIONS') {
      res.statusCode = 204;
      res.setHeader('Access-Control-Allow-Origin', config.corsOrigin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.end();
      return;
    }

    if (pathname === '/api/health' && method === 'GET') {
      sendJson(res, handleHealth(config), config.corsOrigin);
      return;
    }

    if (
      method === 'POST' &&
      (pathname === '/api/distance' ||
        pathname === '/api/stores/status' ||
        pathname === '/api/orders/quote')
    ) {
      let body: unknown;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        const message =
          err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE'
            ? 'Request payload exceeds 256 KB limit.'
            : 'Invalid JSON request body.';
        const status =
          err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
        sendJson(res, { status, body: { error: message } }, config.corsOrigin);
        return;
      }

      if (pathname === '/api/distance') {
        sendJson(res, handleCalculateDistance(body), config.corsOrigin);
        return;
      }
      if (pathname === '/api/stores/status') {
        sendJson(res, handleStoreStatus(body), config.corsOrigin);
        return;
      }
      sendJson(res, handleOrderQuote(body), config.corsOrigin);
      return;
    }

    if (!pathname.startsWith('/api') && config.serveStatic) {
      const served = await tryServeStatic(pathname, config.staticDir, res);
      if (served) return;
    }

    sendJson(
      res,
      {
        status: 404,
        body: { error: `Route not found: ${method} ${pathname}` },
      },
      config.corsOrigin
    );
  };
}
