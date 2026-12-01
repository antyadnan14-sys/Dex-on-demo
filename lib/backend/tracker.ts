import crypto from 'node:crypto';
import type { AppStore } from './store.js';
import { getVapidConfig, webPush } from './vapid.js';
import {
  fetchTrackerMarketSnapshots,
  formatCompactUsd,
  formatFullUsd,
} from './market.js';
import type { AlertDirection, MarketCapSource } from './types.js';

export interface PendingTriggerDispatch {
  userId: string;
  alertId: string;
  triggeredAlertId: string;
  tokenAddress: string;
  tokenName: string;
  tokenSymbol: string;
  tokenLogo: string;
  targetMarketCapUsd: number;
  triggeredMarketCapUsd: number;
  direction: AlertDirection;
  triggeredAt: number;
}

export interface MonitorCycleSummary {
  ok: boolean;
  skipped?: boolean;
  skipReason?: string;
  checkedTokens: number;
  updatedTokens: number;
  triggeredAlerts: number;
  deliveredPush: number;
  failedPush: number;
  cycleStatus: 'idle' | 'ok' | 'rate_limited' | 'error';
  durationMs: number;
}

function getPollIntervalMs(): number {
  const isVercel = process.env.VERCEL === '1';
  const defaultMs = isVercel ? 60000 : 15000;
  const raw = Number(process.env.TRACKER_POLL_INTERVAL_MS || defaultMs);
  return Math.max(5000, Number.isFinite(raw) ? raw : defaultMs);
}

export async function deliverPushNotificationForTrigger(
  store: AppStore,
  params: PendingTriggerDispatch
): Promise<{ delivered: number; failed: number }> {
  const subs = await store.listActivePushSubscriptions(params.userId);
  const timeStr = new Date(params.triggeredAt).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
  const verb = params.direction === 'rises_to' ? 'reached' : 'dropped to';
  const title = 'DEX ON DEMO 🚀';
  const body = `${params.tokenSymbol} ${verb} your ${formatCompactUsd(params.targetMarketCapUsd)} Market Cap target!\nTarget: ${formatFullUsd(params.targetMarketCapUsd)} | Current: ${formatFullUsd(params.triggeredMarketCapUsd)} • ${timeStr} UTC`;

  const payloadJson = JSON.stringify({
    title,
    body,
    icon: params.tokenLogo || '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: `dexondemo-alert-${params.triggeredAlertId}`,
    data: {
      url: `/?tab=tracker&token=${encodeURIComponent(params.tokenAddress)}`,
      tokenAddress: params.tokenAddress,
      alertId: params.alertId,
      triggeredAlertId: params.triggeredAlertId,
      targetMarketCapUsd: params.targetMarketCapUsd,
      triggeredMarketCapUsd: params.triggeredMarketCapUsd,
      triggeredAt: params.triggeredAt,
    },
  });

  if (subs.length === 0) {
    const logId = 'log_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex');
    await store.insertDeliveryLog({
      id: logId,
      userId: params.userId,
      alertId: params.alertId,
      triggeredAlertId: params.triggeredAlertId,
      subscriptionId: null,
      tokenAddress: params.tokenAddress,
      tokenSymbol: params.tokenSymbol,
      title,
      body,
      status: 'no_subscription',
      httpStatus: null,
      errorMessage: 'No active push subscription registered for user',
      createdAt: Date.now(),
    });
    await store.updateAlertNotificationStatus(
      params.alertId,
      params.triggeredAlertId,
      'no_subscription',
      'Alert triggered (push not enabled on device)'
    );
    return { delivered: 0, failed: 0 };
  }

  const vapid = await getVapidConfig(store);
  if (!vapid.configured) {
    const errMsg = vapid.error || 'Server VAPID push keys are not configured.';
    for (const sub of subs) {
      await store.insertDeliveryLog({
        id: 'log_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex'),
        userId: params.userId,
        alertId: params.alertId,
        triggeredAlertId: params.triggeredAlertId,
        subscriptionId: String(sub.id),
        tokenAddress: params.tokenAddress,
        tokenSymbol: params.tokenSymbol,
        title,
        body,
        status: 'failed',
        httpStatus: null,
        errorMessage: errMsg,
        createdAt: Date.now(),
      });
    }
    await store.updateAlertNotificationStatus(
      params.alertId,
      params.triggeredAlertId,
      'failed',
      errMsg
    );
    return { delivered: 0, failed: subs.length };
  }

  let deliveredCount = 0;
  let failedCount = 0;

  for (const sub of subs) {
    const logId = 'log_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex');
    try {
      const pushRes = await webPush.sendNotification(
        {
          endpoint: String(sub.endpoint),
          keys: {
            p256dh: String(sub.p256dh),
            auth: String(sub.auth),
          },
        },
        payloadJson,
        { TTL: 3600 }
      );
      deliveredCount++;
      await store.markSubscriptionSuccess(String(sub.id), Date.now());
      await store.insertDeliveryLog({
        id: logId,
        userId: params.userId,
        alertId: params.alertId,
        triggeredAlertId: params.triggeredAlertId,
        subscriptionId: String(sub.id),
        tokenAddress: params.tokenAddress,
        tokenSymbol: params.tokenSymbol,
        title,
        body,
        status: 'delivered',
        httpStatus: Number(pushRes.statusCode || 201),
        errorMessage: null,
        createdAt: Date.now(),
      });
    } catch (err: any) {
      const statusCode = Number(err?.statusCode || 0);
      const errMsg = String(err?.body || err?.message || 'Push send error').slice(0, 240);
      failedCount++;

      if (statusCode === 404 || statusCode === 410) {
        await store.deactivateExpiredSubscription(String(sub.id), `Expired (${statusCode})`);
        await store.insertDeliveryLog({
          id: logId,
          userId: params.userId,
          alertId: params.alertId,
          triggeredAlertId: params.triggeredAlertId,
          subscriptionId: String(sub.id),
          tokenAddress: params.tokenAddress,
          tokenSymbol: params.tokenSymbol,
          title,
          body,
          status: 'expired_removed',
          httpStatus: statusCode,
          errorMessage: errMsg,
          createdAt: Date.now(),
        });
      } else {
        await store.markSubscriptionError(String(sub.id), errMsg);
        await store.insertDeliveryLog({
          id: logId,
          userId: params.userId,
          alertId: params.alertId,
          triggeredAlertId: params.triggeredAlertId,
          subscriptionId: String(sub.id),
          tokenAddress: params.tokenAddress,
          tokenSymbol: params.tokenSymbol,
          title,
          body,
          status: 'failed',
          httpStatus: statusCode || null,
          errorMessage: errMsg,
          createdAt: Date.now(),
        });
      }
    }
  }

  const finalStatus =
    deliveredCount > 0 && failedCount === 0
      ? 'delivered'
      : deliveredCount > 0
      ? 'partial'
      : 'failed';
  const summary =
    deliveredCount > 0
      ? `Delivered to ${deliveredCount} device(s)`
      : `Delivery failed (${failedCount} endpoint(s))`;

  await store.updateAlertNotificationStatus(
    params.alertId,
    params.triggeredAlertId,
    finalStatus,
    summary
  );

  return { delivered: deliveredCount, failed: failedCount };
}

export async function evaluateAlertsForTrackedToken(
  store: AppStore,
  params: {
    trackedTokenId: string;
    currentMarketCapUsd: number;
    marketCapSource: MarketCapSource;
    tokenLogo: string;
  }
): Promise<PendingTriggerDispatch[]> {
  if (
    params.marketCapSource !== 'marketCap' ||
    !Number.isFinite(params.currentMarketCapUsd) ||
    params.currentMarketCapUsd <= 0
  ) {
    return [];
  }

  const activeAlerts = await store.listActiveAlertsForToken(params.trackedTokenId);
  if (activeAlerts.length === 0) return [];

  const dispatches: PendingTriggerDispatch[] = [];
  const now = Date.now();
  const currMc = params.currentMarketCapUsd;

  for (const alert of activeAlerts) {
    const target = Number(alert.target_market_cap_usd);
    if (!Number.isFinite(target) || target <= 0) continue;

    const direction: AlertDirection = alert.direction === 'falls_to' ? 'falls_to' : 'rises_to';
    const prevMc =
      alert.last_observed_market_cap_usd !== null && alert.last_observed_market_cap_usd !== undefined
        ? Number(alert.last_observed_market_cap_usd)
        : null;
    const alreadyPassed = Boolean(alert.already_passed_at_creation);

    if (prevMc === null || !Number.isFinite(prevMc) || prevMc <= 0) {
      const passedNow =
        (direction === 'rises_to' && currMc >= target) ||
        (direction === 'falls_to' && currMc <= target);
      await store.updateAlertObservation(String(alert.id), {
        lastObservedMarketCapUsd: currMc,
        alreadyPassedAtCreation: passedNow,
        updatedAt: now,
      });
      continue;
    }

    if (alreadyPassed) {
      const movedToUntriggeredSide =
        (direction === 'rises_to' && currMc < target) ||
        (direction === 'falls_to' && currMc > target);
      await store.updateAlertObservation(String(alert.id), {
        lastObservedMarketCapUsd: currMc,
        alreadyPassedAtCreation: !movedToUntriggeredSide,
        updatedAt: now,
      });
      continue;
    }

    const crossed =
      (direction === 'rises_to' && prevMc < target && currMc >= target) ||
      (direction === 'falls_to' && prevMc > target && currMc <= target);

    if (crossed) {
      const trigId = 'trig_' + now + '_' + crypto.randomBytes(3).toString('hex');
      const triggered = await store.tryTriggerAlert(String(alert.id), currMc, now, {
        id: trigId,
        alertId: String(alert.id),
        userId: String(alert.user_id),
        trackedTokenId: String(alert.tracked_token_id),
        tokenAddress: String(alert.token_address),
        tokenName: String(alert.token_name),
        tokenSymbol: String(alert.token_symbol),
        targetMarketCapUsd: target,
        direction,
        triggeredMarketCapUsd: currMc,
        triggeredAt: now,
      });

      if (triggered) {
        dispatches.push({
          userId: String(alert.user_id),
          alertId: String(alert.id),
          triggeredAlertId: trigId,
          tokenAddress: String(alert.token_address),
          tokenName: String(alert.token_name),
          tokenSymbol: String(alert.token_symbol),
          tokenLogo: params.tokenLogo,
          targetMarketCapUsd: target,
          triggeredMarketCapUsd: currMc,
          direction,
          triggeredAt: now,
        });
      }
    } else {
      await store.updateAlertObservation(String(alert.id), {
        lastObservedMarketCapUsd: currMc,
        updatedAt: now,
      });
    }
  }

  return dispatches;
}

let inFlightGlobalCycle: Promise<MonitorCycleSummary> | null = null;

export async function runTrackerMonitorCycle(
  store: AppStore,
  options?: {
    filterUserId?: string;
    force?: boolean;
    deadlineMs?: number;
  }
): Promise<MonitorCycleSummary> {
  if (!options?.filterUserId && inFlightGlobalCycle) {
    return inFlightGlobalCycle;
  }

  const execute = async (): Promise<MonitorCycleSummary> => {
    const startedAt = Date.now();
    const deadlineAt = startedAt + Math.max(3000, options?.deadlineMs ?? 8500);

    try {
      if (!options?.force) {
        const rateLimitUntilStr = await store.getAppState('rate_limited_until');
        const rateLimitedUntil = rateLimitUntilStr ? Number(rateLimitUntilStr) : 0;
        if (rateLimitedUntil > startedAt) {
          return {
            ok: true,
            skipped: true,
            skipReason: 'DexScreener rate-limit cooldown active',
            checkedTokens: 0,
            updatedTokens: 0,
            triggeredAlerts: 0,
            deliveredPush: 0,
            failedPush: 0,
            cycleStatus: 'rate_limited',
            durationMs: Date.now() - startedAt,
          };
        }
      }

      const activeTokens = await store.listActiveTrackedTokens(options?.filterUserId);
      if (activeTokens.length === 0) {
        const now = Date.now();
        await Promise.all([
          store.setAppState('last_tracker_cycle_at', String(now)),
          store.setAppState('last_tracker_cycle_status', 'ok'),
        ]);
        return {
          ok: true,
          checkedTokens: 0,
          updatedTokens: 0,
          triggeredAlerts: 0,
          deliveredPush: 0,
          failedPush: 0,
          cycleStatus: 'ok',
          durationMs: Date.now() - startedAt,
        };
      }

      const addresses = Array.from(new Set(activeTokens.map((r) => String(r.token_address))));
      const fetchResult = await fetchTrackerMarketSnapshots(addresses, store);

      let cycleStatus: 'ok' | 'rate_limited' | 'error' = 'ok';
      if (fetchResult.rateLimited) {
        cycleStatus = 'rate_limited';
        await store.setAppState('rate_limited_until', String(Date.now() + 30000));
      } else if (fetchResult.apiError && fetchResult.snapshots.size === 0) {
        cycleStatus = 'error';
      }

      const cycleFinishedAt = Date.now();
      await Promise.all([
        store.setAppState('last_tracker_cycle_at', String(cycleFinishedAt)),
        store.setAppState('last_tracker_cycle_status', cycleStatus),
      ]);

      let updatedTokens = 0;
      const allPendingDispatches: PendingTriggerDispatch[] = [];

      for (const row of activeTokens) {
        if (Date.now() > deadlineAt) break;

        const snap = fetchResult.snapshots.get(String(row.token_address).toLowerCase());
        if (!snap) {
          const staleFlag = fetchResult.rateLimited || fetchResult.apiError ? 'delayed' : 'unavailable';
          await store.setTrackedTokenDataStatus(String(row.id), staleFlag, Date.now());
          continue;
        }

        const dataStatus = snap.marketCapSource === 'unavailable' ? 'unavailable' : 'live';
        await store.updateTrackedTokenMarket(
          String(row.id),
          {
            tokenName: snap.name || String(row.token_name),
            tokenSymbol: snap.symbol || String(row.token_symbol),
            tokenLogo: snap.logoUrl || String(row.token_logo),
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
          },
          Date.now()
        );
        updatedTokens++;

        const dispatches = await evaluateAlertsForTrackedToken(store, {
          trackedTokenId: String(row.id),
          currentMarketCapUsd: snap.marketCapUsd,
          marketCapSource: snap.marketCapSource,
          tokenLogo: snap.logoUrl || String(row.token_logo),
        });
        allPendingDispatches.push(...dispatches);
      }

      let deliveredPush = 0;
      let failedPush = 0;
      for (const dispatch of allPendingDispatches) {
        if (Date.now() > deadlineAt) break;
        const pushResult = await deliverPushNotificationForTrigger(store, dispatch);
        deliveredPush += pushResult.delivered;
        failedPush += pushResult.failed;
      }

      return {
        ok: true,
        checkedTokens: activeTokens.length,
        updatedTokens,
        triggeredAlerts: allPendingDispatches.length,
        deliveredPush,
        failedPush,
        cycleStatus,
        durationMs: Date.now() - startedAt,
      };
    } catch (err) {
      console.error('Tracker monitor cycle error:', err);
      await store.setAppState('last_tracker_cycle_status', 'error').catch(() => undefined);
      return {
        ok: false,
        checkedTokens: 0,
        updatedTokens: 0,
        triggeredAlerts: 0,
        deliveredPush: 0,
        failedPush: 0,
        cycleStatus: 'error',
        durationMs: Date.now() - startedAt,
      };
    }
  };

  if (!options?.filterUserId) {
    inFlightGlobalCycle = execute().finally(() => {
      inFlightGlobalCycle = null;
    });
    return inFlightGlobalCycle;
  }

  return execute();
}

export async function getTrackerStatePayload(store: AppStore, userId: string) {
  const [state, vapid] = await Promise.all([
    store.getTrackerStateData(userId),
    getVapidConfig(store),
  ]);
  return {
    trackedTokens: state.trackedTokens,
    alerts: state.alerts,
    triggeredAlerts: state.triggeredAlerts,
    deliveryLogs: state.deliveryLogs,
    pushSubscriptionCount: state.activeEndpoints.length,
    activeEndpoints: state.activeEndpoints,
    monitorConfig: {
      pollIntervalMs: getPollIntervalMs(),
      lastCycleAt: state.lastCycleAt,
      lastCycleStatus: state.lastCycleStatus,
      vapidSource: vapid.source,
      executionMode: process.env.VERCEL === '1' ? 'vercel-cron' : 'server-interval',
    },
  };
}
