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
  params: PendingTriggerDispatch,
  sendFn: typeof webPush.sendNotification = webPush.sendNotification
): Promise<{ delivered: number; failed: number }> {
  const subs = await store.listActivePushSubscriptions(params.userId);
  const timeStr = new Date(params.triggeredAt).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
  const verb = params.direction === 'rises_to' ? 'reached' : 'dropped to';
  const hasDistinctName =
    Boolean(params.tokenName) &&
    params.tokenName.trim().toLowerCase() !== params.tokenSymbol.trim().toLowerCase();
  const tokenLabel = hasDistinctName
    ? `${params.tokenName} ($${params.tokenSymbol})`
    : `$${params.tokenSymbol}`;
  const compactTarget = formatCompactUsd(params.targetMarketCapUsd);

  const title = `${tokenLabel} hit ${compactTarget} MC • DEX ON DEMO`;
  const body = `${tokenLabel} ${verb} your ${compactTarget} Market Cap target (${formatFullUsd(params.targetMarketCapUsd)}). Current MC: ${formatFullUsd(params.triggeredMarketCapUsd)} • ${timeStr} UTC`;

  const payloadJson = JSON.stringify({
    title,
    body,
    icon: params.tokenLogo || '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: `dexondemo-alert-${params.triggeredAlertId}`,
    data: {
      url: `/?tab=tracker&token=${encodeURIComponent(params.tokenAddress)}&alert=${encodeURIComponent(params.alertId)}`,
      tokenAddress: params.tokenAddress,
      tokenSymbol: params.tokenSymbol,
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
      'No active device push subscription'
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
  let lastErrorMsg = '';

  for (const sub of subs) {
    const logId = 'log_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex');
    try {
      const pushRes = await sendFn(
        {
          endpoint: String(sub.endpoint),
          keys: {
            p256dh: String(sub.p256dh),
            auth: String(sub.auth),
          },
        },
        payloadJson,
        {
          TTL: 3600,
          urgency: 'high',
          timeout: 5000,
          vapidDetails: {
            subject: vapid.subject,
            publicKey: vapid.publicKey,
            privateKey: vapid.privateKey,
          },
        }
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
      lastErrorMsg = statusCode ? `HTTP ${statusCode}: ${errMsg}` : errMsg;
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
        await store.markSubscriptionError(String(sub.id), lastErrorMsg);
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
    deliveredCount > 0 && failedCount === 0
      ? `Delivered to ${deliveredCount} device(s)`
      : deliveredCount > 0
      ? `Delivered to ${deliveredCount}, failed ${failedCount}`
      : lastErrorMsg
      ? `Failed: ${lastErrorMsg.slice(0, 100)}`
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

    // Explicitly waiting for a pullback before triggering again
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

    const meetsTargetNow =
      (direction === 'rises_to' && currMc >= target) ||
      (direction === 'falls_to' && currMc <= target);

    // First monitoring cycle when no prior observation existed: trigger if already reached, otherwise seed baseline
    if (prevMc === null || !Number.isFinite(prevMc) || prevMc <= 0) {
      if (!meetsTargetNow) {
        await store.updateAlertObservation(String(alert.id), {
          lastObservedMarketCapUsd: currMc,
          alreadyPassedAtCreation: false,
          updatedAt: now,
        });
        continue;
      }
    }

    const crossed =
      prevMc !== null && Number.isFinite(prevMc) && prevMc > 0
        ? (direction === 'rises_to' && prevMc < target && currMc >= target) ||
          (direction === 'falls_to' && prevMc > target && currMc <= target) ||
          meetsTargetNow
        : meetsTargetNow;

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

async function persistCycleMetrics(
  store: AppStore,
  metrics: {
    finishedAt: number;
    status: 'idle' | 'ok' | 'rate_limited' | 'error';
    checkedTokens: number;
    triggeredAlerts: number;
    deliveredPush: number;
    failedPush: number;
    durationMs: number;
  }
): Promise<void> {
  await Promise.all([
    store.setAppState('last_tracker_cycle_at', String(metrics.finishedAt)),
    store.setAppState('last_tracker_cycle_status', metrics.status),
    store.setAppState('last_tracker_cycle_checked', String(metrics.checkedTokens)),
    store.setAppState('last_tracker_cycle_triggered', String(metrics.triggeredAlerts)),
    store.setAppState('last_tracker_cycle_delivered', String(metrics.deliveredPush)),
    store.setAppState('last_tracker_cycle_failed', String(metrics.failedPush)),
    store.setAppState('last_tracker_cycle_duration_ms', String(metrics.durationMs)),
  ]).catch(() => undefined);
}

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
        const finishedAt = Date.now();
        const durationMs = finishedAt - startedAt;
        await persistCycleMetrics(store, {
          finishedAt,
          status: 'ok',
          checkedTokens: 0,
          triggeredAlerts: 0,
          deliveredPush: 0,
          failedPush: 0,
          durationMs,
        });
        return {
          ok: true,
          checkedTokens: 0,
          updatedTokens: 0,
          triggeredAlerts: 0,
          deliveredPush: 0,
          failedPush: 0,
          cycleStatus: 'ok',
          durationMs,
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

      const finishedAt = Date.now();
      const durationMs = finishedAt - startedAt;
      await persistCycleMetrics(store, {
        finishedAt,
        status: cycleStatus,
        checkedTokens: activeTokens.length,
        triggeredAlerts: allPendingDispatches.length,
        deliveredPush,
        failedPush,
        durationMs,
      });

      return {
        ok: true,
        checkedTokens: activeTokens.length,
        updatedTokens,
        triggeredAlerts: allPendingDispatches.length,
        deliveredPush,
        failedPush,
        cycleStatus,
        durationMs,
      };
    } catch (err) {
      console.error('Tracker monitor cycle error:', err);
      const finishedAt = Date.now();
      const durationMs = finishedAt - startedAt;
      await persistCycleMetrics(store, {
        finishedAt,
        status: 'error',
        checkedTokens: 0,
        triggeredAlerts: 0,
        deliveredPush: 0,
        failedPush: 0,
        durationMs,
      });
      return {
        ok: false,
        checkedTokens: 0,
        updatedTokens: 0,
        triggeredAlerts: 0,
        deliveredPush: 0,
        failedPush: 0,
        cycleStatus: 'error',
        durationMs,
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

  const userDeliveredCount = state.deliveryLogs.filter((l) => l.status === 'delivered').length;
  const userFailedCount = state.deliveryLogs.filter(
    (l) => l.status === 'failed' || l.status === 'expired_removed'
  ).length;

  return {
    trackedTokens: state.trackedTokens,
    alerts: state.alerts,
    triggeredAlerts: state.triggeredAlerts,
    deliveryLogs: state.deliveryLogs,
    pushSubscriptionCount: state.activePushSubscriptionsCount,
    activeEndpointHashes: state.activeEndpointHashes,
    monitorConfig: {
      pollIntervalMs: getPollIntervalMs(),
      lastCycleAt: state.lastCycleAt,
      lastCycleStatus: state.lastCycleStatus,
      lastCycleCheckedTokens: state.lastCycleCheckedTokens,
      lastCycleTriggeredAlerts: state.lastCycleTriggeredAlerts,
      lastCycleDeliveredPush: state.lastCycleDeliveredPush,
      lastCycleFailedPush: state.lastCycleFailedPush,
      lastCycleDurationMs: state.lastCycleDurationMs,
      userDeliveredCount,
      userFailedCount,
      vapidSource: vapid.source,
      vapidConfigured: vapid.configured,
      cronConfigured: Boolean((process.env.CRON_SECRET || '').trim()),
      executionMode: process.env.VERCEL === '1' ? 'vercel-cron' : 'server-interval',
    },
  };
}

export async function getTrackerDiagnosticsPayload(store: AppStore, userId: string) {
  const [state, vapid] = await Promise.all([
    store.getTrackerStateData(userId),
    getVapidConfig(store),
  ]);

  const deliveredCount = state.deliveryLogs.filter((l) => l.status === 'delivered').length;
  const failedCount = state.deliveryLogs.filter(
    (l) => l.status === 'failed' || l.status === 'expired_removed'
  ).length;
  const noSubCount = state.deliveryLogs.filter((l) => l.status === 'no_subscription').length;

  return {
    lastCycleAt: state.lastCycleAt,
    lastCycleStatus: state.lastCycleStatus,
    checkedTokensCount: state.lastCycleCheckedTokens,
    alertsTriggeredCount: state.lastCycleTriggeredAlerts,
    notificationsDeliveredCount: state.lastCycleDeliveredPush,
    notificationsFailedCount: state.lastCycleFailedPush,
    lastCycleDurationMs: state.lastCycleDurationMs,
    activePushSubscriptionsCount: state.activePushSubscriptionsCount,
    userTotals: {
      trackedTokens: state.trackedTokens.length,
      activeAlerts: state.alerts.filter((a) => a.status === 'active').length,
      triggeredAlerts: state.triggeredAlerts.length,
      deliveredNotifications: deliveredCount,
      failedNotifications: failedCount,
      noSubscriptionEvents: noSubCount,
      activePushSubscriptions: state.activePushSubscriptionsCount,
    },
    executionMode: process.env.VERCEL === '1' ? 'vercel-cron' : 'server-interval',
    pollIntervalMs: getPollIntervalMs(),
    vapidConfigured: vapid.configured,
    cronConfigured: Boolean((process.env.CRON_SECRET || '').trim()),
    generatedAt: Date.now(),
  };
}
