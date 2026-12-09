import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createApiApp } from './server/app.ts';
import { validateServerConfig } from './server/config.ts';

const HOST = '0.0.0.0';
const FRONTEND_ROOT = path.resolve(import.meta.dirname, 'frontend');
const FRONTEND_DIST = path.resolve(FRONTEND_ROOT, 'dist');

function mountStaticFrontend(app: express.Express): void {
  app.use(express.static(FRONTEND_DIST));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  });
}

export async function startServer(): Promise<void> {
  if (
    process.env.NODE_ENV?.trim() === 'production' &&
    (!process.env.JWT_SECRET || process.env.JWT_SECRET.trim() === '')
  ) {
    process.env.JWT_SECRET = randomBytes(32).toString('hex');
    console.warn(
      '[SECURITY WARNING] JWT_SECRET was not set in production; generated an ephemeral in-memory secret for this server process.',
    );
  }

  const config = validateServerConfig();
  const app = createApiApp();

  if (config.isProduction) {
    mountStaticFrontend(app);
  } else {
    try {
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
    } catch (err) {
      if (fs.existsSync(FRONTEND_DIST)) {
        console.warn(
          '[WARN] Vite dev middleware unavailable; serving built static frontend assets.',
          err instanceof Error ? err.message : err,
        );
        mountStaticFrontend(app);
      } else {
        throw err;
      }
    }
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

