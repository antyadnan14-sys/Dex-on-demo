import type {
  DbUserRow,
  DbWalletRow,
  DbPositionRow,
  DbTradeRow,
  DbWatchlistRow,
  DbAnnouncementRow,
  DbTrackedTokenRow,
  DbMarketCapAlertRow,
  DbTriggeredAlertRow,
  DbDeliveryLogRow,
} from './types.js';

export function serializeUser(row: DbUserRow) {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    passwordHash: '',
    referralCode: row.referral_code,
    referredBy: row.referred_by || undefined,
    createdAt: Number(row.created_at),
    isAdmin: Boolean(row.is_admin),
  };
}

export function serializeWallet(row: DbWalletRow) {
  return {
    userId: row.user_id,
    virtualSolBalance: Number(row.virtual_sol_balance),
    initialSolBalance: Number(row.initial_sol_balance),
    totalDepositedSol: Number(row.total_deposited_sol),
    totalTradesCount: Number(row.total_trades_count),
  };
}

export function serializePosition(row: DbPositionRow) {
  return {
    id: row.id,
    userId: row.user_id,
    tokenAddress: row.token_address,
    tokenSymbol: row.token_symbol,
    tokenName: row.token_name,
    tokenLogo: row.token_logo,
    amountTokens: Number(row.amount_tokens),
    totalTokensBought: Number(row.total_tokens_bought || row.amount_tokens),
    entryPriceSol: Number(row.entry_price_sol),
    entryPriceUsd: Number(row.entry_price_usd),
    entryMarketCapUsd: Number(row.entry_market_cap_usd || 0),
    totalSolInvested: Number(row.total_sol_invested),
    entryTimestamp: Number(row.entry_timestamp),
    lastPriceUpdatedAt: row.last_price_updated_at ? Number(row.last_price_updated_at) : undefined,
    tpEnabled: Boolean(row.tp_enabled),
    tpType: row.tp_type === 'marketCap' ? 'marketCap' : 'percentage',
    tpValue: Number(row.tp_value),
    tpTriggerPriceSol: Number(row.tp_trigger_price_sol),
    slEnabled: Boolean(row.sl_enabled),
    slType: row.sl_type === 'marketCap' ? 'marketCap' : 'percentage',
    slValue: Number(row.sl_value),
    slTriggerPriceSol: Number(row.sl_trigger_price_sol),
    status: row.status === 'closed' ? 'closed' : 'open',
    closePriceSol:
      row.close_price_sol !== null && row.close_price_sol !== undefined ? Number(row.close_price_sol) : undefined,
    closeTimestamp:
      row.close_timestamp !== null && row.close_timestamp !== undefined ? Number(row.close_timestamp) : undefined,
    closeReason: row.close_reason || undefined,
    realizedPnlSol:
      row.realized_pnl_sol !== null && row.realized_pnl_sol !== undefined ? Number(row.realized_pnl_sol) : 0,
    realizedPnlPercent:
      row.realized_pnl_percent !== null && row.realized_pnl_percent !== undefined
        ? Number(row.realized_pnl_percent)
        : undefined,
  };
}

export function serializeTrade(row: DbTradeRow) {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type === 'sell' ? 'sell' : 'buy',
    tokenAddress: row.token_address,
    tokenSymbol: row.token_symbol,
    tokenName: row.token_name,
    tokenLogo: row.token_logo,
    solAmount: Number(row.sol_amount),
    tokenAmount: Number(row.token_amount),
    priceSol: Number(row.price_sol),
    priceUsd: Number(row.price_usd),
    slippagePercent: Number(row.slippage_percent),
    feeSol: Number(row.fee_sol),
    timestamp: Number(row.timestamp),
    triggerReason: row.trigger_reason || undefined,
    pnlSol: row.pnl_sol !== null && row.pnl_sol !== undefined ? Number(row.pnl_sol) : undefined,
    pnlPercent: row.pnl_percent !== null && row.pnl_percent !== undefined ? Number(row.pnl_percent) : undefined,
  };
}

export function serializeWatchlist(row: DbWatchlistRow) {
  return {
    userId: row.user_id,
    tokenAddress: row.token_address,
    tokenName: row.token_name,
    tokenSymbol: row.token_symbol,
    tokenLogo: row.token_logo,
    addedAt: Number(row.added_at),
  };
}

export function serializeAnnouncement(row: DbAnnouncementRow) {
  return {
    id: row.id,
    title: row.title,
    titleHa: row.title_ha,
    content: String(row.content || '').replace(/https:\/\/t\.me\/dexondemo/gi, 'https://t.me/dextrading01'),
    contentHa: String(row.content_ha || '').replace(/https:\/\/t\.me\/dexondemo/gi, 'https://t.me/dextrading01'),
    date: row.date,
    category: row.category,
    isPinned: Boolean(row.is_pinned),
  };
}

export function serializeTrackedToken(row: DbTrackedTokenRow) {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    tokenAddress: String(row.token_address),
    tokenName: String(row.token_name),
    tokenSymbol: String(row.token_symbol),
    tokenLogo: String(row.token_logo || ''),
    currentMarketCapUsd: Number(row.current_market_cap_usd || 0),
    fdvUsd: Number(row.fdv_usd || 0),
    marketCapSource: (row.market_cap_source || 'unavailable') as 'marketCap' | 'fdv' | 'unavailable',
    priceUsd: Number(row.price_usd || 0),
    priceSol: Number(row.price_sol || 0),
    liquidityUsd: Number(row.liquidity_usd || 0),
    volume24hUsd: Number(row.volume_24h_usd || 0),
    priceChange24h: Number(row.price_change_24h || 0),
    isPaused: Boolean(row.is_paused),
    dataStatus: (row.data_status || 'live') as 'live' | 'delayed' | 'unavailable',
    lastMarketDataAt: row.last_market_data_at ? Number(row.last_market_data_at) : null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

export function serializeMarketCapAlert(row: DbMarketCapAlertRow) {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    trackedTokenId: String(row.tracked_token_id),
    tokenAddress: String(row.token_address),
    tokenName: String(row.token_name),
    tokenSymbol: String(row.token_symbol),
    targetMarketCapUsd: Number(row.target_market_cap_usd),
    direction: (row.direction === 'falls_to' ? 'falls_to' : 'rises_to') as 'rises_to' | 'falls_to',
    status: (row.status || 'active') as 'active' | 'triggered' | 'paused',
    alreadyPassedAtCreation: Boolean(row.already_passed_at_creation),
    lastObservedMarketCapUsd:
      row.last_observed_market_cap_usd !== null && row.last_observed_market_cap_usd !== undefined
        ? Number(row.last_observed_market_cap_usd)
        : null,
    triggeredMarketCapUsd:
      row.triggered_market_cap_usd !== null && row.triggered_market_cap_usd !== undefined
        ? Number(row.triggered_market_cap_usd)
        : null,
    triggeredAt: row.triggered_at ? Number(row.triggered_at) : null,
    notificationStatus: row.notification_status || null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

export function serializeTriggeredAlert(row: DbTriggeredAlertRow) {
  return {
    id: String(row.id),
    alertId: String(row.alert_id),
    userId: String(row.user_id),
    trackedTokenId: String(row.tracked_token_id),
    tokenAddress: String(row.token_address),
    tokenName: String(row.token_name),
    tokenSymbol: String(row.token_symbol),
    targetMarketCapUsd: Number(row.target_market_cap_usd),
    direction: (row.direction === 'falls_to' ? 'falls_to' : 'rises_to') as 'rises_to' | 'falls_to',
    triggeredMarketCapUsd: Number(row.triggered_market_cap_usd),
    triggeredAt: Number(row.triggered_at),
    notificationStatus: String(row.notification_status || 'pending'),
    deliverySummary: row.delivery_summary ? String(row.delivery_summary) : undefined,
  };
}

export function serializeDeliveryLog(row: DbDeliveryLogRow) {
  return {
    id: String(row.id),
    alertId: row.alert_id ? String(row.alert_id) : undefined,
    triggeredAlertId: row.triggered_alert_id ? String(row.triggered_alert_id) : undefined,
    tokenAddress: String(row.token_address),
    tokenSymbol: String(row.token_symbol),
    title: String(row.title),
    body: String(row.body),
    status: String(row.status),
    httpStatus: row.http_status !== null && row.http_status !== undefined ? Number(row.http_status) : undefined,
    errorMessage: row.error_message ? String(row.error_message) : undefined,
    createdAt: Number(row.created_at),
  };
}
