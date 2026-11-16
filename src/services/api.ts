import {
  User,
  DemoWallet,
  Position,
  TradeOrder,
  WatchlistItem,
  Announcement,
  LeaderboardTrader,
  TokenMarketData,
  TpSlType,
} from '../types';

const SESSION_TOKEN_KEY = 'dexondemo_session_token_v2';
const MIGRATED_FLAG_KEY = 'dexondemo_migrated_to_server_v1';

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

async function apiRequest<T>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    includeAuth?: boolean;
  } = {}
): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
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
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const text = await res.text();
    let parsed: any = undefined;
    try {
      parsed = text ? JSON.parse(text) : undefined;
    } catch {
      parsed = undefined;
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: parsed?.error || `Request failed (${res.status})`,
      };
    }
    return {
      ok: true,
      status: res.status,
      data: parsed as T,
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      error: err?.message || 'Network connection error',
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

export async function apiMigrateLocalIfNeeded(): Promise<(AuthPayload & { token?: string }) | null> {
  try {
    if (localStorage.getItem(MIGRATED_FLAG_KEY) === '1') {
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
          currentUserId: currentUser?.id || '',
        },
      }
    );

    if (res.ok && res.data) {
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

export async function apiGetGlobalLeaderboard(forceRefresh = false) {
  const qs = forceRefresh ? '?refresh=1' : '';
  return apiRequest<{
    traders: LeaderboardTrader[];
    totalEligibleTraders: number;
    lastUpdated: number;
  }>(`/api/leaderboard${qs}`);
}
