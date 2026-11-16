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

export interface LeaderboardTrader {
  rank: number;
  username: string;
  referralCode: string;
  totalPnlSol: number;
  totalPnlPercent: number;
  winRatePercent: number;
  completedTrades?: number;
  totalTrades: number;
  isCurrentUser?: boolean;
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
