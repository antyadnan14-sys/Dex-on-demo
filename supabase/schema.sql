-- DEX ON DEMO — Persistent Supabase PostgreSQL Schema
-- Safe & idempotent: preserves all existing users, wallets, positions, trades, and watchlists.
-- Run this once in your Supabase Dashboard → SQL Editor.

CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  referral_code TEXT NOT NULL UNIQUE,
  referred_by TEXT,
  created_at BIGINT NOT NULL,
  is_admin BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON public.users (LOWER(username));
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON public.users (LOWER(email));

CREATE TABLE IF NOT EXISTS public.sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON public.sessions (user_id);

CREATE TABLE IF NOT EXISTS public.wallets (
  user_id TEXT PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  virtual_sol_balance DOUBLE PRECISION NOT NULL DEFAULT 100.0,
  initial_sol_balance DOUBLE PRECISION NOT NULL DEFAULT 100.0,
  total_deposited_sol DOUBLE PRECISION NOT NULL DEFAULT 0,
  total_trades_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.positions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_address TEXT NOT NULL,
  token_symbol TEXT NOT NULL,
  token_name TEXT NOT NULL,
  token_logo TEXT NOT NULL DEFAULT '',
  amount_tokens DOUBLE PRECISION NOT NULL,
  total_tokens_bought DOUBLE PRECISION NOT NULL DEFAULT 0,
  entry_price_sol DOUBLE PRECISION NOT NULL,
  entry_price_usd DOUBLE PRECISION NOT NULL,
  entry_market_cap_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  total_sol_invested DOUBLE PRECISION NOT NULL,
  entry_timestamp BIGINT NOT NULL,
  last_price_updated_at BIGINT,
  tp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  tp_type TEXT NOT NULL DEFAULT 'percentage',
  tp_value DOUBLE PRECISION NOT NULL DEFAULT 50,
  tp_trigger_price_sol DOUBLE PRECISION NOT NULL DEFAULT 0,
  sl_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  sl_type TEXT NOT NULL DEFAULT 'percentage',
  sl_value DOUBLE PRECISION NOT NULL DEFAULT 20,
  sl_trigger_price_sol DOUBLE PRECISION NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open',
  close_price_sol DOUBLE PRECISION,
  close_timestamp BIGINT,
  close_reason TEXT,
  realized_pnl_sol DOUBLE PRECISION DEFAULT 0,
  realized_pnl_percent DOUBLE PRECISION
);

CREATE INDEX IF NOT EXISTS idx_positions_user ON public.positions (user_id, status);

CREATE TABLE IF NOT EXISTS public.trades (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  token_address TEXT NOT NULL,
  token_symbol TEXT NOT NULL,
  token_name TEXT NOT NULL,
  token_logo TEXT NOT NULL DEFAULT '',
  sol_amount DOUBLE PRECISION NOT NULL,
  token_amount DOUBLE PRECISION NOT NULL,
  price_sol DOUBLE PRECISION NOT NULL,
  price_usd DOUBLE PRECISION NOT NULL,
  slippage_percent DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  fee_sol DOUBLE PRECISION NOT NULL DEFAULT 0.0005,
  timestamp BIGINT NOT NULL,
  trigger_reason TEXT,
  pnl_sol DOUBLE PRECISION,
  pnl_percent DOUBLE PRECISION
);

CREATE INDEX IF NOT EXISTS idx_trades_user ON public.trades (user_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_trades_type_user ON public.trades (type, user_id);

CREATE TABLE IF NOT EXISTS public.watchlist (
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_address TEXT NOT NULL,
  token_name TEXT NOT NULL,
  token_symbol TEXT NOT NULL,
  token_logo TEXT NOT NULL DEFAULT '',
  added_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, token_address)
);

CREATE TABLE IF NOT EXISTS public.announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  title_ha TEXT NOT NULL,
  content TEXT NOT NULL,
  content_ha TEXT NOT NULL,
  date TEXT NOT NULL,
  category TEXT NOT NULL,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.token_price_cache (
  token_address TEXT PRIMARY KEY,
  price_sol DOUBLE PRECISION NOT NULL,
  price_usd DOUBLE PRECISION NOT NULL,
  market_cap_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.app_secrets (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.app_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.tracked_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_address TEXT NOT NULL,
  token_name TEXT NOT NULL,
  token_symbol TEXT NOT NULL,
  token_logo TEXT NOT NULL DEFAULT '',
  current_market_cap_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  fdv_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  market_cap_source TEXT NOT NULL DEFAULT 'unavailable',
  price_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  price_sol DOUBLE PRECISION NOT NULL DEFAULT 0,
  liquidity_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  volume_24h_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  price_change_24h DOUBLE PRECISION NOT NULL DEFAULT 0,
  is_paused BOOLEAN NOT NULL DEFAULT FALSE,
  data_status TEXT NOT NULL DEFAULT 'live',
  last_market_data_at BIGINT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  UNIQUE (user_id, token_address)
);

CREATE INDEX IF NOT EXISTS idx_tracked_tokens_user ON public.tracked_tokens (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.market_cap_alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tracked_token_id TEXT NOT NULL REFERENCES public.tracked_tokens(id) ON DELETE CASCADE,
  token_address TEXT NOT NULL,
  token_name TEXT NOT NULL,
  token_symbol TEXT NOT NULL,
  target_market_cap_usd DOUBLE PRECISION NOT NULL,
  direction TEXT NOT NULL DEFAULT 'rises_to',
  status TEXT NOT NULL DEFAULT 'active',
  already_passed_at_creation BOOLEAN NOT NULL DEFAULT FALSE,
  last_observed_market_cap_usd DOUBLE PRECISION,
  triggered_market_cap_usd DOUBLE PRECISION,
  triggered_at BIGINT,
  notification_status TEXT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_alerts_user_status ON public.market_cap_alerts (user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_token_status ON public.market_cap_alerts (tracked_token_id, status);

CREATE TABLE IF NOT EXISTS public.triggered_alerts (
  id TEXT PRIMARY KEY,
  alert_id TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tracked_token_id TEXT NOT NULL,
  token_address TEXT NOT NULL,
  token_name TEXT NOT NULL,
  token_symbol TEXT NOT NULL,
  target_market_cap_usd DOUBLE PRECISION NOT NULL,
  direction TEXT NOT NULL,
  triggered_market_cap_usd DOUBLE PRECISION NOT NULL,
  triggered_at BIGINT NOT NULL,
  notification_status TEXT NOT NULL DEFAULT 'pending',
  delivery_summary TEXT
);

CREATE INDEX IF NOT EXISTS idx_triggered_alerts_user ON public.triggered_alerts (user_id, triggered_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  last_success_at BIGINT,
  last_error TEXT
);

CREATE INDEX IF NOT EXISTS idx_push_subs_user ON public.notification_subscriptions (user_id, is_active);

CREATE TABLE IF NOT EXISTS public.notification_delivery_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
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
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_delivery_logs_user ON public.notification_delivery_logs (user_id, created_at DESC);

-- Enable Row Level Security (server uses SUPABASE_SERVICE_ROLE_KEY and bypasses RLS cleanly;
-- anon browser key has zero direct access to sensitive user/push tables)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watchlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.token_price_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracked_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_cap_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.triggered_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_delivery_logs ENABLE ROW LEVEL SECURITY;

-- Seed initial announcements only if empty
INSERT INTO public.announcements (id, title, title_ha, content, content_ha, date, category, is_pinned)
VALUES
  (
    'ann-1',
    'DEX ON DEMO 2.0 Live on Solana',
    'DEX ON DEMO 2.0 ya Kaddamar a Solana',
    'Welcome to the most advanced mobile-first Solana DEX trading simulator! Trade top memecoins and tokens with 100 virtual SOL, automated TP/SL triggers, and live DexScreener charts.',
    'Barka da zuwa sabon dandalin gwajin cinikin Solana DEX mafi inganci! Fara cinikin sabbin kudaden Solana da 100 SOL na gwaji, da fasahar daukar riba (TP) da tsayar da asara (SL) ta atomatik.',
    '2026-11-10',
    'announcement',
    TRUE
  ),
  (
    'ann-2',
    'Automated TP/SL Engine Activated',
    'An Kaddamar da Injin TP/SL Mai Aiki da Kansa',
    'Set your Take Profit (+25% to +200%) and Stop Loss (-10% to -50%) before buying. The simulator executes closures automatically when targets are reached.',
    'Saita matsayin Daukar Riba (TP) da Tsayar da Asara (SL) kafin ka saya. Dandalin zai rufe cinikinka kai tsaye idan an samu riba ko asarar da ka kayyade.',
    '2026-11-08',
    'update',
    FALSE
  ),
  (
    'ann-3',
    'Official Telegram Community Launched',
    'An Bude Rukunin Telegram na Musamman',
    'Join our official verified Telegram community at https://t.me/dextrading01 for daily Solana alpha, simulator competitions, and trader meetups!',
    'Shiga rukuninmu na Telegram mai lakabi https://t.me/dextrading01 don samun bayanan sirri na Solana da shiga gasar ciniki!',
    '2026-11-05',
    'announcement',
    FALSE
  )
ON CONFLICT (id) DO NOTHING;

UPDATE public.announcements
SET
  content = REPLACE(content, 'https://t.me/dexondemo', 'https://t.me/dextrading01'),
  content_ha = REPLACE(content_ha, 'https://t.me/dexondemo', 'https://t.me/dextrading01')
WHERE content LIKE '%https://t.me/dexondemo%' OR content_ha LIKE '%https://t.me/dexondemo%';
