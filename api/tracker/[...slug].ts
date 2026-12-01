import crypto from 'node:crypto';
import {
  type ApiRequest,
  type ApiResponse,
  getQueryParam,
  getSubPathSegments,
  handleApiError,
  handleCorsPreflight,
  readJsonBody,
  requireAuth,
  sendJson,
} from '../_lib/http';
import { isSafePushEndpoint } from '../_lib/crypto';
import { getVapidConfig, webPush } from '../_lib/vapid';
import { fetchTrackerMarketSnapshots } from '../_lib/market';
import { getStore } from '../_lib/store';
import { getTrackerStatePayload, runTrackerMonitorCycle } from '../_lib/tracker';
import type { AlertDirection } from '../_lib/types';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (handleCorsPreflight(req, res)) return;

  const segments = getSubPathSegments(req, '/api/tracker');
  const s0 = segments[0] || '';
  const s1 = segments[1] || '';

  try {
    const store = await getStore();
    const auth = await requireAuth(req, res, store);
    if (!auth) return;
    const authUser = auth.user;

    // -------------------------------------------------------------------
    // PUSH SUBSCRIPTION ROUTES
    // -------------------------------------------------------------------
    if (s0 === 'push' && s1 === 'vapid-public-key' && req.method === 'GET') {
      const vapid = await getVapidConfig(store);
      if (!vapid.configured || !vapid.publicKey) {
        sendJson(res, 503, {
          error:
            vapid.error ||
            'Missing VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY environment variables.',
          missingEnv: ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'],
        });
        return;
      }
      sendJson(res, 200, { publicKey: vapid.publicKey, source: vapid.source });
      return;
    }

    if (s0 === 'push' && s1 === 'subscribe' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const endpoint = String(body?.subscription?.endpoint || '').trim();
      const p256dh = String(body?.subscription?.keys?.p256dh || '').trim();
      const authKey = String(body?.subscription?.keys?.auth || '').trim();
      const userAgent = String(req.headers['user-agent'] || '').slice(0, 200);

      if (!endpoint || !isSafePushEndpoint(endpoint) || !p256dh || !authKey) {
        sendJson(res, 400, { error: 'Valid HTTPS Web Push subscription object is required.' });
        return;
      }

      const now = Date.now();
      const subId = 'sub_' + now + '_' + crypto.randomBytes(3).toString('hex');
      await store.upsertPushSubscription({
        id: subId,
        userId: authUser.id,
        endpoint,
        p256dh,
        auth: authKey,
        userAgent,
        now,
      });

      const subs = await store.listActivePushSubscriptions(authUser.id);
      const activeEndpoints = subs.map((s) => String(s.endpoint));
      sendJson(res, 200, {
        success: true,
        endpoint,
        pushSubscriptionCount: activeEndpoints.length,
        activeEndpoints,
      });
      return;
    }

    if (s0 === 'push' && s1 === 'unsubscribe' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const endpoint = String(body?.endpoint || '').trim();
      await store.deletePushSubscriptions(authUser.id, endpoint || undefined);

      const subs = await store.listActivePushSubscriptions(authUser.id);
      const activeEndpoints = subs.map((s) => String(s.endpoint));
      sendJson(res, 200, {
        success: true,
        pushSubscriptionCount: activeEndpoints.length,
        activeEndpoints,
      });
      return;
    }

    if (s0 === 'push' && s1 === 'test' && req.method === 'POST') {
      const vapid = await getVapidConfig(store);
      if (!vapid.configured) {
        sendJson(res, 503, {
          error:
            vapid.error ||
            'Server VAPID keys are not configured in environment variables.',
          missingEnv: ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'],
        });
        return;
      }

      const body = await readJsonBody(req);
      const preferredEndpoint = String(body?.endpoint || '').trim();
      const subs = await store.listActivePushSubscriptions(authUser.id);

      if (subs.length === 0) {
        sendJson(res, 400, {
          error:
            'No active push subscription registered on the server for your account. Tap Enable Push Alerts first.',
        });
        return;
      }

      const targetSubs =
        preferredEndpoint && subs.some((s) => String(s.endpoint) === preferredEndpoint)
          ? subs.filter((s) => String(s.endpoint) === preferredEndpoint)
          : subs;

      const title = 'DEX ON DEMO 🚀';
      const notifBody = `Test Market Cap Alert verified for @${authUser.username}! Background Web Push delivery is active.`;
      const payloadJson = JSON.stringify({
        title,
        body: notifBody,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: `dexondemo-test-${Date.now()}`,
        data: {
          url: '/?tab=tracker',
          tokenAddress: '',
          isTest: true,
        },
      });

      let delivered = 0;
      let failed = 0;
      let lastErrorMessage = '';

      for (const sub of targetSubs) {
        const logId = 'log_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex');
        try {
          const pushRes = await webPush.sendNotification(
            {
              endpoint: String(sub.endpoint),
              keys: { p256dh: String(sub.p256dh), auth: String(sub.auth) },
            },
            payloadJson,
            { TTL: 300 }
          );
          delivered++;
          await store.markSubscriptionSuccess(String(sub.id), Date.now());
          await store.insertDeliveryLog({
            id: logId,
            userId: authUser.id,
            alertId: null,
            triggeredAlertId: null,
            subscriptionId: String(sub.id),
            tokenAddress: 'TEST',
            tokenSymbol: 'TEST',
            title,
            body: notifBody,
            status: 'delivered',
            httpStatus: Number(pushRes.statusCode || 201),
            errorMessage: null,
            createdAt: Date.now(),
          });
        } catch (err: any) {
          failed++;
          const statusCode = Number(err?.statusCode || 0);
          const errMsg = String(err?.body || err?.message || 'Push send failed').slice(0, 240);
          lastErrorMessage = statusCode ? `HTTP ${statusCode}: ${errMsg}` : errMsg;

          if (statusCode === 404 || statusCode === 410) {
            await store.deactivateExpiredSubscription(String(sub.id), `Expired (${statusCode})`);
          } else {
            await store.markSubscriptionError(String(sub.id), lastErrorMessage);
          }

          await store.insertDeliveryLog({
            id: logId,
            userId: authUser.id,
            alertId: null,
            triggeredAlertId: null,
            subscriptionId: String(sub.id),
            tokenAddress: 'TEST',
            tokenSymbol: 'TEST',
            title,
            body: notifBody,
            status: statusCode === 404 || statusCode === 410 ? 'expired_removed' : 'failed',
            httpStatus: statusCode || null,
            errorMessage: errMsg,
            createdAt: Date.now(),
          });
        }
      }

      const state = await getTrackerStatePayload(store, authUser.id);
      sendJson(res, 200, {
        success: delivered > 0,
        delivered,
        failed,
        error: delivered === 0 ? lastErrorMessage || 'Push service rejected the notification.' : undefined,
        ...state,
      });
      return;
    }

    // -------------------------------------------------------------------
    // TRACKER TOKEN LOOKUP & STATE ROUTES
    // -------------------------------------------------------------------
    if (s0 === 'lookup' && req.method === 'GET') {
      const ca = getQueryParam(req, 'ca').trim();
      if (!ca || ca.length < 20 || ca.length > 64 || !/^[1-9A-HJ-NP-Za-km-z]+$/.test(ca)) {
        sendJson(res, 400, { error: 'Please enter a valid Solana Contract Address (CA).' });
        return;
      }

      const fetchRes = await fetchTrackerMarketSnapshots([ca], store);
      if (fetchRes.rateLimited) {
        sendJson(res, 429, {
          error: 'Market data provider is temporarily rate-limited. Please try again in a few seconds.',
        });
        return;
      }

      const snap = fetchRes.snapshots.get(ca.toLowerCase());
      if (!snap) {
        sendJson(res, 404, {
          error: 'Solana token not found on DexScreener for that Contract Address.',
        });
        return;
      }

      sendJson(res, 200, { token: snap });
      return;
    }

    if (s0 === 'state' && req.method === 'GET') {
      const state = await getTrackerStatePayload(store, authUser.id);
      sendJson(res, 200, state);
      return;
    }

    if (s0 === 'tokens' && !s1 && req.method === 'POST') {
      const body = await readJsonBody(req);
      const ca = String(body?.tokenAddress || '').trim();
      if (!ca || ca.length < 20 || ca.length > 64 || !/^[1-9A-HJ-NP-Za-km-z]+$/.test(ca)) {
        sendJson(res, 400, { error: 'Please enter a valid Solana Contract Address (CA).' });
        return;
      }

      const fetchRes = await fetchTrackerMarketSnapshots([ca], store);
      if (fetchRes.rateLimited) {
        sendJson(res, 429, { error: 'Market data provider rate-limited. Retry shortly.' });
        return;
      }
      const snap = fetchRes.snapshots.get(ca.toLowerCase());
      if (!snap) {
        sendJson(res, 404, {
          error: 'Solana token not found on DexScreener. Check the Contract Address.',
        });
        return;
      }

      const existing = await store.getTrackedTokenByAddress(authUser.id, snap.tokenAddress);
      if (existing) {
        sendJson(res, 409, { error: `${snap.symbol} is already in your Token Tracker.` });
        return;
      }

      const now = Date.now();
      const id = 'trk_' + now + '_' + crypto.randomBytes(3).toString('hex');
      const dataStatus = snap.marketCapSource === 'unavailable' ? 'unavailable' : 'live';

      await store.addTrackedToken({
        id,
        userId: authUser.id,
        tokenAddress: snap.tokenAddress,
        tokenName: snap.name,
        tokenSymbol: snap.symbol,
        tokenLogo: snap.logoUrl,
        currentMarketCapUsd: snap.marketCapUsd,
        fdvUsd: snap.fdvUsd,
        marketCapSource: snap.marketCapSource,
        priceUsd: snap.priceUsd,
        priceSol: snap.priceSol,
        liquidityUsd: snap.liquidityUsd,
        volume24hUsd: snap.volume24hUsd,
        priceChange24h: snap.priceChange24h,
        dataStatus,
        lastMarketDataAt: snap.fetchedAt,
        now,
      });

      const state = await getTrackerStatePayload(store, authUser.id);
      sendJson(res, 201, { trackedTokenId: id, ...state });
      return;
    }

    if (s0 === 'tokens' && s1 === 'refresh' && req.method === 'POST') {
      await runTrackerMonitorCycle(store, {
        filterUserId: authUser.id,
        force: true,
        deadlineMs: 8500,
      });
      const state = await getTrackerStatePayload(store, authUser.id);
      sendJson(res, 200, state);
      return;
    }

    if (s0 === 'tokens' && s1 && req.method === 'PATCH') {
      const existing = await store.getTrackedTokenById(s1, authUser.id);
      if (!existing) {
        sendJson(res, 404, { error: 'Tracked token not found.' });
        return;
      }
      const body = await readJsonBody(req);
      const nextPaused =
        body?.isPaused !== undefined ? Boolean(body.isPaused) : Boolean(existing.is_paused);
      await store.setTrackedTokenPaused(s1, authUser.id, nextPaused, Date.now());
      const state = await getTrackerStatePayload(store, authUser.id);
      sendJson(res, 200, state);
      return;
    }

    if (s0 === 'tokens' && s1 && req.method === 'DELETE') {
      const deleted = await store.removeTrackedToken(s1, authUser.id);
      if (!deleted) {
        sendJson(res, 404, { error: 'Tracked token not found.' });
        return;
      }
      const state = await getTrackerStatePayload(store, authUser.id);
      sendJson(res, 200, state);
      return;
    }

    // -------------------------------------------------------------------
    // MARKET CAP ALERT ROUTES
    // -------------------------------------------------------------------
    if (s0 === 'alerts' && !s1 && req.method === 'POST') {
      const body = await readJsonBody(req);
      const trackedTokenId = String(body?.trackedTokenId || '').trim();
      const targetMc = Number(body?.targetMarketCapUsd);
      const direction: AlertDirection =
        body?.direction === 'falls_to' ? 'falls_to' : 'rises_to';

      if (!trackedTokenId || !Number.isFinite(targetMc) || targetMc <= 0) {
        sendJson(res, 400, {
          error: 'Valid tracked token and positive Market Cap target are required.',
        });
        return;
      }

      const tokenRow = await store.getTrackedTokenById(trackedTokenId, authUser.id);
      if (!tokenRow) {
        sendJson(res, 404, { error: 'Tracked token not found.' });
        return;
      }

      const currMc = Number(tokenRow.current_market_cap_usd || 0);
      const hasValidMc =
        tokenRow.market_cap_source === 'marketCap' && Number.isFinite(currMc) && currMc > 0;

      const alreadyPassed = hasValidMc
        ? (direction === 'rises_to' && currMc >= targetMc) ||
          (direction === 'falls_to' && currMc <= targetMc)
        : false;

      const now = Date.now();
      const alertId = 'alt_' + now + '_' + crypto.randomBytes(3).toString('hex');

      await store.createMarketCapAlert({
        id: alertId,
        userId: authUser.id,
        trackedTokenId: String(tokenRow.id),
        tokenAddress: String(tokenRow.token_address),
        tokenName: String(tokenRow.token_name),
        tokenSymbol: String(tokenRow.token_symbol),
        targetMarketCapUsd: targetMc,
        direction,
        alreadyPassedAtCreation: alreadyPassed,
        lastObservedMarketCapUsd: hasValidMc ? currMc : null,
        now,
      });

      const state = await getTrackerStatePayload(store, authUser.id);
      sendJson(res, 201, { alertId, alreadyPassed, ...state });
      return;
    }

    if (s0 === 'alerts' && s1 && req.method === 'PATCH') {
      const existing = await store.getAlertById(s1, authUser.id);
      if (!existing) {
        sendJson(res, 404, { error: 'Alert not found.' });
        return;
      }

      const body = await readJsonBody(req);
      const tokenRow = await store.getTrackedTokenById(existing.tracked_token_id, authUser.id);
      const currMc = Number(tokenRow?.current_market_cap_usd || 0);
      const hasValidMc =
        tokenRow?.market_cap_source === 'marketCap' && Number.isFinite(currMc) && currMc > 0;

      const nextTarget =
        body?.targetMarketCapUsd !== undefined
          ? Number(body.targetMarketCapUsd)
          : Number(existing.target_market_cap_usd);
      if (!Number.isFinite(nextTarget) || nextTarget <= 0) {
        sendJson(res, 400, { error: 'Target Market Cap must be a positive number.' });
        return;
      }

      const nextDirection: AlertDirection =
        body?.direction !== undefined
          ? body.direction === 'falls_to'
            ? 'falls_to'
            : 'rises_to'
          : existing.direction === 'falls_to'
          ? 'falls_to'
          : 'rises_to';

      const requestedAction = String(body?.action || '');
      let nextStatus = String(existing.status) as 'active' | 'triggered' | 'paused';
      let nextAlreadyPassed = Boolean(existing.already_passed_at_creation);
      let nextLastObserved =
        existing.last_observed_market_cap_usd !== null &&
        existing.last_observed_market_cap_usd !== undefined
          ? Number(existing.last_observed_market_cap_usd)
          : null;

      if (requestedAction === 'rearm') {
        nextStatus = 'active';
        nextAlreadyPassed =
          hasValidMc &&
          ((nextDirection === 'rises_to' && currMc >= nextTarget) ||
            (nextDirection === 'falls_to' && currMc <= nextTarget));
        nextLastObserved = hasValidMc ? currMc : null;
      } else if (requestedAction === 'pause') {
        if (existing.status === 'active') nextStatus = 'paused';
      } else if (requestedAction === 'resume') {
        if (existing.status === 'paused') {
          nextStatus = 'active';
          nextLastObserved = hasValidMc ? currMc : nextLastObserved;
          nextAlreadyPassed =
            hasValidMc &&
            ((nextDirection === 'rises_to' && currMc >= nextTarget) ||
              (nextDirection === 'falls_to' && currMc <= nextTarget));
        }
      } else if (body?.targetMarketCapUsd !== undefined || body?.direction !== undefined) {
        nextAlreadyPassed =
          hasValidMc &&
          ((nextDirection === 'rises_to' && currMc >= nextTarget) ||
            (nextDirection === 'falls_to' && currMc <= nextTarget));
        nextLastObserved = hasValidMc ? currMc : null;
      }

      await store.updateMarketCapAlertFields(s1, authUser.id, {
        targetMarketCapUsd: nextTarget,
        direction: nextDirection,
        status: nextStatus,
        alreadyPassedAtCreation: nextAlreadyPassed,
        lastObservedMarketCapUsd: nextLastObserved,
        updatedAt: Date.now(),
      });

      const state = await getTrackerStatePayload(store, authUser.id);
      sendJson(res, 200, state);
      return;
    }

    if (s0 === 'alerts' && s1 && req.method === 'DELETE') {
      const deleted = await store.deleteMarketCapAlert(s1, authUser.id);
      if (!deleted) {
        sendJson(res, 404, { error: 'Alert not found.' });
        return;
      }
      const state = await getTrackerStatePayload(store, authUser.id);
      sendJson(res, 200, state);
      return;
    }

    sendJson(res, 404, { error: 'Tracker endpoint not found' });
  } catch (err) {
    handleApiError(res, err, 'Token Tracker API request failed.');
  }
}
