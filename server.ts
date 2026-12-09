import path from 'node:path';
import express from 'express';
import { createApiApp } from './server/app.ts';
import { validateServerConfig } from './server/config.ts';

const HOST = '0.0.0.0';
const FRONTEND_ROOT = path.resolve(import.meta.dirname, 'frontend');
const FRONTEND_DIST = path.resolve(FRONTEND_ROOT, 'dist');

export async function startServer(): Promise<void> {
  const config = validateServerConfig();
  const app = createApiApp();

  if (config.isProduction) {
    app.use(express.static(FRONTEND_DIST));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: FRONTEND_ROOT,
      configFile: path.join(FRONTEND_ROOT, 'vite.config.ts'),
      server: {
        middlewareMode: true,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(config.port, HOST, () => {
    console.log(`Global Skill-To-Job OS listening on http://${HOST}:${config.port}`);
  });
}

if (process.env.NODE_ENV !== 'test') {
  void startServer().catch((err: unknown) => {
    console.error('[FATAL] Server startup failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}

