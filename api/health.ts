import {
  type ApiRequest,
  type ApiResponse,
  MissingConfigError,
  handleCorsPreflight,
  sendJson,
} from '../lib/backend/http.js';
import { getStore } from '../lib/backend/store.js';
import { getVapidConfig } from '../lib/backend/vapid.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (handleCorsPreflight(req, res)) return;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const cronSecretConfigured = Boolean((process.env.CRON_SECRET || '').trim());
  const isVercel = process.env.VERCEL === '1';

  try {
    const store = await getStore();
    const dbHealth = await store.checkHealth();
    const vapid = await getVapidConfig(store);

    const missingEnv: string[] = [];
    if (!vapid.configured) {
      if (!(process.env.VAPID_PUBLIC_KEY || '').trim()) missingEnv.push('VAPID_PUBLIC_KEY');
      if (!(process.env.VAPID_PRIVATE_KEY || '').trim()) missingEnv.push('VAPID_PRIVATE_KEY');
    }
    if (isVercel && !cronSecretConfigured) {
      missingEnv.push('CRON_SECRET');
    }

    if (!dbHealth.schemaReady) {
      sendJson(res, 503, {
        ok: false,
        mode: store.mode,
        schemaReady: false,
        pushReady: vapid.configured,
        vapidSource: vapid.source,
        vapidError: vapid.error,
        cronSecretConfigured,
        missingEnv,
        error: dbHealth.error || 'Database schema not initialized. Run /supabase/schema.sql.',
      });
      return;
    }

    sendJson(res, 200, {
      ok: true,
      mode: store.mode,
      schemaReady: true,
      pushReady: vapid.configured,
      vapidSource: vapid.source,
      vapidError: vapid.error,
      cronSecretConfigured,
      missingEnv,
      timestamp: Date.now(),
    });
  } catch (err: any) {
    if (err instanceof MissingConfigError) {
      const missingEnv = [...err.missingEnv];
      if (!(process.env.VAPID_PUBLIC_KEY || '').trim()) missingEnv.push('VAPID_PUBLIC_KEY');
      if (!(process.env.VAPID_PRIVATE_KEY || '').trim()) missingEnv.push('VAPID_PRIVATE_KEY');
      if (isVercel && !cronSecretConfigured) missingEnv.push('CRON_SECRET');

      sendJson(res, 503, {
        ok: false,
        mode: 'supabase',
        schemaReady: false,
        pushReady: false,
        vapidSource: 'unconfigured',
        cronSecretConfigured,
        missingEnv,
        error: err.message,
      });
      return;
    }

    console.error('Health check error:', err);
    sendJson(res, 500, {
      ok: false,
      schemaReady: false,
      pushReady: false,
      cronSecretConfigured,
      error: 'Health check failed.',
    });
  }
}
