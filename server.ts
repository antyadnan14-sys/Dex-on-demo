import 'dotenv/config';
import fs from 'node:fs';
import module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';

function registerTsExtensionFallback(): void {
  const modAny = module as any;

  if (typeof modAny.registerHooks === 'function') {
    modAny.registerHooks({
      resolve(
        specifier: string,
        context: { parentURL?: string },
        nextResolve: (s: string, c: any) => any
      ) {
        if (
          (specifier.startsWith('./') || specifier.startsWith('../')) &&
          specifier.endsWith('.js') &&
          context.parentURL?.startsWith('file://') &&
          !context.parentURL.includes('/node_modules/')
        ) {
          const parentDir = path.dirname(fileURLToPath(context.parentURL));
          const jsPath = path.resolve(parentDir, specifier);
          if (!fs.existsSync(jsPath)) {
            const tsPath = jsPath.slice(0, -3) + '.ts';
            if (fs.existsSync(tsPath)) {
              return nextResolve(specifier.slice(0, -3) + '.ts', context);
            }
          }
        }
        return nextResolve(specifier, context);
      },
    });
    return;
  }

  if (typeof modAny.register === 'function') {
    const loaderSource = `
      import fs from 'node:fs';
      import path from 'node:path';
      import { fileURLToPath } from 'node:url';
      export async function resolve(specifier, context, nextResolve) {
        if (
          (specifier.startsWith('./') || specifier.startsWith('../')) &&
          specifier.endsWith('.js') &&
          context.parentURL &&
          context.parentURL.startsWith('file://') &&
          !context.parentURL.includes('/node_modules/')
        ) {
          const parentDir = path.dirname(fileURLToPath(context.parentURL));
          const jsPath = path.resolve(parentDir, specifier);
          if (!fs.existsSync(jsPath)) {
            const tsPath = jsPath.slice(0, -3) + '.ts';
            if (fs.existsSync(tsPath)) {
              return nextResolve(specifier.slice(0, -3) + '.ts', context);
            }
          }
        }
        return nextResolve(specifier, context);
      }
    `;
    modAny.register(
      `data:text/javascript;base64,${Buffer.from(loaderSource).toString('base64')}`,
      import.meta.url
    );
  }
}

const PORT = Number(process.env.PORT || 3000);
const TRACKER_POLL_INTERVAL_MS = Math.max(
  5000,
  Number(process.env.TRACKER_POLL_INTERVAL_MS || 15000) || 15000
);

function adaptHandler(fn: (req: any, res: any) => Promise<void> | void) {
  return (req: Request, res: Response, next: (err?: any) => void) => {
    Promise.resolve(fn(req, res)).catch(next);
  };
}

async function startServer() {
  registerTsExtensionFallback();

  const [
    { default: healthHandler },
    { default: cronMonitorHandler },
    { default: apiIndexHandler },
    { getStore },
    { runTrackerMonitorCycle },
  ] = await Promise.all([
    import('./api/health.js'),
    import('./api/cron/monitor.js'),
    import('./api/index.js'),
    import('./lib/backend/store.js'),
    import('./lib/backend/tracker.js'),
  ]);

  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.all('/api/health', adaptHandler(healthHandler));
  app.all('/api/cron/monitor', adaptHandler(cronMonitorHandler));
  app.use('/api', adaptHandler(apiIndexHandler));

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DEX ON DEMO server running on http://0.0.0.0:${PORT}`);
    console.log(
      `Local persistent monitor active (interval: ${TRACKER_POLL_INTERVAL_MS}ms). On Vercel, /api/cron/monitor handles scheduled sweeps.`
    );
  });

  // Initialize DB store & background monitor without blocking HTTP port binding
  getStore()
    .then((store) => {
      console.log(`DEX ON DEMO storage backend initialized in mode: ${store.mode}`);
      setTimeout(() => {
        runTrackerMonitorCycle(store, { deadlineMs: 12000 }).catch(() => undefined);
      }, 4000);
      setInterval(() => {
        runTrackerMonitorCycle(store, { deadlineMs: 12000 }).catch(() => undefined);
      }, TRACKER_POLL_INTERVAL_MS);
    })
    .catch((err) => {
      console.error('Storage backend warmup warning:', err);
    });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
