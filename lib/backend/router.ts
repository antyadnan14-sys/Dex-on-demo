import crypto from 'node:crypto';
import {
  type ApiRequest,
  type ApiResponse,
  getApiPathSegments,
  getQueryParam,
  handleApiError,
  handleCorsPreflight,
  readJsonBody,
  requireAuth,
  sendJson,
} from './http.js';
import {
  generateReferralCode,
  hashPasswordSecure,
  isSafePushEndpoint,
  verifyPassword,
} from './crypto.js';
import { getVapidConfig, webPush } from './vapid.js';
import { fetchServerSolPrice, fetchTrackerMarketSnapshots } from './market.js';
import { getStore, hashPushEndpoint, type AppStore } from './store.js';
import {
  deliverPushNotificationForTrigger,
  getTrackerDiagnosticsPayload,
  getTrackerStatePayload,
  runTrackerMonitorCycle,
} from './tracker.js';
import type { AlertDirection } from './types.js';

async function handleAuthRoutes(
  req: ApiRequest,
  res: ApiResponse,
  store: AppStore,
  sub: string[]
): Promise<void> {
  const route = sub[0] || '';

  if (route === 'signup' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const cleanUser = String(body?.username || '').trim();
    const cleanEmail = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');

    if (!cleanUser || !cleanEmail || !password) {
      sendJson(res, 400, { error: 'All fields are required.' });
      return;
    }
    if (cleanUser.length < 3 || !/^[a-zA-Z0-9_]+$/.test(cleanUser)) {
      sendJson(res, 400, {
        error: 'Username must be at least 3 characters (letters, numbers, underscores).',
      });
      return;
    }
    if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      sendJson(res, 400, { error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      return;
    }

    if (await store.getUserByUsername(cleanUser)) {
      sendJson(res, 409, { error: 'Username is already taken. Please choose another.' });
      return;
    }
    if (await store.getUserByEmail(cleanEmail)) {
      sendJson(res, 409, { error: 'An account with this email already exists.' });
      return;
    }

    const id = 'user_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex');
    const now = Date.now();
    let referralCode = generateReferralCode(cleanUser);
    while (await store.isReferralCodeTaken(referralCode)) {
      referralCode = generateReferralCode(cleanUser);
    }

    const passwordHash = hashPasswordSecure(password);
    const userRow = await store.createUserWithWallet({
      id,
      username: cleanUser,
      email: cleanEmail,
      passwordHash,
      referralCode,
      createdAt: now,
    });

    const token = await store.createSession(id);
    const payload = await store.getUserPayload(userRow);
    sendJson(res, 201, { token, ...payload });
    return;
  }

  if (route === 'login' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const identifier = String(body?.identifier || '').trim().toLowerCase();
    const password = String(body?.password || '');

    if (!identifier || !password) {
      sendJson(res, 400, { error: 'Username/email and password are required.' });
      return;
    }

    const userRow = await store.getUserByUsernameOrEmail(identifier);
    if (!userRow) {
      sendJson(res, 401, { error: 'Invalid username/email or password.' });
      return;
    }

    const check = verifyPassword(password, userRow.password_hash);
    if (!check.valid) {
      sendJson(res, 401, { error: 'Invalid username/email or password.' });
      return;
    }

    if (check.needsUpgrade) {
      const upgraded = hashPasswordSecure(password);
      await store.updateUserPasswordHash(userRow.id, upgraded);
    }

    const token = await store.createSession(userRow.id);
    const payload = await store.getUserPayload(userRow);
    sendJson(res, 200, { token, ...payload });
    return;
  }

  if (route === 'reset-password' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const cleanEmail = String(body?.email || '').trim().toLowerCase();
    const newPassword = String(body?.newPassword || '');

    if (!cleanEmail || newPassword.length < 6) {
      sendJson(res, 400, { error: 'Valid email and password (min 6 chars) required.' });
      return;
    }

    const userRow = await store.getUserByEmail(cleanEmail);
    if (!userRow) {
      sendJson(res, 404, { error: 'No account registered with this email.' });
      return;
    }

    const nextHash = hashPasswordSecure(newPassword);
    await store.updateUserPasswordHash(userRow.id, nextHash);
    sendJson(res, 200, { success: true });
    return;
  }

  if (route === 'logout' && req.method === 'POST') {
    const auth = await requireAuth(req, res, store);
    if (!auth) return;
    await store.deleteSession(auth.token);
    sendJson(res, 200, { success: true });
    return;
  }

  if (route === 'migrate-local' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const result = await store.migrateLocalAccounts({
      users: Array.isArray(body?.users) ? body.users : [],
      wallets: body?.wallets && typeof body.wallets === 'object' ? body.wallets : {},
      positions: Array.isArray(body?.positions) ? body.positions : [],
      trades: Array.isArray(body?.trades) ? body.trades : [],
      watchlists:
        body?.watchlists && typeof body.watchlists === 'object' ? body.watchlists : {},
      currentUserId: typeof body?.currentUserId === 'string' ? body.currentUserId : '',
    });

    if (result.activeUser) {
      const activeToken = await store.createSession(result.activeUser.id);
      const payload = await store.getUserPayload(result.activeUser);
      sendJson(res, 200, {
        migrated: true,
        token: activeToken,
        ...payload,
      });
      return;
    }

    sendJson(res, 200, { migrated: true, token: null });
    return;
  }

  sendJson(res, 404, { error: 'Auth endpoint not found' });
}

async function handleAnnouncementsRoute(
  req: ApiRequest,
  res: ApiResponse,
  store: AppStore
): Promise<void> {
  if (req.method === 'GET') {
    const announcements = await store.getAnnouncements();
    sendJson(res, 200, { announcements });
    return;
  }

  if (req.method === 'POST') {
    const body = await readJsonBody(req);
    const titleEn = String(body?.titleEn || '').trim();
    const titleHa = String(body?.titleHa || titleEn).trim();
    const contentEn = String(body?.contentEn || '').trim();
    const contentHa = String(body?.contentHa || contentEn).trim();
    if (!titleEn || !contentEn) {
      sendJson(res, 400, { error: 'Title and content are required.' });
      return;
    }

    const id = 'ann_' + Date.now();
    const date = new Date().toISOString().split('T')[0];
    const announcement = await store.addAnnouncement({
      id,
      title: titleEn,
      titleHa,
      content: contentEn,
      contentHa,
      date,
    });

    sendJson(res, 201, { announcement });
    return;
  }

  sendJson(res, 405, { error: 'Method not allowed' });
}

async function handleTradeRoutes(
  req: ApiRequest,
  res: ApiResponse,
  store: AppStore,
  sub: string[]
): Promise<void> {
  const auth = await requireAuth(req, res, store);
  if (!auth) return;
  const route = sub[0] || '';

  if (route === 'buy' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const token = body?.token;
    const solAmount = Number(body?.solAmount);
    const slippagePercent = Math.max(0, Math.min(50, Number(body?.slippagePercent ?? 1.0)));
    const tpConfig = body?.tpConfig || {
      enabled: false,
      type: 'percentage',
      value: 50,
      triggerPriceSol: 0,
    };
    const slConfig = body?.slConfig || {
      enabled: false,
      type: 'percentage',
      value: 20,
      triggerPriceSol: 0,
    };

    if (!token || !token.address || !Number.isFinite(solAmount) || solAmount <= 0) {
      sendJson(res, 400, { error: 'Valid token and positive SOL amount are required.' });
      return;
    }

    const tokenAddress = String(token.address).trim();
    const clientPriceSol = Number(token.priceSol);
    if (!Number.isFinite(clientPriceSol) || clientPriceSol <= 0) {
      sendJson(res, 400, { error: 'Token price unavailable.' });
      return;
    }

    const solUsdPrice =
      Number(body?.solUsdPrice) > 5
        ? Number(body.solUsdPrice)
        : await fetchServerSolPrice();
    const priorityFee = 0.0005;
    const effectivePriceSol = clientPriceSol * (1 + (slippagePercent / 100) * 0.5);
    const tokensReceived = solAmount / effectivePriceSol;

    await store.saveCachedPrice(
      tokenAddress,
      clientPriceSol,
      Number(token.priceUsd) > 0 ? Number(token.priceUsd) : clientPriceSol * solUsdPrice,
      Number(token.marketCapUsd || 0)
    );

    const buyRes = await store.executeBuy({
      userId: auth.user.id,
      tokenAddress,
      tokenSymbol: String(token.symbol || 'TOKEN'),
      tokenName: String(token.name || 'Solana Token'),
      tokenLogo: String(token.logoUrl || ''),
      tokenMarketCapUsd: Number(token.marketCapUsd || 0),
      solAmount,
      slippagePercent,
      effectivePriceSol,
      tokensReceived,
      solUsdPrice,
      priorityFee,
      tpConfig: {
        enabled: Boolean(tpConfig.enabled),
        type: tpConfig.type === 'marketCap' ? 'marketCap' : 'percentage',
        value: Number(tpConfig.value || 50),
        triggerPriceSol: Number(tpConfig.triggerPriceSol || 0),
      },
      slConfig: {
        enabled: Boolean(slConfig.enabled),
        type: slConfig.type === 'marketCap' ? 'marketCap' : 'percentage',
        value: Number(slConfig.value || 20),
        triggerPriceSol: Number(slConfig.triggerPriceSol || 0),
      },
    });

    if (buyRes.error) {
      sendJson(res, buyRes.status || 400, { error: buyRes.error });
      return;
    }

    const payload = await store.getUserPayload(auth.user);
    sendJson(res, 200, {
      success: true,
      orderId: buyRes.orderId,
      tokensReceived,
      solAmount,
      ...payload,
    });
    return;
  }

  if (route === 'sell' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const positionId = String(body?.positionId || '');
    const sellPercent = Math.min(100, Math.max(1, Number(body?.sellPercent ?? 100)));
    const slippagePercent = Math.max(0, Math.min(50, Number(body?.slippagePercent ?? 1.0)));
    const reason =
      body?.reason === 'take_profit' || body?.reason === 'stop_loss'
        ? (String(body.reason) as 'take_profit' | 'stop_loss')
        : 'manual';

    const currentPayload = await store.getUserPayload(auth.user);
    const openPos = currentPayload.positions.find(
      (p) => p.id === positionId && p.status === 'open'
    );
    if (!openPos) {
      sendJson(res, 404, { error: 'Active position not found' });
      return;
    }

    const clientPriceSol = Number(body?.currentPriceSol);
    const cached = await store.getCachedPrice(openPos.tokenAddress);
    const currentPriceSol =
      Number.isFinite(clientPriceSol) && clientPriceSol > 0
        ? clientPriceSol
        : cached && Number(cached.price_sol) > 0
        ? Number(cached.price_sol)
        : openPos.entryPriceSol;

    const solUsdPrice =
      Number(body?.solUsdPrice) > 5
        ? Number(body.solUsdPrice)
        : await fetchServerSolPrice();

    await store.saveCachedPrice(
      openPos.tokenAddress,
      currentPriceSol,
      currentPriceSol * solUsdPrice
    );

    const sellRes = await store.executeSell({
      userId: auth.user.id,
      positionId,
      sellPercent,
      slippagePercent,
      reason,
      currentPriceSol,
      solUsdPrice,
    });

    if (sellRes.error) {
      sendJson(res, sellRes.status || 400, { error: sellRes.error });
      return;
    }

    const payload = await store.getUserPayload(auth.user);
    sendJson(res, 200, {
      success: true,
      orderId: sellRes.orderId,
      tokensToSell: sellRes.tokensToSell,
      netSol: sellRes.netSol,
      pnlSol: sellRes.pnlSol,
      pnlPercent: sellRes.pnlPercent,
      ...payload,
    });
    return;
  }

  sendJson(res, 404, { error: 'Trade endpoint not found' });
}

async function handlePositionsRoutes(
  req: ApiRequest,
  res: ApiResponse,
  store: AppStore,
  sub: string[]
): Promise<void> {
  const posId = sub[0] || '';
  const action = sub[1] || '';

  if (action !== 'tpsl' || req.method !== 'PATCH' || !posId) {
    sendJson(res, 404, { error: 'Position endpoint not found' });
    return;
  }

  const auth = await requireAuth(req, res, store);
  if (!auth) return;

  const body = await readJsonBody(req);
  const tpConfig = body?.tpConfig || {};
  const slConfig = body?.slConfig || {};

  const updated = await store.updatePositionTpSl({
    userId: auth.user.id,
    positionId: posId,
    tpConfig: {
      enabled: Boolean(tpConfig.enabled),
      type: tpConfig.type === 'marketCap' ? 'marketCap' : 'percentage',
      value: Number(tpConfig.value || 50),
      triggerPriceSol: Number(tpConfig.triggerPriceSol || 0),
    },
    slConfig: {
      enabled: Boolean(slConfig.enabled),
      type: slConfig.type === 'marketCap' ? 'marketCap' : 'percentage',
      value: Number(slConfig.value || 20),
      triggerPriceSol: Number(slConfig.triggerPriceSol || 0),
    },
  });

  if (!updated) {
    sendJson(res, 404, { error: 'Position not found' });
    return;
  }

  const payload = await store.getUserPayload(auth.user);
  sendJson(res, 200, payload);
}

async function handleWalletRoutes(
  req: ApiRequest,
  res: ApiResponse,
  store: AppStore,
  sub: string[]
): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const auth = await requireAuth(req, res, store);
  if (!auth) return;
  const route = sub[0] || '';

  if (route === 'faucet') {
    await store.claimFaucet(auth.user.id);
    const payload = await store.getUserPayload(auth.user);
    sendJson(res, 200, payload);
    return;
  }

  if (route === 'reset') {
    await store.resetWallet(auth.user.id);
    const payload = await store.getUserPayload(auth.user);
    sendJson(res, 200, payload);
    return;
  }

  sendJson(res, 404, { error: 'Wallet endpoint not found' });
}

async function handleWatchlistRoutes(
  req: ApiRequest,
  res: ApiResponse,
  store: AppStore,
  sub: string[]
): Promise<void> {
  const route = sub[0] || '';
  if (route !== 'toggle' || req.method !== 'POST') {
    sendJson(res, 404, { error: 'Watchlist endpoint not found' });
    return;
  }

  const auth = await requireAuth(req, res, store);
  if (!auth) return;

  const body = await readJsonBody(req);
  const cleanAddress = String(body?.address || '').trim();
  if (!cleanAddress) {
    sendJson(res, 400, { error: 'Token contract address is required.' });
    return;
  }

  const result = await store.toggleWatchlist({
    userId: auth.user.id,
    address: cleanAddress,
    name: String(body?.name || body?.symbol || 'Solana Token'),
    symbol: String(body?.symbol || 'TOKEN'),
    logoUrl: String(body?.logoUrl || ''),
  });

  sendJson(res, 200, result);
}

async function handleTrackerRoutes(
  req: ApiRequest,
  res: ApiResponse,
  store: AppStore,
  sub: string[]
): Promise<void> {
  const auth = await requireAuth(req, res, store);
  if (!auth) return;
  const authUser = auth.user;

  const s0 = sub[0] || '';
  const s1 = sub[1] || '';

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
    const activeEndpointHashes = subs.map((s) => hashPushEndpoint(String(s.endpoint)));
    sendJson(res, 200, {
      success: true,
      endpointHash: hashPushEndpoint(endpoint),
      pushSubscriptionCount: activeEndpointHashes.length,
      activeEndpointHashes,
    });
    return;
  }

  if (s0 === 'push' && s1 === 'unsubscribe' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const endpoint = String(body?.endpoint || '').trim();
    await store.deletePushSubscriptions(authUser.id, endpoint || undefined);

    const subs = await store.listActivePushSubscriptions(authUser.id);
    const activeEndpointHashes = subs.map((s) => hashPushEndpoint(String(s.endpoint)));
    sendJson(res, 200, {
      success: true,
      pushSubscriptionCount: activeEndpointHashes.length,
      activeEndpointHashes,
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
    const preferredHash = String(body?.endpointHash || '').trim();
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
        : preferredHash && subs.some((s) => hashPushEndpoint(String(s.endpoint)) === preferredHash)
        ? subs.filter((s) => hashPushEndpoint(String(s.endpoint)) === preferredHash)
        : subs;

    const title = 'DEX ON DEMO • Test Market Cap Alert';
    const notifBody = `Test Market Cap notification verified for @${authUser.username}. Background Web Push delivery is active.`;
    const payloadJson = JSON.stringify({
      title,
      body: notifBody,
      icon: '/pwa-192x192.png',
      badge: '/pwa-badge-96x96.png',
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
          {
            TTL: 300,
            urgency: 'high',
            timeout: 5000,
            vapidDetails: {
              subject: vapid.subject,
              publicKey: vapid.publicKey,
              privateKey: vapid.privateKey,
            },
          }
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

  if (s0 === 'diagnostics' && !s1 && req.method === 'GET') {
    const diag = await getTrackerDiagnosticsPayload(store, authUser.id);
    sendJson(res, 200, diag);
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

  if (s0 === 'alerts' && !s1 && req.method === 'POST') {
    const body = await readJsonBody(req);
    const trackedTokenId = String(body?.trackedTokenId || '').trim();
    const targetMc = Number(body?.targetMarketCapUsd);
    const direction: AlertDirection =
      body?.direction === 'falls_to' ? 'falls_to' : 'rises_to';
    const alreadyMetMode: 'trigger_now' | 'wait_for_recross' =
      body?.alreadyMetMode === 'wait_for_recross' ? 'wait_for_recross' : 'trigger_now';

    if (!trackedTokenId || !Number.isFinite(targetMc) || targetMc <= 0) {
      sendJson(res, 400, {
        error: 'Valid tracked token and positive Market Cap target are required.',
      });
      return;
    }

    let tokenRow = await store.getTrackedTokenById(trackedTokenId, authUser.id);
    if (!tokenRow) {
      sendJson(res, 404, { error: 'Tracked token not found.' });
      return;
    }

    if (tokenRow.market_cap_source !== 'marketCap' || !tokenRow.current_market_cap_usd) {
      const fresh = await fetchTrackerMarketSnapshots([String(tokenRow.token_address)], store);
      const snap = fresh.snapshots.get(String(tokenRow.token_address).toLowerCase());
      if (snap && snap.marketCapSource === 'marketCap' && snap.marketCapUsd > 0) {
        await store.updateTrackedTokenMarket(
          String(tokenRow.id),
          {
            tokenName: snap.name || String(tokenRow.token_name),
            tokenSymbol: snap.symbol || String(tokenRow.token_symbol),
            tokenLogo: snap.logoUrl || String(tokenRow.token_logo),
            currentMarketCapUsd: snap.marketCapUsd,
            fdvUsd: snap.fdvUsd,
            marketCapSource: snap.marketCapSource,
            priceUsd: snap.priceUsd,
            priceSol: snap.priceSol,
            liquidityUsd: snap.liquidityUsd,
            volume24hUsd: snap.volume24hUsd,
            priceChange24h: snap.priceChange24h,
            dataStatus: 'live',
            lastMarketDataAt: snap.fetchedAt,
          },
          Date.now()
        );
        tokenRow = (await store.getTrackedTokenById(trackedTokenId, authUser.id)) || tokenRow;
      }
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
    const shouldTriggerImmediately = Boolean(hasValidMc && alreadyPassed && alreadyMetMode === 'trigger_now');

    await store.createMarketCapAlert({
      id: alertId,
      userId: authUser.id,
      trackedTokenId: String(tokenRow.id),
      tokenAddress: String(tokenRow.token_address),
      tokenName: String(tokenRow.token_name),
      tokenSymbol: String(tokenRow.token_symbol),
      targetMarketCapUsd: targetMc,
      direction,
      alreadyPassedAtCreation: shouldTriggerImmediately ? false : alreadyPassed,
      lastObservedMarketCapUsd: hasValidMc ? currMc : null,
      now,
    });

    let triggeredImmediately = false;
    let pushResult: { delivered: number; failed: number } | undefined;

    if (shouldTriggerImmediately) {
      const trigId = 'trig_' + now + '_' + crypto.randomBytes(3).toString('hex');
      const trigOk = await store.tryTriggerAlert(alertId, currMc, now, {
        id: trigId,
        alertId,
        userId: authUser.id,
        trackedTokenId: String(tokenRow.id),
        tokenAddress: String(tokenRow.token_address),
        tokenName: String(tokenRow.token_name),
        tokenSymbol: String(tokenRow.token_symbol),
        targetMarketCapUsd: targetMc,
        direction,
        triggeredMarketCapUsd: currMc,
        triggeredAt: now,
      });
      if (trigOk) {
        triggeredImmediately = true;
        pushResult = await deliverPushNotificationForTrigger(store, {
          userId: authUser.id,
          alertId,
          triggeredAlertId: trigId,
          tokenAddress: String(tokenRow.token_address),
          tokenName: String(tokenRow.token_name),
          tokenSymbol: String(tokenRow.token_symbol),
          tokenLogo: String(tokenRow.token_logo || ''),
          targetMarketCapUsd: targetMc,
          triggeredMarketCapUsd: currMc,
          direction,
          triggeredAt: now,
        });
      }
    }

    const state = await getTrackerStatePayload(store, authUser.id);
    sendJson(res, 201, {
      alertId,
      alreadyPassed,
      triggeredImmediately,
      pushResult,
      ...state,
    });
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
    const meetsTargetNow =
      hasValidMc &&
      ((nextDirection === 'rises_to' && currMc >= nextTarget) ||
        (nextDirection === 'falls_to' && currMc <= nextTarget));

    if (requestedAction === 'trigger_now') {
      const now = Date.now();
      await store.updateMarketCapAlertFields(s1, authUser.id, {
        targetMarketCapUsd: nextTarget,
        direction: nextDirection,
        status: 'active',
        alreadyPassedAtCreation: false,
        lastObservedMarketCapUsd: hasValidMc ? currMc : null,
        updatedAt: now,
      });

      let triggeredImmediately = false;
      let pushResult: { delivered: number; failed: number } | undefined;

      if (meetsTargetNow && tokenRow) {
        const trigId = 'trig_' + now + '_' + crypto.randomBytes(3).toString('hex');
        const trigOk = await store.tryTriggerAlert(s1, currMc, now, {
          id: trigId,
          alertId: s1,
          userId: authUser.id,
          trackedTokenId: String(tokenRow.id),
          tokenAddress: String(tokenRow.token_address),
          tokenName: String(tokenRow.token_name),
          tokenSymbol: String(tokenRow.token_symbol),
          targetMarketCapUsd: nextTarget,
          direction: nextDirection,
          triggeredMarketCapUsd: currMc,
          triggeredAt: now,
        });
        if (trigOk) {
          triggeredImmediately = true;
          pushResult = await deliverPushNotificationForTrigger(store, {
            userId: authUser.id,
            alertId: s1,
            triggeredAlertId: trigId,
            tokenAddress: String(tokenRow.token_address),
            tokenName: String(tokenRow.token_name),
            tokenSymbol: String(tokenRow.token_symbol),
            tokenLogo: String(tokenRow.token_logo || ''),
            targetMarketCapUsd: nextTarget,
            triggeredMarketCapUsd: currMc,
            direction: nextDirection,
            triggeredAt: now,
          });
        }
      }

      const state = await getTrackerStatePayload(store, authUser.id);
      sendJson(res, 200, { triggeredImmediately, pushResult, ...state });
      return;
    }

    let nextStatus = String(existing.status) as 'active' | 'triggered' | 'paused';
    let nextAlreadyPassed = Boolean(existing.already_passed_at_creation);
    let nextLastObserved =
      existing.last_observed_market_cap_usd !== null &&
      existing.last_observed_market_cap_usd !== undefined
        ? Number(existing.last_observed_market_cap_usd)
        : null;

    if (requestedAction === 'rearm') {
      nextStatus = 'active';
      nextAlreadyPassed = meetsTargetNow;
      nextLastObserved = hasValidMc ? currMc : null;
    } else if (requestedAction === 'pause') {
      if (existing.status === 'active') nextStatus = 'paused';
    } else if (requestedAction === 'resume') {
      if (existing.status === 'paused') {
        nextStatus = 'active';
        nextLastObserved = hasValidMc ? currMc : nextLastObserved;
        nextAlreadyPassed = meetsTargetNow;
      }
    } else if (body?.targetMarketCapUsd !== undefined || body?.direction !== undefined) {
      const waitMode = body?.alreadyMetMode === 'wait_for_recross';
      nextAlreadyPassed = waitMode ? meetsTargetNow : false;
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
}

export async function dispatchApiRequest(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (handleCorsPreflight(req, res)) return;

  const segments = getApiPathSegments(req);
  const root = segments[0] || '';
  const sub = segments.slice(1);

  try {
    const store = await getStore();

    if (root === 'auth') {
      await handleAuthRoutes(req, res, store, sub);
      return;
    }

    if (root === 'me') {
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'Method not allowed' });
        return;
      }
      const auth = await requireAuth(req, res, store);
      if (!auth) return;
      const payload = await store.getUserPayload(auth.user);
      sendJson(res, 200, payload);
      return;
    }

    if (root === 'announcements') {
      await handleAnnouncementsRoute(req, res, store);
      return;
    }

    if (root === 'trade') {
      await handleTradeRoutes(req, res, store, sub);
      return;
    }

    if (root === 'positions') {
      await handlePositionsRoutes(req, res, store, sub);
      return;
    }

    if (root === 'wallet') {
      await handleWalletRoutes(req, res, store, sub);
      return;
    }

    if (root === 'watchlist') {
      await handleWatchlistRoutes(req, res, store, sub);
      return;
    }

    if (root === 'tracker') {
      await handleTrackerRoutes(req, res, store, sub);
      return;
    }

    if (root === 'leaderboard' && sub.length === 0) {
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'Method not allowed' });
        return;
      }
      const auth = await requireAuth(req, res, store);
      if (!auth) return;
      const leaderboardPayload = await store.getGlobalLeaderboard(auth.user.id, 20);
      sendJson(res, 200, leaderboardPayload);
      return;
    }

    sendJson(res, 404, { error: 'API endpoint not found' });
  } catch (err) {
    handleApiError(res, err, 'API request failed.');
  }
}
