import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import healthHandler from './api/health';
import cronMonitorHandler from './api/cron/monitor';
import authHandler from './api/auth/[...slug]';
import meHandler from './api/me';
import tradeHandler from './api/trade/[...slug]';
import positionsHandler from './api/positions/[...slug]';
import walletHandler from './api/wallet/[...slug]';
import watchlistHandler from './api/watchlist/[...slug]';
import announcementsHandler from './api/announcements';
import trackerHandler from './api/tracker/[...slug]';
import { getStore } from './api/_lib/store';
import { runTrackerMonitorCycle } from './api/_lib/tracker';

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
  // Initialize DB store on startup
  const store = await getStore();
  console.log(`DEX ON DEMO storage backend initialized in mode: ${store.mode}`);

  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.all('/api/health', adaptHandler(healthHandler));
  app.all('/api/cron/monitor', adaptHandler(cronMonitorHandler));
  app.use('/api/auth', adaptHandler(authHandler));
  app.all('/api/me', adaptHandler(meHandler));
  app.use('/api/trade', adaptHandler(tradeHandler));
  app.use('/api/positions', adaptHandler(positionsHandler));
  app.use('/api/wallet', adaptHandler(walletHandler));
  app.use('/api/watchlist', adaptHandler(watchlistHandler));
  app.all('/api/announcements', adaptHandler(announcementsHandler));
  app.use('/api/tracker', adaptHandler(trackerHandler));

  app.use('/api', (_req: Request, res: Response) => {
    res.setHeader('X-DexOnDemo-Api', '1');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.status(404).json({ error: 'API endpoint not found' });
  });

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

  // Persistent background monitor runs only in long-lived Node dev/self-hosted process
  setTimeout(() => {
    runTrackerMonitorCycle(store, { deadlineMs: 12000 }).catch(() => undefined);
  }, 4000);
  setInterval(() => {
    runTrackerMonitorCycle(store, { deadlineMs: 12000 }).catch(() => undefined);
  }, TRACKER_POLL_INTERVAL_MS);
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
