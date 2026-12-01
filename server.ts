import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import * as webPush from 'web-push';

const PORT = Number(process.env.PORT || 3000);
const SOL_MINT = 'So11111111111111111111111111111111111111112';
const DEFAULT_SOL_USD_PRICE = 188.5;
const TRACKER_POLL_INTERVAL_MS = Math.max(
  5000,
  Number(process.env.TRACKER_POLL_INTERVAL_MS || 15000) || 15000
);

// =========================================================================
// SQLITE PERSISTENT DATABASE INITIALIZATION
// =========================================================================
const dataDir = path.resolve(process.cwd(), '.data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const dbPath = path.join(dataDir, 'dexondemo.db');
const db = new DatabaseSync(dbPath);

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
    alert_id TEXT NOT NULL,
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

// Seed initial announcements once if empty
const INITIAL_ANNOUNCEMENTS = [
  {
    id: 'ann-1',
    title: 'DEX ON DEMO 2.0 Live on Solana',
    titleHa: 'DEX ON DEMO 2.0 ya Kaddamar a Solana',
    content: 'Welcome to the most advanced mobile-first Solana DEX trading simulator! Trade top memecoins and tokens with 100 virtual SOL, automated TP/SL triggers, and live DexScreener charts.',
    contentHa: 'Barka da zuwa sabon dandalin gwajin cinikin Solana DEX mafi inganci! Fara cinikin sabbin kudaden Solana da 100 SOL na gwaji, da fasahar daukar riba (TP) da tsayar da asara (SL) ta atomatik.',
    date: '2026-11-10',
    category: 'announcement',
    isPinned: 1,
  },
  {
    id: 'ann-2',
    title: 'Automated TP/SL Engine Activated',
    titleHa: 'An Kaddamar da Injin TP/SL Mai Aiki da Kansa',
    content: 'Set your Take Profit (+25% to +200%) and Stop Loss (-10% to -50%) before buying. The simulator executes closures automatically when targets are reached.',
    contentHa: 'Saita matsayin Daukar Riba (TP) da Tsayar da Asara (SL) kafin ka saya. Dandalin zai rufe cinikinka kai tsaye idan an samu riba ko asarar da ka kayyade.',
    date: '2026-11-08',
    category: 'update',
    isPinned: 0,
  },
  {
    id: 'ann-3',
    title: 'Official Telegram Community Launched',
    titleHa: 'An Bude Rukunin Telegram na Musamman',
    content: 'Join our official verified Telegram community at https://t.me/dexondemo for daily Solana alpha, simulator competitions, and trader meetups!',
    contentHa: 'Shiga rukuninmu na Telegram mai lakabi https://t.me/dexondemo don samun bayanan sirri na Solana da shiga gasar ciniki!',
    date: '2026-11-05',
    category: 'announcement',
    isPinned: 0,
  }
];

const annCountRow = db.prepare('SELECT COUNT(*) as cnt FROM announcements').get() as { cnt: number };
if (annCountRow.cnt === 0) {
  const insertAnn = db.prepare(`
    INSERT INTO announcements (id, title, title_ha, content, content_ha, date, category, is_pinned)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const a of INITIAL_ANNOUNCEMENTS) {
    insertAnn.run(a.id, a.title, a.titleHa, a.content, a.contentHa, a.date, a.category, a.isPinned);
  }
}

// =========================================================================
// CRYPTO & AUTH HELPERS
// =========================================================================
function hashPasswordSecure(pass: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pass, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function hashLegacyPassword(pass: string): string {
  let hash = 0;
  for (let i = 0; i < pass.length; i++) {
    const char = pass.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return 'h_' + Math.abs(hash).toString(36) + '_' + pass.length;
}

function verifyPassword(pass: string, storedHash: string): { valid: boolean; needsUpgrade: boolean } {
  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return { valid: false, needsUpgrade: false };
    const [, salt, hex] = parts;
    const derived = crypto.scryptSync(pass, salt, 64);
    const expected = Buffer.from(hex, 'hex');
    if (derived.length !== expected.length) return { valid: false, needsUpgrade: false };
    return { valid: crypto.timingSafeEqual(derived, expected), needsUpgrade: false };
  }
  // Legacy hash support for accounts migrated from browser localStorage
  if (storedHash.startsWith('h_')) {
    return { valid: hashLegacyPassword(pass) === storedHash, needsUpgrade: true };
  }
  return { valid: false, needsUpgrade: false };
}

function generateReferralCode(username: string): string {
  const clean = username.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'USER';
  const rand = crypto.randomInt(1000, 9999);
  return `DOD-${clean}-${rand}`;
}

function createSession(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const expiresAt = now + 1000 * 60 * 60 * 24 * 30; // 30 days
  db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    now,
    expiresAt
  );
  return token;
}

// =========================================================================
// SERIALIZERS (NEVER LEAK PASSWORD HASHES OR PRIVATE FIELDS PUBLICLY)
// =========================================================================
interface DbUserRow {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  referral_code: string;
  referred_by: string | null;
  created_at: number;
  is_admin: number;
}

function serializeUser(row: DbUserRow) {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    passwordHash: '', // Never send password hashes to client
    referralCode: row.referral_code,
    referredBy: row.referred_by || undefined,
    createdAt: row.created_at,
    isAdmin: row.is_admin === 1,
  };
}

function serializeWallet(row: any) {
  return {
    userId: row.user_id,
    virtualSolBalance: Number(row.virtual_sol_balance),
    initialSolBalance: Number(row.initial_sol_balance),
    totalDepositedSol: Number(row.total_deposited_sol),
    totalTradesCount: Number(row.total_trades_count),
  };
}

function serializePosition(row: any) {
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
    tpEnabled: row.tp_enabled === 1,
    tpType: row.tp_type === 'marketCap' ? 'marketCap' : 'percentage',
    tpValue: Number(row.tp_value),
    tpTriggerPriceSol: Number(row.tp_trigger_price_sol),
    slEnabled: row.sl_enabled === 1,
    slType: row.sl_type === 'marketCap' ? 'marketCap' : 'percentage',
    slValue: Number(row.sl_value),
    slTriggerPriceSol: Number(row.sl_trigger_price_sol),
    status: row.status === 'closed' ? 'closed' : 'open',
    closePriceSol: row.close_price_sol !== null && row.close_price_sol !== undefined ? Number(row.close_price_sol) : undefined,
    closeTimestamp: row.close_timestamp !== null && row.close_timestamp !== undefined ? Number(row.close_timestamp) : undefined,
    closeReason: row.close_reason || undefined,
    realizedPnlSol: row.realized_pnl_sol !== null && row.realized_pnl_sol !== undefined ? Number(row.realized_pnl_sol) : 0,
    realizedPnlPercent: row.realized_pnl_percent !== null && row.realized_pnl_percent !== undefined ? Number(row.realized_pnl_percent) : undefined,
  };
}

function serializeTrade(row: any) {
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

function serializeWatchlist(row: any) {
  return {
    userId: row.user_id,
    tokenAddress: row.token_address,
    tokenName: row.token_name,
    tokenSymbol: row.token_symbol,
    tokenLogo: row.token_logo,
    addedAt: Number(row.added_at),
  };
}

function getUserPayload(userRow: DbUserRow) {
  let wallet = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userRow.id);
  if (!wallet) {
    db.prepare(`
      INSERT INTO wallets (user_id, virtual_sol_balance, initial_sol_balance, total_deposited_sol, total_trades_count)
      VALUES (?, 100.0, 100.0, 0, 0)
    `).run(userRow.id);
    wallet = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userRow.id);
  }
  const positions = db.prepare('SELECT * FROM positions WHERE user_id = ? ORDER BY entry_timestamp DESC').all(userRow.id);
  const trades = db.prepare('SELECT * FROM trades WHERE user_id = ? ORDER BY timestamp DESC LIMIT 1000').all(userRow.id);
  const watchlist = db.prepare('SELECT * FROM watchlist WHERE user_id = ? ORDER BY added_at DESC').all(userRow.id);

  return {
    user: serializeUser(userRow),
    wallet: serializeWallet(wallet),
    positions: positions.map(serializePosition),
    trades: trades.map(serializeTrade),
    watchlist: watchlist.map(serializeWatchlist),
  };
}

// =========================================================================
// SERVER-SIDE LIVE SOLANA DEX PRICE ENGINE (DEXSCREENER + CACHE)
// =========================================================================
let cachedSolUsdPrice = DEFAULT_SOL_USD_PRICE;
let lastSolFetchAt = 0;

interface ServerTokenPrice {
  priceSol: number;
  priceUsd: number;
  marketCapUsd: number;
  updatedAt: number;
}
const memoryPriceCache = new Map<string, ServerTokenPrice>();
let lastBatchSyncAt = 0;

function seedMemoryCacheFromDb() {
  const rows = db.prepare('SELECT * FROM token_price_cache').all() as any[];
  for (const row of rows) {
    if (row.price_sol > 0 && row.price_usd > 0) {
      memoryPriceCache.set(String(row.token_address), {
        priceSol: Number(row.price_sol),
        priceUsd: Number(row.price_usd),
        marketCapUsd: Number(row.market_cap_usd || 0),
        updatedAt: Number(row.updated_at || Date.now()),
      });
    }
  }
}
seedMemoryCacheFromDb();

function saveCachedPrice(tokenAddress: string, priceSol: number, priceUsd: number, marketCapUsd = 0) {
  if (!tokenAddress || !Number.isFinite(priceSol) || priceSol <= 0 || !Number.isFinite(priceUsd) || priceUsd <= 0) {
    return;
  }
  const now = Date.now();
  memoryPriceCache.set(tokenAddress, { priceSol, priceUsd, marketCapUsd, updatedAt: now });
  db.prepare(`
    INSERT INTO token_price_cache (token_address, price_sol, price_usd, market_cap_usd, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(token_address) DO UPDATE SET
      price_sol = excluded.price_sol,
      price_usd = excluded.price_usd,
      market_cap_usd = CASE WHEN excluded.market_cap_usd > 0 THEN excluded.market_cap_usd ELSE token_price_cache.market_cap_usd END,
      updated_at = excluded.updated_at
  `).run(tokenAddress, priceSol, priceUsd, marketCapUsd, now);
}

function getCachedPriceForAddress(address: string): ServerTokenPrice | undefined {
  if (memoryPriceCache.has(address)) return memoryPriceCache.get(address);
  const lower = address.toLowerCase();
  for (const [k, v] of memoryPriceCache.entries()) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}

async function fetchServerSolPrice(): Promise<number> {
  const now = Date.now();
  if (now - lastSolFetchAt < 8000) return cachedSolUsdPrice;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${SOL_MINT}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data: any = await res.json();
      const pairs: any[] = Array.isArray(data?.pairs) ? data.pairs : [];
      const solPairs = pairs.filter((p: any) => p.chainId === 'solana' && p.baseToken?.address === SOL_MINT);
      const best =
        solPairs.length > 0
          ? solPairs.sort((a: any, b: any) => (Number(b.liquidity?.usd) || 0) - (Number(a.liquidity?.usd) || 0))[0]
          : pairs.find((p: any) => p.chainId === 'solana') || pairs[0];
      const price = parseFloat(best?.priceUsd || '0');
      if (Number.isFinite(price) && price > 5 && price < 10000) {
        cachedSolUsdPrice = price;
        lastSolFetchAt = now;
      }
    }
  } catch {
    // Graceful fallback: keep last valid cachedSolUsdPrice
  }
  return cachedSolUsdPrice;
}

async function refreshServerPricesForAddresses(addresses: string[], force = false): Promise<void> {
  const unique = Array.from(new Set(addresses.map(a => a.trim()).filter(a => a.length >= 20)));
  if (unique.length === 0) return;

  const now = Date.now();
  if (!force && now - lastBatchSyncAt < 8000) {
    // Check if any requested address has never been fetched yet
    const missing = unique.filter(a => !getCachedPriceForAddress(a));
    if (missing.length === 0) return;
  }

  const solUsd = await fetchServerSolPrice();
  lastBatchSyncAt = now;

  for (let i = 0; i < unique.length; i += 30) {
    const chunk = unique.slice(i, i + 30);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${chunk.join(',')}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) continue;

      const data: any = await res.json();
      const pairs: any[] = Array.isArray(data?.pairs) ? data.pairs : [];

      for (const reqAddr of chunk) {
        let matching = pairs.filter((p: any) => p.chainId === 'solana' && p.baseToken?.address === reqAddr);
        if (matching.length === 0) {
          matching = pairs.filter(
            (p: any) => p.chainId === 'solana' && p.baseToken?.address?.toLowerCase() === reqAddr.toLowerCase()
          );
        }
        if (matching.length === 0) continue;

        const best = matching.sort(
          (a: any, b: any) => (Number(b.liquidity?.usd) || 0) - (Number(a.liquidity?.usd) || 0)
        )[0];

        const priceUsd = parseFloat(best?.priceUsd || '0');
        const priceNative = parseFloat(best?.priceNative || '0');
        const isQuotedSol = best?.quoteToken?.address === SOL_MINT || best?.quoteToken?.symbol === 'SOL';
        const priceSol =
          isQuotedSol && Number.isFinite(priceNative) && priceNative > 0
            ? priceNative
            : (Number.isFinite(priceUsd) && priceUsd > 0 ? priceUsd / solUsd : 0);

        if (Number.isFinite(priceSol) && priceSol > 0 && Number.isFinite(priceUsd) && priceUsd > 0) {
          const mc = Number(best.marketCap || best.fdv || 0);
          saveCachedPrice(reqAddr, priceSol, priceUsd, mc);
        }
      }
    } catch {
      // Keep last known valid server-cached prices gracefully
    }
  }
}

// =========================================================================
// VAPID WEB PUSH CONFIGURATION (SERVER-SIDE ONLY — PRIVATE KEY NEVER EXPOSED)
// =========================================================================
function initializeVapidKeys(): { publicKey: string; subject: string; source: 'env' | 'sqlite' } {
  const envPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:alerts@dexondemo.app').trim();

  if (envPublic && envPrivate) {
    try {
      webPush.setVapidDetails(subject, envPublic, envPrivate);
      return { publicKey: envPublic, subject, source: 'env' };
    } catch (err) {
      console.error('Configured VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY invalid, falling back to SQLite keys:', err);
    }
  }

  const pubRow = db.prepare("SELECT value FROM app_secrets WHERE key = 'vapid_public_key'").get() as
    | { value: string }
    | undefined;
  const privRow = db.prepare("SELECT value FROM app_secrets WHERE key = 'vapid_private_key'").get() as
    | { value: string }
    | undefined;

  if (pubRow?.value && privRow?.value) {
    try {
      webPush.setVapidDetails(subject, pubRow.value, privRow.value);
      return { publicKey: pubRow.value, subject, source: 'sqlite' };
    } catch (err) {
      console.warn('Stored SQLite VAPID keys invalid, regenerating:', err);
    }
  }

  const generated = webPush.generateVAPIDKeys();
  const now = Date.now();
  db.prepare(`
    INSERT INTO app_secrets (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run('vapid_public_key', generated.publicKey, now);
  db.prepare(`
    INSERT INTO app_secrets (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run('vapid_private_key', generated.privateKey, now);

  webPush.setVapidDetails(subject, generated.publicKey, generated.privateKey);
  return { publicKey: generated.publicKey, subject, source: 'sqlite' };
}

const vapidConfig = initializeVapidKeys();

// =========================================================================
// TOKEN TRACKER & MARKET CAP ALERT SERIALIZERS + DEXSCREENER MARKET ENGINE
// =========================================================================
type MarketCapSource = 'marketCap' | 'fdv' | 'unavailable';
type AlertDirection = 'rises_to' | 'falls_to';

interface TrackerMarketSnapshot {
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

interface TrackerFetchResult {
  snapshots: Map<string, TrackerMarketSnapshot>;
  rateLimited: boolean;
  apiError: boolean;
}

function serializeTrackedToken(row: any) {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    tokenAddress: String(row.token_address),
    tokenName: String(row.token_name),
    tokenSymbol: String(row.token_symbol),
    tokenLogo: String(row.token_logo || ''),
    currentMarketCapUsd: Number(row.current_market_cap_usd || 0),
    fdvUsd: Number(row.fdv_usd || 0),
    marketCapSource: (row.market_cap_source || 'unavailable') as MarketCapSource,
    priceUsd: Number(row.price_usd || 0),
    priceSol: Number(row.price_sol || 0),
    liquidityUsd: Number(row.liquidity_usd || 0),
    volume24hUsd: Number(row.volume_24h_usd || 0),
    priceChange24h: Number(row.price_change_24h || 0),
    isPaused: row.is_paused === 1,
    dataStatus: (row.data_status || 'live') as 'live' | 'delayed' | 'unavailable',
    lastMarketDataAt: row.last_market_data_at ? Number(row.last_market_data_at) : null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

function serializeMarketCapAlert(row: any) {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    trackedTokenId: String(row.tracked_token_id),
    tokenAddress: String(row.token_address),
    tokenName: String(row.token_name),
    tokenSymbol: String(row.token_symbol),
    targetMarketCapUsd: Number(row.target_market_cap_usd),
    direction: (row.direction === 'falls_to' ? 'falls_to' : 'rises_to') as AlertDirection,
    status: (row.status || 'active') as 'active' | 'triggered' | 'paused',
    alreadyPassedAtCreation: row.already_passed_at_creation === 1,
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

function serializeTriggeredAlert(row: any) {
  return {
    id: String(row.id),
    alertId: String(row.alert_id),
    userId: String(row.user_id),
    trackedTokenId: String(row.tracked_token_id),
    tokenAddress: String(row.token_address),
    tokenName: String(row.token_name),
    tokenSymbol: String(row.token_symbol),
    targetMarketCapUsd: Number(row.target_market_cap_usd),
    direction: (row.direction === 'falls_to' ? 'falls_to' : 'rises_to') as AlertDirection,
    triggeredMarketCapUsd: Number(row.triggered_market_cap_usd),
    triggeredAt: Number(row.triggered_at),
    notificationStatus: String(row.notification_status || 'pending'),
    deliverySummary: row.delivery_summary ? String(row.delivery_summary) : undefined,
  };
}

function serializeDeliveryLog(row: any) {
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

function formatCompactUsd(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '$0';
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2).replace(/\.00$/, '')}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(2).replace(/\.00$/, '')}M`;
  if (value >= 1e3) return `$${(value / 1e3).toFixed(value >= 10000 ? 1 : 2).replace(/\.00?$/, '')}K`;
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

function formatFullUsd(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '$0';
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

async function fetchTrackerMarketSnapshots(addresses: string[]): Promise<TrackerFetchResult> {
  const unique = Array.from(new Set(addresses.map(a => a.trim()).filter(a => a.length >= 20)));
  const snapshots = new Map<string, TrackerMarketSnapshot>();
  let rateLimited = false;
  let apiError = false;

  if (unique.length === 0) {
    return { snapshots, rateLimited, apiError };
  }

  const solUsd = await fetchServerSolPrice();

  for (let i = 0; i < unique.length; i += 30) {
    const chunk = unique.slice(i, i + 30);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${chunk.join(',')}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.status === 429) {
        rateLimited = true;
        apiError = true;
        continue;
      }
      if (!res.ok) {
        apiError = true;
        continue;
      }

      const data: any = await res.json();
      const pairs: any[] = Array.isArray(data?.pairs) ? data.pairs : [];
      const fetchedAt = Date.now();

      for (const reqAddr of chunk) {
        let matching = pairs.filter((p: any) => p.chainId === 'solana' && p.baseToken?.address === reqAddr);
        if (matching.length === 0) {
          matching = pairs.filter(
            (p: any) => p.chainId === 'solana' && p.baseToken?.address?.toLowerCase() === reqAddr.toLowerCase()
          );
        }
        if (matching.length === 0) continue;

        const best = matching.sort(
          (a: any, b: any) => (Number(b.liquidity?.usd) || 0) - (Number(a.liquidity?.usd) || 0)
        )[0];

        const priceUsd = parseFloat(best?.priceUsd || '0');
        const priceNative = parseFloat(best?.priceNative || '0');
        const isQuotedSol = best?.quoteToken?.address === SOL_MINT || best?.quoteToken?.symbol === 'SOL';
        const priceSol =
          isQuotedSol && Number.isFinite(priceNative) && priceNative > 0
            ? priceNative
            : Number.isFinite(priceUsd) && priceUsd > 0
            ? priceUsd / solUsd
            : 0;

        // Strictly separate genuine Market Cap from FDV — never substitute FDV silently
        const rawMc = Number(best?.marketCap);
        const rawFdv = Number(best?.fdv);
        const marketCapUsd = Number.isFinite(rawMc) && rawMc > 0 ? rawMc : 0;
        const fdvUsd = Number.isFinite(rawFdv) && rawFdv > 0 ? rawFdv : 0;
        const marketCapSource: MarketCapSource =
          marketCapUsd > 0 ? 'marketCap' : fdvUsd > 0 ? 'fdv' : 'unavailable';

        const canonicalAddr = String(best?.baseToken?.address || reqAddr);
        const snapshot: TrackerMarketSnapshot = {
          tokenAddress: canonicalAddr,
          name: String(best?.baseToken?.name || 'Solana Token'),
          symbol: String(best?.baseToken?.symbol || canonicalAddr.slice(0, 4).toUpperCase()),
          logoUrl: String(
            best?.info?.imageUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${canonicalAddr}`
          ),
          priceUsd: Number.isFinite(priceUsd) && priceUsd > 0 ? priceUsd : 0,
          priceSol: Number.isFinite(priceSol) && priceSol > 0 ? priceSol : 0,
          marketCapUsd,
          fdvUsd,
          marketCapSource,
          liquidityUsd: Number(best?.liquidity?.usd || 0) || 0,
          volume24hUsd: Number(best?.volume?.h24 || 0) || 0,
          priceChange24h: Number(best?.priceChange?.h24 || 0) || 0,
          fetchedAt,
        };

        snapshots.set(reqAddr.toLowerCase(), snapshot);

        if (snapshot.priceSol > 0 && snapshot.priceUsd > 0) {
          saveCachedPrice(canonicalAddr, snapshot.priceSol, snapshot.priceUsd, snapshot.marketCapUsd);
        }
      }
    } catch {
      apiError = true;
    }
  }

  return { snapshots, rateLimited, apiError };
}

async function deliverPushNotificationForTrigger(params: {
  userId: string;
  alertId: string;
  triggeredAlertId: string;
  tokenAddress: string;
  tokenName: string;
  tokenSymbol: string;
  tokenLogo: string;
  targetMarketCapUsd: number;
  triggeredMarketCapUsd: number;
  direction: AlertDirection;
  triggeredAt: number;
}) {
  const subs = db
    .prepare('SELECT * FROM notification_subscriptions WHERE user_id = ? AND is_active = 1')
    .all(params.userId) as any[];

  const timeStr = new Date(params.triggeredAt).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const verb = params.direction === 'rises_to' ? 'reached' : 'dropped to';
  const title = 'DEX ON DEMO 🚀';
  const body = `${params.tokenSymbol} ${verb} your ${formatCompactUsd(params.targetMarketCapUsd)} Market Cap target!\nTarget: ${formatFullUsd(params.targetMarketCapUsd)} | Current: ${formatFullUsd(params.triggeredMarketCapUsd)} • ${timeStr}`;

  const payloadJson = JSON.stringify({
    title,
    body,
    icon: params.tokenLogo || '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: `dexondemo-alert-${params.triggeredAlertId}`,
    data: {
      url: `/?tab=tracker&token=${encodeURIComponent(params.tokenAddress)}`,
      tokenAddress: params.tokenAddress,
      alertId: params.alertId,
      triggeredAlertId: params.triggeredAlertId,
      targetMarketCapUsd: params.targetMarketCapUsd,
      triggeredMarketCapUsd: params.triggeredMarketCapUsd,
      triggeredAt: params.triggeredAt,
    },
  });

  if (subs.length === 0) {
    const logId = 'log_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex');
    db.prepare(`
      INSERT INTO notification_delivery_logs (
        id, user_id, alert_id, triggered_alert_id, subscription_id,
        token_address, token_symbol, title, body, status, http_status, error_message, created_at
      ) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, 'no_subscription', NULL, 'No active push subscription registered for user', ?)
    `).run(
      logId,
      params.userId,
      params.alertId,
      params.triggeredAlertId,
      params.tokenAddress,
      params.tokenSymbol,
      title,
      body,
      Date.now()
    );

    db.prepare("UPDATE market_cap_alerts SET notification_status = 'no_subscription' WHERE id = ?").run(
      params.alertId
    );
    db.prepare(
      "UPDATE triggered_alerts SET notification_status = 'no_subscription', delivery_summary = 'Alert triggered (push not enabled on device)' WHERE id = ?"
    ).run(params.triggeredAlertId);
    return;
  }

  let deliveredCount = 0;
  let failedCount = 0;
  const insertLog = db.prepare(`
    INSERT INTO notification_delivery_logs (
      id, user_id, alert_id, triggered_alert_id, subscription_id,
      token_address, token_symbol, title, body, status, http_status, error_message, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const sub of subs) {
    const logId = 'log_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex');
    try {
      const pushRes = await webPush.sendNotification(
        {
          endpoint: String(sub.endpoint),
          keys: {
            p256dh: String(sub.p256dh),
            auth: String(sub.auth),
          },
        },
        payloadJson,
        { TTL: 3600 }
      );
      deliveredCount++;
      db.prepare('UPDATE notification_subscriptions SET last_success_at = ?, last_error = NULL WHERE id = ?').run(
        Date.now(),
        sub.id
      );
      insertLog.run(
        logId,
        params.userId,
        params.alertId,
        params.triggeredAlertId,
        String(sub.id),
        params.tokenAddress,
        params.tokenSymbol,
        title,
        body,
        'delivered',
        Number(pushRes.statusCode || 201),
        null,
        Date.now()
      );
    } catch (err: any) {
      const statusCode = Number(err?.statusCode || 0);
      const errMsg = String(err?.body || err?.message || 'Push send error').slice(0, 240);
      failedCount++;

      if (statusCode === 404 || statusCode === 410) {
        db.prepare('UPDATE notification_subscriptions SET is_active = 0, last_error = ? WHERE id = ?').run(
          `Expired (${statusCode})`,
          sub.id
        );
        insertLog.run(
          logId,
          params.userId,
          params.alertId,
          params.triggeredAlertId,
          String(sub.id),
          params.tokenAddress,
          params.tokenSymbol,
          title,
          body,
          'expired_removed',
          statusCode,
          errMsg,
          Date.now()
        );
      } else {
        db.prepare('UPDATE notification_subscriptions SET last_error = ? WHERE id = ?').run(errMsg, sub.id);
        insertLog.run(
          logId,
          params.userId,
          params.alertId,
          params.triggeredAlertId,
          String(sub.id),
          params.tokenAddress,
          params.tokenSymbol,
          title,
          body,
          'failed',
          statusCode || null,
          errMsg,
          Date.now()
        );
      }
    }
  }

  const finalStatus =
    deliveredCount > 0 && failedCount === 0
      ? 'delivered'
      : deliveredCount > 0
      ? 'partial'
      : 'failed';
  const summary =
    deliveredCount > 0
      ? `Delivered to ${deliveredCount} device(s)`
      : `Delivery failed (${failedCount} endpoint(s))`;

  db.prepare('UPDATE market_cap_alerts SET notification_status = ? WHERE id = ?').run(finalStatus, params.alertId);
  db.prepare('UPDATE triggered_alerts SET notification_status = ?, delivery_summary = ? WHERE id = ?').run(
    finalStatus,
    summary,
    params.triggeredAlertId
  );
}

interface PendingTriggerDispatch {
  userId: string;
  alertId: string;
  triggeredAlertId: string;
  tokenAddress: string;
  tokenName: string;
  tokenSymbol: string;
  tokenLogo: string;
  targetMarketCapUsd: number;
  triggeredMarketCapUsd: number;
  direction: AlertDirection;
  triggeredAt: number;
}

function evaluateAlertsForTrackedToken(params: {
  trackedTokenId: string;
  currentMarketCapUsd: number;
  marketCapSource: MarketCapSource;
  tokenLogo: string;
}): PendingTriggerDispatch[] {
  // Never trigger alerts on missing, invalid, or FDV-only data
  if (
    params.marketCapSource !== 'marketCap' ||
    !Number.isFinite(params.currentMarketCapUsd) ||
    params.currentMarketCapUsd <= 0
  ) {
    return [];
  }

  const dispatches: PendingTriggerDispatch[] = [];
  const now = Date.now();
  const currMc = params.currentMarketCapUsd;

  db.exec('BEGIN IMMEDIATE');
  try {
    const tokenRow = db
      .prepare('SELECT id, is_paused FROM tracked_tokens WHERE id = ?')
      .get(params.trackedTokenId) as { id: string; is_paused: number } | undefined;

    if (!tokenRow || tokenRow.is_paused === 1) {
      db.exec('COMMIT');
      return [];
    }

    const activeAlerts = db
      .prepare("SELECT * FROM market_cap_alerts WHERE tracked_token_id = ? AND status = 'active'")
      .all(params.trackedTokenId) as any[];

    for (const alert of activeAlerts) {
      const target = Number(alert.target_market_cap_usd);
      if (!Number.isFinite(target) || target <= 0) continue;

      const direction: AlertDirection = alert.direction === 'falls_to' ? 'falls_to' : 'rises_to';
      const prevMc =
        alert.last_observed_market_cap_usd !== null && alert.last_observed_market_cap_usd !== undefined
          ? Number(alert.last_observed_market_cap_usd)
          : null;
      const alreadyPassed = alert.already_passed_at_creation === 1;

      if (prevMc === null || !Number.isFinite(prevMc) || prevMc <= 0) {
        const passedNow =
          (direction === 'rises_to' && currMc >= target) ||
          (direction === 'falls_to' && currMc <= target);
        db.prepare(`
          UPDATE market_cap_alerts
          SET last_observed_market_cap_usd = ?, already_passed_at_creation = ?, updated_at = ?
          WHERE id = ? AND status = 'active'
        `).run(currMc, passedNow ? 1 : 0, now, alert.id);
        continue;
      }

      if (alreadyPassed) {
        // Only clear once market cap crosses back onto the un-triggered side
        const movedToUntriggeredSide =
          (direction === 'rises_to' && currMc < target) ||
          (direction === 'falls_to' && currMc > target);
        db.prepare(`
          UPDATE market_cap_alerts
          SET last_observed_market_cap_usd = ?, already_passed_at_creation = ?, updated_at = ?
          WHERE id = ? AND status = 'active'
        `).run(currMc, movedToUntriggeredSide ? 0 : 1, now, alert.id);
        continue;
      }

      const crossed =
        (direction === 'rises_to' && prevMc < target && currMc >= target) ||
        (direction === 'falls_to' && prevMc > target && currMc <= target);

      if (crossed) {
        const updateRes = db
          .prepare(`
            UPDATE market_cap_alerts
            SET status = 'triggered',
                last_observed_market_cap_usd = ?,
                triggered_market_cap_usd = ?,
                triggered_at = ?,
                notification_status = 'pending',
                updated_at = ?
            WHERE id = ? AND status = 'active'
          `)
          .run(currMc, currMc, now, now, alert.id);

        if (updateRes.changes > 0) {
          const trigId = 'trig_' + now + '_' + crypto.randomBytes(3).toString('hex');
          db.prepare(`
            INSERT INTO triggered_alerts (
              id, alert_id, user_id, tracked_token_id, token_address, token_name, token_symbol,
              target_market_cap_usd, direction, triggered_market_cap_usd, triggered_at, notification_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
          `).run(
            trigId,
            String(alert.id),
            String(alert.user_id),
            String(alert.tracked_token_id),
            String(alert.token_address),
            String(alert.token_name),
            String(alert.token_symbol),
            target,
            direction,
            currMc,
            now
          );

          dispatches.push({
            userId: String(alert.user_id),
            alertId: String(alert.id),
            triggeredAlertId: trigId,
            tokenAddress: String(alert.token_address),
            tokenName: String(alert.token_name),
            tokenSymbol: String(alert.token_symbol),
            tokenLogo: params.tokenLogo,
            targetMarketCapUsd: target,
            triggeredMarketCapUsd: currMc,
            direction,
            triggeredAt: now,
          });
        }
      } else {
        db.prepare(`
          UPDATE market_cap_alerts
          SET last_observed_market_cap_usd = ?, updated_at = ?
          WHERE id = ? AND status = 'active'
        `).run(currMc, now, alert.id);
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return dispatches;
}

let isTrackerMonitorRunning = false;
let lastTrackerCycleAt: number | null = null;
let lastTrackerCycleStatus: 'idle' | 'ok' | 'rate_limited' | 'error' = 'idle';
let rateLimitedUntil = 0;

async function runTrackerMonitorCycle(filterUserId?: string, force = false): Promise<void> {
  if (isTrackerMonitorRunning && !filterUserId) return;
  const now = Date.now();
  if (!force && now < rateLimitedUntil) {
    return;
  }

  if (!filterUserId) {
    isTrackerMonitorRunning = true;
  }

  try {
    const activeTokens = filterUserId
      ? (db.prepare('SELECT * FROM tracked_tokens WHERE user_id = ? AND is_paused = 0').all(filterUserId) as any[])
      : (db.prepare('SELECT * FROM tracked_tokens WHERE is_paused = 0').all() as any[]);

    if (activeTokens.length === 0) {
      lastTrackerCycleAt = Date.now();
      lastTrackerCycleStatus = 'ok';
      return;
    }

    const addresses = Array.from(new Set(activeTokens.map(r => String(r.token_address))));
    const fetchResult = await fetchTrackerMarketSnapshots(addresses);

    if (fetchResult.rateLimited) {
      rateLimitedUntil = Date.now() + 30000;
      lastTrackerCycleStatus = 'rate_limited';
    } else if (fetchResult.apiError && fetchResult.snapshots.size === 0) {
      lastTrackerCycleStatus = 'error';
    } else {
      lastTrackerCycleStatus = 'ok';
    }
    lastTrackerCycleAt = Date.now();

    const allPendingDispatches: PendingTriggerDispatch[] = [];

    for (const row of activeTokens) {
      const snap = fetchResult.snapshots.get(String(row.token_address).toLowerCase());
      if (!snap) {
        const staleFlag = fetchResult.rateLimited || fetchResult.apiError ? 'delayed' : 'unavailable';
        db.prepare('UPDATE tracked_tokens SET data_status = ?, updated_at = ? WHERE id = ?').run(
          staleFlag,
          Date.now(),
          row.id
        );
        continue;
      }

      const dataStatus = snap.marketCapSource === 'marketCap' ? 'live' : snap.marketCapSource === 'fdv' ? 'live' : 'unavailable';

      db.prepare(`
        UPDATE tracked_tokens SET
          token_name = ?,
          token_symbol = ?,
          token_logo = ?,
          current_market_cap_usd = ?,
          fdv_usd = ?,
          market_cap_source = ?,
          price_usd = ?,
          price_sol = ?,
          liquidity_usd = ?,
          volume_24h_usd = ?,
          price_change_24h = ?,
          data_status = ?,
          last_market_data_at = ?,
          updated_at = ?
        WHERE id = ?
      `).run(
        snap.name || String(row.token_name),
        snap.symbol || String(row.token_symbol),
        snap.logoUrl || String(row.token_logo),
        snap.marketCapUsd,
        snap.fdvUsd,
        snap.marketCapSource,
        snap.priceUsd,
        snap.priceSol,
        snap.liquidityUsd,
        snap.volume24hUsd,
        snap.priceChange24h,
        dataStatus,
        snap.fetchedAt,
        Date.now(),
        row.id
      );

      const dispatches = evaluateAlertsForTrackedToken({
        trackedTokenId: String(row.id),
        currentMarketCapUsd: snap.marketCapUsd,
        marketCapSource: snap.marketCapSource,
        tokenLogo: snap.logoUrl || String(row.token_logo),
      });
      allPendingDispatches.push(...dispatches);
    }

    for (const dispatch of allPendingDispatches) {
      await deliverPushNotificationForTrigger(dispatch);
    }
  } catch (err) {
    console.error('Tracker monitor cycle error:', err);
    lastTrackerCycleStatus = 'error';
  } finally {
    if (!filterUserId) {
      isTrackerMonitorRunning = false;
    }
  }
}

function getActiveEndpointsForUser(userId: string): string[] {
  const rows = db
    .prepare('SELECT endpoint FROM notification_subscriptions WHERE user_id = ? AND is_active = 1 ORDER BY updated_at DESC')
    .all(userId) as Array<{ endpoint: string }>;
  return rows.map(r => String(r.endpoint));
}

function isSafePushEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.port && parsed.port !== '443') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host.length < 4) return false;
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.localhost')
    ) {
      return false;
    }
    // Block IPv4 loopback, private RFC1918, and link-local / cloud metadata ranges
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      const parts = host.split('.').map(Number);
      if (parts.some(p => !Number.isInteger(p) || p < 0 || p > 255)) return false;
      const [a, b] = parts;
      if (a === 127 || a === 10 || a === 0) return false;
      if (a === 169 && b === 254) return false;
      if (a === 172 && b >= 16 && b <= 31) return false;
      if (a === 192 && b === 168) return false;
      if (a === 100 && b >= 64 && b <= 127) return false;
    }
    // Block IPv6 literals / private ranges
    if (host.startsWith('[') || host.includes(':')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function getTrackerStatePayload(userId: string) {
  const trackedTokens = db
    .prepare('SELECT * FROM tracked_tokens WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId)
    .map(serializeTrackedToken);
  const alerts = db
    .prepare('SELECT * FROM market_cap_alerts WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId)
    .map(serializeMarketCapAlert);
  const triggeredAlerts = db
    .prepare('SELECT * FROM triggered_alerts WHERE user_id = ? ORDER BY triggered_at DESC LIMIT 200')
    .all(userId)
    .map(serializeTriggeredAlert);
  const deliveryLogs = db
    .prepare('SELECT * FROM notification_delivery_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 100')
    .all(userId)
    .map(serializeDeliveryLog);
  const activeEndpoints = getActiveEndpointsForUser(userId);

  return {
    trackedTokens,
    alerts,
    triggeredAlerts,
    deliveryLogs,
    pushSubscriptionCount: activeEndpoints.length,
    activeEndpoints,
    monitorConfig: {
      pollIntervalMs: TRACKER_POLL_INTERVAL_MS,
      lastCycleAt: lastTrackerCycleAt,
      lastCycleStatus: lastTrackerCycleStatus,
      vapidSource: vapidConfig.source,
    },
  };
}

// =========================================================================
// EXPRESS APP & MIDDLEWARE
// =========================================================================
interface AuthedRequest extends Request {
  authUser?: DbUserRow;
  authToken?: string;
}

function getBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const row = db
    .prepare(`
      SELECT u.* FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > ?
    `)
    .get(token, Date.now()) as DbUserRow | undefined;
  if (!row) {
    res.status(401).json({ error: 'Session expired or invalid' });
    return;
  }
  req.authUser = row;
  req.authToken = token;
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Identify authentic DEX ON DEMO backend API responses and disable caching
  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-DexOnDemo-Api', '1');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      mode: 'sqlite',
      pushReady: Boolean(vapidConfig.publicKey),
      vapidSource: vapidConfig.source,
    });
  });

  // -----------------------------------------------------------------------
  // AUTH ROUTES
  // -----------------------------------------------------------------------
  app.post('/api/auth/signup', (req: Request, res: Response) => {
    try {
      const cleanUser = String(req.body?.username || '').trim();
      const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!cleanUser || !cleanEmail || !password) {
        res.status(400).json({ error: 'All fields are required.' });
        return;
      }
      if (cleanUser.length < 3 || !/^[a-zA-Z0-9_]+$/.test(cleanUser)) {
        res.status(400).json({ error: 'Username must be at least 3 characters (letters, numbers, underscores).' });
        return;
      }
      if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }

      const existingUser = db.prepare('SELECT id FROM users WHERE username = ?').get(cleanUser);
      if (existingUser) {
        res.status(409).json({ error: 'Username is already taken. Please choose another.' });
        return;
      }
      const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
      if (existingEmail) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const id = 'user_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex');
      const now = Date.now();
      let referralCode = generateReferralCode(cleanUser);
      while (db.prepare('SELECT 1 FROM users WHERE referral_code = ?').get(referralCode)) {
        referralCode = generateReferralCode(cleanUser);
      }

      const passwordHash = hashPasswordSecure(password);

      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(`
          INSERT INTO users (id, username, email, password_hash, referral_code, created_at, is_admin)
          VALUES (?, ?, ?, ?, ?, ?, 0)
        `).run(id, cleanUser, cleanEmail, passwordHash, referralCode, now);

        db.prepare(`
          INSERT INTO wallets (user_id, virtual_sol_balance, initial_sol_balance, total_deposited_sol, total_trades_count)
          VALUES (?, 100.0, 100.0, 0, 0)
        `).run(id);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as DbUserRow;
      const token = createSession(id);
      res.status(201).json({
        token,
        ...getUserPayload(userRow),
      });
    } catch (err: any) {
      console.error('Signup error:', err);
      res.status(500).json({ error: 'Failed to create account.' });
    }
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    try {
      const identifier = String(req.body?.identifier || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!identifier || !password) {
        res.status(400).json({ error: 'Username/email and password are required.' });
        return;
      }

      const userRow = db
        .prepare('SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?')
        .get(identifier, identifier) as DbUserRow | undefined;

      if (!userRow) {
        res.status(401).json({ error: 'Invalid username/email or password.' });
        return;
      }

      const check = verifyPassword(password, userRow.password_hash);
      if (!check.valid) {
        res.status(401).json({ error: 'Invalid username/email or password.' });
        return;
      }

      if (check.needsUpgrade) {
        const upgraded = hashPasswordSecure(password);
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(upgraded, userRow.id);
      }

      const token = createSession(userRow.id);
      res.json({
        token,
        ...getUserPayload(userRow),
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Login failed.' });
    }
  });

  app.post('/api/auth/reset-password', (req: Request, res: Response) => {
    try {
      const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
      const newPassword = String(req.body?.newPassword || '');

      if (!cleanEmail || newPassword.length < 6) {
        res.status(400).json({ error: 'Valid email and password (min 6 chars) required.' });
        return;
      }

      const userRow = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(cleanEmail) as DbUserRow | undefined;
      if (!userRow) {
        res.status(404).json({ error: 'No account registered with this email.' });
        return;
      }

      const nextHash = hashPasswordSecure(newPassword);
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, userRow.id);
      res.json({ success: true });
    } catch (err) {
      console.error('Reset password error:', err);
      res.status(500).json({ error: 'Failed to reset password.' });
    }
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.authToken) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(req.authToken);
    }
    res.json({ success: true });
  });

  app.get('/api/me', requireAuth, (req: AuthedRequest, res: Response) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    res.json(getUserPayload(req.authUser));
  });

  // One-time safe migration of pre-existing legitimate browser localStorage accounts into shared SQLite DB
  app.post('/api/auth/migrate-local', (req: Request, res: Response) => {
    try {
      const localUsers: any[] = Array.isArray(req.body?.users) ? req.body.users : [];
      const localWallets: Record<string, any> = req.body?.wallets && typeof req.body.wallets === 'object' ? req.body.wallets : {};
      const localPositions: any[] = Array.isArray(req.body?.positions) ? req.body.positions : [];
      const localTrades: any[] = Array.isArray(req.body?.trades) ? req.body.trades : [];
      const localWatchlists: Record<string, any[]> = req.body?.watchlists && typeof req.body.watchlists === 'object' ? req.body.watchlists : {};
      const currentUserId = typeof req.body?.currentUserId === 'string' ? req.body.currentUserId : '';

      let activeToken: string | null = null;
      let activeUserRow: DbUserRow | null = null;

      db.exec('BEGIN IMMEDIATE');
      try {
        for (const u of localUsers) {
          if (!u || !u.id || u.id === 'user_demo_guest' || !u.username || !u.email) continue;

          // Only insert if not already in SQLite
          const existing = db
            .prepare('SELECT * FROM users WHERE id = ? OR LOWER(username) = ? OR LOWER(email) = ?')
            .get(u.id, String(u.username).toLowerCase(), String(u.email).toLowerCase()) as DbUserRow | undefined;

          if (existing) {
            // Only auto-issue a session token if matching local credential proof is supplied
            if (
              currentUserId &&
              (existing.id === currentUserId || u.id === currentUserId) &&
              typeof u.passwordHash === 'string' &&
              u.passwordHash.length > 0 &&
              u.passwordHash === existing.password_hash
            ) {
              activeUserRow = existing;
            }
            continue;
          }

          let refCode = String(u.referralCode || generateReferralCode(u.username));
          while (db.prepare('SELECT 1 FROM users WHERE referral_code = ?').get(refCode)) {
            refCode = generateReferralCode(u.username);
          }

          db.prepare(`
            INSERT INTO users (id, username, email, password_hash, referral_code, referred_by, created_at, is_admin)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            String(u.id),
            String(u.username).trim(),
            String(u.email).trim().toLowerCase(),
            String(u.passwordHash || hashPasswordSecure(crypto.randomBytes(16).toString('hex'))),
            refCode,
            u.referredBy ? String(u.referredBy) : null,
            Number(u.createdAt || Date.now()),
            u.isAdmin ? 1 : 0
          );

          const w = localWallets[u.id];
          db.prepare(`
            INSERT OR IGNORE INTO wallets (user_id, virtual_sol_balance, initial_sol_balance, total_deposited_sol, total_trades_count)
            VALUES (?, ?, ?, ?, ?)
          `).run(
            String(u.id),
            Number(w?.virtualSolBalance ?? 100.0),
            Number(w?.initialSolBalance ?? 100.0),
            Number(w?.totalDepositedSol ?? 0),
            Number(w?.totalTradesCount ?? 0)
          );

          const userPos = localPositions.filter(p => p && p.userId === u.id && p.id && p.tokenAddress);
          const insPos = db.prepare(`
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

          const userTrades = localTrades.filter(t => t && t.userId === u.id && t.id && t.tokenAddress);
          const insTrade = db.prepare(`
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

          const userWl = Array.isArray(localWatchlists[u.id]) ? localWatchlists[u.id] : [];
          const insWl = db.prepare(`
            INSERT OR IGNORE INTO watchlist (user_id, token_address, token_name, token_symbol, token_logo, added_at)
            VALUES (?, ?, ?, ?, ?, ?)
          `);
          for (const wItem of userWl) {
            if (typeof wItem === 'string' && wItem.trim()) {
              insWl.run(String(u.id), wItem.trim(), 'Solana Token', wItem.trim().slice(0, 4).toUpperCase(), '', Date.now());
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

          if (currentUserId && u.id === currentUserId) {
            activeUserRow = db.prepare('SELECT * FROM users WHERE id = ?').get(String(u.id)) as unknown as DbUserRow;
          }
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      if (activeUserRow) {
        activeToken = createSession(activeUserRow.id);
        res.json({
          migrated: true,
          token: activeToken,
          ...getUserPayload(activeUserRow),
        });
        return;
      }

      res.json({ migrated: true, token: null });
    } catch (err) {
      console.error('Migration error:', err);
      res.status(500).json({ error: 'Local migration failed.' });
    }
  });

  // -----------------------------------------------------------------------
  // TRADING & WALLET ROUTES (ATOMIC SERVER-ENFORCED MUTATIONS)
  // -----------------------------------------------------------------------
  app.post('/api/trade/buy', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      const token = req.body?.token;
      const solAmount = Number(req.body?.solAmount);
      const slippagePercent = Math.max(0, Math.min(50, Number(req.body?.slippagePercent ?? 1.0)));
      const tpConfig = req.body?.tpConfig || { enabled: false, type: 'percentage', value: 50, triggerPriceSol: 0 };
      const slConfig = req.body?.slConfig || { enabled: false, type: 'percentage', value: 20, triggerPriceSol: 0 };

      if (!token || !token.address || !Number.isFinite(solAmount) || solAmount <= 0) {
        res.status(400).json({ error: 'Valid token and positive SOL amount are required.' });
        return;
      }

      const tokenAddress = String(token.address).trim();
      const clientPriceSol = Number(token.priceSol);
      if (!Number.isFinite(clientPriceSol) || clientPriceSol <= 0) {
        res.status(400).json({ error: 'Token price unavailable.' });
        return;
      }

      const solUsdPrice = Number(req.body?.solUsdPrice) > 5 ? Number(req.body.solUsdPrice) : await fetchServerSolPrice();
      const priorityFee = 0.0005;
      const totalDeduction = solAmount + priorityFee;

      const effectivePriceSol = clientPriceSol * (1 + (slippagePercent / 100) * 0.5);
      const tokensReceived = solAmount / effectivePriceSol;

      saveCachedPrice(
        tokenAddress,
        clientPriceSol,
        Number(token.priceUsd) > 0 ? Number(token.priceUsd) : clientPriceSol * solUsdPrice,
        Number(token.marketCapUsd || 0)
      );

      const now = Date.now();
      const orderId = 'trade_' + now + '_' + crypto.randomBytes(3).toString('hex');

      db.exec('BEGIN IMMEDIATE');
      try {
        const walletRow = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(authUser.id) as any;
        if (!walletRow || Number(walletRow.virtual_sol_balance) < totalDeduction) {
          db.exec('ROLLBACK');
          res.status(400).json({ error: 'Insufficient virtual SOL balance' });
          return;
        }

        const nextBalance = Number((Number(walletRow.virtual_sol_balance) - totalDeduction).toFixed(5));
        db.prepare(`
          UPDATE wallets
          SET virtual_sol_balance = ?, total_trades_count = total_trades_count + 1
          WHERE user_id = ?
        `).run(nextBalance, authUser.id);

        const existingOpen = db
          .prepare("SELECT * FROM positions WHERE user_id = ? AND LOWER(token_address) = LOWER(?) AND status = 'open' LIMIT 1")
          .get(authUser.id, tokenAddress) as any;

        if (existingOpen) {
          const newTotalTokens = Number(existingOpen.amount_tokens) + tokensReceived;
          const newTotalInvested = Number(existingOpen.total_sol_invested) + solAmount;
          const weightedAvgEntrySol = newTotalInvested / newTotalTokens;
          const weightedAvgEntryUsd = weightedAvgEntrySol * solUsdPrice;

          db.prepare(`
            UPDATE positions SET
              amount_tokens = ?,
              total_tokens_bought = ?,
              total_sol_invested = ?,
              entry_price_sol = ?,
              entry_price_usd = ?,
              last_price_updated_at = ?,
              tp_enabled = ?,
              tp_type = ?,
              tp_value = ?,
              tp_trigger_price_sol = ?,
              sl_enabled = ?,
              sl_type = ?,
              sl_value = ?,
              sl_trigger_price_sol = ?
            WHERE id = ? AND user_id = ?
          `).run(
            newTotalTokens,
            Number(existingOpen.total_tokens_bought || existingOpen.amount_tokens) + tokensReceived,
            newTotalInvested,
            weightedAvgEntrySol,
            weightedAvgEntryUsd,
            now,
            tpConfig.enabled ? 1 : existingOpen.tp_enabled,
            tpConfig.enabled ? String(tpConfig.type || 'percentage') : existingOpen.tp_type,
            tpConfig.enabled ? Number(tpConfig.value || 50) : existingOpen.tp_value,
            tpConfig.enabled ? Number(tpConfig.triggerPriceSol || 0) : existingOpen.tp_trigger_price_sol,
            slConfig.enabled ? 1 : existingOpen.sl_enabled,
            slConfig.enabled ? String(slConfig.type || 'percentage') : existingOpen.sl_type,
            slConfig.enabled ? Number(slConfig.value || 20) : existingOpen.sl_value,
            slConfig.enabled ? Number(slConfig.triggerPriceSol || 0) : existingOpen.sl_trigger_price_sol,
            existingOpen.id,
            authUser.id
          );
        } else {
          const posId = 'pos_' + now + '_' + crypto.randomBytes(3).toString('hex');
          db.prepare(`
            INSERT INTO positions (
              id, user_id, token_address, token_symbol, token_name, token_logo,
              amount_tokens, total_tokens_bought, entry_price_sol, entry_price_usd, entry_market_cap_usd,
              total_sol_invested, entry_timestamp, last_price_updated_at,
              tp_enabled, tp_type, tp_value, tp_trigger_price_sol,
              sl_enabled, sl_type, sl_value, sl_trigger_price_sol,
              status, realized_pnl_sol
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 0)
          `).run(
            posId,
            authUser.id,
            tokenAddress,
            String(token.symbol || 'TOKEN'),
            String(token.name || 'Solana Token'),
            String(token.logoUrl || ''),
            tokensReceived,
            tokensReceived,
            effectivePriceSol,
            effectivePriceSol * solUsdPrice,
            Number(token.marketCapUsd || 0),
            solAmount,
            now,
            now,
            tpConfig.enabled ? 1 : 0,
            String(tpConfig.type || 'percentage'),
            Number(tpConfig.value || 50),
            Number(tpConfig.triggerPriceSol || 0),
            slConfig.enabled ? 1 : 0,
            String(slConfig.type || 'percentage'),
            Number(slConfig.value || 20),
            Number(slConfig.triggerPriceSol || 0)
          );
        }

        db.prepare(`
          INSERT INTO trades (
            id, user_id, type, token_address, token_symbol, token_name, token_logo,
            sol_amount, token_amount, price_sol, price_usd, slippage_percent, fee_sol,
            timestamp, trigger_reason
          ) VALUES (?, ?, 'buy', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual')
        `).run(
          orderId,
          authUser.id,
          tokenAddress,
          String(token.symbol || 'TOKEN'),
          String(token.name || 'Solana Token'),
          String(token.logoUrl || ''),
          solAmount,
          tokensReceived,
          effectivePriceSol,
          effectivePriceSol * solUsdPrice,
          slippagePercent,
          priorityFee,
          now
        );

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const payload = getUserPayload(authUser);
      res.json({
        success: true,
        orderId,
        tokensReceived,
        solAmount,
        ...payload,
      });
    } catch (err) {
      console.error('Buy error:', err);
      res.status(500).json({ error: 'Failed to execute simulated buy.' });
    }
  });

  app.post('/api/trade/sell', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      const positionId = String(req.body?.positionId || '');
      const sellPercent = Math.min(100, Math.max(1, Number(req.body?.sellPercent ?? 100)));
      const slippagePercent = Math.max(0, Math.min(50, Number(req.body?.slippagePercent ?? 1.0)));
      const reason =
        req.body?.reason === 'take_profit' || req.body?.reason === 'stop_loss'
          ? String(req.body.reason)
          : 'manual';

      const posRow = db
        .prepare("SELECT * FROM positions WHERE id = ? AND user_id = ? AND status = 'open'")
        .get(positionId, authUser.id) as any;

      if (!posRow) {
        res.status(404).json({ error: 'Active position not found' });
        return;
      }

      const clientPriceSol = Number(req.body?.currentPriceSol);
      const cached = getCachedPriceForAddress(posRow.token_address);
      const currentPriceSol =
        Number.isFinite(clientPriceSol) && clientPriceSol > 0
          ? clientPriceSol
          : cached && cached.priceSol > 0
          ? cached.priceSol
          : Number(posRow.entry_price_sol);

      const solUsdPrice =
        Number(req.body?.solUsdPrice) > 5 ? Number(req.body.solUsdPrice) : await fetchServerSolPrice();

      saveCachedPrice(posRow.token_address, currentPriceSol, currentPriceSol * solUsdPrice);

      const fraction = sellPercent / 100;
      const tokensToSell = Number(posRow.amount_tokens) * fraction;
      const effectiveSellPriceSol = currentPriceSol * (1 - (slippagePercent / 100) * 0.5);
      const solReturned = tokensToSell * effectiveSellPriceSol;
      const priorityFee = 0.0005;
      const netSol = Math.max(0, solReturned - priorityFee);

      const costBasisSol = Number(posRow.total_sol_invested) * fraction;
      const pnlSol = netSol - costBasisSol;
      const pnlPercent = costBasisSol > 0 ? (pnlSol / costBasisSol) * 100 : 0;

      const now = Date.now();
      const orderId = 'trade_' + now + '_' + crypto.randomBytes(3).toString('hex');

      db.exec('BEGIN IMMEDIATE');
      try {
        const freshPos = db
          .prepare("SELECT * FROM positions WHERE id = ? AND user_id = ? AND status = 'open'")
          .get(positionId, authUser.id) as any;
        if (!freshPos) {
          db.exec('ROLLBACK');
          res.status(404).json({ error: 'Position already closed' });
          return;
        }

        const walletRow = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(authUser.id) as any;
        const nextBalance = Number((Number(walletRow.virtual_sol_balance) + netSol).toFixed(5));
        db.prepare(`
          UPDATE wallets
          SET virtual_sol_balance = ?, total_trades_count = total_trades_count + 1
          WHERE user_id = ?
        `).run(nextBalance, authUser.id);

        if (fraction >= 0.99) {
          const cumulativeRealized = Number(freshPos.realized_pnl_sol || 0) + pnlSol;
          db.prepare(`
            UPDATE positions SET
              status = 'closed',
              amount_tokens = 0,
              total_sol_invested = 0,
              close_price_sol = ?,
              close_timestamp = ?,
              close_reason = ?,
              realized_pnl_sol = ?,
              realized_pnl_percent = ?
            WHERE id = ? AND user_id = ?
          `).run(effectiveSellPriceSol, now, reason, cumulativeRealized, pnlPercent, positionId, authUser.id);
        } else {
          db.prepare(`
            UPDATE positions SET
              amount_tokens = ?,
              total_sol_invested = ?,
              realized_pnl_sol = ?
            WHERE id = ? AND user_id = ?
          `).run(
            Number(freshPos.amount_tokens) - tokensToSell,
            Number(freshPos.total_sol_invested) - costBasisSol,
            Number(freshPos.realized_pnl_sol || 0) + pnlSol,
            positionId,
            authUser.id
          );
        }

        db.prepare(`
          INSERT INTO trades (
            id, user_id, type, token_address, token_symbol, token_name, token_logo,
            sol_amount, token_amount, price_sol, price_usd, slippage_percent, fee_sol,
            timestamp, trigger_reason, pnl_sol, pnl_percent
          ) VALUES (?, ?, 'sell', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          orderId,
          authUser.id,
          posRow.token_address,
          posRow.token_symbol,
          posRow.token_name,
          posRow.token_logo,
          netSol,
          tokensToSell,
          effectiveSellPriceSol,
          effectiveSellPriceSol * solUsdPrice,
          slippagePercent,
          priorityFee,
          now,
          reason,
          pnlSol,
          pnlPercent
        );

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const payload = getUserPayload(authUser);
      res.json({
        success: true,
        orderId,
        tokensToSell,
        netSol,
        pnlSol,
        pnlPercent,
        ...payload,
      });
    } catch (err) {
      console.error('Sell error:', err);
      res.status(500).json({ error: 'Failed to execute simulated sell.' });
    }
  });

  app.patch('/api/positions/:id/tpsl', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      const posId = String(req.params.id || '');
      const tpConfig = req.body?.tpConfig || {};
      const slConfig = req.body?.slConfig || {};

      const existing = db.prepare('SELECT id FROM positions WHERE id = ? AND user_id = ?').get(posId, authUser.id);
      if (!existing) {
        res.status(404).json({ error: 'Position not found' });
        return;
      }

      db.prepare(`
        UPDATE positions SET
          tp_enabled = ?,
          tp_type = ?,
          tp_value = ?,
          tp_trigger_price_sol = ?,
          sl_enabled = ?,
          sl_type = ?,
          sl_value = ?,
          sl_trigger_price_sol = ?
        WHERE id = ? AND user_id = ?
      `).run(
        tpConfig.enabled ? 1 : 0,
        String(tpConfig.type || 'percentage'),
        Number(tpConfig.value || 50),
        Number(tpConfig.triggerPriceSol || 0),
        slConfig.enabled ? 1 : 0,
        String(slConfig.type || 'percentage'),
        Number(slConfig.value || 20),
        Number(slConfig.triggerPriceSol || 0),
        posId,
        authUser.id
      );

      res.json(getUserPayload(authUser));
    } catch (err) {
      console.error('Update TP/SL error:', err);
      res.status(500).json({ error: 'Failed to update TP/SL targets.' });
    }
  });

  app.post('/api/wallet/faucet', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      db.prepare(`
        UPDATE wallets SET
          virtual_sol_balance = ROUND(virtual_sol_balance + 20.0, 4),
          total_deposited_sol = total_deposited_sol + 20.0
        WHERE user_id = ?
      `).run(authUser.id);

      res.json(getUserPayload(authUser));
    } catch (err) {
      console.error('Faucet error:', err);
      res.status(500).json({ error: 'Failed to claim faucet.' });
    }
  });

  app.post('/api/wallet/reset', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('DELETE FROM positions WHERE user_id = ?').run(authUser.id);
        db.prepare('DELETE FROM trades WHERE user_id = ?').run(authUser.id);
        db.prepare('DELETE FROM watchlist WHERE user_id = ?').run(authUser.id);
        db.prepare(`
          UPDATE wallets SET
            virtual_sol_balance = 100.0,
            initial_sol_balance = 100.0,
            total_deposited_sol = 0,
            total_trades_count = 0
          WHERE user_id = ?
        `).run(authUser.id);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      res.json(getUserPayload(authUser));
    } catch (err) {
      console.error('Reset simulator error:', err);
      res.status(500).json({ error: 'Failed to reset user simulator state.' });
    }
  });

  // -----------------------------------------------------------------------
  // WATCHLIST & ANNOUNCEMENTS ROUTES
  // -----------------------------------------------------------------------
  app.post('/api/watchlist/toggle', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      const cleanAddress = String(req.body?.address || '').trim();
      if (!cleanAddress) {
        res.status(400).json({ error: 'Token contract address is required.' });
        return;
      }

      const existing = db
        .prepare('SELECT * FROM watchlist WHERE user_id = ? AND LOWER(token_address) = LOWER(?)')
        .get(authUser.id, cleanAddress) as any;

      let action: 'added' | 'removed';
      if (existing) {
        db.prepare('DELETE FROM watchlist WHERE user_id = ? AND token_address = ?').run(
          authUser.id,
          existing.token_address
        );
        action = 'removed';
      } else {
        db.prepare(`
          INSERT INTO watchlist (user_id, token_address, token_name, token_symbol, token_logo, added_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(
          authUser.id,
          cleanAddress,
          String(req.body?.name || req.body?.symbol || 'Solana Token'),
          String(req.body?.symbol || 'TOKEN'),
          String(req.body?.logoUrl || ''),
          Date.now()
        );
        action = 'added';
      }

      const items = db
        .prepare('SELECT * FROM watchlist WHERE user_id = ? ORDER BY added_at DESC')
        .all(authUser.id)
        .map(serializeWatchlist);

      res.json({ action, items });
    } catch (err) {
      console.error('Watchlist toggle error:', err);
      res.status(500).json({ error: 'Failed to update watchlist.' });
    }
  });

  app.get('/api/announcements', (_req: Request, res: Response) => {
    try {
      const rows = db.prepare('SELECT * FROM announcements ORDER BY is_pinned DESC, date DESC').all() as any[];
      res.json({
        announcements: rows.map(r => ({
          id: r.id,
          title: r.title,
          titleHa: r.title_ha,
          content: r.content,
          contentHa: r.content_ha,
          date: r.date,
          category: r.category,
          isPinned: r.is_pinned === 1,
        })),
      });
    } catch (err) {
      console.error('Announcements get error:', err);
      res.status(500).json({ error: 'Failed to fetch announcements.' });
    }
  });

  app.post('/api/announcements', (req: Request, res: Response) => {
    try {
      const titleEn = String(req.body?.titleEn || '').trim();
      const titleHa = String(req.body?.titleHa || titleEn).trim();
      const contentEn = String(req.body?.contentEn || '').trim();
      const contentHa = String(req.body?.contentHa || contentEn).trim();
      if (!titleEn || !contentEn) {
        res.status(400).json({ error: 'Title and content are required.' });
        return;
      }
      const id = 'ann_' + Date.now();
      const date = new Date().toISOString().split('T')[0];
      db.prepare(`
        INSERT INTO announcements (id, title, title_ha, content, content_ha, date, category, is_pinned)
        VALUES (?, ?, ?, ?, ?, ?, 'announcement', 0)
      `).run(id, titleEn, titleHa, contentEn, contentHa, date);

      res.status(201).json({
        announcement: {
          id,
          title: titleEn,
          titleHa,
          content: contentEn,
          contentHa,
          date,
          category: 'announcement',
          isPinned: false,
        },
      });
    } catch (err) {
      console.error('Announcement post error:', err);
      res.status(500).json({ error: 'Failed to publish announcement.' });
    }
  });

  // -----------------------------------------------------------------------
  // TOKEN TRACKER, MARKET CAP ALERTS & ANDROID WEB PUSH ROUTES
  // Strictly authenticated and scoped by req.authUser.id
  // -----------------------------------------------------------------------
  app.get('/api/tracker/push/vapid-public-key', requireAuth, (_req: AuthedRequest, res: Response) => {
    res.json({ publicKey: vapidConfig.publicKey, source: vapidConfig.source });
  });

  app.post('/api/tracker/push/subscribe', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      const endpoint = String(req.body?.subscription?.endpoint || '').trim();
      const p256dh = String(req.body?.subscription?.keys?.p256dh || '').trim();
      const auth = String(req.body?.subscription?.keys?.auth || '').trim();
      const userAgent = String(req.headers['user-agent'] || '').slice(0, 200);

      if (!endpoint || !isSafePushEndpoint(endpoint) || !p256dh || !auth) {
        res.status(400).json({ error: 'Valid HTTPS Web Push subscription object is required.' });
        return;
      }

      const now = Date.now();
      const subId = 'sub_' + now + '_' + crypto.randomBytes(3).toString('hex');

      // Re-bind endpoint strictly to current authenticated user so subscriptions never cross users
      db.prepare(`
        INSERT INTO notification_subscriptions (
          id, user_id, endpoint, p256dh, auth, user_agent, is_active, created_at, updated_at, last_error
        ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, NULL)
        ON CONFLICT(endpoint) DO UPDATE SET
          user_id = excluded.user_id,
          p256dh = excluded.p256dh,
          auth = excluded.auth,
          user_agent = excluded.user_agent,
          is_active = 1,
          updated_at = excluded.updated_at,
          last_error = NULL
      `).run(subId, authUser.id, endpoint, p256dh, auth, userAgent, now, now);

      const activeEndpoints = getActiveEndpointsForUser(authUser.id);
      res.json({
        success: true,
        endpoint,
        pushSubscriptionCount: activeEndpoints.length,
        activeEndpoints,
      });
    } catch (err) {
      console.error('Push subscribe error:', err);
      res.status(500).json({ error: 'Failed to save push notification subscription.' });
    }
  });

  app.post('/api/tracker/push/unsubscribe', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      const endpoint = String(req.body?.endpoint || '').trim();
      if (endpoint) {
        db.prepare('DELETE FROM notification_subscriptions WHERE user_id = ? AND endpoint = ?').run(
          authUser.id,
          endpoint
        );
      } else {
        db.prepare('DELETE FROM notification_subscriptions WHERE user_id = ?').run(authUser.id);
      }
      const activeEndpoints = getActiveEndpointsForUser(authUser.id);

      res.json({
        success: true,
        pushSubscriptionCount: activeEndpoints.length,
        activeEndpoints,
      });
    } catch (err) {
      console.error('Push unsubscribe error:', err);
      res.status(500).json({ error: 'Failed to remove push notification subscription.' });
    }
  });

  app.post('/api/tracker/push/test', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      const preferredEndpoint = String(req.body?.endpoint || '').trim();
      const subs = db
        .prepare('SELECT * FROM notification_subscriptions WHERE user_id = ? AND is_active = 1')
        .all(authUser.id) as any[];

      if (subs.length === 0) {
        res.status(400).json({
          error: 'No active push subscription registered on the server for your account. Tap Enable Push Alerts first.',
        });
        return;
      }

      const targetSubs =
        preferredEndpoint && subs.some(s => String(s.endpoint) === preferredEndpoint)
          ? subs.filter(s => String(s.endpoint) === preferredEndpoint)
          : subs;

      const title = 'DEX ON DEMO 🚀';
      const body = `Test Market Cap Alert verified for @${authUser.username}! Background Web Push delivery is active.`;
      const payloadJson = JSON.stringify({
        title,
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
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
            { TTL: 300 }
          );
          delivered++;
          db.prepare('UPDATE notification_subscriptions SET last_success_at = ?, last_error = NULL WHERE id = ?').run(
            Date.now(),
            sub.id
          );
          db.prepare(`
            INSERT INTO notification_delivery_logs (
              id, user_id, alert_id, triggered_alert_id, subscription_id,
              token_address, token_symbol, title, body, status, http_status, error_message, created_at
            ) VALUES (?, ?, NULL, NULL, ?, 'TEST', 'TEST', ?, ?, 'delivered', ?, NULL, ?)
          `).run(logId, authUser.id, String(sub.id), title, body, Number(pushRes.statusCode || 201), Date.now());
        } catch (err: any) {
          failed++;
          const statusCode = Number(err?.statusCode || 0);
          const errMsg = String(err?.body || err?.message || 'Push send failed').slice(0, 240);
          lastErrorMessage = statusCode ? `HTTP ${statusCode}: ${errMsg}` : errMsg;
          if (statusCode === 404 || statusCode === 410) {
            db.prepare('UPDATE notification_subscriptions SET is_active = 0, last_error = ? WHERE id = ?').run(
              `Expired (${statusCode})`,
              sub.id
            );
          } else {
            db.prepare('UPDATE notification_subscriptions SET last_error = ? WHERE id = ?').run(lastErrorMessage, sub.id);
          }
          db.prepare(`
            INSERT INTO notification_delivery_logs (
              id, user_id, alert_id, triggered_alert_id, subscription_id,
              token_address, token_symbol, title, body, status, http_status, error_message, created_at
            ) VALUES (?, ?, NULL, NULL, ?, 'TEST', 'TEST', ?, ?, ?, ?, ?, ?)
          `).run(
            logId,
            authUser.id,
            String(sub.id),
            title,
            body,
            statusCode === 404 || statusCode === 410 ? 'expired_removed' : 'failed',
            statusCode || null,
            errMsg,
            Date.now()
          );
        }
      }

      res.json({
        success: delivered > 0,
        delivered,
        failed,
        error: delivered === 0 ? lastErrorMessage || 'Push service rejected the notification.' : undefined,
        ...getTrackerStatePayload(authUser.id),
      });
    } catch (err) {
      console.error('Test push error:', err);
      res.status(500).json({ error: 'Failed to send test notification.' });
    }
  });

  app.get('/api/tracker/lookup', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const ca = String(req.query.ca || '').trim();
      if (!ca || ca.length < 20 || ca.length > 64 || !/^[1-9A-HJ-NP-Za-km-z]+$/.test(ca)) {
        res.status(400).json({ error: 'Please enter a valid Solana Contract Address (CA).' });
        return;
      }

      const fetchRes = await fetchTrackerMarketSnapshots([ca]);
      if (fetchRes.rateLimited) {
        res.status(429).json({ error: 'Market data provider is temporarily rate-limited. Please try again in a few seconds.' });
        return;
      }

      const snap = fetchRes.snapshots.get(ca.toLowerCase());
      if (!snap) {
        res.status(404).json({ error: 'Solana token not found on DexScreener for that Contract Address.' });
        return;
      }

      res.json({ token: snap });
    } catch (err) {
      console.error('Tracker lookup error:', err);
      res.status(500).json({ error: 'Failed to look up token metadata.' });
    }
  });

  app.get('/api/tracker/state', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      res.json(getTrackerStatePayload(req.authUser!.id));
    } catch (err) {
      console.error('Tracker state error:', err);
      res.status(500).json({ error: 'Failed to load Token Tracker data.' });
    }
  });

  app.post('/api/tracker/tokens', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      const ca = String(req.body?.tokenAddress || '').trim();
      if (!ca || ca.length < 20 || ca.length > 64 || !/^[1-9A-HJ-NP-Za-km-z]+$/.test(ca)) {
        res.status(400).json({ error: 'Please enter a valid Solana Contract Address (CA).' });
        return;
      }

      const fetchRes = await fetchTrackerMarketSnapshots([ca]);
      if (fetchRes.rateLimited) {
        res.status(429).json({ error: 'Market data provider rate-limited. Retry shortly.' });
        return;
      }
      const snap = fetchRes.snapshots.get(ca.toLowerCase());
      if (!snap) {
        res.status(404).json({ error: 'Solana token not found on DexScreener. Check the Contract Address.' });
        return;
      }

      const existing = db
        .prepare('SELECT id FROM tracked_tokens WHERE user_id = ? AND LOWER(token_address) = LOWER(?)')
        .get(authUser.id, snap.tokenAddress) as { id: string } | undefined;

      if (existing) {
        res.status(409).json({ error: `${snap.symbol} is already in your Token Tracker.` });
        return;
      }

      const now = Date.now();
      const id = 'trk_' + now + '_' + crypto.randomBytes(3).toString('hex');
      const dataStatus = snap.marketCapSource === 'unavailable' ? 'unavailable' : 'live';

      db.prepare(`
        INSERT INTO tracked_tokens (
          id, user_id, token_address, token_name, token_symbol, token_logo,
          current_market_cap_usd, fdv_usd, market_cap_source,
          price_usd, price_sol, liquidity_usd, volume_24h_usd, price_change_24h,
          is_paused, data_status, last_market_data_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
      `).run(
        id,
        authUser.id,
        snap.tokenAddress,
        snap.name,
        snap.symbol,
        snap.logoUrl,
        snap.marketCapUsd,
        snap.fdvUsd,
        snap.marketCapSource,
        snap.priceUsd,
        snap.priceSol,
        snap.liquidityUsd,
        snap.volume24hUsd,
        snap.priceChange24h,
        dataStatus,
        snap.fetchedAt,
        now,
        now
      );

      res.status(201).json({
        trackedTokenId: id,
        ...getTrackerStatePayload(authUser.id),
      });
    } catch (err) {
      console.error('Add tracked token error:', err);
      res.status(500).json({ error: 'Failed to add token to tracker.' });
    }
  });

  app.patch('/api/tracker/tokens/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      const tokenId = String(req.params.id || '');
      const existing = db
        .prepare('SELECT * FROM tracked_tokens WHERE id = ? AND user_id = ?')
        .get(tokenId, authUser.id) as any;

      if (!existing) {
        res.status(404).json({ error: 'Tracked token not found.' });
        return;
      }

      const nextPaused = req.body?.isPaused !== undefined ? (req.body.isPaused ? 1 : 0) : existing.is_paused;
      db.prepare('UPDATE tracked_tokens SET is_paused = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        nextPaused,
        Date.now(),
        tokenId,
        authUser.id
      );

      res.json(getTrackerStatePayload(authUser.id));
    } catch (err) {
      console.error('Update tracked token error:', err);
      res.status(500).json({ error: 'Failed to update tracked token.' });
    }
  });

  app.delete('/api/tracker/tokens/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      const tokenId = String(req.params.id || '');
      const del = db
        .prepare('DELETE FROM tracked_tokens WHERE id = ? AND user_id = ?')
        .run(tokenId, authUser.id);
      if (del.changes === 0) {
        res.status(404).json({ error: 'Tracked token not found.' });
        return;
      }
      res.json(getTrackerStatePayload(authUser.id));
    } catch (err) {
      console.error('Delete tracked token error:', err);
      res.status(500).json({ error: 'Failed to remove tracked token.' });
    }
  });

  app.post('/api/tracker/tokens/refresh', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      await runTrackerMonitorCycle(authUser.id, true);
      res.json(getTrackerStatePayload(authUser.id));
    } catch (err) {
      console.error('Refresh tracked tokens error:', err);
      res.status(500).json({ error: 'Failed to refresh tracked tokens.' });
    }
  });

  app.post('/api/tracker/alerts', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      const trackedTokenId = String(req.body?.trackedTokenId || '').trim();
      const targetMc = Number(req.body?.targetMarketCapUsd);
      const direction: AlertDirection = req.body?.direction === 'falls_to' ? 'falls_to' : 'rises_to';

      if (!trackedTokenId || !Number.isFinite(targetMc) || targetMc <= 0) {
        res.status(400).json({ error: 'Valid tracked token and positive Market Cap target are required.' });
        return;
      }

      const tokenRow = db
        .prepare('SELECT * FROM tracked_tokens WHERE id = ? AND user_id = ?')
        .get(trackedTokenId, authUser.id) as any;

      if (!tokenRow) {
        res.status(404).json({ error: 'Tracked token not found.' });
        return;
      }

      const currMc = Number(tokenRow.current_market_cap_usd || 0);
      const hasValidMc = tokenRow.market_cap_source === 'marketCap' && Number.isFinite(currMc) && currMc > 0;

      const alreadyPassed = hasValidMc
        ? (direction === 'rises_to' && currMc >= targetMc) || (direction === 'falls_to' && currMc <= targetMc)
        : false;

      const now = Date.now();
      const alertId = 'alt_' + now + '_' + crypto.randomBytes(3).toString('hex');

      db.prepare(`
        INSERT INTO market_cap_alerts (
          id, user_id, tracked_token_id, token_address, token_name, token_symbol,
          target_market_cap_usd, direction, status, already_passed_at_creation,
          last_observed_market_cap_usd, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)
      `).run(
        alertId,
        authUser.id,
        String(tokenRow.id),
        String(tokenRow.token_address),
        String(tokenRow.token_name),
        String(tokenRow.token_symbol),
        targetMc,
        direction,
        alreadyPassed ? 1 : 0,
        hasValidMc ? currMc : null,
        now,
        now
      );

      res.status(201).json({
        alertId,
        alreadyPassed,
        ...getTrackerStatePayload(authUser.id),
      });
    } catch (err) {
      console.error('Create alert error:', err);
      res.status(500).json({ error: 'Failed to create Market Cap alert.' });
    }
  });

  app.patch('/api/tracker/alerts/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      const alertId = String(req.params.id || '');
      const existing = db
        .prepare('SELECT * FROM market_cap_alerts WHERE id = ? AND user_id = ?')
        .get(alertId, authUser.id) as any;

      if (!existing) {
        res.status(404).json({ error: 'Alert not found.' });
        return;
      }

      const tokenRow = db
        .prepare('SELECT current_market_cap_usd, market_cap_source FROM tracked_tokens WHERE id = ? AND user_id = ?')
        .get(existing.tracked_token_id, authUser.id) as any;

      const currMc = Number(tokenRow?.current_market_cap_usd || 0);
      const hasValidMc = tokenRow?.market_cap_source === 'marketCap' && Number.isFinite(currMc) && currMc > 0;

      const nextTarget =
        req.body?.targetMarketCapUsd !== undefined
          ? Number(req.body.targetMarketCapUsd)
          : Number(existing.target_market_cap_usd);
      if (!Number.isFinite(nextTarget) || nextTarget <= 0) {
        res.status(400).json({ error: 'Target Market Cap must be a positive number.' });
        return;
      }

      const nextDirection: AlertDirection =
        req.body?.direction !== undefined
          ? req.body.direction === 'falls_to'
            ? 'falls_to'
            : 'rises_to'
          : existing.direction === 'falls_to'
          ? 'falls_to'
          : 'rises_to';

      const requestedAction = String(req.body?.action || '');
      let nextStatus = String(existing.status);
      let nextAlreadyPassed = existing.already_passed_at_creation === 1 ? 1 : 0;
      let nextLastObserved =
        existing.last_observed_market_cap_usd !== null && existing.last_observed_market_cap_usd !== undefined
          ? Number(existing.last_observed_market_cap_usd)
          : null;

      if (requestedAction === 'rearm') {
        nextStatus = 'active';
        nextAlreadyPassed = hasValidMc &&
          ((nextDirection === 'rises_to' && currMc >= nextTarget) ||
            (nextDirection === 'falls_to' && currMc <= nextTarget))
          ? 1
          : 0;
        nextLastObserved = hasValidMc ? currMc : null;
      } else if (requestedAction === 'pause') {
        if (existing.status === 'active') nextStatus = 'paused';
      } else if (requestedAction === 'resume') {
        if (existing.status === 'paused') {
          nextStatus = 'active';
          nextLastObserved = hasValidMc ? currMc : nextLastObserved;
          nextAlreadyPassed = hasValidMc &&
            ((nextDirection === 'rises_to' && currMc >= nextTarget) ||
              (nextDirection === 'falls_to' && currMc <= nextTarget))
            ? 1
            : 0;
        }
      } else if (req.body?.targetMarketCapUsd !== undefined || req.body?.direction !== undefined) {
        nextAlreadyPassed = hasValidMc &&
          ((nextDirection === 'rises_to' && currMc >= nextTarget) ||
            (nextDirection === 'falls_to' && currMc <= nextTarget))
          ? 1
          : 0;
        nextLastObserved = hasValidMc ? currMc : null;
      }

      db.prepare(`
        UPDATE market_cap_alerts SET
          target_market_cap_usd = ?,
          direction = ?,
          status = ?,
          already_passed_at_creation = ?,
          last_observed_market_cap_usd = ?,
          updated_at = ?
        WHERE id = ? AND user_id = ?
      `).run(nextTarget, nextDirection, nextStatus, nextAlreadyPassed, nextLastObserved, Date.now(), alertId, authUser.id);

      res.json(getTrackerStatePayload(authUser.id));
    } catch (err) {
      console.error('Update alert error:', err);
      res.status(500).json({ error: 'Failed to update alert.' });
    }
  });

  app.delete('/api/tracker/alerts/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      const alertId = String(req.params.id || '');
      const del = db
        .prepare('DELETE FROM market_cap_alerts WHERE id = ? AND user_id = ?')
        .run(alertId, authUser.id);
      if (del.changes === 0) {
        res.status(404).json({ error: 'Alert not found.' });
        return;
      }
      res.json(getTrackerStatePayload(authUser.id));
    } catch (err) {
      console.error('Delete alert error:', err);
      res.status(500).json({ error: 'Failed to delete alert.' });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // -----------------------------------------------------------------------
  // VITE DEV MIDDLEWARE / PRODUCTION STATIC ASSETS
  // -----------------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DEX ON DEMO server running on http://0.0.0.0:${PORT}`);
    console.log(`Token Tracker background monitor active (interval: ${TRACKER_POLL_INTERVAL_MS}ms)`);
  });

  // Persistent background Market Cap Alert monitor (continues running even when browser/app is closed)
  setTimeout(() => {
    runTrackerMonitorCycle();
  }, 4000);
  setInterval(() => {
    runTrackerMonitorCycle();
  }, TRACKER_POLL_INTERVAL_MS);
}

startServer().catch(err => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
