export interface ServerConfig {
  port: number;
  nodeEnv: string;
  appVersion: string;
  corsOrigin: string;
  supabaseUrl: string;
  supabaseConfigured: boolean;
  serveStatic: boolean;
  staticDir: string;
}

/**
 * Loads API server configuration from environment variables with safe defaults.
 */
export function loadServerConfig(
  overrides: Partial<ServerConfig> = {}
): ServerConfig {
  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const supabaseAnonKey =
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

  const supabaseConfigured = Boolean(
    supabaseUrl &&
      supabaseAnonKey &&
      !supabaseUrl.includes('your-project-id') &&
      !supabaseAnonKey.includes('your-supabase-anon')
  );

  const parsedPort = Number(process.env.PORT ?? '3001');

  return {
    port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3001,
    nodeEnv: process.env.NODE_ENV || 'development',
    appVersion: process.env.APP_VERSION || process.env.npm_package_version || '1.0.0',
    corsOrigin: process.env.CORS_ORIGIN || '*',
    supabaseUrl,
    supabaseConfigured,
    serveStatic: process.env.SERVE_STATIC === 'true',
    staticDir: process.env.STATIC_DIR || 'dist',
    ...overrides,
  };
}
