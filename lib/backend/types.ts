export type MarketCapSource = 'marketCap' | 'fdv' | 'unavailable';
export type AlertDirection = 'rises_to' | 'falls_to';

export interface DbUserRow {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  referral_code: string;
  referred_by: string | null;
  created_at: number;
  is_admin: boolean;
}

export interface DbWalletRow {
  user_id: string;
  virtual_sol_balance: number;
  initial_sol_balance: number;
  total_deposited_sol: number;
  total_trades_count: number;
}

export interface DbPositionRow {
  id: string;
  user_id: string;
  token_address: string;
  token_symbol: string;
  token_name: string;
  token_logo: string;
  amount_tokens: number;
  total_tokens_bought: number;
  entry_price_sol: number;
  entry_price_usd: number;
  entry_market_cap_usd: number;
  total_sol_invested: number;
  entry_timestamp: number;
  last_price_updated_at: number | null;
  tp_enabled: boolean;
  tp_type: string;
  tp_value: number;
  tp_trigger_price_sol: number;
  sl_enabled: boolean;
  sl_type: string;
  sl_value: number;
  sl_trigger_price_sol: number;
  status: string;
  close_price_sol: number | null;
  close_timestamp: number | null;
  close_reason: string | null;
  realized_pnl_sol: number | null;
  realized_pnl_percent: number | null;
}

export interface DbTradeRow {
  id: string;
  user_id: string;
  type: string;
  token_address: string;
  token_symbol: string;
  token_name: string;
  token_logo: string;
  sol_amount: number;
  token_amount: number;
  price_sol: number;
  price_usd: number;
  slippage_percent: number;
  fee_sol: number;
  timestamp: number;
  trigger_reason: string | null;
  pnl_sol: number | null;
  pnl_percent: number | null;
}

export interface DbWatchlistRow {
  user_id: string;
  token_address: string;
  token_name: string;
  token_symbol: string;
  token_logo: string;
  added_at: number;
}

export interface DbAnnouncementRow {
  id: string;
  title: string;
  title_ha: string;
  content: string;
  content_ha: string;
  date: string;
  category: string;
  is_pinned: boolean;
}

export interface DbTrackedTokenRow {
  id: string;
  user_id: string;
  token_address: string;
  token_name: string;
  token_symbol: string;
  token_logo: string;
  current_market_cap_usd: number;
  fdv_usd: number;
  market_cap_source: string;
  price_usd: number;
  price_sol: number;
  liquidity_usd: number;
  volume_24h_usd: number;
  price_change_24h: number;
  is_paused: boolean;
  data_status: string;
  last_market_data_at: number | null;
  created_at: number;
  updated_at: number;
}

export interface DbMarketCapAlertRow {
  id: string;
  user_id: string;
  tracked_token_id: string;
  token_address: string;
  token_name: string;
  token_symbol: string;
  target_market_cap_usd: number;
  direction: string;
  status: string;
  already_passed_at_creation: boolean;
  last_observed_market_cap_usd: number | null;
  triggered_market_cap_usd: number | null;
  triggered_at: number | null;
  notification_status: string | null;
  created_at: number;
  updated_at: number;
}

export interface DbTriggeredAlertRow {
  id: string;
  alert_id: string;
  user_id: string;
  tracked_token_id: string;
  token_address: string;
  token_name: string;
  token_symbol: string;
  target_market_cap_usd: number;
  direction: string;
  triggered_market_cap_usd: number;
  triggered_at: number;
  notification_status: string;
  delivery_summary: string | null;
}

export interface DbPushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string;
  is_active: boolean;
  created_at: number;
  updated_at: number;
  last_success_at: number | null;
  last_error: string | null;
}

export interface DbDeliveryLogRow {
  id: string;
  user_id: string;
  alert_id: string | null;
  triggered_alert_id: string | null;
  subscription_id: string | null;
  token_address: string;
  token_symbol: string;
  title: string;
  body: string;
  status: string;
  http_status: number | null;
  error_message: string | null;
  created_at: number;
}

export type DbNotificationSubscriptionRow = DbPushSubscriptionRow;

export interface DbTokenPriceCacheRow {
  token_address: string;
  price_sol: number;
  price_usd: number;
  market_cap_usd: number;
  updated_at: number;
}

export interface GlobalLeaderboardEntry {
  rank: number;
  username: string;
  realizedPnlSol: number;
  pnlPercent: number;
  sellTradesCount: number;
  winRate: number;
  isCurrentUser: boolean;
}

export interface GlobalLeaderboardResult {
  leaderboard: GlobalLeaderboardEntry[];
  totalRankedTraders: number;
  currentUserRank: GlobalLeaderboardEntry | null;
  generatedAt: number;
}

