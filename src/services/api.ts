import {
  User,
  DemoWallet,
  Position,
  TradeOrder,
  WatchlistItem,
  Announcement,
  TokenMarketData,
  TpSlType,
  TrackerState,
  TrackerDiagnostics,
  TrackerLookupSnapshot,
  AlertDirection,
  LeaderboardResponse,
} from '../types';

const SESSION_TOKEN_KEY = 'dexondemo_session_token_v2';
const MIGRATED_FLAG_KEY = 'dexondemo_migrated_to_server_v1';

export interface BackendHealthReport {
  reachable: boolean;
  ok: boolean;
  status: number;
  mode?: string;
  schemaReady?: boolean;
  pushReady?: boolean;
  cronSecretConfigured?: boolean;
  missingEnv?: string[];
  error?: string;
}

// Tracks whether the /api/* backend was confirmed on this host.
// Never permanently caches `false` so transient network/cold-start errors never lock out `/api/*`.
let backendAvailableCache: boolean | null = null;
let lastFailedProbeAt = 0;
let lastHealthReport: BackendHealthReport | null = null;
let backendProbePromise: Promise<boolean> | null = null;

export function isBackendKnownAvailable(): boolean | null {
  if (backendAvailableCache === true) return true;
  return null;
}

export function getBackendHealthDiagnostics(): BackendHealthReport | null {
  return lastHealthReport;
}

export function resetBackendProbeCache(): void {
  backendAvailableCache = null;
  lastFailedProbeAt = 0;
  lastHealthReport = null;
}

export async function probeBackendHealth(force = false): Promise<boolean> {
  if (!force && backendAvailableCache === true) return true;
  if (!force && backendAvailableCache === false && Date.now() - lastFailedProbeAt < 3000) {
    return false;
  }
  if (backendProbePromise) return backendProbePromise;

  backendProbePromise = (async () => {
    try {
      const res = await fetch('/api/health', {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const hasApiHeader = res.headers.get('X-DexOnDemo-Api') === '1';
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      let parsed: any = null;
      try {
        parsed = await res.json();
      } catch {
        parsed = null;
      }

      const isJsonApi =
        hasApiHeader ||
        (contentType.includes('application/json') && parsed !== null && typeof parsed === 'object');

      if (res.ok && isJsonApi && parsed?.ok === true) {
        backendAvailableCache = true;
        lastFailedProbeAt = 0;
        lastHealthReport = {
          reachable: true,
          ok: true,
          status: res.status,
          mode: parsed.mode,
          schemaReady: parsed.schemaReady !== false,
          pushReady: Boolean(parsed.pushReady),
          cronSecretConfigured: Boolean(parsed.cronSecretConfigured),
          missingEnv: Array.isArray(parsed.missingEnv) ? parsed.missingEnv : [],
          error: parsed.vapidError || undefined,
        };
        return true;
      }

      backendAvailableCache = false;
      lastFailedProbeAt = Date.now();
      lastHealthReport = {
        reachable: isJsonApi,
        ok: false,
        status: res.status,
        mode: parsed?.mode,
        schemaReady: parsed?.schemaReady,
        pushReady: parsed?.pushReady,
        cronSecretConfigured: parsed?.cronSecretConfigured,
        missingEnv: Array.isArray(parsed?.missingEnv) ? parsed.missingEnv : undefined,
        error:
          parsed?.error ||
          (isJsonApi
            ? `Backend health check returned HTTP ${res.status}.`
            : 'Backend API (/api/*) is unreachable on this URL.'),
      };
      return false;
    } catch (err: any) {
      backendAvailableCache = false;
      lastFailedProbeAt = Date.now();
      lastHealthReport = {
        reachable: false,
        ok: false,
        status: 0,
        error: err?.message || 'Unable to connect to /api/health.',
      };
      return false;
    } finally {
      backendProbePromise = null;
    }
  })();

  return backendProbePromise;
}

export function getSessionToken(): string | null {
  try {
    return localStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setSessionToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export interface AuthPayload {
  token?: string;
  user: User;
  wallet: DemoWallet;
  positions: Position[];
  trades: TradeOrder[];
  watchlist: WatchlistItem[];
}

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  isMissingBackend?: boolean;
}

async function apiRequest<T>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    includeAuth?: boolean;
  } = {}
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (options.includeAuth !== false) {
    const token = getSessionToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  try {
    const res = await fetch(url, {
      method: options.method || 'GET',
      cache: 'no-store',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const hasApiHeader = res.headers.get('X-DexOnDemo-Api') === '1';
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const text = await res.text();
    let parsed: any = undefined;
    try {
      parsed = text ? JSON.parse(text) : undefined;
    } catch {
      parsed = undefined;
    }

    const isJsonApiResponse =
      hasApiHeader || (contentType.includes('application/json') && parsed !== undefined && typeof parsed === 'object');

    if (isJsonApiResponse) {
      if (res.status !== 503) {
        backendAvailableCache = true;
        lastFailedProbeAt = 0;
      }
    } else if (res.status === 404 || res.status === 405 || contentType.includes('text/html')) {
      backendAvailableCache = false;
      lastFailedProbeAt = Date.now();
      return {
        ok: false,
        status: res.status,
        isMissingBackend: true,
        error: url.startsWith('/api/tracker')
          ? 'Backend API (/api/*) is unreachable on this deployment URL. Verify Vercel Serverless Functions and /api/health.'
          : 'Backend API (/api/*) is not reachable on this host.',
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        isMissingBackend: false,
        error: parsed?.error || `Request failed (${res.status})`,
      };
    }
    return {
      ok: true,
      status: res.status,
      data: parsed as T,
    };
  } catch (err: any) {
    backendAvailableCache = false;
    lastFailedProbeAt = Date.now();
    return {
      ok: false,
      status: 0,
      isMissingBackend: true,
      error: err?.message || 'Unable to connect to the DEX ON DEMO backend server.',
    };
  }
}

export async function apiSignUp(username: string, email: string, password: string) {
  return apiRequest<AuthPayload & { token: string }>('/api/auth/signup', {
    method: 'POST',
    body: { username, email, password },
    includeAuth: false,
  });
}

export async function apiLogin(identifier: string, password: string) {
  return apiRequest<AuthPayload & { token: string }>('/api/auth/login', {
    method: 'POST',
    body: { identifier, password },
    includeAuth: false,
  });
}

export async function apiResetPassword(email: string, newPassword: string) {
  return apiRequest<{ success: boolean }>('/api/auth/reset-password', {
    method: 'POST',
    body: { email, newPassword },
    includeAuth: false,
  });
}

export async function apiLogout() {
  return apiRequest<{ success: boolean }>('/api/auth/logout', {
    method: 'POST',
  });
}

export async function apiGetMe() {
  return apiRequest<AuthPayload>('/api/me');
}

export async function apiMigrateLocalIfNeeded(options?: {
  force?: boolean;
  preferredCurrentUserId?: string;
}): Promise<(AuthPayload & { token?: string }) | null> {
  try {
    const backendOk = await probeBackendHealth();
    if (!backendOk) {
      return null;
    }

    const alreadyMigrated = localStorage.getItem(MIGRATED_FLAG_KEY) === '1';
    if (alreadyMigrated && !options?.force) {
      return null;
    }

    const rawUsers = localStorage.getItem('dexondemo_users_v2');
    const rawCurrent = localStorage.getItem('dexondemo_current_user_v2');
    const rawWallets = localStorage.getItem('dexondemo_wallets_v2');
    const rawPositions = localStorage.getItem('dexondemo_positions_v2');
    const rawTrades = localStorage.getItem('dexondemo_trades_v2');
    const rawWatchlist = localStorage.getItem('dexondemo_watchlist_v2');

    const users = rawUsers ? JSON.parse(rawUsers) : [];
    const currentUser = rawCurrent ? JSON.parse(rawCurrent) : null;

    if (!Array.isArray(users) || users.length === 0) {
      localStorage.setItem(MIGRATED_FLAG_KEY, '1');
      return null;
    }

    const res = await apiRequest<AuthPayload & { migrated: boolean; token: string | null }>(
      '/api/auth/migrate-local',
      {
        method: 'POST',
        includeAuth: false,
        body: {
          users,
          wallets: rawWallets ? JSON.parse(rawWallets) : {},
          positions: rawPositions ? JSON.parse(rawPositions) : [],
          trades: rawTrades ? JSON.parse(rawTrades) : [],
          watchlists: rawWatchlist ? JSON.parse(rawWatchlist) : {},
          currentUserId: options?.preferredCurrentUserId || currentUser?.id || '',
        },
      }
    );

    if (res.ok && res.data?.migrated) {
      localStorage.setItem(MIGRATED_FLAG_KEY, '1');
      if (res.data.token && res.data.user) {
        setSessionToken(res.data.token);
        return res.data;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function apiExecuteBuy(params: {
  token: TokenMarketData;
  solAmount: number;
  slippagePercent: number;
  tpConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number };
  slConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number };
  solUsdPrice: number;
}) {
  return apiRequest<
    AuthPayload & { success: boolean; orderId: string; tokensReceived: number; solAmount: number }
  >('/api/trade/buy', {
    method: 'POST',
    body: params,
  });
}

export async function apiExecuteSell(params: {
  positionId: string;
  sellPercent: number;
  slippagePercent: number;
  reason: 'manual' | 'take_profit' | 'stop_loss';
  currentPriceSol?: number;
  solUsdPrice: number;
}) {
  return apiRequest<
    AuthPayload & {
      success: boolean;
      orderId: string;
      tokensToSell: number;
      netSol: number;
      pnlSol: number;
      pnlPercent: number;
    }
  >('/api/trade/sell', {
    method: 'POST',
    body: params,
  });
}

export async function apiUpdateTpSl(
  positionId: string,
  tpConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
  slConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number }
) {
  return apiRequest<AuthPayload>(`/api/positions/${encodeURIComponent(positionId)}/tpsl`, {
    method: 'PATCH',
    body: { tpConfig, slConfig },
  });
}

export async function apiClaimFaucet() {
  return apiRequest<AuthPayload>('/api/wallet/faucet', {
    method: 'POST',
  });
}

export async function apiResetWallet() {
  return apiRequest<AuthPayload>('/api/wallet/reset', {
    method: 'POST',
  });
}

export async function apiToggleWatchlist(token: {
  address: string;
  name: string;
  symbol: string;
  logoUrl: string;
}) {
  return apiRequest<{ action: 'added' | 'removed'; items: WatchlistItem[] }>(
    '/api/watchlist/toggle',
    {
      method: 'POST',
      body: token,
    }
  );
}

export async function apiGetAnnouncements() {
  return apiRequest<{ announcements: Announcement[] }>('/api/announcements', {
    includeAuth: false,
  });
}

export async function apiAddAnnouncement(params: {
  titleEn: string;
  titleHa: string;
  contentEn: string;
  contentHa: string;
}) {
  return apiRequest<{ announcement: Announcement }>('/api/announcements', {
    method: 'POST',
    body: params,
    includeAuth: false,
  });
}

export async function apiGetVapidPublicKey() {
  return apiRequest<{ publicKey: string; source?: 'env' | 'sqlite' }>('/api/tracker/push/vapid-public-key');
}

export async function apiSubscribePush(subscription: PushSubscriptionJSON) {
  return apiRequest<{
    success: boolean;
    endpointHash?: string;
    pushSubscriptionCount: number;
    activeEndpointHashes?: string[];
  }>('/api/tracker/push/subscribe', {
    method: 'POST',
    body: { subscription },
  });
}

export async function apiUnsubscribePush(endpoint?: string) {
  return apiRequest<{
    success: boolean;
    pushSubscriptionCount: number;
    activeEndpointHashes?: string[];
  }>('/api/tracker/push/unsubscribe', {
    method: 'POST',
    body: { endpoint },
  });
}

export async function apiSendTestPush(endpoint?: string) {
  return apiRequest<
    TrackerState & { success: boolean; delivered: number; failed: number; error?: string }
  >('/api/tracker/push/test', {
    method: 'POST',
    body: endpoint ? { endpoint } : {},
  });
}

export async function apiLookupTrackerToken(ca: string) {
  return apiRequest<{ token: TrackerLookupSnapshot }>(
    `/api/tracker/lookup?ca=${encodeURIComponent(ca.trim())}`
  );
}

export async function apiGetTrackerState() {
  return apiRequest<TrackerState>('/api/tracker/state');
}

export async function apiGetTrackerDiagnostics() {
  return apiRequest<TrackerDiagnostics>('/api/tracker/diagnostics');
}

export async function apiAddTrackedToken(tokenAddress: string) {
  return apiRequest<TrackerState & { trackedTokenId: string }>('/api/tracker/tokens', {
    method: 'POST',
    body: { tokenAddress: tokenAddress.trim() },
  });
}

export async function apiUpdateTrackedTokenPause(id: string, isPaused: boolean) {
  return apiRequest<TrackerState>(`/api/tracker/tokens/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { isPaused },
  });
}

export async function apiRemoveTrackedToken(id: string) {
  return apiRequest<TrackerState>(`/api/tracker/tokens/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function apiRefreshTrackedTokens() {
  return apiRequest<TrackerState>('/api/tracker/tokens/refresh', {
    method: 'POST',
  });
}

export async function apiCreateMarketCapAlert(params: {
  trackedTokenId: string;
  targetMarketCapUsd: number;
  direction: AlertDirection;
  alreadyMetMode?: 'trigger_now' | 'wait_for_recross';
}) {
  return apiRequest<
    TrackerState & {
      alertId: string;
      alreadyPassed: boolean;
      triggeredImmediately?: boolean;
      pushResult?: { delivered: number; failed: number };
    }
  >('/api/tracker/alerts', {
    method: 'POST',
    body: params,
  });
}

export async function apiUpdateMarketCapAlert(
  id: string,
  params: {
    targetMarketCapUsd?: number;
    direction?: AlertDirection;
    action?: 'rearm' | 'pause' | 'resume' | 'trigger_now';
    alreadyMetMode?: 'trigger_now' | 'wait_for_recross';
  }
) {
  return apiRequest<
    TrackerState & {
      triggeredImmediately?: boolean;
      pushResult?: { delivered: number; failed: number };
    }
  >(`/api/tracker/alerts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: params,
  });
}

export async function apiDeleteMarketCapAlert(id: string) {
  return apiRequest<TrackerState>(`/api/tracker/alerts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function apiGetLeaderboard() {
  return apiRequest<LeaderboardResponse>('/api/leaderboard');
}
