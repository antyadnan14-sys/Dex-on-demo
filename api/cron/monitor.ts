import {
  type ApiRequest,
  type ApiResponse,
  getBearerToken,
  handleApiError,
  handleCorsPreflight,
  sendJson,
} from '../../lib/backend/http.js';
import { timingSafeEqualString } from '../../lib/backend/crypto.js';
import { getStore } from '../../lib/backend/store.js';
import { runTrackerMonitorCycle } from '../../lib/backend/tracker.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (handleCorsPreflight(req, res)) return;
  if (req.method !== 'GET' && req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const expectedSecret = (process.env.CRON_SECRET || '').trim();
  if (!expectedSecret) {
    sendJson(res, 503, {
      ok: false,
      error: 'CRON_SECRET environment variable is not configured.',
      missingEnv: ['CRON_SECRET'],
    });
    return;
  }

  const bearerToken = getBearerToken(req);
  if (!bearerToken || !timingSafeEqualString(bearerToken, expectedSecret)) {
    sendJson(res, 401, { ok: false, error: 'Unauthorized cron invocation.' });
    return;
  }

  try {
    const store = await getStore();
    const summary = await runTrackerMonitorCycle(store, {
      force: true,
      deadlineMs: 20000,
    });

    sendJson(res, summary.ok ? 200 : 500, {
      ...summary,
      mode: store.mode,
      executedAt: Date.now(),
    });
  } catch (err) {
    handleApiError(res, err, 'Failed to execute market cap monitor cron cycle.');
  }
}
