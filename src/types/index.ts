export type Language = 'en' | 'ha';
export type Currency = 'SOL' | 'USDT';

export interface User {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  referralCode: string;
  referredBy?: string;
  createdAt: number;
  isAdmin?: boolean;
}

export interface DemoWallet {
  userId: string;
  virtualSolBalance: number; // Initially 100 SOL
  initialSolBalance: number; // 100 SOL
  totalDepositedSol: number; // Extra test SOL requested
  totalTradesCount: number;
}

export type TpSlType = 'percentage' | 'marketCap';

export interface WatchlistItem {
  userId: string;
  tokenAddress: string;
  tokenName: string;
  tokenSymbol: string;
  tokenLogo: string;
  addedAt: number;
}

export interface TokenLivePrice {
  priceSol: number;
  priceUsd: number;
  marketCapUsd: number;
  liquidityUsd: number;
  volume24hUsd: number;
  change24h: number;
  lastUpdated: number;
  isStale: boolean;
}

export interface Position {
  id: string;
  userId: string;
  tokenAddress: string;
  tokenSymbol: string;
  tokenName: string;
  tokenLogo: string;
  amountTokens: number;
  totalTokensBought?: number;
  entryPriceSol: number;
  entryPriceUsd: number;
  entryMarketCapUsd: number;
  totalSolInvested: number;
  entryTimestamp: number;
  lastPriceUpdatedAt?: number;
  
  // Take Profit settings
  tpEnabled: boolean;
  tpType: TpSlType;
  tpValue: number; // e.g. 50 for +50%, or exact target MCap in USD
  tpTriggerPriceSol: number;
  
  // Stop Loss settings
  slEnabled: boolean;
  slType: TpSlType;
  slValue: number; // e.g. 20 for -20%, or exact target MCap in USD
  slTriggerPriceSol: number;
  
  status: 'open' | 'closed';
  closePriceSol?: number;
  closeTimestamp?: number;
  closeReason?: 'manual' | 'take_profit' | 'stop_loss';
  realizedPnlSol?: number;
  realizedPnlPercent?: number;
}

export interface TokenPnlData {
  tokenAddress: string;
  tokenSymbol: string;
  tokenName: string;
  tokenLogo: string;
  tokenDescription?: string;
  numTrades: number;
  status: 'OPEN' | 'CLOSED';
  entryPriceSol: number;
  entryPriceUsd: number;
  entryMarketCapUsd?: number;
  currentPriceSol: number;
  currentPriceUsd: number;
  currentMarketCapUsd?: number;
  lastUpdated?: number;
  isStale?: boolean;
  quantityBought: number;
  currentHolding: number;
  totalInvestedSol: number;
  currentValueSol: number;
  pnlSol: number;
  pnlUsd: number;
  pnlPercent: number;
  positionId?: string;
  openPosition?: Position;
}

export interface TradeOrder {
  id: string;
  userId: string;
  type: 'buy' | 'sell';
  tokenAddress: string;
  tokenSymbol: string;
  tokenName: string;
  tokenLogo: string;
  solAmount: number;
  tokenAmount: number;
  priceSol: number;
  priceUsd: number;
  slippagePercent: number;
  feeSol: number;
  timestamp: number;
  triggerReason?: 'manual' | 'take_profit' | 'stop_loss';
  pnlSol?: number;
  pnlPercent?: number;
}

export interface TokenMarketData {
  address: string;
  symbol: string;
  name: string;
  logoUrl: string;
  priceUsd: number;
  priceSol: number;
  liquidityUsd: number;
  marketCapUsd: number;
  volume24hUsd: number;
  priceChange24h: number;
  pairAddress?: string;
  dexId?: string;
  pairCreatedAt?: number;
  ageDays?: number;
}

export interface Announcement {
  id: string;
  title: string;
  titleHa: string;
  content: string;
  contentHa: string;
  date: string;
  category: 'update' | 'announcement' | 'alert';
  isPinned?: boolean;
}

export type MarketCapSource = 'marketCap' | 'fdv' | 'unavailable';
export type AlertDirection = 'rises_to' | 'falls_to';
export type AlertStatus = 'active' | 'triggered' | 'paused';
export type TokenDataStatus = 'live' | 'delayed' | 'unavailable';

export interface TrackerLookupSnapshot {
  tokenAddress: string;
  name: string;
  symbol: string;
  logoUrl: string;
  priceUsd: number;
  priceSol: number;
  marketCapUsd: number;
  fdvUsd: number;
  marketCapSource: MarketCapSource;
  liquidityUsd: number;
  volume24hUsd: number;
  priceChange24h: number;
  fetchedAt: number;
}

export interface TrackedToken {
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
  isPaused: boolean;
  dataStatus: TokenDataStatus;
  lastMarketDataAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface MarketCapAlert {
  id: string;
  userId: string;
  trackedTokenId: string;
  tokenAddress: string;
  tokenName: string;
  tokenSymbol: string;
  targetMarketCapUsd: number;
  direction: AlertDirection;
  status: AlertStatus;
  alreadyPassedAtCreation: boolean;
  lastObservedMarketCapUsd: number | null;
  triggeredMarketCapUsd: number | null;
  triggeredAt: number | null;
  notificationStatus: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface TriggeredAlert {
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
  notificationStatus: string;
  deliverySummary?: string;
}

export interface NotificationDeliveryLog {
  id: string;
  alertId?: string;
  triggeredAlertId?: string;
  tokenAddress: string;
  tokenSymbol: string;
  title: string;
  body: string;
  status: string;
  httpStatus?: number;
  errorMessage?: string;
  createdAt: number;
}

export interface TrackerMonitorConfig {
  pollIntervalMs: number;
  lastCycleAt: number | null;
  lastCycleStatus: 'idle' | 'ok' | 'rate_limited' | 'error';
  lastCycleCheckedTokens?: number;
  lastCycleTriggeredAlerts?: number;
  lastCycleDeliveredPush?: number;
  lastCycleFailedPush?: number;
  lastCycleDurationMs?: number | null;
  userDeliveredCount?: number;
  userFailedCount?: number;
  vapidSource?: 'env' | 'sqlite';
  vapidConfigured?: boolean;
  cronConfigured?: boolean;
  executionMode?: 'vercel-cron' | 'server-interval';
}

export interface TrackerDiagnostics {
  lastCycleAt: number | null;
  lastCycleStatus: 'idle' | 'ok' | 'rate_limited' | 'error';
  checkedTokensCount: number;
  alertsTriggeredCount: number;
  notificationsDeliveredCount: number;
  notificationsFailedCount: number;
  lastCycleDurationMs: number | null;
  activePushSubscriptionsCount: number;
  userTotals: {
    trackedTokens: number;
    activeAlerts: number;
    triggeredAlerts: number;
    deliveredNotifications: number;
    failedNotifications: number;
    noSubscriptionEvents: number;
    activePushSubscriptions: number;
  };
  executionMode: 'vercel-cron' | 'server-interval';
  pollIntervalMs: number;
  vapidConfigured: boolean;
  cronConfigured: boolean;
  generatedAt: number;
}

export interface TrackerState {
  trackedTokens: TrackedToken[];
  alerts: MarketCapAlert[];
  triggeredAlerts: TriggeredAlert[];
  deliveryLogs: NotificationDeliveryLog[];
  pushSubscriptionCount: number;
  activeEndpointHashes?: string[];
  monitorConfig: TrackerMonitorConfig;
}

export interface NotificationToast {
  id: string;
  type: 'success' | 'error' | 'info' | 'tp' | 'sl' | 'buy' | 'sell';
  title: string;
  message: string;
  tokenSymbol?: string;
  tokenName?: string;
  tradeType?: 'BUY' | 'SELL';
  amountText?: string;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  realizedPnlSol: number;
  pnlPercent: number;
  sellTradesCount: number;
  winRate: number;
  isCurrentUser: boolean;
}

export interface LeaderboardResponse {
  leaderboard: LeaderboardEntry[];
  totalRankedTraders: number;
  currentUserRank: LeaderboardEntry | null;
  generatedAt: number;
}

