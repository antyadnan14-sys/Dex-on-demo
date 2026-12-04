import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import confetti from 'canvas-confetti';
import {
  User,
  DemoWallet,
  Position,
  TradeOrder,
  TokenMarketData,
  TokenLivePrice,
  WatchlistItem,
  Announcement,
  Language,
  Currency,
  NotificationToast,
  TpSlType,
  TrackedToken,
  MarketCapAlert,
  TriggeredAlert,
  NotificationDeliveryLog,
  TrackerMonitorConfig,
  TrackerDiagnostics,
  TrackerLookupSnapshot,
  AlertDirection,
} from '../types';
import { translations } from '../i18n/translations';
import {
  getCurrentUser as getLocalCurrentUser,
  setCurrentUser as persistLocalCurrentUser,
  getAllUsers as getLocalAllUsers,
  getWalletForUser as getLocalWalletForUser,
  updateWalletForUser as updateLocalWalletForUser,
  getPositionsForUser as getLocalPositionsForUser,
  savePositionsForUser as saveLocalPositionsForUser,
  getTradesForUser as getLocalTradesForUser,
  addTradeOrder as addLocalTradeOrder,
  getWatchlistForUser as getLocalWatchlistForUser,
  toggleWatchlistToken as toggleLocalWatchlistToken,
  getCachedTokenPrices,
  saveCachedTokenPrices,
  getAnnouncements as getLocalAnnouncements,
  addAnnouncement as persistLocalAnnouncement,
  hashPassword,
  generateReferralCode,
  resetSystemData
} from '../services/storage';
import {
  POPULAR_SOLANA_TOKENS,
  SOL_USD_PRICE,
  fetchTokenByAddress,
  fetchLiveSolPrice,
  fetchLiveTokenPricesBatch
} from '../services/tokens';
import {
  probeBackendHealth,
  getBackendHealthDiagnostics,
  isBackendKnownAvailable,
  getSessionToken,
  setSessionToken,
  apiMigrateLocalIfNeeded,
  apiGetMe,
  apiSignUp,
  apiLogin,
  apiResetPassword,
  apiLogout,
  apiExecuteBuy,
  apiExecuteSell,
  apiUpdateTpSl,
  apiClaimFaucet,
  apiResetWallet,
  apiToggleWatchlist,
  apiGetAnnouncements,
  apiAddAnnouncement,
  apiGetVapidPublicKey,
  apiSubscribePush,
  apiUnsubscribePush,
  apiSendTestPush,
  apiLookupTrackerToken,
  apiGetTrackerState,
  apiGetTrackerDiagnostics,
  apiAddTrackedToken,
  apiUpdateTrackedTokenPause,
  apiRemoveTrackedToken,
  apiRefreshTrackedTokens,
  apiCreateMarketCapAlert,
  apiUpdateMarketCapAlert,
  apiDeleteMarketCapAlert,
} from '../services/api';

async function hashPushEndpointClient(endpoint: string): Promise<string> {
  if (!endpoint || typeof window === 'undefined' || !window.crypto?.subtle) return '';
  try {
    const bytes = new TextEncoder().encode(endpoint.trim());
    const digest = await window.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 16);
  } catch {
    return '';
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function areApplicationServerKeysEqual(
  existingKey: ArrayBuffer | null | undefined,
  vapidPublicKey: string
): boolean {
  if (!existingKey || !vapidPublicKey) return false;
  try {
    const existingBytes = new Uint8Array(existingKey);
    const expectedBytes = urlBase64ToUint8Array(vapidPublicKey);
    if (existingBytes.length !== expectedBytes.length) return false;
    for (let i = 0; i < existingBytes.length; i++) {
      if (existingBytes[i] !== expectedBytes[i]) return false;
    }
    return true;
  } catch {
    return false;
  }
}

interface AppContextType {
  user: User | null;
  isAuthHydrating: boolean;
  wallet: DemoWallet;
  language: Language;
  setLanguage: (lang: Language) => void;
  currency: Currency;
  setCurrency: (c: Currency) => void;
  solUsdtPrice: number;
  formatCurrency: (solAmount: number, options?: { forceCurrency?: Currency; showSign?: boolean; decimals?: number; showUnit?: boolean }) => string;
  toCurrentCurrency: (solAmount: number) => number;
  fromCurrentCurrency: (amount: number) => number;
  t: (key: keyof typeof translations.en) => string;
  activeTab: 'dashboard' | 'trade' | 'portfolio' | 'watchlist' | 'leaderboard' | 'tracker';
  setActiveTab: (tab: 'dashboard' | 'trade' | 'portfolio' | 'watchlist' | 'leaderboard' | 'tracker') => void;

  // Selected token for Trade
  selectedToken: TokenMarketData;
  setSelectedToken: (token: TokenMarketData) => void;
  loadTokenByAddress: (address: string) => Promise<boolean>;
  openTokenInTrade: (token: { address: string; name?: string; symbol?: string; logoUrl?: string }) => Promise<void>;

  // Positions & PNL
  positions: Position[];
  trades: TradeOrder[];
  investedSol: number;
  realizedPnlSol: number;
  unrealizedPnlSol: number;
  totalPnlSol: number;
  totalPnlPercent: number;

  // Trade actions & lock
  isProcessingTrade: boolean;
  executeBuy: (
    token: TokenMarketData,
    amount: number,
    slippagePercent: number,
    tpConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    slConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    inputCurrency?: Currency
  ) => Promise<{ success: boolean; error?: string }>;

  executeSell: (
    positionId: string,
    sellPercent: number,
    slippagePercent: number,
    reason?: 'manual' | 'take_profit' | 'stop_loss'
  ) => Promise<{ success: boolean; error?: string }>;

  updatePositionTpSl: (
    positionId: string,
    tpConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    slConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number }
  ) => Promise<void>;

  // Faucet
  claimFaucet: () => Promise<void>;

  // Watchlist (User-controlled & User-isolated)
  watchlist: WatchlistItem[];
  isWatched: (address: string) => boolean;
  toggleWatchlist: (token: { address: string; name: string; symbol: string; logoUrl: string }) => Promise<void>;

  // Announcements
  announcements: Announcement[];
  addAnnouncement: (titleEn: string, titleHa: string, contentEn: string, contentHa: string) => Promise<void>;

  // Token Tracker, Market Cap Alerts & Android Web Push
  trackedTokens: TrackedToken[];
  marketCapAlerts: MarketCapAlert[];
  triggeredAlerts: TriggeredAlert[];
  notificationLogs: NotificationDeliveryLog[];
  pushSubscriptionCount: number;
  trackerMonitorConfig: TrackerMonitorConfig;
  trackerDiagnostics: TrackerDiagnostics | null;
  isTrackerLoading: boolean;
  isRefreshingTracker: boolean;
  selectedTrackerCa: string | null;
  setSelectedTrackerCa: (ca: string | null) => void;
  refreshTrackerState: (forceMarketRefresh?: boolean) => Promise<void>;
  lookupTrackerToken: (ca: string) => Promise<{ token?: TrackerLookupSnapshot; error?: string }>;
  addTrackedToken: (ca: string) => Promise<{ success: boolean; trackedTokenId?: string; error?: string }>;
  toggleTrackedTokenPause: (id: string, isPaused: boolean) => Promise<void>;
  removeTrackedToken: (id: string) => Promise<void>;
  createMarketCapAlert: (params: {
    trackedTokenId: string;
    targetMarketCapUsd: number;
    direction: AlertDirection;
    alreadyMetMode?: 'trigger_now' | 'wait_for_recross';
  }) => Promise<{ success: boolean; alreadyPassed?: boolean; triggeredImmediately?: boolean; error?: string }>;
  updateMarketCapAlert: (
    id: string,
    params: {
      targetMarketCapUsd?: number;
      direction?: AlertDirection;
      action?: 'rearm' | 'pause' | 'resume' | 'trigger_now';
      alreadyMetMode?: 'trigger_now' | 'wait_for_recross';
    }
  ) => Promise<{ success: boolean; triggeredImmediately?: boolean; error?: string }>;
  deleteMarketCapAlert: (id: string) => Promise<void>;
  pushSupported: boolean;
  pushPermission: NotificationPermission | 'unsupported';
  isPushSubscribed: boolean;
  isPushWorking: boolean;
  backendReachable: boolean | null;
  hasServerSession: boolean;
  isInIframe: boolean;
  pushSetupError: string | null;
  localPushEndpoint: string | null;
  enablePushNotifications: () => Promise<{ success: boolean; error?: string }>;
  disablePushNotifications: () => Promise<void>;
  sendTestPushNotification: () => Promise<{ success: boolean; error?: string }>;

  // Auth
  signUp: (username: string, email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  signIn: (identifier: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string, newPass: string) => Promise<{ success: boolean; error?: string }>;

  // Modals
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  referralModalOpen: boolean;
  setReferralModalOpen: (open: boolean) => void;
  adminModalOpen: boolean;
  setAdminModalOpen: (open: boolean) => void;
  pnlModalPosition: Position | null;
  setPnlModalPosition: (pos: Position | null) => void;
  editTpSlPosition: Position | null;
  setEditTpSlPosition: (pos: Position | null) => void;

  // Price cache & live ticker
  tokenPrices: Record<string, TokenLivePrice>;
  getTokenPrice: (address: string) => TokenLivePrice | undefined;
  lastPriceSyncAt: number | null;
  isRefreshingPrices: boolean;
  marketDataStale: boolean;
  refreshMarketPrices: (extraAddresses?: string[]) => Promise<void>;

  // Toasts
  toasts: NotificationToast[];
  addToast: (type: NotificationToast['type'], title: string, message: string, extra?: Partial<NotificationToast>) => void;
  removeToast: (id: string) => void;

  // Reset system
  resetSimulator: () => Promise<void>;
}

const EMPTY_WALLET: DemoWallet = {
  userId: '',
  virtualSolBalance: 0,
  initialSolBalance: 100.0,
  totalDepositedSol: 0,
  totalTradesCount: 0,
};

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Restore any existing persistent user session synchronously so page refreshes or updates NEVER log users out
  const initialLocalUser = useMemo(() => getLocalCurrentUser(), []);
  const [user, setUserState] = useState<User | null>(() => initialLocalUser);
  const [isAuthHydrating, setIsAuthHydrating] = useState<boolean>(() => {
    // Only wait on hydration splash if no local user was cached AND a bearer token exists
    return !initialLocalUser && Boolean(getSessionToken());
  });
  const [wallet, setWallet] = useState<DemoWallet>(() =>
    initialLocalUser ? getLocalWalletForUser(initialLocalUser.id) : EMPTY_WALLET
  );
  const [language, setLanguageState] = useState<Language>(() => {
    return (localStorage.getItem('dexondemo_lang') as Language) || 'en';
  });
  const [currency, setCurrencyState] = useState<Currency>(() => {
    return (localStorage.getItem('dexondemo_currency_v2') as Currency) || 'SOL';
  });
  const [solUsdtPrice, setSolUsdtPrice] = useState<number>(SOL_USD_PRICE);

  const setCurrency = (c: Currency) => {
    setCurrencyState(c);
    localStorage.setItem('dexondemo_currency_v2', c);
  };

  const toCurrentCurrency = useCallback((solAmount: number): number => {
    return currency === 'USDT' ? solAmount * solUsdtPrice : solAmount;
  }, [currency, solUsdtPrice]);

  const fromCurrentCurrency = useCallback((amount: number): number => {
    return currency === 'USDT' ? (amount / solUsdtPrice) : amount;
  }, [currency, solUsdtPrice]);

  const formatCurrency = useCallback((
    solAmount: number,
    options?: {
      forceCurrency?: Currency;
      showSign?: boolean;
      decimals?: number;
      showUnit?: boolean;
    }
  ): string => {
    const targetCurrency = options?.forceCurrency || currency;
    const showUnit = options?.showUnit !== false;
    const showSign = options?.showSign || false;
    const isPositive = solAmount > 0;
    const sign = showSign && isPositive ? '+' : '';

    if (targetCurrency === 'USDT') {
      const usdtVal = solAmount * solUsdtPrice;
      const dec = options?.decimals !== undefined ? options.decimals : 2;
      const formatted = Math.abs(usdtVal).toLocaleString(undefined, {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
      });
      const prefix = usdtVal < 0 ? '-' : sign;
      return `${prefix}$${formatted}${showUnit ? ' USDT' : ''}`;
    } else {
      const dec = options?.decimals !== undefined ? options.decimals : 3;
      const formatted = Math.abs(solAmount).toLocaleString(undefined, {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
      });
      const prefix = solAmount < 0 ? '-' : sign;
      return `${prefix}${formatted}${showUnit ? ' SOL' : ''}`;
    }
  }, [currency, solUsdtPrice]);

  const [activeTab, setActiveTab] = useState<'dashboard' | 'trade' | 'portfolio' | 'watchlist' | 'leaderboard' | 'tracker'>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      if (tab === 'tracker' || tab === 'trade' || tab === 'portfolio' || tab === 'watchlist' || tab === 'leaderboard' || tab === 'dashboard') {
        return tab;
      }
    } catch {
      // ignore URL error
    }
    return 'dashboard';
  });

  const [selectedToken, setSelectedToken] = useState<TokenMarketData>(POPULAR_SOLANA_TOKENS[0]);
  const [positions, setPositions] = useState<Position[]>(() =>
    initialLocalUser ? getLocalPositionsForUser(initialLocalUser.id) : []
  );
  const [trades, setTrades] = useState<TradeOrder[]>(() =>
    initialLocalUser ? getLocalTradesForUser(initialLocalUser.id) : []
  );
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() =>
    initialLocalUser ? getLocalWatchlistForUser(initialLocalUser.id) : []
  );
  const [announcements, setAnnouncements] = useState<Announcement[]>(() => getLocalAnnouncements());

  // Token Tracker, Market Cap Alerts & Web Push state
  const [trackedTokens, setTrackedTokens] = useState<TrackedToken[]>([]);
  const [marketCapAlerts, setMarketCapAlerts] = useState<MarketCapAlert[]>([]);
  const [triggeredAlerts, setTriggeredAlerts] = useState<TriggeredAlert[]>([]);
  const [notificationLogs, setNotificationLogs] = useState<NotificationDeliveryLog[]>([]);
  const [pushSubscriptionCount, setPushSubscriptionCount] = useState<number>(0);
  const [backendActiveEndpointHashes, setBackendActiveEndpointHashes] = useState<string[]>([]);
  const [localPushEndpoint, setLocalPushEndpoint] = useState<string | null>(null);
  const [localPushEndpointHash, setLocalPushEndpointHash] = useState<string | null>(null);
  const [backendReachable, setBackendReachable] = useState<boolean | null>(null);
  const [hasServerSession, setHasServerSession] = useState<boolean>(() => Boolean(getSessionToken()));
  const [pushSetupError, setPushSetupError] = useState<string | null>(null);
  const isInIframe = useMemo(
    () => (typeof window !== 'undefined' ? window.self !== window.top : false),
    []
  );
  const [trackerMonitorConfig, setTrackerMonitorConfig] = useState<TrackerMonitorConfig>({
    pollIntervalMs: 15000,
    lastCycleAt: null,
    lastCycleStatus: 'idle',
  });
  const [trackerDiagnostics, setTrackerDiagnostics] = useState<TrackerDiagnostics | null>(null);
  const lastTrackerCycleAtRef = useRef<number | null>(null);
  const trackerExecModeRef = useRef<'vercel-cron' | 'server-interval' | undefined>(undefined);
  const [isTrackerLoading, setIsTrackerLoading] = useState(false);
  const [isRefreshingTracker, setIsRefreshingTracker] = useState(false);
  const [selectedTrackerCa, setSelectedTrackerCa] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tok = params.get('token');
      return tok ? tok.trim() : null;
    } catch {
      return null;
    }
  });
  const pushSupported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  // Strict truth: Enabled ONLY when permission granted + browser subscribed + backend confirms this device endpoint hash
  const isPushSubscribed = Boolean(
    pushSupported &&
      pushPermission === 'granted' &&
      localPushEndpointHash &&
      pushSubscriptionCount > 0 &&
      backendActiveEndpointHashes.includes(localPushEndpointHash)
  );
  const [isPushWorking, setIsPushWorking] = useState(false);

  // Duplicate transaction lock & loading flag
  const [isProcessingTrade, setIsProcessingTrade] = useState(false);
  const tradeLockRef = useRef(false);

  // Modals state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [referralModalOpen, setReferralModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [pnlModalPosition, setPnlModalPosition] = useState<Position | null>(null);
  const [editTpSlPosition, setEditTpSlPosition] = useState<Position | null>(null);
  const [toasts, setToasts] = useState<NotificationToast[]>([]);

  // Token prices dictionary (exact contract address -> live/last valid price)
  const [tokenPrices, setTokenPrices] = useState<Record<string, TokenLivePrice>>(() => {
    const initial: Record<string, TokenLivePrice> = {};
    const now = Date.now();
    POPULAR_SOLANA_TOKENS.forEach(t => {
      initial[t.address] = {
        priceSol: t.priceSol,
        priceUsd: t.priceUsd,
        marketCapUsd: t.marketCapUsd,
        liquidityUsd: t.liquidityUsd,
        volume24hUsd: t.volume24hUsd,
        change24h: t.priceChange24h,
        lastUpdated: now,
        isStale: true,
      };
    });
    const cached = getCachedTokenPrices();
    return { ...initial, ...cached };
  });

  const [lastPriceSyncAt, setLastPriceSyncAt] = useState<number | null>(null);
  const [isRefreshingPrices, setIsRefreshingPrices] = useState(false);
  const [marketDataStale, setMarketDataStale] = useState(false);

  const getTokenPrice = useCallback((address: string): TokenLivePrice | undefined => {
    if (!address) return undefined;
    if (tokenPrices[address]) return tokenPrices[address];
    const lower = address.toLowerCase();
    const matchKey = Object.keys(tokenPrices).find(k => k.toLowerCase() === lower);
    return matchKey ? tokenPrices[matchKey] : undefined;
  }, [tokenPrices]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('dexondemo_lang', lang);
  };

  const t = useCallback((key: keyof typeof translations.en) => {
    const dict = translations[language] || translations.en;
    return dict[key] || translations.en[key] || key;
  }, [language]);

  const addToast = useCallback((
    type: NotificationToast['type'],
    title: string,
    message: string,
    extra?: Partial<NotificationToast>
  ) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev.slice(-4), { id, type, title, message, ...extra }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4200);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // Persist user & active data locally as well (without plaintext passwords) so reloads never drop session
  const applyServerUserPayload = useCallback((payload: {
    user: User;
    wallet: DemoWallet;
    positions: Position[];
    trades: TradeOrder[];
    watchlist: WatchlistItem[];
  }) => {
    setUserState(payload.user);
    setWallet(payload.wallet);
    setPositions(payload.positions);
    setTrades(payload.trades);
    setWatchlist(payload.watchlist);
    persistLocalCurrentUser({ ...payload.user, passwordHash: '' });
  }, []);

  const hydrateFromLocalUser = useCallback((localUser: User) => {
    setUserState(localUser);
    setWallet(getLocalWalletForUser(localUser.id));
    setPositions(getLocalPositionsForUser(localUser.id));
    setTrades(getLocalTradesForUser(localUser.id));
    setWatchlist(getLocalWatchlistForUser(localUser.id));
    persistLocalCurrentUser(localUser);
  }, []);

  const applyTrackerState = useCallback((state: {
    trackedTokens: TrackedToken[];
    alerts: MarketCapAlert[];
    triggeredAlerts: TriggeredAlert[];
    deliveryLogs: NotificationDeliveryLog[];
    pushSubscriptionCount: number;
    activeEndpointHashes?: string[];
    monitorConfig: TrackerMonitorConfig;
  }) => {
    setTrackedTokens(state.trackedTokens || []);
    setMarketCapAlerts(state.alerts || []);
    setTriggeredAlerts(state.triggeredAlerts || []);
    setNotificationLogs(state.deliveryLogs || []);
    setPushSubscriptionCount(Number(state.pushSubscriptionCount || 0));
    setBackendActiveEndpointHashes(Array.isArray(state.activeEndpointHashes) ? state.activeEndpointHashes : []);
    if (state.monitorConfig) {
      setTrackerMonitorConfig(state.monitorConfig);
      lastTrackerCycleAtRef.current = state.monitorConfig.lastCycleAt ?? null;
      trackerExecModeRef.current = state.monitorConfig.executionMode;
    }
  }, []);

  const refreshTrackerState = useCallback(async (forceMarketRefresh = false) => {
    const token = getSessionToken();
    setHasServerSession(Boolean(token));
    if (!token) {
      setTrackedTokens([]);
      setMarketCapAlerts([]);
      setTriggeredAlerts([]);
      setNotificationLogs([]);
      setPushSubscriptionCount(0);
      setBackendActiveEndpointHashes([]);
      setTrackerDiagnostics(null);
      return;
    }
    if (forceMarketRefresh) {
      setIsRefreshingTracker(true);
    } else {
      setIsTrackerLoading(true);
    }
    try {
      const backendOk = await probeBackendHealth(forceMarketRefresh);
      setBackendReachable(backendOk);
      const diag = getBackendHealthDiagnostics();
      if (!backendOk) {
        if (diag?.reachable && diag.missingEnv && diag.missingEnv.length > 0) {
          setPushSetupError(
            `Backend API is live, but setup is incomplete. Missing Vercel Environment Variables: ${diag.missingEnv.join(', ')}. ${diag.error || ''}`
          );
        } else if (diag?.reachable && diag.schemaReady === false) {
          setPushSetupError(
            diag.error || 'Supabase database tables are not initialized. Run /supabase/schema.sql in Supabase SQL Editor.'
          );
        } else {
          setPushSetupError(
            'Backend API (/api/*) is unreachable on this deployment URL. Verify Vercel deployment includes /api/* Serverless Functions and check /api/health.'
          );
        }
        return;
      }
      if (diag?.reachable && diag.pushReady === false) {
        setPushSetupError(
          diag.error || 'Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Vercel Environment Variables to enable Web Push alerts.'
        );
      }
      const [res, diagRes] = await Promise.all([
        forceMarketRefresh ? apiRefreshTrackedTokens() : apiGetTrackerState(),
        apiGetTrackerDiagnostics(),
      ]);
      if (diagRes.ok && diagRes.data) {
        setTrackerDiagnostics(diagRes.data);
      }
      if (res.ok && res.data) {
        setBackendReachable(true);
        setHasServerSession(true);
        if (diag?.pushReady !== false) {
          setPushSetupError(null);
        }
        applyTrackerState(res.data);
      } else if (res.status === 401 && !res.isMissingBackend) {
        setHasServerSession(false);
        setPushSubscriptionCount(0);
        setBackendActiveEndpointHashes([]);
        setTrackerDiagnostics(null);
        setPushSetupError('Server session expired. Sign in again to load Token Tracker & Push Alerts.');
      } else if (res.isMissingBackend) {
        setBackendReachable(false);
        setPushSetupError(res.error || 'Backend API (/api/*) is unreachable.');
      } else if (!res.ok && res.error) {
        setPushSetupError(res.error);
      }
    } finally {
      setIsTrackerLoading(false);
      setIsRefreshingTracker(false);
    }
  }, [applyTrackerState]);

  const syncBrowserPushStatus = useCallback(async () => {
    if (!pushSupported) {
      setPushPermission('unsupported');
      setLocalPushEndpoint(null);
      setLocalPushEndpointHash(null);
      return;
    }
    setPushPermission(Notification.permission);
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      const existingSub = await reg.pushManager.getSubscription();
      const existingEndpoint = existingSub?.endpoint || null;
      setLocalPushEndpoint(existingEndpoint);
      setLocalPushEndpointHash(existingEndpoint ? await hashPushEndpointClient(existingEndpoint) : null);

      const token = getSessionToken();
      setHasServerSession(Boolean(token));

      if (existingSub && token) {
        const backendOk = await probeBackendHealth(false);
        setBackendReachable(backendOk);
        if (backendOk) {
          const keyRes = await apiGetVapidPublicKey();
          if (keyRes.ok && keyRes.data?.publicKey) {
            const keyMatches = areApplicationServerKeysEqual(
              existingSub.options?.applicationServerKey,
              keyRes.data.publicKey
            );
            if (!keyMatches) {
              if (Notification.permission === 'granted') {
                try {
                  await existingSub.unsubscribe();
                  const freshSub = await reg.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: urlBase64ToUint8Array(keyRes.data.publicKey),
                  });
                  const freshHash = await hashPushEndpointClient(freshSub.endpoint);
                  setLocalPushEndpoint(freshSub.endpoint);
                  setLocalPushEndpointHash(freshHash || null);
                  const subRes = await apiSubscribePush(freshSub.toJSON());
                  if (subRes.ok && subRes.data) {
                    setPushSubscriptionCount(subRes.data.pushSubscriptionCount);
                    setBackendActiveEndpointHashes(
                      subRes.data.activeEndpointHashes || (freshHash ? [freshHash] : [])
                    );
                    setPushSetupError(null);
                  }
                } catch {
                  setLocalPushEndpoint(null);
                  setLocalPushEndpointHash(null);
                }
              }
              return;
            }
          }

          const subRes = await apiSubscribePush(existingSub.toJSON());
          if (subRes.ok && subRes.data) {
            const existingHash = await hashPushEndpointClient(existingSub.endpoint);
            setPushSubscriptionCount(subRes.data.pushSubscriptionCount);
            setBackendActiveEndpointHashes(
              subRes.data.activeEndpointHashes || (existingHash ? [existingHash] : [])
            );
          } else if (subRes.status === 401 && !subRes.isMissingBackend) {
            setHasServerSession(false);
          }
        }
      }
    } catch {
      // Service worker registration blocked in embedded frame or insecure context
    }
  }, [pushSupported]);

  // Listen for Service Worker deep-link click & subscription rotation events
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'OPEN_TRACKED_TOKEN') {
        setActiveTab('tracker');
        if (typeof event.data.tokenAddress === 'string' && event.data.tokenAddress) {
          setSelectedTrackerCa(event.data.tokenAddress);
        }
        refreshTrackerState(true);
      } else if (event.data && event.data.type === 'PUSH_SUBSCRIPTION_CHANGED') {
        syncBrowserPushStatus();
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [refreshTrackerState, syncBrowserPushStatus]);

  // Bootstrap Session, Migrate Pre-Existing Legitimate Browser Data, & Load Announcements + Token Tracker
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        const backendOk = await probeBackendHealth(true);
        setBackendReachable(backendOk);
        const localCurrent = getLocalCurrentUser();

        if (backendOk) {
          const needsMigration = !getSessionToken() && Boolean(localCurrent);
          const migrated = await apiMigrateLocalIfNeeded({
            force: needsMigration,
            preferredCurrentUserId: localCurrent?.id,
          });

          if (active && migrated && migrated.user) {
            setHasServerSession(Boolean(getSessionToken()));
            applyServerUserPayload(migrated);
          } else if (getSessionToken()) {
            const meRes = await apiGetMe();
            if (active) {
              if (meRes.ok && meRes.data) {
                setHasServerSession(true);
                applyServerUserPayload(meRes.data);
              } else if (meRes.status === 401 && !meRes.isMissingBackend) {
                setSessionToken(null);
                setHasServerSession(false);
                if (localCurrent) {
                  const recovered = await apiMigrateLocalIfNeeded({
                    force: true,
                    preferredCurrentUserId: localCurrent.id,
                  });
                  if (active && recovered && recovered.user) {
                    setHasServerSession(Boolean(getSessionToken()));
                    applyServerUserPayload(recovered);
                  } else {
                    persistLocalCurrentUser(null);
                    setUserState(null);
                    setWallet(EMPTY_WALLET);
                    setPositions([]);
                    setTrades([]);
                    setWatchlist([]);
                  }
                } else {
                  setUserState(null);
                  setWallet(EMPTY_WALLET);
                  setPositions([]);
                  setTrades([]);
                  setWatchlist([]);
                }
              }
            }
          } else {
            setHasServerSession(false);
          }

          const annRes = await apiGetAnnouncements();
          if (active && annRes.ok && annRes.data?.announcements) {
            setAnnouncements(annRes.data.announcements);
          }
        } else if (active && localCurrent) {
          setHasServerSession(false);
          hydrateFromLocalUser(localCurrent);
        }

        if (active) {
          await syncBrowserPushStatus();
          if (getSessionToken()) {
            await refreshTrackerState(false);
          }
        }
      } finally {
        if (active) setIsAuthHydrating(false);
      }
    };

    bootstrap();
    return () => {
      active = false;
    };
  }, [applyServerUserPayload, hydrateFromLocalUser, refreshTrackerState, syncBrowserPushStatus]);

  // Keep refs of current tracked addresses for interval polling
  const trackedAddressesRef = useRef<string[]>([]);
  useEffect(() => {
    const set = new Set<string>();
    if (selectedToken?.address) set.add(selectedToken.address);
    positions.forEach(p => { if (p.tokenAddress) set.add(p.tokenAddress); });
    watchlist.forEach(w => { if (w.tokenAddress) set.add(w.tokenAddress); });
    POPULAR_SOLANA_TOKENS.forEach(pt => set.add(pt.address));
    trackedAddressesRef.current = Array.from(set);
  }, [selectedToken?.address, positions, watchlist]);

  // Live Market Data Polling (Real DexScreener Solana API — zero fake/random prices)
  const isFetchingRef = useRef(false);
  const refreshMarketPrices = useCallback(async (extraAddresses?: string[]) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setIsRefreshingPrices(true);

    try {
      const solRes = await fetchLiveSolPrice();
      const effectiveSolPrice = solRes.price;
      if (solRes.ok) {
        setSolUsdtPrice(effectiveSolPrice);
      }

      const addressesToFetch = Array.from(
        new Set([...trackedAddressesRef.current, ...(extraAddresses || [])])
      );

      const batchResult = await fetchLiveTokenPricesBatch(addressesToFetch, effectiveSolPrice);

      setTokenPrices(prev => {
        const next: Record<string, TokenLivePrice> = { ...prev };
        let anyFailed = !batchResult.apiAvailable;

        addressesToFetch.forEach(addr => {
          const fresh = batchResult.prices[addr] ||
            Object.entries(batchResult.prices).find(([k]) => k.toLowerCase() === addr.toLowerCase())?.[1];

          if (fresh && fresh.priceUsd > 0 && fresh.priceSol > 0) {
            next[addr] = fresh;
          } else if (next[addr]) {
            next[addr] = {
              ...next[addr],
              isStale: true,
            };
            anyFailed = true;
          }
        });

        setMarketDataStale(anyFailed && Object.keys(batchResult.prices).length === 0);
        saveCachedTokenPrices(next);
        return next;
      });

      if (Object.keys(batchResult.prices).length > 0) {
        setLastPriceSyncAt(Date.now());
        setMarketDataStale(false);
      } else {
        setMarketDataStale(true);
      }
    } catch {
      setMarketDataStale(true);
      setTokenPrices(prev => {
        const next: Record<string, TokenLivePrice> = {};
        Object.entries(prev).forEach(([k, v]) => {
          next[k] = { ...v, isStale: true };
        });
        return next;
      });
    } finally {
      isFetchingRef.current = false;
      setIsRefreshingPrices(false);
    }
  }, []);

  // Poll live market prices every 10s (and Token Tracker state when active)
  useEffect(() => {
    refreshMarketPrices();

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshMarketPrices();
        if (activeTab === 'tracker' && getSessionToken()) {
          const isVercelCron = trackerExecModeRef.current === 'vercel-cron';
          const lastAt = lastTrackerCycleAtRef.current || 0;
          const staleForVercel = isVercelCron && Date.now() - lastAt > 25000;
          refreshTrackerState(staleForVercel);
        }
      }
    }, 10000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshMarketPrices();
        if (getSessionToken()) {
          refreshTrackerState(false);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [refreshMarketPrices, refreshTrackerState, user?.id, activeTab]);

  // Load Token Tracker state when switching to Tracker tab or authenticating
  useEffect(() => {
    if (user?.id && activeTab === 'tracker') {
      refreshTrackerState(false);
    }
  }, [activeTab, user?.id, refreshTrackerState]);

  // Sync live market pricing onto selectedToken
  useEffect(() => {
    const live = getTokenPrice(selectedToken.address);
    if (live && live.priceUsd > 0 && live.priceSol > 0) {
      setSelectedToken(prev => {
        if (
          prev.priceSol === live.priceSol &&
          prev.priceUsd === live.priceUsd &&
          prev.marketCapUsd === live.marketCapUsd
        ) {
          return prev;
        }
        return {
          ...prev,
          priceSol: live.priceSol,
          priceUsd: live.priceUsd,
          marketCapUsd: live.marketCapUsd > 0 ? live.marketCapUsd : prev.marketCapUsd,
          liquidityUsd: live.liquidityUsd > 0 ? live.liquidityUsd : prev.liquidityUsd,
          volume24hUsd: live.volume24hUsd > 0 ? live.volume24hUsd : prev.volume24hUsd,
          priceChange24h: live.change24h,
        };
      });
    }
  }, [tokenPrices, selectedToken.address, getTokenPrice]);

  // Load token by contract address
  const loadTokenByAddress = async (address: string): Promise<boolean> => {
    const fetched = await fetchTokenByAddress(address);
    if (fetched) {
      setSelectedToken(fetched);
      setTokenPrices(prev => {
        const next = {
          ...prev,
          [fetched.address]: {
            priceSol: fetched.priceSol,
            priceUsd: fetched.priceUsd,
            marketCapUsd: fetched.marketCapUsd,
            liquidityUsd: fetched.liquidityUsd,
            volume24hUsd: fetched.volume24hUsd,
            change24h: fetched.priceChange24h,
            lastUpdated: Date.now(),
            isStale: false,
          }
        };
        saveCachedTokenPrices(next);
        return next;
      });
      setLastPriceSyncAt(Date.now());
      return true;
    }
    return false;
  };

  // Open a Watchlist / Portfolio token directly in Trade tab using its exact contract address
  const openTokenInTrade = async (token: { address: string; name?: string; symbol?: string; logoUrl?: string }) => {
    const cachedPrice = getTokenPrice(token.address);
    const catalogMatch = POPULAR_SOLANA_TOKENS.find(
      p => p.address.toLowerCase() === token.address.toLowerCase()
    );

    if (catalogMatch) {
      setSelectedToken({
        ...catalogMatch,
        priceSol: cachedPrice?.priceSol || catalogMatch.priceSol,
        priceUsd: cachedPrice?.priceUsd || catalogMatch.priceUsd,
        marketCapUsd: cachedPrice?.marketCapUsd || catalogMatch.marketCapUsd,
        priceChange24h: cachedPrice?.change24h ?? catalogMatch.priceChange24h,
      });
    } else {
      setSelectedToken({
        address: token.address,
        symbol: token.symbol || 'TOKEN',
        name: token.name || 'Solana Token',
        logoUrl: token.logoUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${token.address}`,
        priceUsd: cachedPrice?.priceUsd || 0,
        priceSol: cachedPrice?.priceSol || 0,
        liquidityUsd: cachedPrice?.liquidityUsd || 0,
        marketCapUsd: cachedPrice?.marketCapUsd || 0,
        volume24hUsd: cachedPrice?.volume24hUsd || 0,
        priceChange24h: cachedPrice?.change24h || 0,
      });
    }
    setActiveTab('trade');
    await loadTokenByAddress(token.address);
  };

  // Release duplicate transaction lock after brief debounce
  const acquireTradeLock = (): boolean => {
    if (tradeLockRef.current) return false;
    tradeLockRef.current = true;
    setIsProcessingTrade(true);
    return true;
  };

  const releaseTradeLock = () => {
    setTimeout(() => {
      tradeLockRef.current = false;
      setIsProcessingTrade(false);
    }, 350);
  };

  // Local fallback helper for static/Vercel Buy execution
  const executeBuyLocal = (
    activeUser: User,
    token: TokenMarketData,
    solAmount: number,
    slippagePercent: number,
    tpConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    slConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number }
  ) => {
    const priorityFee = 0.0005;
    const totalDeduction = solAmount + priorityFee;
    const currentWallet = getLocalWalletForUser(activeUser.id);
    if (currentWallet.virtualSolBalance < totalDeduction) {
      addToast('error', t('insufficientSol'), `Available: ${formatCurrency(currentWallet.virtualSolBalance)}`);
      return { success: false, error: t('insufficientSol') };
    }

    const effectivePriceSol = token.priceSol * (1 + (slippagePercent / 100) * 0.5);
    const tokensReceived = solAmount / effectivePriceSol;

    const updatedWallet: DemoWallet = {
      ...currentWallet,
      virtualSolBalance: Number((currentWallet.virtualSolBalance - totalDeduction).toFixed(5)),
      totalTradesCount: currentWallet.totalTradesCount + 1,
    };
    setWallet(updatedWallet);
    updateLocalWalletForUser(updatedWallet);

    const currentPositions = getLocalPositionsForUser(activeUser.id);
    const existingOpenIndex = currentPositions.findIndex(
      p => p.tokenAddress.toLowerCase() === token.address.toLowerCase() && p.status === 'open'
    );

    let updatedPositions: Position[];
    if (existingOpenIndex !== -1) {
      const existing = currentPositions[existingOpenIndex];
      const newTotalTokens = existing.amountTokens + tokensReceived;
      const newTotalInvestedSol = existing.totalSolInvested + solAmount;
      const weightedAvgEntrySol = newTotalInvestedSol / newTotalTokens;
      const weightedAvgEntryUsd = weightedAvgEntrySol * solUsdtPrice;

      const mergedPos: Position = {
        ...existing,
        amountTokens: newTotalTokens,
        totalTokensBought: (existing.totalTokensBought ?? existing.amountTokens) + tokensReceived,
        totalSolInvested: newTotalInvestedSol,
        entryPriceSol: weightedAvgEntrySol,
        entryPriceUsd: weightedAvgEntryUsd,
        lastPriceUpdatedAt: Date.now(),
        tpEnabled: tpConfig.enabled ? true : existing.tpEnabled,
        tpType: tpConfig.enabled ? tpConfig.type : existing.tpType,
        tpValue: tpConfig.enabled ? tpConfig.value : existing.tpValue,
        tpTriggerPriceSol: tpConfig.enabled ? tpConfig.triggerPriceSol : existing.tpTriggerPriceSol,
        slEnabled: slConfig.enabled ? true : existing.slEnabled,
        slType: slConfig.enabled ? slConfig.type : existing.slType,
        slValue: slConfig.enabled ? slConfig.value : existing.slValue,
        slTriggerPriceSol: slConfig.enabled ? slConfig.triggerPriceSol : existing.slTriggerPriceSol,
      };
      updatedPositions = [...currentPositions];
      updatedPositions[existingOpenIndex] = mergedPos;
    } else {
      const newPosition: Position = {
        id: 'pos_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        userId: activeUser.id,
        tokenAddress: token.address,
        tokenSymbol: token.symbol,
        tokenName: token.name,
        tokenLogo: token.logoUrl,
        amountTokens: tokensReceived,
        totalTokensBought: tokensReceived,
        entryPriceSol: effectivePriceSol,
        entryPriceUsd: effectivePriceSol * solUsdtPrice,
        entryMarketCapUsd: token.marketCapUsd || 0,
        totalSolInvested: solAmount,
        entryTimestamp: Date.now(),
        lastPriceUpdatedAt: Date.now(),
        tpEnabled: tpConfig.enabled,
        tpType: tpConfig.type,
        tpValue: tpConfig.value,
        tpTriggerPriceSol: tpConfig.triggerPriceSol,
        slEnabled: slConfig.enabled,
        slType: slConfig.type,
        slValue: slConfig.value,
        slTriggerPriceSol: slConfig.triggerPriceSol,
        status: 'open',
        realizedPnlSol: 0,
      };
      updatedPositions = [newPosition, ...currentPositions];
    }

    setPositions(updatedPositions);
    saveLocalPositionsForUser(activeUser.id, updatedPositions);

    const order: TradeOrder = {
      id: 'trade_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
      userId: activeUser.id,
      type: 'buy',
      tokenAddress: token.address,
      tokenSymbol: token.symbol,
      tokenName: token.name,
      tokenLogo: token.logoUrl,
      solAmount,
      tokenAmount: tokensReceived,
      priceSol: effectivePriceSol,
      priceUsd: effectivePriceSol * solUsdtPrice,
      slippagePercent,
      feeSol: priorityFee,
      timestamp: Date.now(),
      triggerReason: 'manual',
    };
    addLocalTradeOrder(order);
    setTrades(prev => [order, ...prev]);

    const formattedCost = formatCurrency(solAmount);
    addToast('buy', t('buySuccessful'), `${token.name} ($${token.symbol}) ${t('tokenBoughtSuccess')}`, {
      tokenSymbol: token.symbol,
      tokenName: token.name,
      tradeType: 'BUY',
      amountText: `${tokensReceived.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${token.symbol} (${formattedCost})`,
    });
    return { success: true };
  };

  // Buy Execution (Server SQLite when available, seamless local fallback on static hosts)
  const executeBuy = async (
    token: TokenMarketData,
    amount: number,
    slippagePercent: number,
    tpConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    slConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    inputCurrency?: Currency
  ) => {
    if (!user) {
      addToast('error', 'Authentication Required', 'Please sign in to place simulated trades.');
      return { success: false, error: 'User session required' };
    }
    if (amount <= 0 || !Number.isFinite(amount)) {
      addToast('error', 'Invalid Amount', 'Please enter a valid positive amount.');
      return { success: false, error: 'Enter a valid amount' };
    }
    if (token.priceSol <= 0 || !Number.isFinite(token.priceSol)) {
      addToast('error', 'Price Unavailable', 'Token price data is currently unavailable.');
      return { success: false, error: 'Token price unavailable' };
    }
    if (!acquireTradeLock()) {
      return { success: false, error: 'Transaction already processing' };
    }

    try {
      const activeCurr = inputCurrency || currency;
      const solAmount = activeCurr === 'USDT' ? (amount / solUsdtPrice) : amount;
      const priorityFee = 0.0005;
      const totalDeduction = solAmount + priorityFee;

      if (wallet.virtualSolBalance < totalDeduction) {
        addToast('error', t('insufficientSol'), `Available: ${formatCurrency(wallet.virtualSolBalance)}`);
        return { success: false, error: t('insufficientSol') };
      }

      setTokenPrices(prev => {
        if (prev[token.address]) return prev;
        return {
          ...prev,
          [token.address]: {
            priceSol: token.priceSol,
            priceUsd: token.priceUsd,
            marketCapUsd: token.marketCapUsd,
            liquidityUsd: token.liquidityUsd,
            volume24hUsd: token.volume24hUsd,
            change24h: token.priceChange24h,
            lastUpdated: Date.now(),
            isStale: false,
          }
        };
      });

      const backendOk = isBackendKnownAvailable() ?? (await probeBackendHealth());
      if (backendOk && getSessionToken()) {
        const res = await apiExecuteBuy({
          token,
          solAmount,
          slippagePercent,
          tpConfig,
          slConfig,
          solUsdPrice: solUsdtPrice,
        });

        if (res.ok && res.data) {
          applyServerUserPayload(res.data);
          const formattedCost = formatCurrency(solAmount);
          addToast('buy', t('buySuccessful'), `${token.name} ($${token.symbol}) ${t('tokenBoughtSuccess')}`, {
            tokenSymbol: token.symbol,
            tokenName: token.name,
            tradeType: 'BUY',
            amountText: `${res.data.tokensReceived.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${token.symbol} (${formattedCost})`,
          });
          return { success: true };
        }
        if (!res.isMissingBackend) {
          const msg = res.error || 'Failed to execute simulated buy.';
          addToast('error', 'Buy Failed', msg);
          return { success: false, error: msg };
        }
      }

      const localRes = executeBuyLocal(user, token, solAmount, slippagePercent, tpConfig, slConfig);
      return localRes;
    } finally {
      releaseTradeLock();
    }
  };

  // Local fallback helper for static/Vercel Sell execution
  const executeSellLocal = (
    activeUser: User,
    pos: Position,
    sellPercent: number,
    slippagePercent: number,
    reason: 'manual' | 'take_profit' | 'stop_loss'
  ) => {
    const fraction = Math.min(100, Math.max(1, sellPercent)) / 100;
    const tokensToSell = pos.amountTokens * fraction;
    const currentPriceInfo = getTokenPrice(pos.tokenAddress);
    const currentPriceSol = currentPriceInfo?.priceSol ?? pos.entryPriceSol;

    const effectiveSellPriceSol = currentPriceSol * (1 - (slippagePercent / 100) * 0.5);
    const solReturned = tokensToSell * effectiveSellPriceSol;
    const priorityFee = 0.0005;
    const netSol = Math.max(0, solReturned - priorityFee);

    const costBasisSol = pos.totalSolInvested * fraction;
    const pnlSol = netSol - costBasisSol;
    const pnlPercent = costBasisSol > 0 ? (pnlSol / costBasisSol) * 100 : 0;

    const currentWallet = getLocalWalletForUser(activeUser.id);
    const updatedWallet: DemoWallet = {
      ...currentWallet,
      virtualSolBalance: Number((currentWallet.virtualSolBalance + netSol).toFixed(5)),
      totalTradesCount: currentWallet.totalTradesCount + 1,
    };
    setWallet(updatedWallet);
    updateLocalWalletForUser(updatedWallet);

    const updatedPositions: Position[] =
      fraction >= 0.99
        ? positions.map(p =>
            p.id === pos.id
              ? {
                  ...p,
                  status: 'closed' as const,
                  amountTokens: 0,
                  totalSolInvested: 0,
                  closePriceSol: effectiveSellPriceSol,
                  closeTimestamp: Date.now(),
                  closeReason: reason,
                  realizedPnlSol: (p.realizedPnlSol || 0) + pnlSol,
                  realizedPnlPercent: pnlPercent,
                }
              : p
          )
        : positions.map(p =>
            p.id === pos.id
              ? {
                  ...p,
                  amountTokens: p.amountTokens - tokensToSell,
                  totalSolInvested: p.totalSolInvested - costBasisSol,
                  realizedPnlSol: (p.realizedPnlSol || 0) + pnlSol,
                }
              : p
          );

    setPositions(updatedPositions);
    saveLocalPositionsForUser(activeUser.id, updatedPositions);

    const order: TradeOrder = {
      id: 'trade_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
      userId: activeUser.id,
      type: 'sell',
      tokenAddress: pos.tokenAddress,
      tokenSymbol: pos.tokenSymbol,
      tokenName: pos.tokenName,
      tokenLogo: pos.tokenLogo,
      solAmount: netSol,
      tokenAmount: tokensToSell,
      priceSol: effectiveSellPriceSol,
      priceUsd: effectiveSellPriceSol * solUsdtPrice,
      slippagePercent,
      feeSol: priorityFee,
      timestamp: Date.now(),
      triggerReason: reason,
      pnlSol,
      pnlPercent,
    };
    addLocalTradeOrder(order);
    setTrades(prev => [order, ...prev]);

    if (reason === 'take_profit') {
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } });
      addToast('tp', 'Take Profit Triggered!', `Auto-sold ${pos.tokenSymbol} for ${formatCurrency(pnlSol, { showSign: true })} (+${pnlPercent.toFixed(1)}%)`);
    } else if (reason === 'stop_loss') {
      addToast('sl', 'Stop Loss Triggered', `Auto-sold ${pos.tokenSymbol} at ${pnlPercent.toFixed(1)}% to preserve capital`);
    } else {
      addToast('sell', t('sellSuccessful'), `${pos.tokenName} ($${pos.tokenSymbol}) ${t('tokenSoldSuccess')}`, {
        tokenSymbol: pos.tokenSymbol,
        tokenName: pos.tokenName,
        tradeType: 'SELL',
        amountText: `${tokensToSell.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${pos.tokenSymbol} (${formatCurrency(netSol)})`,
      });
    }
    return { success: true };
  };

  // Sell Execution
  const executeSell = async (
    positionId: string,
    sellPercent: number,
    slippagePercent: number,
    reason: 'manual' | 'take_profit' | 'stop_loss' = 'manual'
  ) => {
    if (!user) return { success: false, error: 'User session required' };

    const pos = positions.find(p => p.id === positionId && p.status === 'open');
    if (!pos) {
      if (reason === 'manual') {
        addToast('error', 'No Holdings', 'Active position not found.');
      }
      return { success: false, error: 'Position not found' };
    }

    if (reason === 'manual' && !acquireTradeLock()) {
      return { success: false, error: 'Transaction already processing' };
    }

    try {
      const currentPriceInfo = getTokenPrice(pos.tokenAddress);
      const currentPriceSol = currentPriceInfo?.priceSol ?? pos.entryPriceSol;

      const backendOk = isBackendKnownAvailable() ?? (await probeBackendHealth());
      if (backendOk && getSessionToken()) {
        const res = await apiExecuteSell({
          positionId,
          sellPercent,
          slippagePercent,
          reason,
          currentPriceSol,
          solUsdPrice: solUsdtPrice,
        });

        if (res.ok && res.data) {
          applyServerUserPayload(res.data);
          const { pnlSol, pnlPercent, tokensToSell, netSol } = res.data;
          if (reason === 'take_profit') {
            confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } });
            addToast('tp', 'Take Profit Triggered!', `Auto-sold ${pos.tokenSymbol} for ${formatCurrency(pnlSol, { showSign: true })} (+${pnlPercent.toFixed(1)}%)`);
          } else if (reason === 'stop_loss') {
            addToast('sl', 'Stop Loss Triggered', `Auto-sold ${pos.tokenSymbol} at ${pnlPercent.toFixed(1)}% to preserve capital`);
          } else {
            addToast('sell', t('sellSuccessful'), `${pos.tokenName} ($${pos.tokenSymbol}) ${t('tokenSoldSuccess')}`, {
              tokenSymbol: pos.tokenSymbol,
              tokenName: pos.tokenName,
              tradeType: 'SELL',
              amountText: `${tokensToSell.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${pos.tokenSymbol} (${formatCurrency(netSol)})`,
            });
          }
          return { success: true };
        }
        if (!res.isMissingBackend) {
          if (reason === 'manual') {
            addToast('error', 'Sell Failed', res.error || 'Failed to execute simulated sell.');
          }
          return { success: false, error: res.error || 'Sell failed' };
        }
      }

      const localRes = executeSellLocal(user, pos, sellPercent, slippagePercent, reason);
      return localRes;
    } finally {
      if (reason === 'manual') {
        releaseTradeLock();
      }
    }
  };

  // Update TP/SL settings for an open position
  const updatePositionTpSl = async (
    positionId: string,
    tpConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    slConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number }
  ) => {
    if (!user) return;
    const backendOk = isBackendKnownAvailable() ?? (await probeBackendHealth());
    if (backendOk && getSessionToken()) {
      const res = await apiUpdateTpSl(positionId, tpConfig, slConfig);
      if (res.ok && res.data) {
        applyServerUserPayload(res.data);
        addToast('info', 'TP/SL Updated', 'Automated targets successfully configured.');
        return;
      }
      if (!res.isMissingBackend) {
        addToast('error', 'Update Failed', res.error || 'Could not save TP/SL targets.');
        return;
      }
    }

    const updated = positions.map(p =>
      p.id === positionId
        ? {
            ...p,
            tpEnabled: tpConfig.enabled,
            tpType: tpConfig.type,
            tpValue: tpConfig.value,
            tpTriggerPriceSol: tpConfig.triggerPriceSol,
            slEnabled: slConfig.enabled,
            slType: slConfig.type,
            slValue: slConfig.value,
            slTriggerPriceSol: slConfig.triggerPriceSol,
          }
        : p
    );
    setPositions(updated);
    saveLocalPositionsForUser(user.id, updated);
    addToast('info', 'TP/SL Updated', 'Automated targets successfully configured.');
  };

  // Automated TP/SL Monitoring Engine
  const autoClosingRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!user) return;
    const openPositions = positions.filter(p => p.status === 'open');
    if (openPositions.length === 0) return;

    openPositions.forEach(pos => {
      if (autoClosingRef.current.has(pos.id)) return;
      const priceInfo = getTokenPrice(pos.tokenAddress);
      if (!priceInfo || priceInfo.isStale) return;
      const currentPriceSol = priceInfo.priceSol;

      if (pos.tpEnabled && pos.tpTriggerPriceSol > 0 && currentPriceSol >= pos.tpTriggerPriceSol) {
        autoClosingRef.current.add(pos.id);
        executeSell(pos.id, 100, 1.0, 'take_profit');
        return;
      }

      if (pos.slEnabled && pos.slTriggerPriceSol > 0 && currentPriceSol <= pos.slTriggerPriceSol) {
        autoClosingRef.current.add(pos.id);
        executeSell(pos.id, 100, 1.0, 'stop_loss');
        return;
      }
    });
  }, [tokenPrices, positions, user, getTokenPrice]);

  // Calculations for Portfolio PNL
  const { investedSol, realizedPnlSol, unrealizedPnlSol, totalPnlSol, totalPnlPercent } = useMemo(() => {
    const openPositions = positions.filter(p => p.status === 'open');
    const closedPositions = positions.filter(p => p.status === 'closed');

    let totalInvested = 0;
    let totalUnrealized = 0;

    openPositions.forEach(p => {
      totalInvested += p.totalSolInvested;
      const currentPrice = getTokenPrice(p.tokenAddress)?.priceSol ?? p.entryPriceSol;
      const currentValue = p.amountTokens * currentPrice;
      const pnl = currentValue - p.totalSolInvested;
      totalUnrealized += pnl;
    });

    const sellTrades = trades.filter(tr => tr.type === 'sell');
    let totalRealized = 0;
    if (sellTrades.length > 0) {
      totalRealized = sellTrades.reduce((sum, tr) => sum + (tr.pnlSol || 0), 0);
    } else {
      totalRealized = closedPositions.reduce((sum, p) => sum + (p.realizedPnlSol || 0), 0);
    }

    const totalPnl = totalRealized + totalUnrealized;
    const initialSol = wallet.initialSolBalance || 100;
    const totalPct = (totalPnl / initialSol) * 100;

    return {
      investedSol: totalInvested,
      realizedPnlSol: totalRealized,
      unrealizedPnlSol: totalUnrealized,
      totalPnlSol: totalPnl,
      totalPnlPercent: totalPct,
    };
  }, [positions, trades, tokenPrices, wallet.initialSolBalance, getTokenPrice]);

  // Faucet
  const claimFaucet = async () => {
    if (!user) return;
    const backendOk = isBackendKnownAvailable() ?? (await probeBackendHealth());
    if (backendOk && getSessionToken()) {
      const res = await apiClaimFaucet();
      if (res.ok && res.data) {
        applyServerUserPayload(res.data);
        addToast('success', t('faucetButton'), t('faucetSuccess'));
        return;
      }
      if (!res.isMissingBackend) {
        addToast('error', 'Faucet Error', res.error || 'Could not claim demo SOL.');
        return;
      }
    }

    const updatedWallet: DemoWallet = {
      ...wallet,
      virtualSolBalance: Number((wallet.virtualSolBalance + 20).toFixed(4)),
      totalDepositedSol: wallet.totalDepositedSol + 20,
    };
    setWallet(updatedWallet);
    updateLocalWalletForUser(updatedWallet);
    addToast('success', t('faucetButton'), t('faucetSuccess'));
  };

  // Watchlist: Strictly User-Controlled & User-Isolated
  const isWatched = useCallback(
    (address: string) => watchlist.some(w => w.tokenAddress.toLowerCase() === address.toLowerCase()),
    [watchlist]
  );

  const toggleWatchlist = async (token: { address: string; name: string; symbol: string; logoUrl: string }) => {
    if (!user) return;
    const backendOk = isBackendKnownAvailable() ?? (await probeBackendHealth());
    if (backendOk && getSessionToken()) {
      const res = await apiToggleWatchlist(token);
      if (res.ok && res.data) {
        setWatchlist(res.data.items);
        if (res.data.action === 'added') {
          refreshMarketPrices([token.address]);
          addToast('success', t('addToWatchlist'), `$${token.symbol} ${t('addedToWatchlist')}.`);
        } else {
          addToast('info', t('removeFromWatchlist'), `$${token.symbol} ${t('removedFromWatchlist')}.`);
        }
        return;
      }
      if (!res.isMissingBackend) return;
    }

    const { items, action } = toggleLocalWatchlistToken(user.id, token);
    setWatchlist(items);
    if (action === 'added') {
      refreshMarketPrices([token.address]);
      addToast('success', t('addToWatchlist'), `$${token.symbol} ${t('addedToWatchlist')}.`);
    } else {
      addToast('info', t('removeFromWatchlist'), `$${token.symbol} ${t('removedFromWatchlist')}.`);
    }
  };

  // Announcements
  const addAnnouncement = async (titleEn: string, titleHa: string, contentEn: string, contentHa: string) => {
    const backendOk = isBackendKnownAvailable() ?? (await probeBackendHealth());
    if (backendOk) {
      const res = await apiAddAnnouncement({ titleEn, titleHa, contentEn, contentHa });
      if (res.ok && res.data?.announcement) {
        setAnnouncements(prev => [res.data!.announcement, ...prev]);
        addToast('success', 'Announcement Published', titleEn);
        return;
      }
      if (!res.isMissingBackend) {
        addToast('error', 'Failed', res.error || 'Could not publish announcement.');
        return;
      }
    }

    const ann: Announcement = {
      id: 'ann_' + Date.now(),
      title: titleEn,
      titleHa,
      content: contentEn,
      contentHa,
      date: new Date().toISOString().split('T')[0],
      category: 'announcement',
    };
    persistLocalAnnouncement(ann);
    setAnnouncements(prev => [ann, ...prev]);
    addToast('success', 'Announcement Published', titleEn);
  };

  // Local Auth Helpers (never overwrite existing users; hash passwords securely)
  const signUpLocal = (username: string, email: string, pass: string) => {
    const users = getLocalAllUsers();
    const cleanUser = username.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (users.some(u => u.username.toLowerCase() === cleanUser.toLowerCase())) {
      return { success: false, error: 'Username is already taken. Please choose another.' };
    }
    if (users.some(u => u.email.toLowerCase() === cleanEmail)) {
      return { success: false, error: 'An account with this email already exists.' };
    }

    const newUser: User = {
      id: 'user_' + Date.now(),
      username: cleanUser,
      email: cleanEmail,
      passwordHash: hashPassword(pass),
      referralCode: generateReferralCode(cleanUser),
      createdAt: Date.now(),
      isAdmin: false,
    };

    users.push(newUser);
    localStorage.setItem('dexondemo_users_v2', JSON.stringify(users));
    persistLocalCurrentUser(newUser);
    setUserState(newUser);

    const initialWallet: DemoWallet = {
      userId: newUser.id,
      virtualSolBalance: 100.0,
      initialSolBalance: 100.0,
      totalDepositedSol: 0,
      totalTradesCount: 0,
    };
    updateLocalWalletForUser(initialWallet);
    setWallet(initialWallet);
    setPositions([]);
    setTrades([]);
    setWatchlist([]);
    setActiveTab('dashboard');
    addToast('success', t('authSuccess'), t('initialSolGift'));
    setAuthModalOpen(false);
    return { success: true };
  };

  const signInLocal = (identifier: string, pass: string) => {
    const users = getLocalAllUsers();
    const clean = identifier.trim().toLowerCase();
    const matched = users.find(
      u =>
        (u.username.toLowerCase() === clean || u.email.toLowerCase() === clean) &&
        u.passwordHash === hashPassword(pass)
    );
    if (!matched) {
      return { success: false, error: t('authErrorInvalid') };
    }
    hydrateFromLocalUser(matched);
    setActiveTab('dashboard');
    addToast('success', t('authSuccess'), `Logged in as ${matched.username}`);
    setAuthModalOpen(false);
    return { success: true };
  };

  // Auth Functions (Supabase PostgreSQL / Server SQLite + Static Host Fallback only if no /api backend exists)
  const signUp = async (username: string, email: string, pass: string) => {
    const backendOk = await probeBackendHealth(true);
    setBackendReachable(backendOk);
    if (backendOk) {
      const res = await apiSignUp(username, email, pass);
      if (res.ok && res.data) {
        setSessionToken(res.data.token);
        setHasServerSession(true);
        setPushSetupError(null);
        applyServerUserPayload(res.data);
        setActiveTab('dashboard');
        addToast('success', t('authSuccess'), t('initialSolGift'));
        setAuthModalOpen(false);
        await syncBrowserPushStatus();
        await refreshTrackerState(false);
        return { success: true };
      }
      if (!res.isMissingBackend) {
        return { success: false, error: res.error || 'Registration failed.' };
      }
    } else {
      const diag = getBackendHealthDiagnostics();
      if (diag?.reachable) {
        return {
          success: false,
          error:
            diag.error ||
            'Backend configuration incomplete. Check SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and /supabase/schema.sql.',
        };
      }
    }

    return signUpLocal(username, email, pass);
  };

  const signIn = async (identifier: string, pass: string) => {
    const backendOk = await probeBackendHealth(true);
    setBackendReachable(backendOk);
    if (backendOk) {
      const res = await apiLogin(identifier, pass);
      if (res.ok && res.data) {
        setSessionToken(res.data.token);
        setHasServerSession(true);
        setPushSetupError(null);
        applyServerUserPayload(res.data);
        setActiveTab('dashboard');
        addToast('success', t('authSuccess'), `Logged in as ${res.data.user.username}`);
        setAuthModalOpen(false);
        await syncBrowserPushStatus();
        await refreshTrackerState(false);
        return { success: true };
      }

      if (!res.isMissingBackend && res.status === 401) {
        const clean = identifier.trim().toLowerCase();
        const localUsers = getLocalAllUsers();
        const localMatch = localUsers.find(
          u =>
            (u.username.toLowerCase() === clean || u.email.toLowerCase() === clean) &&
            u.passwordHash === hashPassword(pass)
        );
        if (localMatch) {
          const migrated = await apiMigrateLocalIfNeeded({
            force: true,
            preferredCurrentUserId: localMatch.id,
          });
          if (migrated && migrated.token && migrated.user) {
            setSessionToken(migrated.token);
            setHasServerSession(true);
            setPushSetupError(null);
            applyServerUserPayload(migrated);
            setActiveTab('dashboard');
            addToast('success', t('authSuccess'), `Logged in as ${migrated.user.username}`);
            setAuthModalOpen(false);
            await syncBrowserPushStatus();
            await refreshTrackerState(false);
            return { success: true };
          }
          const retry = await apiLogin(identifier, pass);
          if (retry.ok && retry.data) {
            setSessionToken(retry.data.token);
            setHasServerSession(true);
            setPushSetupError(null);
            applyServerUserPayload(retry.data);
            setActiveTab('dashboard');
            addToast('success', t('authSuccess'), `Logged in as ${retry.data.user.username}`);
            setAuthModalOpen(false);
            await syncBrowserPushStatus();
            await refreshTrackerState(false);
            return { success: true };
          }
        }
        return { success: false, error: res.error || t('authErrorInvalid') };
      }

      if (!res.isMissingBackend) {
        return { success: false, error: res.error || t('authErrorInvalid') };
      }
    } else {
      const diag = getBackendHealthDiagnostics();
      if (diag?.reachable) {
        return {
          success: false,
          error:
            diag.error ||
            'Backend database is not configured yet. Check SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and /supabase/schema.sql.',
        };
      }
    }

    return signInLocal(identifier, pass);
  };

  const signOut = async () => {
    const backendOk = isBackendKnownAvailable() ?? (await probeBackendHealth());
    if (backendOk && getSessionToken()) {
      await apiLogout();
    }
    setSessionToken(null);
    setHasServerSession(false);
    setPushSetupError(null);
    persistLocalCurrentUser(null);
    setUserState(null);
    setWallet(EMPTY_WALLET);
    setPositions([]);
    setTrades([]);
    setWatchlist([]);
    setTrackedTokens([]);
    setMarketCapAlerts([]);
    setTriggeredAlerts([]);
    setNotificationLogs([]);
    setPushSubscriptionCount(0);
    setBackendActiveEndpointHashes([]);
    setLocalPushEndpointHash(null);
    setTrackerDiagnostics(null);
    setActiveTab('dashboard');
    addToast('info', 'Logged Out', 'You have been logged out.');
  };

  const resetPassword = async (email: string, newPass: string) => {
    const backendOk = isBackendKnownAvailable() ?? (await probeBackendHealth());
    if (backendOk) {
      const res = await apiResetPassword(email, newPass);
      if (res.ok) {
        addToast('success', 'Password Reset Successful', 'Please log in with your new password.');
        return { success: true };
      }
      if (!res.isMissingBackend) {
        return { success: false, error: res.error || 'Password reset failed.' };
      }
    }

    const users = getLocalAllUsers();
    const cleanEmail = email.trim().toLowerCase();
    const userIndex = users.findIndex(u => u.email.toLowerCase() === cleanEmail);
    if (userIndex === -1) {
      return { success: false, error: 'No account registered with this email.' };
    }
    users[userIndex].passwordHash = hashPassword(newPass);
    localStorage.setItem('dexondemo_users_v2', JSON.stringify(users));
    addToast('success', 'Password Reset Successful', 'Please log in with your new password.');
    return { success: true };
  };

  const resetSimulator = async () => {
    if (!user) return;
    const backendOk = isBackendKnownAvailable() ?? (await probeBackendHealth());
    if (backendOk && getSessionToken()) {
      const res = await apiResetWallet();
      if (res.ok && res.data) {
        applyServerUserPayload(res.data);
        addToast('info', 'Simulator Reset', 'Positions and balances have been reset to 100 SOL.');
        return;
      }
      if (!res.isMissingBackend) {
        addToast('error', 'Reset Failed', res.error || 'Could not reset simulator.');
        return;
      }
    }

    saveLocalPositionsForUser(user.id, []);
    const allTrades = JSON.parse(localStorage.getItem('dexondemo_trades_v2') || '[]').filter(
      (tr: TradeOrder) => tr.userId !== user.id
    );
    localStorage.setItem('dexondemo_trades_v2', JSON.stringify(allTrades));
    const allWl = JSON.parse(localStorage.getItem('dexondemo_watchlist_v2') || '{}');
    allWl[user.id] = [];
    localStorage.setItem('dexondemo_watchlist_v2', JSON.stringify(allWl));

    const resetW: DemoWallet = {
      userId: user.id,
      virtualSolBalance: 100.0,
      initialSolBalance: 100.0,
      totalDepositedSol: 0,
      totalTradesCount: 0,
    };
    updateLocalWalletForUser(resetW);
    setWallet(resetW);
    setPositions([]);
    setTrades([]);
    setWatchlist([]);
    addToast('info', 'Simulator Reset', 'Positions and balances have been reset to 100 SOL.');
  };

  // Token Tracker Actions
  const lookupTrackerToken = async (ca: string) => {
    const res = await apiLookupTrackerToken(ca);
    if (res.ok && res.data?.token) {
      return { token: res.data.token };
    }
    return { error: res.error || 'Could not fetch Solana token metadata.' };
  };

  const addTrackedToken = async (ca: string) => {
    const res = await apiAddTrackedToken(ca);
    if (res.ok && res.data) {
      applyTrackerState(res.data);
      const added = res.data.trackedTokens.find(tk => tk.id === res.data!.trackedTokenId);
      addToast(
        'success',
        'Token Added to Tracker',
        added ? `Monitoring ${added.tokenName} ($${added.tokenSymbol}) live Market Cap.` : 'Token tracked.'
      );
      return { success: true, trackedTokenId: res.data.trackedTokenId };
    }
    const errMsg = res.error || 'Failed to add token to tracker.';
    addToast('error', 'Tracker Error', errMsg);
    return { success: false, error: errMsg };
  };

  const toggleTrackedTokenPause = async (id: string, isPaused: boolean) => {
    const res = await apiUpdateTrackedTokenPause(id, isPaused);
    if (res.ok && res.data) {
      applyTrackerState(res.data);
      addToast('info', isPaused ? 'Tracking Paused' : 'Tracking Resumed', isPaused ? 'Alerts are paused for this token.' : 'Live Market Cap monitoring resumed.');
    } else if (res.error) {
      addToast('error', 'Update Failed', res.error);
    }
  };

  const removeTrackedToken = async (id: string) => {
    const res = await apiRemoveTrackedToken(id);
    if (res.ok && res.data) {
      applyTrackerState(res.data);
      addToast('info', 'Token Removed', 'Token and its alerts removed from tracker.');
    } else if (res.error) {
      addToast('error', 'Remove Failed', res.error);
    }
  };

  const createMarketCapAlert = async (params: {
    trackedTokenId: string;
    targetMarketCapUsd: number;
    direction: AlertDirection;
    alreadyMetMode?: 'trigger_now' | 'wait_for_recross';
  }) => {
    const res = await apiCreateMarketCapAlert(params);
    if (res.ok && res.data) {
      applyTrackerState(res.data);
      const diagRes = await apiGetTrackerDiagnostics();
      if (diagRes.ok && diagRes.data) setTrackerDiagnostics(diagRes.data);

      if (res.data.triggeredImmediately) {
        const delivered = res.data.pushResult?.delivered || 0;
        addToast(
          'success',
          'Market Cap Target Reached!',
          delivered > 0
            ? `Alert triggered immediately and push delivered to ${delivered} device(s).`
            : 'Alert triggered immediately at current Market Cap. Check Delivery Logs for push status.'
        );
      } else if (res.data.alreadyPassed) {
        addToast(
          'info',
          'Waiting for Pullback & Re-cross',
          'Current Market Cap is already past this target. Alert will fire when Market Cap crosses back and reaches it again.'
        );
      } else {
        addToast('success', 'Market Cap Alert Armed', 'You will receive a push notification when this target is crossed.');
      }
      return {
        success: true,
        alreadyPassed: res.data.alreadyPassed,
        triggeredImmediately: res.data.triggeredImmediately,
      };
    }
    const errMsg = res.error || 'Failed to create alert.';
    addToast('error', 'Alert Error', errMsg);
    return { success: false, error: errMsg };
  };

  const updateMarketCapAlert = async (
    id: string,
    params: {
      targetMarketCapUsd?: number;
      direction?: AlertDirection;
      action?: 'rearm' | 'pause' | 'resume' | 'trigger_now';
      alreadyMetMode?: 'trigger_now' | 'wait_for_recross';
    }
  ) => {
    const res = await apiUpdateMarketCapAlert(id, params);
    if (res.ok && res.data) {
      applyTrackerState(res.data);
      const diagRes = await apiGetTrackerDiagnostics();
      if (diagRes.ok && diagRes.data) setTrackerDiagnostics(diagRes.data);

      if (res.data.triggeredImmediately) {
        const delivered = res.data.pushResult?.delivered || 0;
        addToast(
          'success',
          'Market Cap Alert Triggered!',
          delivered > 0
            ? `Notification delivered to ${delivered} device(s).`
            : 'Alert triggered at current Market Cap.'
        );
      } else {
        const label =
          params.action === 'rearm'
            ? 'Alert Re-armed'
            : params.action === 'pause'
            ? 'Alert Paused'
            : params.action === 'resume'
            ? 'Alert Resumed'
            : 'Alert Updated';
        addToast('info', label, 'Market Cap alert settings saved.');
      }
      return { success: true, triggeredImmediately: res.data.triggeredImmediately };
    }
    const errMsg = res.error || 'Failed to update alert.';
    addToast('error', 'Update Failed', errMsg);
    return { success: false, error: errMsg };
  };

  const deleteMarketCapAlert = async (id: string) => {
    const res = await apiDeleteMarketCapAlert(id);
    if (res.ok && res.data) {
      applyTrackerState(res.data);
      addToast('info', 'Alert Deleted', 'Market Cap alert removed.');
    } else if (res.error) {
      addToast('error', 'Delete Failed', res.error);
    }
  };

  // Android / Browser Web Push Registration & Backend-Confirmed Subscription
  const enablePushNotifications = async (): Promise<{ success: boolean; error?: string }> => {
    setPushSetupError(null);
    if (!pushSupported) {
      const msg =
        'Push notifications require a supported HTTPS browser (Chrome / Edge / Android Chrome PWA).';
      setPushSetupError(msg);
      addToast('error', 'Push Unsupported', msg);
      return { success: false, error: msg };
    }

    setIsPushWorking(true);
    try {
      // 1. Verify live backend server health
      const backendOk = await probeBackendHealth(true);
      setBackendReachable(backendOk);
      const diag = getBackendHealthDiagnostics();
      if (!backendOk) {
        const msg =
          diag?.reachable && diag.missingEnv?.length
            ? `Vercel API reached, but setup is incomplete. Missing env vars: ${diag.missingEnv.join(', ')}. ${diag.error || ''}`
            : diag?.reachable && diag.error
            ? diag.error
            : 'Backend API (/api/*) is unreachable on this URL. Check /api/health and Vercel Serverless deployment.';
        setPushSetupError(msg);
        addToast('error', diag?.reachable ? 'Backend Config Required' : 'Backend Unreachable', msg);
        return { success: false, error: msg };
      }

      // 2. Ensure authenticated server session exists
      let token = getSessionToken();
      if (!token && user) {
        const recovered = await apiMigrateLocalIfNeeded({
          force: true,
          preferredCurrentUserId: user.id,
        });
        if (recovered && recovered.user) {
          applyServerUserPayload(recovered);
        }
        token = getSessionToken();
      }
      setHasServerSession(Boolean(token));
      if (!token) {
        const msg =
          'Your server session is missing or expired. Please sign in again so push alerts can be securely bound to your account.';
        setPushSetupError(msg);
        addToast('error', 'Sign In Required', msg);
        setAuthModalOpen(true);
        return { success: false, error: msg };
      }

      // 3. Request Notification permission (detect iframe restrictions cleanly)
      let permission: NotificationPermission;
      try {
        permission = await Notification.requestPermission();
      } catch (permErr: any) {
        const msg = isInIframe
          ? 'Browser notifications are blocked inside embedded preview frames. Open DEX ON DEMO directly in a full Chrome tab or install the PWA to enable Push Alerts.'
          : permErr?.message || 'Could not request browser notification permission.';
        setPushSetupError(msg);
        addToast('error', 'Permission Blocked', msg);
        return { success: false, error: msg };
      }

      setPushPermission(permission);
      if (permission !== 'granted') {
        const msg =
          permission === 'denied'
            ? isInIframe
              ? 'Notifications are blocked inside this embedded preview frame. Open DEX ON DEMO in a full Android/desktop Chrome tab and allow notifications.'
              : 'Notification permission is blocked. Open Chrome Site Settings → Notifications and allow DEX ON DEMO.'
            : 'Notification permission prompt was dismissed.';
        setPushSetupError(msg);
        addToast('error', 'Permission Needed', msg);
        return { success: false, error: msg };
      }

      // 4. Register Service Worker and await activation
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;

      // 5. Retrieve backend VAPID public key
      const keyRes = await apiGetVapidPublicKey();
      if (keyRes.status === 401 && !keyRes.isMissingBackend) {
        setSessionToken(null);
        setHasServerSession(false);
        const msg = 'Your server session expired. Please sign in again to activate Push Alerts.';
        setPushSetupError(msg);
        addToast('error', 'Session Expired', msg);
        setAuthModalOpen(true);
        return { success: false, error: msg };
      }
      if (!keyRes.ok || !keyRes.data?.publicKey) {
        const msg = keyRes.error || 'Could not retrieve server VAPID push key.';
        setPushSetupError(msg);
        addToast('error', 'Push Setup Failed', msg);
        return { success: false, error: msg };
      }

      // 6. Verify existing subscription matches current VAPID key; re-subscribe if mismatched
      let sub = await reg.pushManager.getSubscription();
      if (sub && !areApplicationServerKeysEqual(sub.options?.applicationServerKey, keyRes.data.publicKey)) {
        try {
          await sub.unsubscribe();
        } catch {
          // Proceed to re-subscribe cleanly
        }
        sub = null;
      }

      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyRes.data.publicKey),
        });
      }

      // 7. Persist subscription on server and verify backend confirmation before marking Enabled
      const subRes = await apiSubscribePush(sub.toJSON());
      if (!subRes.ok || !subRes.data || subRes.data.pushSubscriptionCount <= 0) {
        const msg = subRes.error || 'Backend did not confirm push subscription storage.';
        setPushSetupError(msg);
        addToast('error', 'Push Registration Error', msg);
        return { success: false, error: msg };
      }

      const subEndpointHash = await hashPushEndpointClient(sub.endpoint);
      const confirmedHashes =
        subRes.data.activeEndpointHashes || (subEndpointHash ? [subEndpointHash] : []);
      if (!subEndpointHash || !confirmedHashes.includes(subEndpointHash)) {
        const msg = 'Server could not verify this device subscription endpoint.';
        setPushSetupError(msg);
        addToast('error', 'Verification Error', msg);
        return { success: false, error: msg };
      }

      setLocalPushEndpoint(sub.endpoint);
      setLocalPushEndpointHash(subEndpointHash);
      setPushSubscriptionCount(subRes.data.pushSubscriptionCount);
      setBackendActiveEndpointHashes(confirmedHashes);
      setPushSetupError(null);
      await refreshTrackerState(false);

      addToast(
        'success',
        'Push Alerts Enabled 🚀',
        'Verified with backend server. Market Cap alerts will deliver even when the app is closed.'
      );
      return { success: true };
    } catch (err: any) {
      const rawMsg = err?.message || 'Could not enable Web Push on this browser/device.';
      const msg =
        isInIframe && /permission|denied|blocked|push/i.test(rawMsg)
          ? `${rawMsg} Open DEX ON DEMO in a standalone Chrome tab or installed PWA.`
          : rawMsg;
      setPushSetupError(msg);
      addToast('error', 'Push Activation Failed', msg);
      return { success: false, error: msg };
    } finally {
      setIsPushWorking(false);
    }
  };

  const disablePushNotifications = async () => {
    setIsPushWorking(true);
    setPushSetupError(null);
    try {
      let endpoint: string | undefined = localPushEndpoint || undefined;
      if (pushSupported) {
        const reg = await navigator.serviceWorker.getRegistration('/');
        const sub = await reg?.pushManager.getSubscription();
        if (sub) {
          endpoint = sub.endpoint;
          await sub.unsubscribe();
        }
      }
      setLocalPushEndpoint(null);
      setLocalPushEndpointHash(null);
      const res = await apiUnsubscribePush(endpoint);
      if (res.ok && res.data) {
        setPushSubscriptionCount(res.data.pushSubscriptionCount);
        setBackendActiveEndpointHashes(res.data.activeEndpointHashes || []);
      } else {
        setPushSubscriptionCount(0);
        setBackendActiveEndpointHashes([]);
      }
      const diagRes = await apiGetTrackerDiagnostics();
      if (diagRes.ok && diagRes.data) setTrackerDiagnostics(diagRes.data);
      addToast('info', 'Push Disabled', 'This device has been unsubscribed from Market Cap push notifications.');
    } finally {
      setIsPushWorking(false);
    }
  };

  const sendTestPushNotification = async (): Promise<{ success: boolean; error?: string }> => {
    setIsPushWorking(true);
    setPushSetupError(null);
    try {
      const res = await apiSendTestPush(localPushEndpoint || undefined);
      if (res.ok && res.data) {
        applyTrackerState(res.data);
        if (res.data.success) {
          addToast('success', 'Test Push Sent 🚀', 'Check your device notification shade!');
          return { success: true };
        }
        const errMsg = res.data.error || 'Push endpoint rejected test delivery. Check Push Delivery Logs below.';
        setPushSetupError(errMsg);
        addToast('error', 'Delivery Issue', errMsg);
        return { success: false, error: errMsg };
      }
      const msg = res.error || 'Could not send test notification.';
      setPushSetupError(msg);
      addToast('error', 'Test Push Failed', msg);
      return { success: false, error: msg };
    } finally {
      setIsPushWorking(false);
    }
  };

  return (
    <AppContext.Provider
      value={{
        user,
        isAuthHydrating,
        wallet,
        language,
        setLanguage,
        currency,
        setCurrency,
        solUsdtPrice,
        formatCurrency,
        toCurrentCurrency,
        fromCurrentCurrency,
        t,
        activeTab,
        setActiveTab,
        selectedToken,
        setSelectedToken,
        loadTokenByAddress,
        openTokenInTrade,
        positions,
        trades,
        investedSol,
        realizedPnlSol,
        unrealizedPnlSol,
        totalPnlSol,
        totalPnlPercent,
        isProcessingTrade,
        executeBuy,
        executeSell,
        updatePositionTpSl,
        claimFaucet,
        watchlist,
        isWatched,
        toggleWatchlist,
        announcements,
        addAnnouncement,
        trackedTokens,
        marketCapAlerts,
        triggeredAlerts,
        notificationLogs,
        pushSubscriptionCount,
        trackerMonitorConfig,
        trackerDiagnostics,
        isTrackerLoading,
        isRefreshingTracker,
        selectedTrackerCa,
        setSelectedTrackerCa,
        refreshTrackerState,
        lookupTrackerToken,
        addTrackedToken,
        toggleTrackedTokenPause,
        removeTrackedToken,
        createMarketCapAlert,
        updateMarketCapAlert,
        deleteMarketCapAlert,
        pushSupported,
        pushPermission,
        isPushSubscribed,
        isPushWorking,
        backendReachable,
        hasServerSession,
        isInIframe,
        pushSetupError,
        localPushEndpoint,
        enablePushNotifications,
        disablePushNotifications,
        sendTestPushNotification,
        signUp,
        signIn,
        signOut,
        resetPassword,
        authModalOpen,
        setAuthModalOpen,
        referralModalOpen,
        setReferralModalOpen,
        adminModalOpen,
        setAdminModalOpen,
        pnlModalPosition,
        setPnlModalPosition,
        editTpSlPosition,
        setEditTpSlPosition,
        tokenPrices,
        getTokenPrice,
        lastPriceSyncAt,
        isRefreshingPrices,
        marketDataStale,
        refreshMarketPrices,
        toasts,
        addToast,
        removeToast,
        resetSimulator,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
