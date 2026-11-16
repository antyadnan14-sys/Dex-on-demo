import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const PORT = Number(process.env.PORT || 3000);
const SOL_MINT = 'So11111111111111111111111111111111111111112';
const DEFAULT_SOL_USD_PRICE = 188.5;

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

  CREATE INDEX IF NOT EXISTS idx_trades_user ON trades(user_id, timestamp DESC);
  CREATE INDEX IF NOT EXISTS idx_positions_user ON positions(user_id, status);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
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
// GLOBAL LEADERBOARD AGGREGATION (ACROSS ALL REGISTERED USERS)
// =========================================================================
async function computeGlobalLeaderboard(currentUserId?: string, forceRefreshPrices = false) {
  const openTokenRows = db
    .prepare("SELECT DISTINCT token_address FROM positions WHERE status = 'open'")
    .all() as { token_address: string }[];

  if (openTokenRows.length > 0) {
    await refreshServerPricesForAddresses(
      openTokenRows.map(r => r.token_address),
      forceRefreshPrices
    );
  }

  // Fetch all real registered users (exclude any legacy guest placeholder if ever present)
  const users = db
    .prepare("SELECT id, username, referral_code, created_at FROM users WHERE id != 'user_demo_guest'")
    .all() as { id: string; username: string; referral_code: string; created_at: number }[];

  const wallets = db.prepare('SELECT user_id, initial_sol_balance FROM wallets').all() as {
    user_id: string;
    initial_sol_balance: number;
  }[];
  const walletMap = new Map<string, number>();
  for (const w of wallets) {
    walletMap.set(w.user_id, Number(w.initial_sol_balance || 100.0));
  }

  const allTrades = db
    .prepare('SELECT user_id, type, pnl_sol FROM trades')
    .all() as { user_id: string; type: string; pnl_sol: number | null }[];

  const allPositions = db
    .prepare('SELECT user_id, token_address, amount_tokens, entry_price_sol, total_sol_invested, status, realized_pnl_sol FROM positions')
    .all() as {
      user_id: string;
      token_address: string;
      amount_tokens: number;
      entry_price_sol: number;
      total_sol_invested: number;
      status: string;
      realized_pnl_sol: number | null;
    }[];

  const tradesByUser = new Map<string, typeof allTrades>();
  for (const tr of allTrades) {
    const arr = tradesByUser.get(tr.user_id) || [];
    arr.push(tr);
    tradesByUser.set(tr.user_id, arr);
  }

  const positionsByUser = new Map<string, typeof allPositions>();
  for (const pos of allPositions) {
    const arr = positionsByUser.get(pos.user_id) || [];
    arr.push(pos);
    positionsByUser.set(pos.user_id, arr);
  }

  interface InternalLeaderRow {
    username: string;
    referralCode: string;
    rawTotalPnlSol: number;
    totalPnlSol: number;
    totalPnlPercent: number;
    winRatePercent: number;
    completedTrades: number;
    totalTrades: number;
    isCurrentUser: boolean;
    createdAt: number;
  }

  const eligible: InternalLeaderRow[] = [];

  for (const u of users) {
    const userTrades = tradesByUser.get(u.id) || [];
    // Rule: Never count a new account with 0 trades. Never invent traders or profits.
    if (userTrades.length === 0) continue;

    const userPositions = positionsByUser.get(u.id) || [];
    const sellTrades = userTrades.filter(t => t.type === 'sell');
    const closedPositions = userPositions.filter(p => p.status === 'closed');
    const openPositions = userPositions.filter(p => p.status === 'open');

    // Realized PNL strictly from completed simulated sells (or closed positions fallback)
    const realizedPnlSol =
      sellTrades.length > 0
        ? sellTrades.reduce((sum, t) => sum + Number(t.pnl_sol || 0), 0)
        : closedPositions.reduce((sum, p) => sum + Number(p.realized_pnl_sol || 0), 0);

    // Unrealized PNL strictly from open positions using live verified prices (or cached fallback / entry price)
    let unrealizedPnlSol = 0;
    for (const p of openPositions) {
      const live = getCachedPriceForAddress(p.token_address);
      const livePriceSol = live && live.priceSol > 0 ? live.priceSol : Number(p.entry_price_sol);
      const currentValSol = Number(p.amount_tokens) * livePriceSol;
      unrealizedPnlSol += currentValSol - Number(p.total_sol_invested);
    }

    const totalPnlSol = realizedPnlSol + unrealizedPnlSol;
    const initialSol = walletMap.get(u.id) || 100.0;
    const totalPnlPercent = initialSol > 0 ? (totalPnlSol / initialSol) * 100 : 0;

    // Win Rate: strictly from COMPLETED simulated trades (sell trades only — never count open positions)
    const completedTrades = sellTrades.length;
    let winRatePercent = 0;
    if (completedTrades > 0) {
      const profitableCompleted = sellTrades.filter(t => Number(t.pnl_sol || 0) > 0).length;
      winRatePercent = Math.round((profitableCompleted / completedTrades) * 100);
    }

    eligible.push({
      username: u.username,
      referralCode: u.referral_code,
      rawTotalPnlSol: totalPnlSol,
      totalPnlSol: Number(totalPnlSol.toFixed(4)),
      totalPnlPercent: Number(totalPnlPercent.toFixed(2)),
      winRatePercent,
      completedTrades,
      totalTrades: userTrades.length,
      isCurrentUser: Boolean(currentUserId && currentUserId === u.id),
      createdAt: u.created_at,
    });
  }

  // Global sort: Highest Total PNL -> Lowest; tie-breakers: completedTrades, totalTrades, earlier signup
  eligible.sort((a, b) => {
    if (Math.abs(b.rawTotalPnlSol - a.rawTotalPnlSol) > 1e-9) {
      return b.rawTotalPnlSol - a.rawTotalPnlSol;
    }
    if (b.completedTrades !== a.completedTrades) {
      return b.completedTrades - a.completedTrades;
    }
    if (b.totalTrades !== a.totalTrades) {
      return b.totalTrades - a.totalTrades;
    }
    return a.createdAt - b.createdAt;
  });

  // Expose ONLY safe public leaderboard attributes (no emails, no hashes, no wallet balances, no internal IDs)
  return eligible.map((row, idx) => ({
    rank: idx + 1,
    username: row.username,
    referralCode: row.referralCode,
    totalPnlSol: row.totalPnlSol,
    totalPnlPercent: row.totalPnlPercent,
    winRatePercent: row.winRatePercent,
    completedTrades: row.completedTrades,
    totalTrades: row.totalTrades,
    isCurrentUser: row.isCurrentUser,
  }));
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

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const token = getBearerToken(req);
  if (token) {
    const row = db
      .prepare(`
        SELECT u.* FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token = ? AND s.expires_at > ?
      `)
      .get(token, Date.now()) as DbUserRow | undefined;
    if (row) {
      req.authUser = row;
      req.authToken = token;
    }
  }
  next();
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

  // Identify authentic DEX ON DEMO backend API responses
  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-DexOnDemo-Api', '1');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, mode: 'sqlite' });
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
            if (currentUserId && (existing.id === currentUserId || u.id === currentUserId)) {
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
  // PUBLIC GLOBAL LEADERBOARD ROUTE (RANKS ALL ELIGIBLE USERS TOGETHER)
  // -----------------------------------------------------------------------
  app.get('/api/leaderboard', optionalAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const forceRefresh = req.query.refresh === '1';
      const traders = await computeGlobalLeaderboard(req.authUser?.id, forceRefresh);
      res.json({
        traders,
        totalEligibleTraders: traders.length,
        lastUpdated: Date.now(),
      });
    } catch (err) {
      console.error('Leaderboard error:', err);
      res.status(500).json({ error: 'Failed to load global leaderboard.' });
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
  });
}

startServer().catch(err => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
