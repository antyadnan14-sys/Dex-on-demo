import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { MissingConfigError, SchemaNotReadyError } from './http.js';
import { hashPasswordSecure, generateReferralCode } from './crypto.js';
import {
  serializeUser,
  serializeWallet,
  serializePosition,
  serializeTrade,
  serializeWatchlist,
  serializeAnnouncement,
  serializeTrackedToken,
  serializeMarketCapAlert,
  serializeTriggeredAlert,
  serializeDeliveryLog,
} from './serializers.js';
import type {
  DbUserRow,
  DbWalletRow,
  DbPositionRow,
  DbTrackedTokenRow,
  DbMarketCapAlertRow,
  DbNotificationSubscriptionRow,
  DbTokenPriceCacheRow,
  MarketCapSource,
  AlertDirection,
  GlobalLeaderboardEntry,
  GlobalLeaderboardResult,
} from './types.js';

export interface TpSlInput {
  enabled: boolean;
  type: 'percentage' | 'marketCap';
  value: number;
  triggerPriceSol: number;
}

export interface TrackerMarketUpdateInput {
  tokenName: string;
  tokenSymbol: string;
  tokenLogo: string;
  currentMarketCapUsd: number;
  fdvUsd: number;
  marketCapSource: MarketCapSource;
  priceUsd: number;
  priceSol: number;
  liquidityUsd: number;
  volume24hUsd: number;
  priceChange24h: number;
  dataStatus: 'live' | 'delayed' | 'unavailable';
  lastMarketDataAt: number;
}

export interface CreateTriggeredAlertInput {
  id: string;
  alertId: string;
  userId: string;
  trackedTokenId: string;
  tokenAddress: string;
  tokenName: string;
  tokenSymbol: string;
  targetMarketCapUsd: number;
  direction: AlertDirection;
  triggeredMarketCapUsd: number;
  triggeredAt: number;
}

export interface InsertDeliveryLogInput {
  id: string;
  userId: string;
  alertId?: string | null;
  triggeredAlertId?: string | null;
  subscriptionId?: string | null;
  tokenAddress: string;
  tokenSymbol: string;
  title: string;
  body: string;
  status: string;
  httpStatus?: number | null;
  errorMessage?: string | null;
  createdAt: number;
}

export interface UserPayload {
  user: ReturnType<typeof serializeUser>;
  wallet: ReturnType<typeof serializeWallet>;
  positions: ReturnType<typeof serializePosition>[];
  trades: ReturnType<typeof serializeTrade>[];
  watchlist: ReturnType<typeof serializeWatchlist>[];
}

export interface AppStore {
  readonly mode: 'supabase' | 'sqlite';

  checkHealth(): Promise<{ schemaReady: boolean; error?: string }>;

  getSecret(key: string): Promise<string | null>;
  setSecret(key: string, value: string): Promise<void>;
  getAppState(key: string): Promise<string | null>;
  setAppState(key: string, value: string): Promise<void>;

  getUserById(id: string): Promise<DbUserRow | null>;
  getUserByUsernameOrEmail(identifierLower: string): Promise<DbUserRow | null>;
  getUserByUsername(username: string): Promise<DbUserRow | null>;
  getUserByEmail(emailLower: string): Promise<DbUserRow | null>;
  updateUserPasswordHash(userId: string, passwordHash: string): Promise<void>;
  createUserWithWallet(params: {
    id: string;
    username: string;
    email: string;
    passwordHash: string;
    referralCode: string;
    createdAt: number;
  }): Promise<DbUserRow>;
  isReferralCodeTaken(code: string): Promise<boolean>;

  createSession(userId: string): Promise<string>;
  getUserBySessionToken(token: string): Promise<DbUserRow | null>;
  deleteSession(token: string): Promise<void>;
  getUserPayload(userRow: DbUserRow): Promise<UserPayload>;

  migrateLocalAccounts(input: {
    users: any[];
    wallets: Record<string, any>;
    positions: any[];
    trades: any[];
    watchlists: Record<string, any[]>;
    currentUserId: string;
  }): Promise<{ activeUser: DbUserRow | null }>;

  getCachedPrice(tokenAddress: string): Promise<DbTokenPriceCacheRow | null>;
  saveCachedPrice(
    tokenAddress: string,
    priceSol: number,
    priceUsd: number,
    marketCapUsd?: number
  ): Promise<void>;

  executeBuy(params: {
    userId: string;
    tokenAddress: string;
    tokenSymbol: string;
    tokenName: string;
    tokenLogo: string;
    tokenMarketCapUsd: number;
    solAmount: number;
    slippagePercent: number;
    effectivePriceSol: number;
    tokensReceived: number;
    solUsdPrice: number;
    priorityFee: number;
    tpConfig: TpSlInput;
    slConfig: TpSlInput;
  }): Promise<{ error?: string; status?: number; orderId?: string }>;

  executeSell(params: {
    userId: string;
    positionId: string;
    sellPercent: number;
    slippagePercent: number;
    reason: 'manual' | 'take_profit' | 'stop_loss';
    currentPriceSol: number;
    solUsdPrice: number;
  }): Promise<{
    error?: string;
    status?: number;
    orderId?: string;
    tokensToSell?: number;
    netSol?: number;
    pnlSol?: number;
    pnlPercent?: number;
  }>;

  updatePositionTpSl(params: {
    userId: string;
    positionId: string;
    tpConfig: TpSlInput;
    slConfig: TpSlInput;
  }): Promise<boolean>;

  claimFaucet(userId: string): Promise<void>;
  resetWallet(userId: string): Promise<void>;

  toggleWatchlist(params: {
    userId: string;
    address: string;
    name: string;
    symbol: string;
    logoUrl: string;
  }): Promise<{ action: 'added' | 'removed'; items: ReturnType<typeof serializeWatchlist>[] }>;

  getAnnouncements(): Promise<ReturnType<typeof serializeAnnouncement>[]>;
  addAnnouncement(params: {
    id: string;
    title: string;
    titleHa: string;
    content: string;
    contentHa: string;
    date: string;
  }): Promise<ReturnType<typeof serializeAnnouncement>>;

  getGlobalLeaderboard(currentUserId: string, limit?: number): Promise<GlobalLeaderboardResult>;

  listActiveTrackedTokens(filterUserId?: string): Promise<DbTrackedTokenRow[]>;
  getTrackedTokenById(id: string, userId: string): Promise<DbTrackedTokenRow | null>;
  getTrackedTokenByAddress(userId: string, tokenAddress: string): Promise<DbTrackedTokenRow | null>;
  addTrackedToken(params: {
    id: string;
    userId: string;
    tokenAddress: string;
    tokenName: string;
    tokenSymbol: string;
    tokenLogo: string;
    currentMarketCapUsd: number;
    fdvUsd: number;
    marketCapSource: MarketCapSource;
    priceUsd: number;
    priceSol: number;
    liquidityUsd: number;
    volume24hUsd: number;
    priceChange24h: number;
    dataStatus: 'live' | 'delayed' | 'unavailable';
    lastMarketDataAt: number;
    now: number;
  }): Promise<void>;
  updateTrackedTokenMarket(id: string, data: TrackerMarketUpdateInput, now: number): Promise<void>;
  setTrackedTokenDataStatus(
    id: string,
    dataStatus: 'live' | 'delayed' | 'unavailable',
    now: number
  ): Promise<void>;
  setTrackedTokenPaused(id: string, userId: string, isPaused: boolean, now: number): Promise<boolean>;
  removeTrackedToken(id: string, userId: string): Promise<boolean>;

  listActiveAlertsForToken(trackedTokenId: string): Promise<DbMarketCapAlertRow[]>;
  getAlertById(id: string, userId: string): Promise<DbMarketCapAlertRow | null>;
  createMarketCapAlert(params: {
    id: string;
    userId: string;
    trackedTokenId: string;
    tokenAddress: string;
    tokenName: string;
    tokenSymbol: string;
    targetMarketCapUsd: number;
    direction: AlertDirection;
    alreadyPassedAtCreation: boolean;
    lastObservedMarketCapUsd: number | null;
    now: number;
  }): Promise<void>;
  updateMarketCapAlertFields(
    id: string,
    userId: string,
    fields: {
      targetMarketCapUsd?: number;
      direction?: AlertDirection;
      status?: 'active' | 'triggered' | 'paused';
      alreadyPassedAtCreation?: boolean;
      lastObservedMarketCapUsd?: number | null;
      updatedAt: number;
    }
  ): Promise<boolean>;
  updateAlertObservation(
    alertId: string,
    fields: {
      lastObservedMarketCapUsd: number;
      alreadyPassedAtCreation?: boolean;
      updatedAt: number;
    }
  ): Promise<void>;
  tryTriggerAlert(
    alertId: string,
    currMc: number,
    now: number,
    trig: CreateTriggeredAlertInput
  ): Promise<boolean>;
  updateAlertNotificationStatus(
    alertId: string,
    triggeredAlertId: string,
    status: string,
    deliverySummary: string
  ): Promise<void>;
  deleteMarketCapAlert(id: string, userId: string): Promise<boolean>;

  upsertPushSubscription(params: {
    id: string;
    userId: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    userAgent: string;
    now: number;
  }): Promise<void>;
  deletePushSubscriptions(userId: string, endpoint?: string): Promise<void>;
  listActivePushSubscriptions(userId: string): Promise<DbNotificationSubscriptionRow[]>;
  markSubscriptionSuccess(subId: string, now: number): Promise<void>;
  deactivateExpiredSubscription(subId: string, errorMsg: string): Promise<void>;
  markSubscriptionError(subId: string, errorMsg: string): Promise<void>;
  insertDeliveryLog(entry: InsertDeliveryLogInput): Promise<void>;

  getTrackerStateData(userId: string): Promise<{
    trackedTokens: ReturnType<typeof serializeTrackedToken>[];
    alerts: ReturnType<typeof serializeMarketCapAlert>[];
    triggeredAlerts: ReturnType<typeof serializeTriggeredAlert>[];
    deliveryLogs: ReturnType<typeof serializeDeliveryLog>[];
    activeEndpointHashes: string[];
    activePushSubscriptionsCount: number;
    lastCycleAt: number | null;
    lastCycleStatus: 'idle' | 'ok' | 'rate_limited' | 'error';
    lastCycleCheckedTokens: number;
    lastCycleTriggeredAlerts: number;
    lastCycleDeliveredPush: number;
    lastCycleFailedPush: number;
    lastCycleDurationMs: number | null;
  }>;
}

export function hashPushEndpoint(endpoint: string): string {
  return crypto.createHash('sha256').update(endpoint.trim()).digest('hex').slice(0, 16);
}

const INITIAL_ANNOUNCEMENTS = [
  {
    id: 'ann-1',
    title: 'DEX ON DEMO 2.0 Live on Solana',
    titleHa: 'DEX ON DEMO 2.0 ya Kaddamar a Solana',
    content:
      'Welcome to the most advanced mobile-first Solana DEX trading simulator! Trade top memecoins and tokens with 100 virtual SOL, automated TP/SL triggers, and live DexScreener charts.',
    contentHa:
      'Barka da zuwa sabon dandalin gwajin cinikin Solana DEX mafi inganci! Fara cinikin sabbin kudaden Solana da 100 SOL na gwaji, da fasahar daukar riba (TP) da tsayar da asara (SL) ta atomatik.',
    date: '2026-11-10',
    category: 'announcement',
    isPinned: true,
  },
  {
    id: 'ann-2',
    title: 'Automated TP/SL Engine Activated',
    titleHa: 'An Kaddamar da Injin TP/SL Mai Aiki da Kansa',
    content:
      'Set your Take Profit (+25% to +200%) and Stop Loss (-10% to -50%) before buying. The simulator executes closures automatically when targets are reached.',
    contentHa:
      'Saita matsayin Daukar Riba (TP) da Tsayar da Asara (SL) kafin ka saya. Dandalin zai rufe cinikinka kai tsaye idan an samu riba ko asarar da ka kayyade.',
    date: '2026-11-08',
    category: 'update',
    isPinned: false,
  },
  {
    id: 'ann-3',
    title: 'Official Telegram Community Launched',
    titleHa: 'An Bude Rukunin Telegram na Musamman',
    content:
      'Join our official verified Telegram community at https://t.me/dextrading01 for daily Solana alpha, simulator competitions, and trader meetups!',
    contentHa:
      'Shiga rukuninmu na Telegram mai lakabi https://t.me/dextrading01 don samun bayanan sirri na Solana da shiga gasar ciniki!',
    date: '2026-11-05',
    category: 'announcement',
    isPinned: false,
  },
];

function buildGlobalLeaderboardResult(
  users: Array<{ id: string; username: string }>,
  sellTrades: Array<{
    user_id: string;
    sol_amount: number | null;
    pnl_sol: number | null;
    pnl_percent: number | null;
  }>,
  currentUserId: string,
  limit = 20
): GlobalLeaderboardResult {
  const safeLimit = Math.min(20, Math.max(1, Math.floor(Number(limit) || 20)));
  const userNameMap = new Map<string, string>();
  for (const u of users) {
    const id = String(u?.id || '').trim();
    const username = String(u?.username || '').trim();
    if (!id || id === 'user_demo_guest' || !username) continue;
    userNameMap.set(id, username);
  }

  const aggMap = new Map<
    string,
    {
      realizedPnlSol: number;
      totalCostBasisSol: number;
      sellTradesCount: number;
      winningTradesCount: number;
    }
  >();

  for (const tr of sellTrades) {
    const userId = String(tr?.user_id || '').trim();
    if (!userId || !userNameMap.has(userId)) continue;

    const rawPnlSol = tr?.pnl_sol !== null && tr?.pnl_sol !== undefined ? Number(tr.pnl_sol) : 0;
    const pnlSol = Number.isFinite(rawPnlSol) ? rawPnlSol : 0;
    const rawNetSol = tr?.sol_amount !== null && tr?.sol_amount !== undefined ? Number(tr.sol_amount) : 0;
    const netSol = Number.isFinite(rawNetSol) ? rawNetSol : 0;

    let costBasisSol = netSol - pnlSol;
    if (!Number.isFinite(costBasisSol) || costBasisSol <= 0) {
      const rawPct =
        tr?.pnl_percent !== null && tr?.pnl_percent !== undefined ? Number(tr.pnl_percent) : NaN;
      if (Number.isFinite(rawPct) && rawPct > -100 && Math.abs(rawPct) > 1e-9 && pnlSol !== 0) {
        const inferred = pnlSol / (rawPct / 100);
        costBasisSol = Number.isFinite(inferred) && inferred > 0 ? inferred : 0;
      } else {
        costBasisSol = 0;
      }
    }

    const existing = aggMap.get(userId) || {
      realizedPnlSol: 0,
      totalCostBasisSol: 0,
      sellTradesCount: 0,
      winningTradesCount: 0,
    };

    existing.realizedPnlSol += pnlSol;
    existing.totalCostBasisSol += costBasisSol;
    existing.sellTradesCount += 1;
    if (pnlSol > 0) {
      existing.winningTradesCount += 1;
    }

    aggMap.set(userId, existing);
  }

  const rankedUnsorted: Array<GlobalLeaderboardEntry & { _userId: string }> = [];
  for (const [userId, stats] of aggMap.entries()) {
    if (stats.sellTradesCount <= 0) continue;
    const username = userNameMap.get(userId);
    if (!username) continue;

    const pnlPercent =
      stats.totalCostBasisSol > 1e-8 && Number.isFinite(stats.realizedPnlSol)
        ? (stats.realizedPnlSol / stats.totalCostBasisSol) * 100
        : 0;
    const winRate =
      stats.sellTradesCount > 0 ? (stats.winningTradesCount / stats.sellTradesCount) * 100 : 0;

    rankedUnsorted.push({
      _userId: userId,
      rank: 0,
      username,
      realizedPnlSol: Number(stats.realizedPnlSol.toFixed(6)),
      pnlPercent: Number.isFinite(pnlPercent) ? Number(pnlPercent.toFixed(2)) : 0,
      sellTradesCount: stats.sellTradesCount,
      winRate: Number.isFinite(winRate) ? Number(winRate.toFixed(1)) : 0,
      isCurrentUser: userId === currentUserId,
    });
  }

  rankedUnsorted.sort((a, b) => {
    if (b.realizedPnlSol !== a.realizedPnlSol) return b.realizedPnlSol - a.realizedPnlSol;
    if (b.pnlPercent !== a.pnlPercent) return b.pnlPercent - a.pnlPercent;
    if (b.sellTradesCount !== a.sellTradesCount) return b.sellTradesCount - a.sellTradesCount;
    return a.username.localeCompare(b.username);
  });

  let currentUserRank: GlobalLeaderboardEntry | null = null;
  const finalized: GlobalLeaderboardEntry[] = rankedUnsorted.map((item, idx) => {
    const entry: GlobalLeaderboardEntry = {
      rank: idx + 1,
      username: item.username,
      realizedPnlSol: item.realizedPnlSol,
      pnlPercent: item.pnlPercent,
      sellTradesCount: item.sellTradesCount,
      winRate: item.winRate,
      isCurrentUser: item.isCurrentUser,
    };
    if (item._userId === currentUserId) {
      currentUserRank = entry;
    }
    return entry;
  });

  return {
    leaderboard: finalized.slice(0, safeLimit),
    totalRankedTraders: finalized.length,
    currentUserRank,
    generatedAt: Date.now(),
  };
}

function throwIfSchemaMissing(err: any): void {
  if (!err) return;
  const code = String(err.code || '');
  const msg = String(err.message || '');
  if (
    code === '42P01' ||
    code === 'PGRST205' ||
    /relation .* does not exist/i.test(msg) ||
    /could not find the table/i.test(msg)
  ) {
    throw new SchemaNotReadyError(
      'Supabase database schema is missing required tables. Run /supabase/schema.sql in Supabase SQL Editor.'
    );
  }
}

function assertOk<T>(res: { data: T; error: any }): T {
  if (res.error) {
    throwIfSchemaMissing(res.error);
    throw res.error;
  }
  return res.data;
}

// ============================================================================
// SUPABASE POSTGRESQL STORE (VERCEL SERVERLESS & SHARED PRODUCTION DB)
// ============================================================================
class SupabaseStore implements AppStore {
  public readonly mode = 'supabase' as const;
  private client: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    this.client = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async checkHealth(): Promise<{ schemaReady: boolean; error?: string }> {
    const tables = ['users', 'tracked_tokens', 'market_cap_alerts', 'notification_subscriptions'];
    for (const tbl of tables) {
      const { error } = await this.client.from(tbl).select('*', { head: true, count: 'exact' });
      if (error) {
        try {
          throwIfSchemaMissing(error);
        } catch (schemaErr: any) {
          return { schemaReady: false, error: schemaErr.message };
        }
        return { schemaReady: false, error: error.message || `Failed querying ${tbl}` };
      }
    }
    return { schemaReady: true };
  }

  async getSecret(key: string): Promise<string | null> {
    const { data, error } = await this.client
      .from('app_secrets')
      .select('value')
      .eq('key', key)
      .maybeSingle();
    if (error) {
      throwIfSchemaMissing(error);
      return null;
    }
    return data?.value ? String(data.value) : null;
  }

  async setSecret(key: string, value: string): Promise<void> {
    const res = await this.client
      .from('app_secrets')
      .upsert({ key, value, updated_at: Date.now() }, { onConflict: 'key' });
    assertOk(res);
  }

  async getAppState(key: string): Promise<string | null> {
    const { data, error } = await this.client
      .from('app_state')
      .select('value')
      .eq('key', key)
      .maybeSingle();
    if (error) {
      throwIfSchemaMissing(error);
      return null;
    }
    return data?.value !== undefined && data?.value !== null ? String(data.value) : null;
  }

  async setAppState(key: string, value: string): Promise<void> {
    const res = await this.client
      .from('app_state')
      .upsert({ key, value, updated_at: Date.now() }, { onConflict: 'key' });
    assertOk(res);
  }

  async getUserById(id: string): Promise<DbUserRow | null> {
    const { data, error } = await this.client.from('users').select('*').eq('id', id).maybeSingle();
    if (error) throwIfSchemaMissing(error);
    return (data as DbUserRow | null) ?? null;
  }

  async getUserByUsernameOrEmail(identifierLower: string): Promise<DbUserRow | null> {
    const clean = identifierLower.trim().toLowerCase();
    const { data: byEmail, error: err1 } = await this.client
      .from('users')
      .select('*')
      .ilike('email', clean)
      .maybeSingle();
    if (err1) throwIfSchemaMissing(err1);
    if (byEmail) return byEmail as DbUserRow;

    const { data: byUser, error: err2 } = await this.client
      .from('users')
      .select('*')
      .ilike('username', clean)
      .maybeSingle();
    if (err2) throwIfSchemaMissing(err2);
    return (byUser as DbUserRow | null) ?? null;
  }

  async getUserByUsername(username: string): Promise<DbUserRow | null> {
    const { data, error } = await this.client
      .from('users')
      .select('*')
      .ilike('username', username.trim())
      .maybeSingle();
    if (error) throwIfSchemaMissing(error);
    return (data as DbUserRow | null) ?? null;
  }

  async getUserByEmail(emailLower: string): Promise<DbUserRow | null> {
    const { data, error } = await this.client
      .from('users')
      .select('*')
      .ilike('email', emailLower.trim().toLowerCase())
      .maybeSingle();
    if (error) throwIfSchemaMissing(error);
    return (data as DbUserRow | null) ?? null;
  }

  async updateUserPasswordHash(userId: string, passwordHash: string): Promise<void> {
    const res = await this.client.from('users').update({ password_hash: passwordHash }).eq('id', userId);
    assertOk(res);
  }

  async isReferralCodeTaken(code: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('users')
      .select('id')
      .eq('referral_code', code)
      .maybeSingle();
    if (error) throwIfSchemaMissing(error);
    return Boolean(data);
  }

  async createUserWithWallet(params: {
    id: string;
    username: string;
    email: string;
    passwordHash: string;
    referralCode: string;
    createdAt: number;
  }): Promise<DbUserRow> {
    const userRes = await this.client
      .from('users')
      .insert({
        id: params.id,
        username: params.username,
        email: params.email,
        password_hash: params.passwordHash,
        referral_code: params.referralCode,
        created_at: params.createdAt,
        is_admin: false,
      })
      .select('*')
      .single();
    const userRow = assertOk(userRes) as DbUserRow;

    const walletRes = await this.client.from('wallets').upsert(
      {
        user_id: params.id,
        virtual_sol_balance: 100.0,
        initial_sol_balance: 100.0,
        total_deposited_sol: 0,
        total_trades_count: 0,
      },
      { onConflict: 'user_id', ignoreDuplicates: true }
    );
    assertOk(walletRes);
    return userRow;
  }

  async createSession(userId: string): Promise<string> {
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const expiresAt = now + 1000 * 60 * 60 * 24 * 30;
    const res = await this.client.from('sessions').insert({
      token,
      user_id: userId,
      created_at: now,
      expires_at: expiresAt,
    });
    assertOk(res);
    return token;
  }

  async getUserBySessionToken(token: string): Promise<DbUserRow | null> {
    const { data: session, error } = await this.client
      .from('sessions')
      .select('user_id, expires_at')
      .eq('token', token)
      .gt('expires_at', Date.now())
      .maybeSingle();
    if (error) throwIfSchemaMissing(error);
    if (!session) return null;
    return this.getUserById(String(session.user_id));
  }

  async deleteSession(token: string): Promise<void> {
    const res = await this.client.from('sessions').delete().eq('token', token);
    assertOk(res);
  }

  async getUserPayload(userRow: DbUserRow): Promise<UserPayload> {
    let { data: wallet, error: wErr } = await this.client
      .from('wallets')
      .select('*')
      .eq('user_id', userRow.id)
      .maybeSingle();
    if (wErr) throwIfSchemaMissing(wErr);

    if (!wallet) {
      const ins = await this.client
        .from('wallets')
        .upsert(
          {
            user_id: userRow.id,
            virtual_sol_balance: 100.0,
            initial_sol_balance: 100.0,
            total_deposited_sol: 0,
            total_trades_count: 0,
          },
          { onConflict: 'user_id' }
        )
        .select('*')
        .single();
      wallet = assertOk(ins);
    }

    const [posRes, trRes, wlRes] = await Promise.all([
      this.client
        .from('positions')
        .select('*')
        .eq('user_id', userRow.id)
        .order('entry_timestamp', { ascending: false }),
      this.client
        .from('trades')
        .select('*')
        .eq('user_id', userRow.id)
        .order('timestamp', { ascending: false })
        .limit(1000),
      this.client
        .from('watchlist')
        .select('*')
        .eq('user_id', userRow.id)
        .order('added_at', { ascending: false }),
    ]);

    const positions = assertOk(posRes) || [];
    const trades = assertOk(trRes) || [];
    const watchlist = assertOk(wlRes) || [];

    return {
      user: serializeUser(userRow),
      wallet: serializeWallet(wallet as DbWalletRow),
      positions: positions.map(serializePosition),
      trades: trades.map(serializeTrade),
      watchlist: watchlist.map(serializeWatchlist),
    };
  }

  async migrateLocalAccounts(input: {
    users: any[];
    wallets: Record<string, any>;
    positions: any[];
    trades: any[];
    watchlists: Record<string, any[]>;
    currentUserId: string;
  }): Promise<{ activeUser: DbUserRow | null }> {
    let activeUser: DbUserRow | null = null;

    for (const u of input.users) {
      if (!u || !u.id || u.id === 'user_demo_guest' || !u.username || !u.email) continue;

      const existing =
        (await this.getUserById(String(u.id))) ||
        (await this.getUserByUsernameOrEmail(String(u.email).toLowerCase())) ||
        (await this.getUserByUsernameOrEmail(String(u.username).toLowerCase()));

      if (existing) {
        if (
          input.currentUserId &&
          (existing.id === input.currentUserId || u.id === input.currentUserId) &&
          typeof u.passwordHash === 'string' &&
          u.passwordHash.length > 0 &&
          u.passwordHash === existing.password_hash
        ) {
          activeUser = existing;
        }
        continue;
      }

      let refCode = String(u.referralCode || generateReferralCode(u.username));
      while (await this.isReferralCodeTaken(refCode)) {
        refCode = generateReferralCode(u.username);
      }

      const insUser = await this.client
        .from('users')
        .insert({
          id: String(u.id),
          username: String(u.username).trim(),
          email: String(u.email).trim().toLowerCase(),
          password_hash: String(
            u.passwordHash || hashPasswordSecure(crypto.randomBytes(16).toString('hex'))
          ),
          referral_code: refCode,
          referred_by: u.referredBy ? String(u.referredBy) : null,
          created_at: Number(u.createdAt || Date.now()),
          is_admin: Boolean(u.isAdmin),
        })
        .select('*')
        .single();
      const insertedRow = assertOk(insUser) as DbUserRow;

      const w = input.wallets[u.id];
      await this.client.from('wallets').upsert(
        {
          user_id: String(u.id),
          virtual_sol_balance: Number(w?.virtualSolBalance ?? 100.0),
          initial_sol_balance: Number(w?.initialSolBalance ?? 100.0),
          total_deposited_sol: Number(w?.totalDepositedSol ?? 0),
          total_trades_count: Number(w?.totalTradesCount ?? 0),
        },
        { onConflict: 'user_id', ignoreDuplicates: true }
      );

      const userPos = input.positions.filter((p) => p && p.userId === u.id && p.id && p.tokenAddress);
      if (userPos.length > 0) {
        await this.client.from('positions').upsert(
          userPos.map((p) => ({
            id: String(p.id),
            user_id: String(u.id),
            token_address: String(p.tokenAddress),
            token_symbol: String(p.tokenSymbol || 'TOKEN'),
            token_name: String(p.tokenName || 'Solana Token'),
            token_logo: String(p.tokenLogo || ''),
            amount_tokens: Number(p.amountTokens || 0),
            total_tokens_bought: Number(p.totalTokensBought ?? p.amountTokens ?? 0),
            entry_price_sol: Number(p.entryPriceSol || 0),
            entry_price_usd: Number(p.entryPriceUsd || 0),
            entry_market_cap_usd: Number(p.entryMarketCapUsd || 0),
            total_sol_invested: Number(p.totalSolInvested || 0),
            entry_timestamp: Number(p.entryTimestamp || Date.now()),
            last_price_updated_at: p.lastPriceUpdatedAt ? Number(p.lastPriceUpdatedAt) : null,
            tp_enabled: Boolean(p.tpEnabled),
            tp_type: String(p.tpType || 'percentage'),
            tp_value: Number(p.tpValue || 50),
            tp_trigger_price_sol: Number(p.tpTriggerPriceSol || 0),
            sl_enabled: Boolean(p.slEnabled),
            sl_type: String(p.slType || 'percentage'),
            sl_value: Number(p.slValue || 20),
            sl_trigger_price_sol: Number(p.slTriggerPriceSol || 0),
            status: p.status === 'closed' ? 'closed' : 'open',
            close_price_sol: p.closePriceSol !== undefined ? Number(p.closePriceSol) : null,
            close_timestamp: p.closeTimestamp !== undefined ? Number(p.closeTimestamp) : null,
            close_reason: p.closeReason ? String(p.closeReason) : null,
            realized_pnl_sol: Number(p.realizedPnlSol || 0),
            realized_pnl_percent:
              p.realizedPnlPercent !== undefined ? Number(p.realizedPnlPercent) : null,
          })),
          { onConflict: 'id', ignoreDuplicates: true }
        );
      }

      const userTrades = input.trades.filter((t) => t && t.userId === u.id && t.id && t.tokenAddress);
      if (userTrades.length > 0) {
        await this.client.from('trades').upsert(
          userTrades.map((tr) => ({
            id: String(tr.id),
            user_id: String(u.id),
            type: tr.type === 'sell' ? 'sell' : 'buy',
            token_address: String(tr.tokenAddress),
            token_symbol: String(tr.tokenSymbol || 'TOKEN'),
            token_name: String(tr.tokenName || 'Solana Token'),
            token_logo: String(tr.tokenLogo || ''),
            sol_amount: Number(tr.solAmount || 0),
            token_amount: Number(tr.tokenAmount || 0),
            price_sol: Number(tr.priceSol || 0),
            price_usd: Number(tr.priceUsd || 0),
            slippage_percent: Number(tr.slippagePercent || 1),
            fee_sol: Number(tr.feeSol || 0.0005),
            timestamp: Number(tr.timestamp || Date.now()),
            trigger_reason: tr.triggerReason ? String(tr.triggerReason) : null,
            pnl_sol: tr.pnlSol !== undefined ? Number(tr.pnlSol) : null,
            pnl_percent: tr.pnlPercent !== undefined ? Number(tr.pnlPercent) : null,
          })),
          { onConflict: 'id', ignoreDuplicates: true }
        );
      }

      const userWl = Array.isArray(input.watchlists[u.id]) ? input.watchlists[u.id] : [];
      if (userWl.length > 0) {
        const wlRows = userWl
          .map((wItem) => {
            if (typeof wItem === 'string' && wItem.trim()) {
              return {
                user_id: String(u.id),
                token_address: wItem.trim(),
                token_name: 'Solana Token',
                token_symbol: wItem.trim().slice(0, 4).toUpperCase(),
                token_logo: '',
                added_at: Date.now(),
              };
            }
            if (wItem && typeof wItem === 'object' && wItem.tokenAddress) {
              return {
                user_id: String(u.id),
                token_address: String(wItem.tokenAddress).trim(),
                token_name: String(wItem.tokenName || 'Solana Token'),
                token_symbol: String(wItem.tokenSymbol || 'TOKEN'),
                token_logo: String(wItem.tokenLogo || ''),
                added_at: Number(wItem.addedAt || Date.now()),
              };
            }
            return null;
          })
          .filter(Boolean);
        if (wlRows.length > 0) {
          await this.client
            .from('watchlist')
            .upsert(wlRows as any[], { onConflict: 'user_id,token_address', ignoreDuplicates: true });
        }
      }

      if (input.currentUserId && u.id === input.currentUserId) {
        activeUser = insertedRow;
      }
    }

    return { activeUser };
  }

  async getCachedPrice(tokenAddress: string): Promise<DbTokenPriceCacheRow | null> {
    const { data, error } = await this.client
      .from('token_price_cache')
      .select('*')
      .ilike('token_address', tokenAddress)
      .maybeSingle();
    if (error) return null;
    return (data as DbTokenPriceCacheRow | null) ?? null;
  }

  async saveCachedPrice(
    tokenAddress: string,
    priceSol: number,
    priceUsd: number,
    marketCapUsd = 0
  ): Promise<void> {
    if (
      !tokenAddress ||
      !Number.isFinite(priceSol) ||
      priceSol <= 0 ||
      !Number.isFinite(priceUsd) ||
      priceUsd <= 0
    ) {
      return;
    }
    const existing = marketCapUsd <= 0 ? await this.getCachedPrice(tokenAddress) : null;
    await this.client.from('token_price_cache').upsert(
      {
        token_address: tokenAddress,
        price_sol: priceSol,
        price_usd: priceUsd,
        market_cap_usd:
          marketCapUsd > 0 ? marketCapUsd : Number(existing?.market_cap_usd || 0),
        updated_at: Date.now(),
      },
      { onConflict: 'token_address' }
    );
  }

  async executeBuy(params: {
    userId: string;
    tokenAddress: string;
    tokenSymbol: string;
    tokenName: string;
    tokenLogo: string;
    tokenMarketCapUsd: number;
    solAmount: number;
    slippagePercent: number;
    effectivePriceSol: number;
    tokensReceived: number;
    solUsdPrice: number;
    priorityFee: number;
    tpConfig: TpSlInput;
    slConfig: TpSlInput;
  }): Promise<{ error?: string; status?: number; orderId?: string }> {
    const totalDeduction = params.solAmount + params.priorityFee;
    const { data: walletRow, error: wErr } = await this.client
      .from('wallets')
      .select('*')
      .eq('user_id', params.userId)
      .maybeSingle();
    if (wErr) throwIfSchemaMissing(wErr);

    const currBal = Number(walletRow?.virtual_sol_balance ?? 0);
    if (!walletRow || currBal < totalDeduction) {
      return { error: 'Insufficient virtual SOL balance', status: 400 };
    }

    const nextBalance = Number((currBal - totalDeduction).toFixed(5));
    const { data: updatedWallet, error: updWErr } = await this.client
      .from('wallets')
      .update({
        virtual_sol_balance: nextBalance,
        total_trades_count: Number(walletRow.total_trades_count || 0) + 1,
      })
      .eq('user_id', params.userId)
      .eq('virtual_sol_balance', currBal)
      .select('user_id');

    if (updWErr) throwIfSchemaMissing(updWErr);
    if (!updatedWallet || updatedWallet.length === 0) {
      return { error: 'Wallet balance changed concurrently. Please retry.', status: 409 };
    }

    const now = Date.now();
    const orderId = 'trade_' + now + '_' + crypto.randomBytes(3).toString('hex');

    const { data: existingOpen } = await this.client
      .from('positions')
      .select('*')
      .eq('user_id', params.userId)
      .ilike('token_address', params.tokenAddress)
      .eq('status', 'open')
      .limit(1)
      .maybeSingle();

    if (existingOpen) {
      const pos = existingOpen as DbPositionRow;
      const newTotalTokens = Number(pos.amount_tokens) + params.tokensReceived;
      const newTotalInvested = Number(pos.total_sol_invested) + params.solAmount;
      const weightedAvgEntrySol = newTotalInvested / newTotalTokens;
      const weightedAvgEntryUsd = weightedAvgEntrySol * params.solUsdPrice;

      assertOk(
        await this.client
          .from('positions')
          .update({
            amount_tokens: newTotalTokens,
            total_tokens_bought:
              Number(pos.total_tokens_bought || pos.amount_tokens) + params.tokensReceived,
            total_sol_invested: newTotalInvested,
            entry_price_sol: weightedAvgEntrySol,
            entry_price_usd: weightedAvgEntryUsd,
            last_price_updated_at: now,
            tp_enabled: params.tpConfig.enabled ? true : Boolean(pos.tp_enabled),
            tp_type: params.tpConfig.enabled ? String(params.tpConfig.type || 'percentage') : pos.tp_type,
            tp_value: params.tpConfig.enabled ? Number(params.tpConfig.value || 50) : Number(pos.tp_value),
            tp_trigger_price_sol: params.tpConfig.enabled
              ? Number(params.tpConfig.triggerPriceSol || 0)
              : Number(pos.tp_trigger_price_sol),
            sl_enabled: params.slConfig.enabled ? true : Boolean(pos.sl_enabled),
            sl_type: params.slConfig.enabled ? String(params.slConfig.type || 'percentage') : pos.sl_type,
            sl_value: params.slConfig.enabled ? Number(params.slConfig.value || 20) : Number(pos.sl_value),
            sl_trigger_price_sol: params.slConfig.enabled
              ? Number(params.slConfig.triggerPriceSol || 0)
              : Number(pos.sl_trigger_price_sol),
          })
          .eq('id', pos.id)
          .eq('user_id', params.userId)
      );
    } else {
      const posId = 'pos_' + now + '_' + crypto.randomBytes(3).toString('hex');
      assertOk(
        await this.client.from('positions').insert({
          id: posId,
          user_id: params.userId,
          token_address: params.tokenAddress,
          token_symbol: params.tokenSymbol,
          token_name: params.tokenName,
          token_logo: params.tokenLogo,
          amount_tokens: params.tokensReceived,
          total_tokens_bought: params.tokensReceived,
          entry_price_sol: params.effectivePriceSol,
          entry_price_usd: params.effectivePriceSol * params.solUsdPrice,
          entry_market_cap_usd: params.tokenMarketCapUsd,
          total_sol_invested: params.solAmount,
          entry_timestamp: now,
          last_price_updated_at: now,
          tp_enabled: Boolean(params.tpConfig.enabled),
          tp_type: String(params.tpConfig.type || 'percentage'),
          tp_value: Number(params.tpConfig.value || 50),
          tp_trigger_price_sol: Number(params.tpConfig.triggerPriceSol || 0),
          sl_enabled: Boolean(params.slConfig.enabled),
          sl_type: String(params.slConfig.type || 'percentage'),
          sl_value: Number(params.slConfig.value || 20),
          sl_trigger_price_sol: Number(params.slConfig.triggerPriceSol || 0),
          status: 'open',
          realized_pnl_sol: 0,
        })
      );
    }

    assertOk(
      await this.client.from('trades').insert({
        id: orderId,
        user_id: params.userId,
        type: 'buy',
        token_address: params.tokenAddress,
        token_symbol: params.tokenSymbol,
        token_name: params.tokenName,
        token_logo: params.tokenLogo,
        sol_amount: params.solAmount,
        token_amount: params.tokensReceived,
        price_sol: params.effectivePriceSol,
        price_usd: params.effectivePriceSol * params.solUsdPrice,
        slippage_percent: params.slippagePercent,
        fee_sol: params.priorityFee,
        timestamp: now,
        trigger_reason: 'manual',
      })
    );

    return { orderId };
  }

  async executeSell(params: {
    userId: string;
    positionId: string;
    sellPercent: number;
    slippagePercent: number;
    reason: 'manual' | 'take_profit' | 'stop_loss';
    currentPriceSol: number;
    solUsdPrice: number;
  }): Promise<{
    error?: string;
    status?: number;
    orderId?: string;
    tokensToSell?: number;
    netSol?: number;
    pnlSol?: number;
    pnlPercent?: number;
  }> {
    const { data: posData, error: pErr } = await this.client
      .from('positions')
      .select('*')
      .eq('id', params.positionId)
      .eq('user_id', params.userId)
      .eq('status', 'open')
      .maybeSingle();
    if (pErr) throwIfSchemaMissing(pErr);
    if (!posData) {
      return { error: 'Active position not found', status: 404 };
    }
    const freshPos = posData as DbPositionRow;

    const fraction = params.sellPercent / 100;
    const tokensToSell = Number(freshPos.amount_tokens) * fraction;
    const effectiveSellPriceSol = params.currentPriceSol * (1 - (params.slippagePercent / 100) * 0.5);
    const solReturned = tokensToSell * effectiveSellPriceSol;
    const priorityFee = 0.0005;
    const netSol = Math.max(0, solReturned - priorityFee);
    const costBasisSol = Number(freshPos.total_sol_invested) * fraction;
    const pnlSol = netSol - costBasisSol;
    const pnlPercent = costBasisSol > 0 ? (pnlSol / costBasisSol) * 100 : 0;

    const now = Date.now();
    const orderId = 'trade_' + now + '_' + crypto.randomBytes(3).toString('hex');

    if (fraction >= 0.99) {
      const cumulativeRealized = Number(freshPos.realized_pnl_sol || 0) + pnlSol;
      const { data: closedRows, error: closeErr } = await this.client
        .from('positions')
        .update({
          status: 'closed',
          amount_tokens: 0,
          total_sol_invested: 0,
          close_price_sol: effectiveSellPriceSol,
          close_timestamp: now,
          close_reason: params.reason,
          realized_pnl_sol: cumulativeRealized,
          realized_pnl_percent: pnlPercent,
        })
        .eq('id', params.positionId)
        .eq('user_id', params.userId)
        .eq('status', 'open')
        .select('id');
      if (closeErr) throwIfSchemaMissing(closeErr);
      if (!closedRows || closedRows.length === 0) {
        return { error: 'Position already closed', status: 404 };
      }
    } else {
      assertOk(
        await this.client
          .from('positions')
          .update({
            amount_tokens: Number(freshPos.amount_tokens) - tokensToSell,
            total_sol_invested: Number(freshPos.total_sol_invested) - costBasisSol,
            realized_pnl_sol: Number(freshPos.realized_pnl_sol || 0) + pnlSol,
          })
          .eq('id', params.positionId)
          .eq('user_id', params.userId)
          .eq('status', 'open')
      );
    }

    const { data: walletRow } = await this.client
      .from('wallets')
      .select('*')
      .eq('user_id', params.userId)
      .single();
    const nextBalance = Number((Number(walletRow?.virtual_sol_balance || 0) + netSol).toFixed(5));
    assertOk(
      await this.client
        .from('wallets')
        .update({
          virtual_sol_balance: nextBalance,
          total_trades_count: Number(walletRow?.total_trades_count || 0) + 1,
        })
        .eq('user_id', params.userId)
    );

    assertOk(
      await this.client.from('trades').insert({
        id: orderId,
        user_id: params.userId,
        type: 'sell',
        token_address: freshPos.token_address,
        token_symbol: freshPos.token_symbol,
        token_name: freshPos.token_name,
        token_logo: freshPos.token_logo,
        sol_amount: netSol,
        token_amount: tokensToSell,
        price_sol: effectiveSellPriceSol,
        price_usd: effectiveSellPriceSol * params.solUsdPrice,
        slippage_percent: params.slippagePercent,
        fee_sol: priorityFee,
        timestamp: now,
        trigger_reason: params.reason,
        pnl_sol: pnlSol,
        pnl_percent: pnlPercent,
      })
    );

    return { orderId, tokensToSell, netSol, pnlSol, pnlPercent };
  }

  async updatePositionTpSl(params: {
    userId: string;
    positionId: string;
    tpConfig: TpSlInput;
    slConfig: TpSlInput;
  }): Promise<boolean> {
    const { data, error } = await this.client
      .from('positions')
      .update({
        tp_enabled: Boolean(params.tpConfig.enabled),
        tp_type: String(params.tpConfig.type || 'percentage'),
        tp_value: Number(params.tpConfig.value || 50),
        tp_trigger_price_sol: Number(params.tpConfig.triggerPriceSol || 0),
        sl_enabled: Boolean(params.slConfig.enabled),
        sl_type: String(params.slConfig.type || 'percentage'),
        sl_value: Number(params.slConfig.value || 20),
        sl_trigger_price_sol: Number(params.slConfig.triggerPriceSol || 0),
      })
      .eq('id', params.positionId)
      .eq('user_id', params.userId)
      .select('id');
    if (error) throwIfSchemaMissing(error);
    return Boolean(data && data.length > 0);
  }

  async claimFaucet(userId: string): Promise<void> {
    const { data: walletRow, error } = await this.client
      .from('wallets')
      .select('*')
      .eq('user_id', userId)
      .single();
    if (error) throwIfSchemaMissing(error);
    assertOk(
      await this.client
        .from('wallets')
        .update({
          virtual_sol_balance: Number((Number(walletRow.virtual_sol_balance) + 20.0).toFixed(4)),
          total_deposited_sol: Number(walletRow.total_deposited_sol || 0) + 20.0,
        })
        .eq('user_id', userId)
    );
  }

  async resetWallet(userId: string): Promise<void> {
    await Promise.all([
      this.client.from('positions').delete().eq('user_id', userId),
      this.client.from('trades').delete().eq('user_id', userId),
      this.client.from('watchlist').delete().eq('user_id', userId),
    ]);
    assertOk(
      await this.client
        .from('wallets')
        .update({
          virtual_sol_balance: 100.0,
          initial_sol_balance: 100.0,
          total_deposited_sol: 0,
          total_trades_count: 0,
        })
        .eq('user_id', userId)
    );
  }

  async toggleWatchlist(params: {
    userId: string;
    address: string;
    name: string;
    symbol: string;
    logoUrl: string;
  }): Promise<{ action: 'added' | 'removed'; items: ReturnType<typeof serializeWatchlist>[] }> {
    const { data: existing, error } = await this.client
      .from('watchlist')
      .select('*')
      .eq('user_id', params.userId)
      .ilike('token_address', params.address)
      .maybeSingle();
    if (error) throwIfSchemaMissing(error);

    let action: 'added' | 'removed';
    if (existing) {
      assertOk(
        await this.client
          .from('watchlist')
          .delete()
          .eq('user_id', params.userId)
          .eq('token_address', existing.token_address)
      );
      action = 'removed';
    } else {
      assertOk(
        await this.client.from('watchlist').insert({
          user_id: params.userId,
          token_address: params.address,
          token_name: params.name,
          token_symbol: params.symbol,
          token_logo: params.logoUrl,
          added_at: Date.now(),
        })
      );
      action = 'added';
    }

    const { data: rows, error: listErr } = await this.client
      .from('watchlist')
      .select('*')
      .eq('user_id', params.userId)
      .order('added_at', { ascending: false });
    if (listErr) throwIfSchemaMissing(listErr);
    return { action, items: (rows || []).map(serializeWatchlist) };
  }

  async getAnnouncements(): Promise<ReturnType<typeof serializeAnnouncement>[]> {
    const { data, error } = await this.client
      .from('announcements')
      .select('*')
      .order('is_pinned', { ascending: false })
      .order('date', { ascending: false });
    if (error) throwIfSchemaMissing(error);
    return (data || []).map(serializeAnnouncement);
  }

  async addAnnouncement(params: {
    id: string;
    title: string;
    titleHa: string;
    content: string;
    contentHa: string;
    date: string;
  }): Promise<ReturnType<typeof serializeAnnouncement>> {
    const res = await this.client
      .from('announcements')
      .insert({
        id: params.id,
        title: params.title,
        title_ha: params.titleHa,
        content: params.content,
        content_ha: params.contentHa,
        date: params.date,
        category: 'announcement',
        is_pinned: false,
      })
      .select('*')
      .single();
    return serializeAnnouncement(assertOk(res));
  }

  async getGlobalLeaderboard(currentUserId: string, limit = 20): Promise<GlobalLeaderboardResult> {
    const users: Array<{ id: string; username: string }> = [];
    const pageSize = 1000;

    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await this.client
        .from('users')
        .select('id, username')
        .order('created_at', { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throwIfSchemaMissing(error);
      const batch = (data || []) as Array<{ id: string; username: string }>;
      users.push(...batch);
      if (batch.length < pageSize) break;
    }

    const sellTrades: Array<{
      user_id: string;
      sol_amount: number | null;
      pnl_sol: number | null;
      pnl_percent: number | null;
    }> = [];

    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await this.client
        .from('trades')
        .select('user_id, sol_amount, pnl_sol, pnl_percent')
        .eq('type', 'sell')
        .order('timestamp', { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throwIfSchemaMissing(error);
      const batch = (data || []) as Array<{
        user_id: string;
        sol_amount: number | null;
        pnl_sol: number | null;
        pnl_percent: number | null;
      }>;
      sellTrades.push(...batch);
      if (batch.length < pageSize) break;
    }

    return buildGlobalLeaderboardResult(users, sellTrades, currentUserId, limit);
  }

  async listActiveTrackedTokens(filterUserId?: string): Promise<DbTrackedTokenRow[]> {
    let query = this.client.from('tracked_tokens').select('*').eq('is_paused', false);
    if (filterUserId) {
      query = query.eq('user_id', filterUserId);
    }
    const { data, error } = await query;
    if (error) throwIfSchemaMissing(error);
    return (data || []) as DbTrackedTokenRow[];
  }

  async getTrackedTokenById(id: string, userId: string): Promise<DbTrackedTokenRow | null> {
    const { data, error } = await this.client
      .from('tracked_tokens')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throwIfSchemaMissing(error);
    return (data as DbTrackedTokenRow | null) ?? null;
  }

  async getTrackedTokenByAddress(
    userId: string,
    tokenAddress: string
  ): Promise<DbTrackedTokenRow | null> {
    const { data, error } = await this.client
      .from('tracked_tokens')
      .select('*')
      .eq('user_id', userId)
      .ilike('token_address', tokenAddress)
      .maybeSingle();
    if (error) throwIfSchemaMissing(error);
    return (data as DbTrackedTokenRow | null) ?? null;
  }

  async addTrackedToken(params: {
    id: string;
    userId: string;
    tokenAddress: string;
    tokenName: string;
    tokenSymbol: string;
    tokenLogo: string;
    currentMarketCapUsd: number;
    fdvUsd: number;
    marketCapSource: MarketCapSource;
    priceUsd: number;
    priceSol: number;
    liquidityUsd: number;
    volume24hUsd: number;
    priceChange24h: number;
    dataStatus: 'live' | 'delayed' | 'unavailable';
    lastMarketDataAt: number;
    now: number;
  }): Promise<void> {
    assertOk(
      await this.client.from('tracked_tokens').insert({
        id: params.id,
        user_id: params.userId,
        token_address: params.tokenAddress,
        token_name: params.tokenName,
        token_symbol: params.tokenSymbol,
        token_logo: params.tokenLogo,
        current_market_cap_usd: params.currentMarketCapUsd,
        fdv_usd: params.fdvUsd,
        market_cap_source: params.marketCapSource,
        price_usd: params.priceUsd,
        price_sol: params.priceSol,
        liquidity_usd: params.liquidityUsd,
        volume_24h_usd: params.volume24hUsd,
        price_change_24h: params.priceChange24h,
        is_paused: false,
        data_status: params.dataStatus,
        last_market_data_at: params.lastMarketDataAt,
        created_at: params.now,
        updated_at: params.now,
      })
    );
  }

  async updateTrackedTokenMarket(
    id: string,
    data: TrackerMarketUpdateInput,
    now: number
  ): Promise<void> {
    assertOk(
      await this.client
        .from('tracked_tokens')
        .update({
          token_name: data.tokenName,
          token_symbol: data.tokenSymbol,
          token_logo: data.tokenLogo,
          current_market_cap_usd: data.currentMarketCapUsd,
          fdv_usd: data.fdvUsd,
          market_cap_source: data.marketCapSource,
          price_usd: data.priceUsd,
          price_sol: data.priceSol,
          liquidity_usd: data.liquidityUsd,
          volume_24h_usd: data.volume24hUsd,
          price_change_24h: data.priceChange24h,
          data_status: data.dataStatus,
          last_market_data_at: data.lastMarketDataAt,
          updated_at: now,
        })
        .eq('id', id)
    );
  }

  async setTrackedTokenDataStatus(
    id: string,
    dataStatus: 'live' | 'delayed' | 'unavailable',
    now: number
  ): Promise<void> {
    assertOk(
      await this.client
        .from('tracked_tokens')
        .update({ data_status: dataStatus, updated_at: now })
        .eq('id', id)
    );
  }

  async setTrackedTokenPaused(
    id: string,
    userId: string,
    isPaused: boolean,
    now: number
  ): Promise<boolean> {
    const { data, error } = await this.client
      .from('tracked_tokens')
      .update({ is_paused: isPaused, updated_at: now })
      .eq('id', id)
      .eq('user_id', userId)
      .select('id');
    if (error) throwIfSchemaMissing(error);
    return Boolean(data && data.length > 0);
  }

  async removeTrackedToken(id: string, userId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('tracked_tokens')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .select('id');
    if (error) throwIfSchemaMissing(error);
    return Boolean(data && data.length > 0);
  }

  async listActiveAlertsForToken(trackedTokenId: string): Promise<DbMarketCapAlertRow[]> {
    const { data, error } = await this.client
      .from('market_cap_alerts')
      .select('*')
      .eq('tracked_token_id', trackedTokenId)
      .eq('status', 'active');
    if (error) throwIfSchemaMissing(error);
    return (data || []) as DbMarketCapAlertRow[];
  }

  async getAlertById(id: string, userId: string): Promise<DbMarketCapAlertRow | null> {
    const { data, error } = await this.client
      .from('market_cap_alerts')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throwIfSchemaMissing(error);
    return (data as DbMarketCapAlertRow | null) ?? null;
  }

  async createMarketCapAlert(params: {
    id: string;
    userId: string;
    trackedTokenId: string;
    tokenAddress: string;
    tokenName: string;
    tokenSymbol: string;
    targetMarketCapUsd: number;
    direction: AlertDirection;
    alreadyPassedAtCreation: boolean;
    lastObservedMarketCapUsd: number | null;
    now: number;
  }): Promise<void> {
    assertOk(
      await this.client.from('market_cap_alerts').insert({
        id: params.id,
        user_id: params.userId,
        tracked_token_id: params.trackedTokenId,
        token_address: params.tokenAddress,
        token_name: params.tokenName,
        token_symbol: params.tokenSymbol,
        target_market_cap_usd: params.targetMarketCapUsd,
        direction: params.direction,
        status: 'active',
        already_passed_at_creation: params.alreadyPassedAtCreation,
        last_observed_market_cap_usd: params.lastObservedMarketCapUsd,
        created_at: params.now,
        updated_at: params.now,
      })
    );
  }

  async updateMarketCapAlertFields(
    id: string,
    userId: string,
    fields: {
      targetMarketCapUsd?: number;
      direction?: AlertDirection;
      status?: 'active' | 'triggered' | 'paused';
      alreadyPassedAtCreation?: boolean;
      lastObservedMarketCapUsd?: number | null;
      updatedAt: number;
    }
  ): Promise<boolean> {
    const updateObj: Record<string, any> = { updated_at: fields.updatedAt };
    if (fields.targetMarketCapUsd !== undefined)
      updateObj.target_market_cap_usd = fields.targetMarketCapUsd;
    if (fields.direction !== undefined) updateObj.direction = fields.direction;
    if (fields.status !== undefined) updateObj.status = fields.status;
    if (fields.alreadyPassedAtCreation !== undefined)
      updateObj.already_passed_at_creation = fields.alreadyPassedAtCreation;
    if (fields.lastObservedMarketCapUsd !== undefined)
      updateObj.last_observed_market_cap_usd = fields.lastObservedMarketCapUsd;

    const { data, error } = await this.client
      .from('market_cap_alerts')
      .update(updateObj)
      .eq('id', id)
      .eq('user_id', userId)
      .select('id');
    if (error) throwIfSchemaMissing(error);
    return Boolean(data && data.length > 0);
  }

  async updateAlertObservation(
    alertId: string,
    fields: {
      lastObservedMarketCapUsd: number;
      alreadyPassedAtCreation?: boolean;
      updatedAt: number;
    }
  ): Promise<void> {
    const updateObj: Record<string, any> = {
      last_observed_market_cap_usd: fields.lastObservedMarketCapUsd,
      updated_at: fields.updatedAt,
    };
    if (fields.alreadyPassedAtCreation !== undefined) {
      updateObj.already_passed_at_creation = fields.alreadyPassedAtCreation;
    }
    await this.client
      .from('market_cap_alerts')
      .update(updateObj)
      .eq('id', alertId)
      .eq('status', 'active');
  }

  async tryTriggerAlert(
    alertId: string,
    currMc: number,
    now: number,
    trig: CreateTriggeredAlertInput
  ): Promise<boolean> {
    // Atomic compare-and-set transition: only one worker/cron can move active -> triggered
    const { data: casRows, error: casErr } = await this.client
      .from('market_cap_alerts')
      .update({
        status: 'triggered',
        last_observed_market_cap_usd: currMc,
        triggered_market_cap_usd: currMc,
        triggered_at: now,
        notification_status: 'pending',
        updated_at: now,
      })
      .eq('id', alertId)
      .eq('status', 'active')
      .select('id');
    if (casErr) throwIfSchemaMissing(casErr);
    if (!casRows || casRows.length === 0) {
      return false;
    }

    const { error: trigErr } = await this.client.from('triggered_alerts').insert({
      id: trig.id,
      alert_id: trig.alertId,
      user_id: trig.userId,
      tracked_token_id: trig.trackedTokenId,
      token_address: trig.tokenAddress,
      token_name: trig.tokenName,
      token_symbol: trig.tokenSymbol,
      target_market_cap_usd: trig.targetMarketCapUsd,
      direction: trig.direction,
      triggered_market_cap_usd: trig.triggeredMarketCapUsd,
      triggered_at: trig.triggeredAt,
      notification_status: 'pending',
    });

    if (trigErr) {
      // Unique constraint 23505 on alert_id prevents duplicate notification even under concurrent invocations
      if (String(trigErr.code || '') === '23505') {
        return false;
      }
      throwIfSchemaMissing(trigErr);
      throw trigErr;
    }

    return true;
  }

  async updateAlertNotificationStatus(
    alertId: string,
    triggeredAlertId: string,
    status: string,
    deliverySummary: string
  ): Promise<void> {
    await Promise.all([
      this.client
        .from('market_cap_alerts')
        .update({ notification_status: status })
        .eq('id', alertId),
      this.client
        .from('triggered_alerts')
        .update({ notification_status: status, delivery_summary: deliverySummary })
        .eq('id', triggeredAlertId),
    ]);
  }

  async deleteMarketCapAlert(id: string, userId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('market_cap_alerts')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .select('id');
    if (error) throwIfSchemaMissing(error);
    return Boolean(data && data.length > 0);
  }

  async upsertPushSubscription(params: {
    id: string;
    userId: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    userAgent: string;
    now: number;
  }): Promise<void> {
    assertOk(
      await this.client.from('notification_subscriptions').upsert(
        {
          id: params.id,
          user_id: params.userId,
          endpoint: params.endpoint,
          p256dh: params.p256dh,
          auth: params.auth,
          user_agent: params.userAgent,
          is_active: true,
          created_at: params.now,
          updated_at: params.now,
          last_error: null,
        },
        { onConflict: 'endpoint' }
      )
    );
  }

  async deletePushSubscriptions(userId: string, endpoint?: string): Promise<void> {
    let query = this.client.from('notification_subscriptions').delete().eq('user_id', userId);
    if (endpoint) {
      query = query.eq('endpoint', endpoint);
    }
    assertOk(await query);
  }

  async listActivePushSubscriptions(userId: string): Promise<DbNotificationSubscriptionRow[]> {
    const { data, error } = await this.client
      .from('notification_subscriptions')
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('updated_at', { ascending: false });
    if (error) throwIfSchemaMissing(error);
    return (data || []) as DbNotificationSubscriptionRow[];
  }

  async markSubscriptionSuccess(subId: string, now: number): Promise<void> {
    await this.client
      .from('notification_subscriptions')
      .update({ last_success_at: now, last_error: null })
      .eq('id', subId);
  }

  async deactivateExpiredSubscription(subId: string, errorMsg: string): Promise<void> {
    await this.client
      .from('notification_subscriptions')
      .update({ is_active: false, last_error: errorMsg })
      .eq('id', subId);
  }

  async markSubscriptionError(subId: string, errorMsg: string): Promise<void> {
    await this.client
      .from('notification_subscriptions')
      .update({ last_error: errorMsg })
      .eq('id', subId);
  }

  async insertDeliveryLog(entry: InsertDeliveryLogInput): Promise<void> {
    await this.client.from('notification_delivery_logs').insert({
      id: entry.id,
      user_id: entry.userId,
      alert_id: entry.alertId ?? null,
      triggered_alert_id: entry.triggeredAlertId ?? null,
      subscription_id: entry.subscriptionId ?? null,
      token_address: entry.tokenAddress,
      token_symbol: entry.tokenSymbol,
      title: entry.title,
      body: entry.body,
      status: entry.status,
      http_status: entry.httpStatus ?? null,
      error_message: entry.errorMessage ?? null,
      created_at: entry.createdAt,
    });
  }

  async getTrackerStateData(userId: string) {
    const stateKeys = [
      'last_tracker_cycle_at',
      'last_tracker_cycle_status',
      'last_tracker_cycle_checked',
      'last_tracker_cycle_triggered',
      'last_tracker_cycle_delivered',
      'last_tracker_cycle_failed',
      'last_tracker_cycle_duration_ms',
    ];

    const [tokensRes, alertsRes, triggeredRes, logsRes, subsRes, appStateRes] =
      await Promise.all([
        this.client
          .from('tracked_tokens')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false }),
        this.client
          .from('market_cap_alerts')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false }),
        this.client
          .from('triggered_alerts')
          .select('*')
          .eq('user_id', userId)
          .order('triggered_at', { ascending: false })
          .limit(200),
        this.client
          .from('notification_delivery_logs')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(100),
        this.client
          .from('notification_subscriptions')
          .select('endpoint')
          .eq('user_id', userId)
          .eq('is_active', true)
          .order('updated_at', { ascending: false }),
        this.client.from('app_state').select('key, value').in('key', stateKeys),
      ]);

    const tokens = assertOk(tokensRes) || [];
    const alerts = assertOk(alertsRes) || [];
    const triggered = assertOk(triggeredRes) || [];
    const logs = assertOk(logsRes) || [];
    const subs = assertOk(subsRes) || [];
    const stateRows = (!appStateRes.error && appStateRes.data) || [];
    const stateMap = new Map<string, string>(
      stateRows.map((r: any) => [String(r.key), String(r.value ?? '')])
    );

    const lastAtStr = stateMap.get('last_tracker_cycle_at') || null;
    const lastStatusStr = stateMap.get('last_tracker_cycle_status') || null;
    const lastCycleAt = lastAtStr ? Number(lastAtStr) : null;
    const statusVal =
      lastStatusStr === 'ok' || lastStatusStr === 'rate_limited' || lastStatusStr === 'error'
        ? lastStatusStr
        : 'idle';
    const parseNonNeg = (k: string): number => {
      const n = Number(stateMap.get(k) || 0);
      return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
    };
    const rawDur = stateMap.get('last_tracker_cycle_duration_ms');
    const parsedDur = rawDur ? Number(rawDur) : NaN;

    return {
      trackedTokens: tokens.map(serializeTrackedToken),
      alerts: alerts.map(serializeMarketCapAlert),
      triggeredAlerts: triggered.map(serializeTriggeredAlert),
      deliveryLogs: logs.map(serializeDeliveryLog),
      activeEndpointHashes: subs.map((s: any) => hashPushEndpoint(String(s.endpoint))),
      activePushSubscriptionsCount: subs.length,
      lastCycleAt: lastCycleAt && Number.isFinite(lastCycleAt) ? lastCycleAt : null,
      lastCycleStatus: statusVal as 'idle' | 'ok' | 'rate_limited' | 'error',
      lastCycleCheckedTokens: parseNonNeg('last_tracker_cycle_checked'),
      lastCycleTriggeredAlerts: parseNonNeg('last_tracker_cycle_triggered'),
      lastCycleDeliveredPush: parseNonNeg('last_tracker_cycle_delivered'),
      lastCycleFailedPush: parseNonNeg('last_tracker_cycle_failed'),
      lastCycleDurationMs: Number.isFinite(parsedDur) && parsedDur >= 0 ? Math.floor(parsedDur) : null,
    };
  }
}

// ============================================================================
// LOCAL SQLITE STORE (FOR LOCAL AI STUDIO PREVIEW / NODE DEV ONLY)
// ============================================================================
class SqliteStore implements AppStore {
  public readonly mode = 'sqlite' as const;
  private db: any;

  constructor(dbInstance: any) {
    this.db = dbInstance;
  }

  static async openLocal(): Promise<SqliteStore> {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const { DatabaseSync } = await import('node:sqlite');

    let dataDir = path.resolve(process.cwd(), '.data');
    let db: InstanceType<typeof DatabaseSync>;
    try {
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      db = new DatabaseSync(path.join(dataDir, 'dexondemo.db'));
    } catch {
      dataDir = path.join(os.tmpdir(), 'dexondemo-data');
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      db = new DatabaseSync(path.join(dataDir, 'dexondemo.db'));
    }

    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        referral_code TEXT NOT NULL UNIQUE,
        referred_by TEXT,
        created_at INTEGER NOT NULL,
        is_admin INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS wallets (
        user_id TEXT PRIMARY KEY,
        virtual_sol_balance REAL NOT NULL,
        initial_sol_balance REAL NOT NULL DEFAULT 100.0,
        total_deposited_sol REAL NOT NULL DEFAULT 0,
        total_trades_count INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS positions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_address TEXT NOT NULL,
        token_symbol TEXT NOT NULL,
        token_name TEXT NOT NULL,
        token_logo TEXT NOT NULL,
        amount_tokens REAL NOT NULL,
        total_tokens_bought REAL NOT NULL DEFAULT 0,
        entry_price_sol REAL NOT NULL,
        entry_price_usd REAL NOT NULL,
        entry_market_cap_usd REAL NOT NULL DEFAULT 0,
        total_sol_invested REAL NOT NULL,
        entry_timestamp INTEGER NOT NULL,
        last_price_updated_at INTEGER,
        tp_enabled INTEGER NOT NULL DEFAULT 0,
        tp_type TEXT NOT NULL DEFAULT 'percentage',
        tp_value REAL NOT NULL DEFAULT 50,
        tp_trigger_price_sol REAL NOT NULL DEFAULT 0,
        sl_enabled INTEGER NOT NULL DEFAULT 0,
        sl_type TEXT NOT NULL DEFAULT 'percentage',
        sl_value REAL NOT NULL DEFAULT 20,
        sl_trigger_price_sol REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'open',
        close_price_sol REAL,
        close_timestamp INTEGER,
        close_reason TEXT,
        realized_pnl_sol REAL DEFAULT 0,
        realized_pnl_percent REAL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS trades (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        type TEXT NOT NULL,
        token_address TEXT NOT NULL,
        token_symbol TEXT NOT NULL,
        token_name TEXT NOT NULL,
        token_logo TEXT NOT NULL,
        sol_amount REAL NOT NULL,
        token_amount REAL NOT NULL,
        price_sol REAL NOT NULL,
        price_usd REAL NOT NULL,
        slippage_percent REAL NOT NULL,
        fee_sol REAL NOT NULL,
        timestamp INTEGER NOT NULL,
        trigger_reason TEXT,
        pnl_sol REAL,
        pnl_percent REAL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS watchlist (
        user_id TEXT NOT NULL,
        token_address TEXT NOT NULL,
        token_name TEXT NOT NULL,
        token_symbol TEXT NOT NULL,
        token_logo TEXT NOT NULL,
        added_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, token_address),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS announcements (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        title_ha TEXT NOT NULL,
        content TEXT NOT NULL,
        content_ha TEXT NOT NULL,
        date TEXT NOT NULL,
        category TEXT NOT NULL,
        is_pinned INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS token_price_cache (
        token_address TEXT PRIMARY KEY,
        price_sol REAL NOT NULL,
        price_usd REAL NOT NULL,
        market_cap_usd REAL NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_secrets (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tracked_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_address TEXT NOT NULL,
        token_name TEXT NOT NULL,
        token_symbol TEXT NOT NULL,
        token_logo TEXT NOT NULL,
        current_market_cap_usd REAL NOT NULL DEFAULT 0,
        fdv_usd REAL NOT NULL DEFAULT 0,
        market_cap_source TEXT NOT NULL DEFAULT 'unavailable',
        price_usd REAL NOT NULL DEFAULT 0,
        price_sol REAL NOT NULL DEFAULT 0,
        liquidity_usd REAL NOT NULL DEFAULT 0,
        volume_24h_usd REAL NOT NULL DEFAULT 0,
        price_change_24h REAL NOT NULL DEFAULT 0,
        is_paused INTEGER NOT NULL DEFAULT 0,
        data_status TEXT NOT NULL DEFAULT 'live',
        last_market_data_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        UNIQUE(user_id, token_address),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS market_cap_alerts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        tracked_token_id TEXT NOT NULL,
        token_address TEXT NOT NULL,
        token_name TEXT NOT NULL,
        token_symbol TEXT NOT NULL,
        target_market_cap_usd REAL NOT NULL,
        direction TEXT NOT NULL DEFAULT 'rises_to',
        status TEXT NOT NULL DEFAULT 'active',
        already_passed_at_creation INTEGER NOT NULL DEFAULT 0,
        last_observed_market_cap_usd REAL,
        triggered_market_cap_usd REAL,
        triggered_at INTEGER,
        notification_status TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (tracked_token_id) REFERENCES tracked_tokens(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS triggered_alerts (
        id TEXT PRIMARY KEY,
        alert_id TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL,
        tracked_token_id TEXT NOT NULL,
        token_address TEXT NOT NULL,
        token_name TEXT NOT NULL,
        token_symbol TEXT NOT NULL,
        target_market_cap_usd REAL NOT NULL,
        direction TEXT NOT NULL,
        triggered_market_cap_usd REAL NOT NULL,
        triggered_at INTEGER NOT NULL,
        notification_status TEXT NOT NULL DEFAULT 'pending',
        delivery_summary TEXT,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS notification_subscriptions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        endpoint TEXT NOT NULL UNIQUE,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        user_agent TEXT NOT NULL DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        last_success_at INTEGER,
        last_error TEXT,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS notification_delivery_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        alert_id TEXT,
        triggered_alert_id TEXT,
        subscription_id TEXT,
        token_address TEXT NOT NULL,
        token_symbol TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        status TEXT NOT NULL,
        http_status INTEGER,
        error_message TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_trades_user ON trades(user_id, timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_positions_user ON positions(user_id, status);
      CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_tracked_tokens_user ON tracked_tokens(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_alerts_user_status ON market_cap_alerts(user_id, status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_alerts_token_status ON market_cap_alerts(tracked_token_id, status);
      CREATE INDEX IF NOT EXISTS idx_triggered_alerts_user ON triggered_alerts(user_id, triggered_at DESC);
      CREATE INDEX IF NOT EXISTS idx_push_subs_user ON notification_subscriptions(user_id, is_active);
      CREATE INDEX IF NOT EXISTS idx_delivery_logs_user ON notification_delivery_logs(user_id, created_at DESC);
    `);

    const annCount = db.prepare('SELECT COUNT(*) as cnt FROM announcements').get() as { cnt: number };
    if (annCount.cnt === 0) {
      const ins = db.prepare(`
        INSERT OR IGNORE INTO announcements (id, title, title_ha, content, content_ha, date, category, is_pinned)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const a of INITIAL_ANNOUNCEMENTS) {
        ins.run(a.id, a.title, a.titleHa, a.content, a.contentHa, a.date, a.category, a.isPinned ? 1 : 0);
      }
    } else {
      db.prepare(`
        UPDATE announcements
        SET content = REPLACE(content, 'https://t.me/dexondemo', 'https://t.me/dextrading01'),
            content_ha = REPLACE(content_ha, 'https://t.me/dexondemo', 'https://t.me/dextrading01')
        WHERE content LIKE '%https://t.me/dexondemo%' OR content_ha LIKE '%https://t.me/dexondemo%'
      `).run();
    }

    return new SqliteStore(db);
  }

  async checkHealth(): Promise<{ schemaReady: boolean; error?: string }> {
    return { schemaReady: true };
  }

  async getSecret(key: string): Promise<string | null> {
    const row = this.db.prepare('SELECT value FROM app_secrets WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row?.value ? String(row.value) : null;
  }

  async setSecret(key: string, value: string): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO app_secrets (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .run(key, value, Date.now());
  }

  async getAppState(key: string): Promise<string | null> {
    const row = this.db.prepare('SELECT value FROM app_state WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row?.value !== undefined && row?.value !== null ? String(row.value) : null;
  }

  async setAppState(key: string, value: string): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO app_state (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .run(key, value, Date.now());
  }

  async getUserById(id: string): Promise<DbUserRow | null> {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    return (row as DbUserRow | undefined) ?? null;
  }

  async getUserByUsernameOrEmail(identifierLower: string): Promise<DbUserRow | null> {
    const clean = identifierLower.trim().toLowerCase();
    const row = this.db
      .prepare('SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?')
      .get(clean, clean);
    return (row as DbUserRow | undefined) ?? null;
  }

  async getUserByUsername(username: string): Promise<DbUserRow | null> {
    const row = this.db
      .prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)')
      .get(username.trim());
    return (row as DbUserRow | undefined) ?? null;
  }

  async getUserByEmail(emailLower: string): Promise<DbUserRow | null> {
    const row = this.db
      .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
      .get(emailLower.trim().toLowerCase());
    return (row as DbUserRow | undefined) ?? null;
  }

  async updateUserPasswordHash(userId: string, passwordHash: string): Promise<void> {
    this.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, userId);
  }

  async isReferralCodeTaken(code: string): Promise<boolean> {
    return Boolean(this.db.prepare('SELECT 1 FROM users WHERE referral_code = ?').get(code));
  }

  async createUserWithWallet(params: {
    id: string;
    username: string;
    email: string;
    passwordHash: string;
    referralCode: string;
    createdAt: number;
  }): Promise<DbUserRow> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare(
          `INSERT INTO users (id, username, email, password_hash, referral_code, created_at, is_admin)
           VALUES (?, ?, ?, ?, ?, ?, 0)`
        )
        .run(
          params.id,
          params.username,
          params.email,
          params.passwordHash,
          params.referralCode,
          params.createdAt
        );
      this.db
        .prepare(
          `INSERT INTO wallets (user_id, virtual_sol_balance, initial_sol_balance, total_deposited_sol, total_trades_count)
           VALUES (?, 100.0, 100.0, 0, 0)`
        )
        .run(params.id);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return this.db.prepare('SELECT * FROM users WHERE id = ?').get(params.id) as DbUserRow;
  }

  async createSession(userId: string): Promise<string> {
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const expiresAt = now + 1000 * 60 * 60 * 24 * 30;
    this.db
      .prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .run(token, userId, now, expiresAt);
    return token;
  }

  async getUserBySessionToken(token: string): Promise<DbUserRow | null> {
    const row = this.db
      .prepare(
        `SELECT u.* FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token = ? AND s.expires_at > ?`
      )
      .get(token, Date.now());
    return (row as DbUserRow | undefined) ?? null;
  }

  async deleteSession(token: string): Promise<void> {
    this.db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }

  async getUserPayload(userRow: DbUserRow): Promise<UserPayload> {
    let wallet = this.db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userRow.id);
    if (!wallet) {
      this.db
        .prepare(
          `INSERT INTO wallets (user_id, virtual_sol_balance, initial_sol_balance, total_deposited_sol, total_trades_count)
           VALUES (?, 100.0, 100.0, 0, 0)`
        )
        .run(userRow.id);
      wallet = this.db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userRow.id);
    }
    const positions = this.db
      .prepare('SELECT * FROM positions WHERE user_id = ? ORDER BY entry_timestamp DESC')
      .all(userRow.id);
    const trades = this.db
      .prepare('SELECT * FROM trades WHERE user_id = ? ORDER BY timestamp DESC LIMIT 1000')
      .all(userRow.id);
    const watchlist = this.db
      .prepare('SELECT * FROM watchlist WHERE user_id = ? ORDER BY added_at DESC')
      .all(userRow.id);

    return {
      user: serializeUser(userRow),
      wallet: serializeWallet(wallet),
      positions: positions.map(serializePosition),
      trades: trades.map(serializeTrade),
      watchlist: watchlist.map(serializeWatchlist),
    };
  }

  async migrateLocalAccounts(input: {
    users: any[];
    wallets: Record<string, any>;
    positions: any[];
    trades: any[];
    watchlists: Record<string, any[]>;
    currentUserId: string;
  }): Promise<{ activeUser: DbUserRow | null }> {
    let activeUser: DbUserRow | null = null;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const u of input.users) {
        if (!u || !u.id || u.id === 'user_demo_guest' || !u.username || !u.email) continue;

        const existing = this.db
          .prepare('SELECT * FROM users WHERE id = ? OR LOWER(username) = ? OR LOWER(email) = ?')
          .get(u.id, String(u.username).toLowerCase(), String(u.email).toLowerCase()) as
          | DbUserRow
          | undefined;

        if (existing) {
          if (
            input.currentUserId &&
            (existing.id === input.currentUserId || u.id === input.currentUserId) &&
            typeof u.passwordHash === 'string' &&
            u.passwordHash.length > 0 &&
            u.passwordHash === existing.password_hash
          ) {
            activeUser = existing;
          }
          continue;
        }

        let refCode = String(u.referralCode || generateReferralCode(u.username));
        while (this.db.prepare('SELECT 1 FROM users WHERE referral_code = ?').get(refCode)) {
          refCode = generateReferralCode(u.username);
        }

        this.db
          .prepare(
            `INSERT INTO users (id, username, email, password_hash, referral_code, referred_by, created_at, is_admin)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            String(u.id),
            String(u.username).trim(),
            String(u.email).trim().toLowerCase(),
            String(u.passwordHash || hashPasswordSecure(crypto.randomBytes(16).toString('hex'))),
            refCode,
            u.referredBy ? String(u.referredBy) : null,
            Number(u.createdAt || Date.now()),
            u.isAdmin ? 1 : 0
          );

        const w = input.wallets[u.id];
        this.db
          .prepare(
            `INSERT OR IGNORE INTO wallets (user_id, virtual_sol_balance, initial_sol_balance, total_deposited_sol, total_trades_count)
             VALUES (?, ?, ?, ?, ?)`
          )
          .run(
            String(u.id),
            Number(w?.virtualSolBalance ?? 100.0),
            Number(w?.initialSolBalance ?? 100.0),
            Number(w?.totalDepositedSol ?? 0),
            Number(w?.totalTradesCount ?? 0)
          );

        const userPos = input.positions.filter((p) => p && p.userId === u.id && p.id && p.tokenAddress);
        const insPos = this.db.prepare(`
          INSERT OR IGNORE INTO positions (
            id, user_id, token_address, token_symbol, token_name, token_logo,
            amount_tokens, total_tokens_bought, entry_price_sol, entry_price_usd, entry_market_cap_usd,
            total_sol_invested, entry_timestamp, last_price_updated_at,
            tp_enabled, tp_type, tp_value, tp_trigger_price_sol,
            sl_enabled, sl_type, sl_value, sl_trigger_price_sol,
            status, close_price_sol, close_timestamp, close_reason, realized_pnl_sol, realized_pnl_percent
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const p of userPos) {
          insPos.run(
            String(p.id),
            String(u.id),
            String(p.tokenAddress),
            String(p.tokenSymbol || 'TOKEN'),
            String(p.tokenName || 'Solana Token'),
            String(p.tokenLogo || ''),
            Number(p.amountTokens || 0),
            Number(p.totalTokensBought ?? p.amountTokens ?? 0),
            Number(p.entryPriceSol || 0),
            Number(p.entryPriceUsd || 0),
            Number(p.entryMarketCapUsd || 0),
            Number(p.totalSolInvested || 0),
            Number(p.entryTimestamp || Date.now()),
            p.lastPriceUpdatedAt ? Number(p.lastPriceUpdatedAt) : null,
            p.tpEnabled ? 1 : 0,
            String(p.tpType || 'percentage'),
            Number(p.tpValue || 50),
            Number(p.tpTriggerPriceSol || 0),
            p.slEnabled ? 1 : 0,
            String(p.slType || 'percentage'),
            Number(p.slValue || 20),
            Number(p.slTriggerPriceSol || 0),
            p.status === 'closed' ? 'closed' : 'open',
            p.closePriceSol !== undefined ? Number(p.closePriceSol) : null,
            p.closeTimestamp !== undefined ? Number(p.closeTimestamp) : null,
            p.closeReason ? String(p.closeReason) : null,
            Number(p.realizedPnlSol || 0),
            p.realizedPnlPercent !== undefined ? Number(p.realizedPnlPercent) : null
          );
        }

        const userTrades = input.trades.filter((t) => t && t.userId === u.id && t.id && t.tokenAddress);
        const insTrade = this.db.prepare(`
          INSERT OR IGNORE INTO trades (
            id, user_id, type, token_address, token_symbol, token_name, token_logo,
            sol_amount, token_amount, price_sol, price_usd, slippage_percent, fee_sol,
            timestamp, trigger_reason, pnl_sol, pnl_percent
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const tr of userTrades) {
          insTrade.run(
            String(tr.id),
            String(u.id),
            tr.type === 'sell' ? 'sell' : 'buy',
            String(tr.tokenAddress),
            String(tr.tokenSymbol || 'TOKEN'),
            String(tr.tokenName || 'Solana Token'),
            String(tr.tokenLogo || ''),
            Number(tr.solAmount || 0),
            Number(tr.tokenAmount || 0),
            Number(tr.priceSol || 0),
            Number(tr.priceUsd || 0),
            Number(tr.slippagePercent || 1),
            Number(tr.feeSol || 0.0005),
            Number(tr.timestamp || Date.now()),
            tr.triggerReason ? String(tr.triggerReason) : null,
            tr.pnlSol !== undefined ? Number(tr.pnlSol) : null,
            tr.pnlPercent !== undefined ? Number(tr.pnlPercent) : null
          );
        }

        const userWl = Array.isArray(input.watchlists[u.id]) ? input.watchlists[u.id] : [];
        const insWl = this.db.prepare(`
          INSERT OR IGNORE INTO watchlist (user_id, token_address, token_name, token_symbol, token_logo, added_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `);
        for (const wItem of userWl) {
          if (typeof wItem === 'string' && wItem.trim()) {
            insWl.run(
              String(u.id),
              wItem.trim(),
              'Solana Token',
              wItem.trim().slice(0, 4).toUpperCase(),
              '',
              Date.now()
            );
          } else if (wItem && typeof wItem === 'object' && wItem.tokenAddress) {
            insWl.run(
              String(u.id),
              String(wItem.tokenAddress).trim(),
              String(wItem.tokenName || 'Solana Token'),
              String(wItem.tokenSymbol || 'TOKEN'),
              String(wItem.tokenLogo || ''),
              Number(wItem.addedAt || Date.now())
            );
          }
        }

        if (input.currentUserId && u.id === input.currentUserId) {
          activeUser = this.db.prepare('SELECT * FROM users WHERE id = ?').get(String(u.id)) as DbUserRow;
        }
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return { activeUser };
  }

  async getCachedPrice(tokenAddress: string): Promise<DbTokenPriceCacheRow | null> {
    const row = this.db
      .prepare('SELECT * FROM token_price_cache WHERE LOWER(token_address) = LOWER(?) LIMIT 1')
      .get(tokenAddress);
    return (row as DbTokenPriceCacheRow | undefined) ?? null;
  }

  async saveCachedPrice(
    tokenAddress: string,
    priceSol: number,
    priceUsd: number,
    marketCapUsd = 0
  ): Promise<void> {
    if (
      !tokenAddress ||
      !Number.isFinite(priceSol) ||
      priceSol <= 0 ||
      !Number.isFinite(priceUsd) ||
      priceUsd <= 0
    ) {
      return;
    }
    this.db
      .prepare(
        `INSERT INTO token_price_cache (token_address, price_sol, price_usd, market_cap_usd, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(token_address) DO UPDATE SET
           price_sol = excluded.price_sol,
           price_usd = excluded.price_usd,
           market_cap_usd = CASE WHEN excluded.market_cap_usd > 0 THEN excluded.market_cap_usd ELSE token_price_cache.market_cap_usd END,
           updated_at = excluded.updated_at`
      )
      .run(tokenAddress, priceSol, priceUsd, marketCapUsd, Date.now());
  }

  async executeBuy(params: {
    userId: string;
    tokenAddress: string;
    tokenSymbol: string;
    tokenName: string;
    tokenLogo: string;
    tokenMarketCapUsd: number;
    solAmount: number;
    slippagePercent: number;
    effectivePriceSol: number;
    tokensReceived: number;
    solUsdPrice: number;
    priorityFee: number;
    tpConfig: TpSlInput;
    slConfig: TpSlInput;
  }): Promise<{ error?: string; status?: number; orderId?: string }> {
    const totalDeduction = params.solAmount + params.priorityFee;
    const now = Date.now();
    const orderId = 'trade_' + now + '_' + crypto.randomBytes(3).toString('hex');

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const walletRow = this.db
        .prepare('SELECT * FROM wallets WHERE user_id = ?')
        .get(params.userId) as any;
      if (!walletRow || Number(walletRow.virtual_sol_balance) < totalDeduction) {
        this.db.exec('ROLLBACK');
        return { error: 'Insufficient virtual SOL balance', status: 400 };
      }

      const nextBalance = Number((Number(walletRow.virtual_sol_balance) - totalDeduction).toFixed(5));
      this.db
        .prepare(
          `UPDATE wallets SET virtual_sol_balance = ?, total_trades_count = total_trades_count + 1 WHERE user_id = ?`
        )
        .run(nextBalance, params.userId);

      const existingOpen = this.db
        .prepare(
          "SELECT * FROM positions WHERE user_id = ? AND LOWER(token_address) = LOWER(?) AND status = 'open' LIMIT 1"
        )
        .get(params.userId, params.tokenAddress) as any;

      if (existingOpen) {
        const newTotalTokens = Number(existingOpen.amount_tokens) + params.tokensReceived;
        const newTotalInvested = Number(existingOpen.total_sol_invested) + params.solAmount;
        const weightedAvgEntrySol = newTotalInvested / newTotalTokens;
        const weightedAvgEntryUsd = weightedAvgEntrySol * params.solUsdPrice;

        this.db
          .prepare(
            `UPDATE positions SET
              amount_tokens = ?, total_tokens_bought = ?, total_sol_invested = ?,
              entry_price_sol = ?, entry_price_usd = ?, last_price_updated_at = ?,
              tp_enabled = ?, tp_type = ?, tp_value = ?, tp_trigger_price_sol = ?,
              sl_enabled = ?, sl_type = ?, sl_value = ?, sl_trigger_price_sol = ?
            WHERE id = ? AND user_id = ?`
          )
          .run(
            newTotalTokens,
            Number(existingOpen.total_tokens_bought || existingOpen.amount_tokens) +
              params.tokensReceived,
            newTotalInvested,
            weightedAvgEntrySol,
            weightedAvgEntryUsd,
            now,
            params.tpConfig.enabled ? 1 : existingOpen.tp_enabled,
            params.tpConfig.enabled
              ? String(params.tpConfig.type || 'percentage')
              : existingOpen.tp_type,
            params.tpConfig.enabled ? Number(params.tpConfig.value || 50) : existingOpen.tp_value,
            params.tpConfig.enabled
              ? Number(params.tpConfig.triggerPriceSol || 0)
              : existingOpen.tp_trigger_price_sol,
            params.slConfig.enabled ? 1 : existingOpen.sl_enabled,
            params.slConfig.enabled
              ? String(params.slConfig.type || 'percentage')
              : existingOpen.sl_type,
            params.slConfig.enabled ? Number(params.slConfig.value || 20) : existingOpen.sl_value,
            params.slConfig.enabled
              ? Number(params.slConfig.triggerPriceSol || 0)
              : existingOpen.sl_trigger_price_sol,
            existingOpen.id,
            params.userId
          );
      } else {
        const posId = 'pos_' + now + '_' + crypto.randomBytes(3).toString('hex');
        this.db
          .prepare(
            `INSERT INTO positions (
              id, user_id, token_address, token_symbol, token_name, token_logo,
              amount_tokens, total_tokens_bought, entry_price_sol, entry_price_usd, entry_market_cap_usd,
              total_sol_invested, entry_timestamp, last_price_updated_at,
              tp_enabled, tp_type, tp_value, tp_trigger_price_sol,
              sl_enabled, sl_type, sl_value, sl_trigger_price_sol,
              status, realized_pnl_sol
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 0)`
          )
          .run(
            posId,
            params.userId,
            params.tokenAddress,
            params.tokenSymbol,
            params.tokenName,
            params.tokenLogo,
            params.tokensReceived,
            params.tokensReceived,
            params.effectivePriceSol,
            params.effectivePriceSol * params.solUsdPrice,
            params.tokenMarketCapUsd,
            params.solAmount,
            now,
            now,
            params.tpConfig.enabled ? 1 : 0,
            String(params.tpConfig.type || 'percentage'),
            Number(params.tpConfig.value || 50),
            Number(params.tpConfig.triggerPriceSol || 0),
            params.slConfig.enabled ? 1 : 0,
            String(params.slConfig.type || 'percentage'),
            Number(params.slConfig.value || 20),
            Number(params.slConfig.triggerPriceSol || 0)
          );
      }

      this.db
        .prepare(
          `INSERT INTO trades (
            id, user_id, type, token_address, token_symbol, token_name, token_logo,
            sol_amount, token_amount, price_sol, price_usd, slippage_percent, fee_sol,
            timestamp, trigger_reason
          ) VALUES (?, ?, 'buy', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual')`
        )
        .run(
          orderId,
          params.userId,
          params.tokenAddress,
          params.tokenSymbol,
          params.tokenName,
          params.tokenLogo,
          params.solAmount,
          params.tokensReceived,
          params.effectivePriceSol,
          params.effectivePriceSol * params.solUsdPrice,
          params.slippagePercent,
          params.priorityFee,
          now
        );

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return { orderId };
  }

  async executeSell(params: {
    userId: string;
    positionId: string;
    sellPercent: number;
    slippagePercent: number;
    reason: 'manual' | 'take_profit' | 'stop_loss';
    currentPriceSol: number;
    solUsdPrice: number;
  }): Promise<{
    error?: string;
    status?: number;
    orderId?: string;
    tokensToSell?: number;
    netSol?: number;
    pnlSol?: number;
    pnlPercent?: number;
  }> {
    const now = Date.now();
    const orderId = 'trade_' + now + '_' + crypto.randomBytes(3).toString('hex');

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const freshPos = this.db
        .prepare("SELECT * FROM positions WHERE id = ? AND user_id = ? AND status = 'open'")
        .get(params.positionId, params.userId) as any;
      if (!freshPos) {
        this.db.exec('ROLLBACK');
        return { error: 'Active position not found', status: 404 };
      }

      const fraction = params.sellPercent / 100;
      const tokensToSell = Number(freshPos.amount_tokens) * fraction;
      const effectiveSellPriceSol =
        params.currentPriceSol * (1 - (params.slippagePercent / 100) * 0.5);
      const solReturned = tokensToSell * effectiveSellPriceSol;
      const priorityFee = 0.0005;
      const netSol = Math.max(0, solReturned - priorityFee);
      const costBasisSol = Number(freshPos.total_sol_invested) * fraction;
      const pnlSol = netSol - costBasisSol;
      const pnlPercent = costBasisSol > 0 ? (pnlSol / costBasisSol) * 100 : 0;

      const walletRow = this.db
        .prepare('SELECT * FROM wallets WHERE user_id = ?')
        .get(params.userId) as any;
      const nextBalance = Number((Number(walletRow.virtual_sol_balance) + netSol).toFixed(5));
      this.db
        .prepare(
          `UPDATE wallets SET virtual_sol_balance = ?, total_trades_count = total_trades_count + 1 WHERE user_id = ?`
        )
        .run(nextBalance, params.userId);

      if (fraction >= 0.99) {
        const cumulativeRealized = Number(freshPos.realized_pnl_sol || 0) + pnlSol;
        this.db
          .prepare(
            `UPDATE positions SET
              status = 'closed', amount_tokens = 0, total_sol_invested = 0,
              close_price_sol = ?, close_timestamp = ?, close_reason = ?,
              realized_pnl_sol = ?, realized_pnl_percent = ?
            WHERE id = ? AND user_id = ?`
          )
          .run(
            effectiveSellPriceSol,
            now,
            params.reason,
            cumulativeRealized,
            pnlPercent,
            params.positionId,
            params.userId
          );
      } else {
        this.db
          .prepare(
            `UPDATE positions SET amount_tokens = ?, total_sol_invested = ?, realized_pnl_sol = ?
             WHERE id = ? AND user_id = ?`
          )
          .run(
            Number(freshPos.amount_tokens) - tokensToSell,
            Number(freshPos.total_sol_invested) - costBasisSol,
            Number(freshPos.realized_pnl_sol || 0) + pnlSol,
            params.positionId,
            params.userId
          );
      }

      this.db
        .prepare(
          `INSERT INTO trades (
            id, user_id, type, token_address, token_symbol, token_name, token_logo,
            sol_amount, token_amount, price_sol, price_usd, slippage_percent, fee_sol,
            timestamp, trigger_reason, pnl_sol, pnl_percent
          ) VALUES (?, ?, 'sell', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          orderId,
          params.userId,
          freshPos.token_address,
          freshPos.token_symbol,
          freshPos.token_name,
          freshPos.token_logo,
          netSol,
          tokensToSell,
          effectiveSellPriceSol,
          effectiveSellPriceSol * params.solUsdPrice,
          params.slippagePercent,
          priorityFee,
          now,
          params.reason,
          pnlSol,
          pnlPercent
        );

      this.db.exec('COMMIT');
      return { orderId, tokensToSell, netSol, pnlSol, pnlPercent };
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  async updatePositionTpSl(params: {
    userId: string;
    positionId: string;
    tpConfig: TpSlInput;
    slConfig: TpSlInput;
  }): Promise<boolean> {
    const res = this.db
      .prepare(
        `UPDATE positions SET
          tp_enabled = ?, tp_type = ?, tp_value = ?, tp_trigger_price_sol = ?,
          sl_enabled = ?, sl_type = ?, sl_value = ?, sl_trigger_price_sol = ?
        WHERE id = ? AND user_id = ?`
      )
      .run(
        params.tpConfig.enabled ? 1 : 0,
        String(params.tpConfig.type || 'percentage'),
        Number(params.tpConfig.value || 50),
        Number(params.tpConfig.triggerPriceSol || 0),
        params.slConfig.enabled ? 1 : 0,
        String(params.slConfig.type || 'percentage'),
        Number(params.slConfig.value || 20),
        Number(params.slConfig.triggerPriceSol || 0),
        params.positionId,
        params.userId
      );
    return Number(res.changes || 0) > 0;
  }

  async claimFaucet(userId: string): Promise<void> {
    this.db
      .prepare(
        `UPDATE wallets SET
          virtual_sol_balance = ROUND(virtual_sol_balance + 20.0, 4),
          total_deposited_sol = total_deposited_sol + 20.0
        WHERE user_id = ?`
      )
      .run(userId);
  }

  async resetWallet(userId: string): Promise<void> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('DELETE FROM positions WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM trades WHERE user_id = ?').run(userId);
      this.db.prepare('DELETE FROM watchlist WHERE user_id = ?').run(userId);
      this.db
        .prepare(
          `UPDATE wallets SET
            virtual_sol_balance = 100.0, initial_sol_balance = 100.0,
            total_deposited_sol = 0, total_trades_count = 0
          WHERE user_id = ?`
        )
        .run(userId);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  async toggleWatchlist(params: {
    userId: string;
    address: string;
    name: string;
    symbol: string;
    logoUrl: string;
  }): Promise<{ action: 'added' | 'removed'; items: ReturnType<typeof serializeWatchlist>[] }> {
    const existing = this.db
      .prepare('SELECT * FROM watchlist WHERE user_id = ? AND LOWER(token_address) = LOWER(?)')
      .get(params.userId, params.address) as any;
    let action: 'added' | 'removed';
    if (existing) {
      this.db
        .prepare('DELETE FROM watchlist WHERE user_id = ? AND token_address = ?')
        .run(params.userId, existing.token_address);
      action = 'removed';
    } else {
      this.db
        .prepare(
          `INSERT INTO watchlist (user_id, token_address, token_name, token_symbol, token_logo, added_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(params.userId, params.address, params.name, params.symbol, params.logoUrl, Date.now());
      action = 'added';
    }
    const items = this.db
      .prepare('SELECT * FROM watchlist WHERE user_id = ? ORDER BY added_at DESC')
      .all(params.userId)
      .map(serializeWatchlist);
    return { action, items };
  }

  async getAnnouncements(): Promise<ReturnType<typeof serializeAnnouncement>[]> {
    const rows = this.db
      .prepare('SELECT * FROM announcements ORDER BY is_pinned DESC, date DESC')
      .all();
    return rows.map(serializeAnnouncement);
  }

  async addAnnouncement(params: {
    id: string;
    title: string;
    titleHa: string;
    content: string;
    contentHa: string;
    date: string;
  }): Promise<ReturnType<typeof serializeAnnouncement>> {
    this.db
      .prepare(
        `INSERT INTO announcements (id, title, title_ha, content, content_ha, date, category, is_pinned)
         VALUES (?, ?, ?, ?, ?, ?, 'announcement', 0)`
      )
      .run(params.id, params.title, params.titleHa, params.content, params.contentHa, params.date);
    return {
      id: params.id,
      title: params.title,
      titleHa: params.titleHa,
      content: params.content,
      contentHa: params.contentHa,
      date: params.date,
      category: 'announcement',
      isPinned: false,
    };
  }

  async getGlobalLeaderboard(currentUserId: string, limit = 20): Promise<GlobalLeaderboardResult> {
    const users = this.db
      .prepare("SELECT id, username FROM users WHERE id != 'user_demo_guest'")
      .all() as Array<{ id: string; username: string }>;
    const sellTrades = this.db
      .prepare("SELECT user_id, sol_amount, pnl_sol, pnl_percent FROM trades WHERE type = 'sell'")
      .all() as Array<{
      user_id: string;
      sol_amount: number | null;
      pnl_sol: number | null;
      pnl_percent: number | null;
    }>;

    return buildGlobalLeaderboardResult(users, sellTrades, currentUserId, limit);
  }

  async listActiveTrackedTokens(filterUserId?: string): Promise<DbTrackedTokenRow[]> {
    const rows = filterUserId
      ? this.db
          .prepare('SELECT * FROM tracked_tokens WHERE user_id = ? AND is_paused = 0')
          .all(filterUserId)
      : this.db.prepare('SELECT * FROM tracked_tokens WHERE is_paused = 0').all();
    return rows as DbTrackedTokenRow[];
  }

  async getTrackedTokenById(id: string, userId: string): Promise<DbTrackedTokenRow | null> {
    const row = this.db
      .prepare('SELECT * FROM tracked_tokens WHERE id = ? AND user_id = ?')
      .get(id, userId);
    return (row as DbTrackedTokenRow | undefined) ?? null;
  }

  async getTrackedTokenByAddress(
    userId: string,
    tokenAddress: string
  ): Promise<DbTrackedTokenRow | null> {
    const row = this.db
      .prepare('SELECT * FROM tracked_tokens WHERE user_id = ? AND LOWER(token_address) = LOWER(?)')
      .get(userId, tokenAddress);
    return (row as DbTrackedTokenRow | undefined) ?? null;
  }

  async addTrackedToken(params: {
    id: string;
    userId: string;
    tokenAddress: string;
    tokenName: string;
    tokenSymbol: string;
    tokenLogo: string;
    currentMarketCapUsd: number;
    fdvUsd: number;
    marketCapSource: MarketCapSource;
    priceUsd: number;
    priceSol: number;
    liquidityUsd: number;
    volume24hUsd: number;
    priceChange24h: number;
    dataStatus: 'live' | 'delayed' | 'unavailable';
    lastMarketDataAt: number;
    now: number;
  }): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO tracked_tokens (
          id, user_id, token_address, token_name, token_symbol, token_logo,
          current_market_cap_usd, fdv_usd, market_cap_source,
          price_usd, price_sol, liquidity_usd, volume_24h_usd, price_change_24h,
          is_paused, data_status, last_market_data_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`
      )
      .run(
        params.id,
        params.userId,
        params.tokenAddress,
        params.tokenName,
        params.tokenSymbol,
        params.tokenLogo,
        params.currentMarketCapUsd,
        params.fdvUsd,
        params.marketCapSource,
        params.priceUsd,
        params.priceSol,
        params.liquidityUsd,
        params.volume24hUsd,
        params.priceChange24h,
        params.dataStatus,
        params.lastMarketDataAt,
        params.now,
        params.now
      );
  }

  async updateTrackedTokenMarket(
    id: string,
    data: TrackerMarketUpdateInput,
    now: number
  ): Promise<void> {
    this.db
      .prepare(
        `UPDATE tracked_tokens SET
          token_name = ?, token_symbol = ?, token_logo = ?,
          current_market_cap_usd = ?, fdv_usd = ?, market_cap_source = ?,
          price_usd = ?, price_sol = ?, liquidity_usd = ?, volume_24h_usd = ?, price_change_24h = ?,
          data_status = ?, last_market_data_at = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(
        data.tokenName,
        data.tokenSymbol,
        data.tokenLogo,
        data.currentMarketCapUsd,
        data.fdvUsd,
        data.marketCapSource,
        data.priceUsd,
        data.priceSol,
        data.liquidityUsd,
        data.volume24hUsd,
        data.priceChange24h,
        data.dataStatus,
        data.lastMarketDataAt,
        now,
        id
      );
  }

  async setTrackedTokenDataStatus(
    id: string,
    dataStatus: 'live' | 'delayed' | 'unavailable',
    now: number
  ): Promise<void> {
    this.db
      .prepare('UPDATE tracked_tokens SET data_status = ?, updated_at = ? WHERE id = ?')
      .run(dataStatus, now, id);
  }

  async setTrackedTokenPaused(
    id: string,
    userId: string,
    isPaused: boolean,
    now: number
  ): Promise<boolean> {
    const res = this.db
      .prepare('UPDATE tracked_tokens SET is_paused = ?, updated_at = ? WHERE id = ? AND user_id = ?')
      .run(isPaused ? 1 : 0, now, id, userId);
    return Number(res.changes || 0) > 0;
  }

  async removeTrackedToken(id: string, userId: string): Promise<boolean> {
    const res = this.db
      .prepare('DELETE FROM tracked_tokens WHERE id = ? AND user_id = ?')
      .run(id, userId);
    return Number(res.changes || 0) > 0;
  }

  async listActiveAlertsForToken(trackedTokenId: string): Promise<DbMarketCapAlertRow[]> {
    const rows = this.db
      .prepare("SELECT * FROM market_cap_alerts WHERE tracked_token_id = ? AND status = 'active'")
      .all(trackedTokenId);
    return rows as DbMarketCapAlertRow[];
  }

  async getAlertById(id: string, userId: string): Promise<DbMarketCapAlertRow | null> {
    const row = this.db
      .prepare('SELECT * FROM market_cap_alerts WHERE id = ? AND user_id = ?')
      .get(id, userId);
    return (row as DbMarketCapAlertRow | undefined) ?? null;
  }

  async createMarketCapAlert(params: {
    id: string;
    userId: string;
    trackedTokenId: string;
    tokenAddress: string;
    tokenName: string;
    tokenSymbol: string;
    targetMarketCapUsd: number;
    direction: AlertDirection;
    alreadyPassedAtCreation: boolean;
    lastObservedMarketCapUsd: number | null;
    now: number;
  }): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO market_cap_alerts (
          id, user_id, tracked_token_id, token_address, token_name, token_symbol,
          target_market_cap_usd, direction, status, already_passed_at_creation,
          last_observed_market_cap_usd, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`
      )
      .run(
        params.id,
        params.userId,
        params.trackedTokenId,
        params.tokenAddress,
        params.tokenName,
        params.tokenSymbol,
        params.targetMarketCapUsd,
        params.direction,
        params.alreadyPassedAtCreation ? 1 : 0,
        params.lastObservedMarketCapUsd,
        params.now,
        params.now
      );
  }

  async updateMarketCapAlertFields(
    id: string,
    userId: string,
    fields: {
      targetMarketCapUsd?: number;
      direction?: AlertDirection;
      status?: 'active' | 'triggered' | 'paused';
      alreadyPassedAtCreation?: boolean;
      lastObservedMarketCapUsd?: number | null;
      updatedAt: number;
    }
  ): Promise<boolean> {
    const existing = await this.getAlertById(id, userId);
    if (!existing) return false;
    const res = this.db
      .prepare(
        `UPDATE market_cap_alerts SET
          target_market_cap_usd = ?, direction = ?, status = ?,
          already_passed_at_creation = ?, last_observed_market_cap_usd = ?, updated_at = ?
        WHERE id = ? AND user_id = ?`
      )
      .run(
        fields.targetMarketCapUsd ?? Number(existing.target_market_cap_usd),
        fields.direction ?? existing.direction,
        fields.status ?? existing.status,
        fields.alreadyPassedAtCreation !== undefined
          ? fields.alreadyPassedAtCreation
            ? 1
            : 0
          : existing.already_passed_at_creation
          ? 1
          : 0,
        fields.lastObservedMarketCapUsd !== undefined
          ? fields.lastObservedMarketCapUsd
          : existing.last_observed_market_cap_usd,
        fields.updatedAt,
        id,
        userId
      );
    return Number(res.changes || 0) > 0;
  }

  async updateAlertObservation(
    alertId: string,
    fields: {
      lastObservedMarketCapUsd: number;
      alreadyPassedAtCreation?: boolean;
      updatedAt: number;
    }
  ): Promise<void> {
    if (fields.alreadyPassedAtCreation !== undefined) {
      this.db
        .prepare(
          `UPDATE market_cap_alerts
           SET last_observed_market_cap_usd = ?, already_passed_at_creation = ?, updated_at = ?
           WHERE id = ? AND status = 'active'`
        )
        .run(
          fields.lastObservedMarketCapUsd,
          fields.alreadyPassedAtCreation ? 1 : 0,
          fields.updatedAt,
          alertId
        );
    } else {
      this.db
        .prepare(
          `UPDATE market_cap_alerts
           SET last_observed_market_cap_usd = ?, updated_at = ?
           WHERE id = ? AND status = 'active'`
        )
        .run(fields.lastObservedMarketCapUsd, fields.updatedAt, alertId);
    }
  }

  async tryTriggerAlert(
    alertId: string,
    currMc: number,
    now: number,
    trig: CreateTriggeredAlertInput
  ): Promise<boolean> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const updateRes = this.db
        .prepare(
          `UPDATE market_cap_alerts
           SET status = 'triggered',
               last_observed_market_cap_usd = ?,
               triggered_market_cap_usd = ?,
               triggered_at = ?,
               notification_status = 'pending',
               updated_at = ?
           WHERE id = ? AND status = 'active'`
        )
        .run(currMc, currMc, now, now, alertId);
      if (Number(updateRes.changes || 0) === 0) {
        this.db.exec('COMMIT');
        return false;
      }

      this.db
        .prepare(
          `INSERT INTO triggered_alerts (
            id, alert_id, user_id, tracked_token_id, token_address, token_name, token_symbol,
            target_market_cap_usd, direction, triggered_market_cap_usd, triggered_at, notification_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
        )
        .run(
          trig.id,
          trig.alertId,
          trig.userId,
          trig.trackedTokenId,
          trig.tokenAddress,
          trig.tokenName,
          trig.tokenSymbol,
          trig.targetMarketCapUsd,
          trig.direction,
          trig.triggeredMarketCapUsd,
          trig.triggeredAt
        );
      this.db.exec('COMMIT');
      return true;
    } catch (err) {
      this.db.exec('ROLLBACK');
      if (String((err as any)?.message || '').includes('UNIQUE')) {
        return false;
      }
      throw err;
    }
  }

  async updateAlertNotificationStatus(
    alertId: string,
    triggeredAlertId: string,
    status: string,
    deliverySummary: string
  ): Promise<void> {
    this.db
      .prepare('UPDATE market_cap_alerts SET notification_status = ? WHERE id = ?')
      .run(status, alertId);
    this.db
      .prepare('UPDATE triggered_alerts SET notification_status = ?, delivery_summary = ? WHERE id = ?')
      .run(status, deliverySummary, triggeredAlertId);
  }

  async deleteMarketCapAlert(id: string, userId: string): Promise<boolean> {
    const res = this.db
      .prepare('DELETE FROM market_cap_alerts WHERE id = ? AND user_id = ?')
      .run(id, userId);
    return Number(res.changes || 0) > 0;
  }

  async upsertPushSubscription(params: {
    id: string;
    userId: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    userAgent: string;
    now: number;
  }): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO notification_subscriptions (
          id, user_id, endpoint, p256dh, auth, user_agent, is_active, created_at, updated_at, last_error
        ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, NULL)
        ON CONFLICT(endpoint) DO UPDATE SET
          user_id = excluded.user_id,
          p256dh = excluded.p256dh,
          auth = excluded.auth,
          user_agent = excluded.user_agent,
          is_active = 1,
          updated_at = excluded.updated_at,
          last_error = NULL`
      )
      .run(params.id, params.userId, params.endpoint, params.p256dh, params.auth, params.userAgent, params.now, params.now);
  }

  async deletePushSubscriptions(userId: string, endpoint?: string): Promise<void> {
    if (endpoint) {
      this.db
        .prepare('DELETE FROM notification_subscriptions WHERE user_id = ? AND endpoint = ?')
        .run(userId, endpoint);
    } else {
      this.db.prepare('DELETE FROM notification_subscriptions WHERE user_id = ?').run(userId);
    }
  }

  async listActivePushSubscriptions(userId: string): Promise<DbNotificationSubscriptionRow[]> {
    return this.db
      .prepare(
        'SELECT * FROM notification_subscriptions WHERE user_id = ? AND is_active = 1 ORDER BY updated_at DESC'
      )
      .all(userId) as DbNotificationSubscriptionRow[];
  }

  async markSubscriptionSuccess(subId: string, now: number): Promise<void> {
    this.db
      .prepare('UPDATE notification_subscriptions SET last_success_at = ?, last_error = NULL WHERE id = ?')
      .run(now, subId);
  }

  async deactivateExpiredSubscription(subId: string, errorMsg: string): Promise<void> {
    this.db
      .prepare('UPDATE notification_subscriptions SET is_active = 0, last_error = ? WHERE id = ?')
      .run(errorMsg, subId);
  }

  async markSubscriptionError(subId: string, errorMsg: string): Promise<void> {
    this.db
      .prepare('UPDATE notification_subscriptions SET last_error = ? WHERE id = ?')
      .run(errorMsg, subId);
  }

  async insertDeliveryLog(entry: InsertDeliveryLogInput): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO notification_delivery_logs (
          id, user_id, alert_id, triggered_alert_id, subscription_id,
          token_address, token_symbol, title, body, status, http_status, error_message, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.id,
        entry.userId,
        entry.alertId ?? null,
        entry.triggeredAlertId ?? null,
        entry.subscriptionId ?? null,
        entry.tokenAddress,
        entry.tokenSymbol,
        entry.title,
        entry.body,
        entry.status,
        entry.httpStatus ?? null,
        entry.errorMessage ?? null,
        entry.createdAt
      );
  }

  async getTrackerStateData(userId: string) {
    const trackedTokens = this.db
      .prepare('SELECT * FROM tracked_tokens WHERE user_id = ? ORDER BY created_at DESC')
      .all(userId)
      .map(serializeTrackedToken);
    const alerts = this.db
      .prepare('SELECT * FROM market_cap_alerts WHERE user_id = ? ORDER BY created_at DESC')
      .all(userId)
      .map(serializeMarketCapAlert);
    const triggeredAlerts = this.db
      .prepare('SELECT * FROM triggered_alerts WHERE user_id = ? ORDER BY triggered_at DESC LIMIT 200')
      .all(userId)
      .map(serializeTriggeredAlert);
    const deliveryLogs = this.db
      .prepare(
        'SELECT * FROM notification_delivery_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 100'
      )
      .all(userId)
      .map(serializeDeliveryLog);
    const subs = this.db
      .prepare(
        'SELECT endpoint FROM notification_subscriptions WHERE user_id = ? AND is_active = 1 ORDER BY updated_at DESC'
      )
      .all(userId) as Array<{ endpoint: string }>;

    const stateRows = this.db
      .prepare(
        `SELECT key, value FROM app_state WHERE key IN (
          'last_tracker_cycle_at',
          'last_tracker_cycle_status',
          'last_tracker_cycle_checked',
          'last_tracker_cycle_triggered',
          'last_tracker_cycle_delivered',
          'last_tracker_cycle_failed',
          'last_tracker_cycle_duration_ms'
        )`
      )
      .all() as Array<{ key: string; value: string }>;
    const stateMap = new Map<string, string>(
      stateRows.map((r) => [String(r.key), String(r.value ?? '')])
    );

    const lastAtStr = stateMap.get('last_tracker_cycle_at') || null;
    const lastStatusStr = stateMap.get('last_tracker_cycle_status') || null;
    const lastCycleAt = lastAtStr ? Number(lastAtStr) : null;
    const statusVal =
      lastStatusStr === 'ok' || lastStatusStr === 'rate_limited' || lastStatusStr === 'error'
        ? lastStatusStr
        : 'idle';
    const parseNonNeg = (k: string): number => {
      const n = Number(stateMap.get(k) || 0);
      return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
    };
    const rawDur = stateMap.get('last_tracker_cycle_duration_ms');
    const parsedDur = rawDur ? Number(rawDur) : NaN;

    return {
      trackedTokens,
      alerts,
      triggeredAlerts,
      deliveryLogs,
      activeEndpointHashes: subs.map((s) => hashPushEndpoint(String(s.endpoint))),
      activePushSubscriptionsCount: subs.length,
      lastCycleAt: lastCycleAt && Number.isFinite(lastCycleAt) ? lastCycleAt : null,
      lastCycleStatus: statusVal as 'idle' | 'ok' | 'rate_limited' | 'error',
      lastCycleCheckedTokens: parseNonNeg('last_tracker_cycle_checked'),
      lastCycleTriggeredAlerts: parseNonNeg('last_tracker_cycle_triggered'),
      lastCycleDeliveredPush: parseNonNeg('last_tracker_cycle_delivered'),
      lastCycleFailedPush: parseNonNeg('last_tracker_cycle_failed'),
      lastCycleDurationMs: Number.isFinite(parsedDur) && parsedDur >= 0 ? Math.floor(parsedDur) : null,
    };
  }
}

let storePromise: Promise<AppStore> | null = null;
let lastStoreCacheKey = '';

export async function getStore(): Promise<AppStore> {
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
  const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const isVercel = process.env.VERCEL === '1';

  const missing: string[] = [];
  if (isVercel || supabaseUrl || supabaseKey) {
    if (!supabaseUrl) missing.push('SUPABASE_URL');
    if (!supabaseKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
    if (missing.length > 0) {
      throw new MissingConfigError(
        missing,
        `Vercel serverless deployment requires ${missing.join(' and ')} environment variables.`
      );
    }
  }

  const cacheKey = supabaseUrl && supabaseKey ? `supabase:${supabaseUrl}` : 'sqlite';
  if (storePromise && lastStoreCacheKey === cacheKey) {
    return storePromise;
  }

  lastStoreCacheKey = cacheKey;
  storePromise = (async () => {
    if (supabaseUrl && supabaseKey) {
      return new SupabaseStore(supabaseUrl, supabaseKey);
    }
    return SqliteStore.openLocal();
  })().catch((err) => {
    storePromise = null;
    throw err;
  });

  return storePromise;
}
