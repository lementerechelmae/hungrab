import http from 'node:http';
import { createApiHandler } from './app.js';
import { loadServerConfig } from './config.js';

// Load local .env if present (Node 20.12+ / 24+) without failing in CI/Docker where env vars are injected.
try {
  process.loadEnvFile?.();
} catch {
  // Ignore missing .env file
}

const config = loadServerConfig();
const server = http.createServer(createApiHandler(config));

server.listen(config.port, () => {
  console.log(
    `[hungrab-api] listening on http://localhost:${config.port} (env=${config.nodeEnv}, static=${config.serveStatic})`
  );
});

const shutdown = (signal: string) => {
  console.log(`[hungrab-api] received ${signal}, shutting down...`);
  server.close(() => process.exit(0));
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
