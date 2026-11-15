import { User, DemoWallet, Position, TradeOrder, Announcement, LeaderboardTrader, WatchlistItem, TokenLivePrice } from '../types';
import { POPULAR_SOLANA_TOKENS } from './tokens';

const STORAGE_KEYS = {
  USERS: 'dexondemo_users_v2',
  CURRENT_USER: 'dexondemo_current_user_v2',
  WALLETS: 'dexondemo_wallets_v2',
  POSITIONS: 'dexondemo_positions_v2',
  TRADES: 'dexondemo_trades_v2',
  WATCHLIST: 'dexondemo_watchlist_v2',
  ANNOUNCEMENTS: 'dexondemo_announcements_v2',
  LANGUAGE: 'dexondemo_language_v2',
  PRICE_CACHE: 'dexondemo_price_cache_v2',
};

// Deterministic secure hash simulation (prevents plaintext storage)
export function hashPassword(pass: string): string {
  let hash = 0;
  for (let i = 0; i < pass.length; i++) {
    const char = pass.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return 'h_' + Math.abs(hash).toString(36) + '_' + pass.length;
}

export function generateReferralCode(username: string): string {
  const clean = username.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'USER';
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `DOD-${clean}-${rand}`;
}

export const INITIAL_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'ann-1',
    title: 'DEX ON DEMO 2.0 Live on Solana',
    titleHa: 'DEX ON DEMO 2.0 ya Kaddamar a Solana',
    content: 'Welcome to the most advanced mobile-first Solana DEX trading simulator! Trade top memecoins and tokens with 100 virtual SOL, automated TP/SL triggers, and live DexScreener charts.',
    contentHa: 'Barka da zuwa sabon dandalin gwajin cinikin Solana DEX mafi inganci! Fara cinikin sabbin kudaden Solana da 100 SOL na gwaji, da fasahar daukar riba (TP) da tsayar da asara (SL) ta atomatik.',
    date: '2026-11-10',
    category: 'announcement',
    isPinned: true,
  },
  {
    id: 'ann-2',
    title: 'Automated TP/SL Engine Activated',
    titleHa: 'An Kaddamar da Injin TP/SL Mai Aiki da Kansa',
    content: 'Set your Take Profit (+25% to +200%) and Stop Loss (-10% to -50%) before buying. The simulator executes closures automatically when targets are reached.',
    contentHa: 'Saita matsayin Daukar Riba (TP) da Tsayar da Asara (SL) kafin ka saya. Dandalin zai rufe cinikinka kai tsaye idan an samu riba ko asarar da ka kayyade.',
    date: '2026-11-08',
    category: 'update',
    isPinned: false,
  },
  {
    id: 'ann-3',
    title: 'Official Telegram Community Launched',
    titleHa: 'An Bude Rukunin Telegram na Musamman',
    content: 'Join our official verified Telegram community at https://t.me/dexondemo for daily Solana alpha, simulator competitions, and trader meetups!',
    contentHa: 'Shiga rukuninmu na Telegram mai lakabi https://t.me/dexondemo don samun bayanan sirri na Solana da shiga gasar ciniki!',
    date: '2026-11-05',
    category: 'announcement',
    isPinned: false,
  }
];

// Helper to safely read from localStorage
export function getStorageItem<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : defaultValue;
  } catch (e) {
    console.error('Storage read error for key:', key, e);
    return defaultValue;
  }
}

// Helper to safely write to localStorage
export function setStorageItem<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error('Storage write error for key:', key, e);
  }
}

// User & Auth Management: Strictly legitimate registered accounts
export function getAllUsers(): User[] {
  const users = getStorageItem<User[]>(STORAGE_KEYS.USERS, []);
  // Filter out any legacy fake guest accounts
  return users.filter(u => u && u.id && u.id !== 'user_demo_guest');
}

export function getCurrentUser(): User | null {
  const current = getStorageItem<User | null>(STORAGE_KEYS.CURRENT_USER, null);
  if (current && current.id && current.id !== 'user_demo_guest') {
    return current;
  }
  // Clear any legacy guest session if found
  if (current?.id === 'user_demo_guest') {
    setStorageItem(STORAGE_KEYS.CURRENT_USER, null);
  }
  return null;
}

export function setCurrentUser(user: User | null): void {
  if (!user || user.id === 'user_demo_guest') {
    localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
  } else {
    setStorageItem(STORAGE_KEYS.CURRENT_USER, user);
  }
}

// Demo Wallet Management (Strictly 100 Virtual SOL for new registered users)
export function getWalletForUser(userId: string): DemoWallet {
  if (!userId || userId === 'user_demo_guest') {
    return {
      userId: '',
      virtualSolBalance: 0,
      initialSolBalance: 100.0,
      totalDepositedSol: 0,
      totalTradesCount: 0,
    };
  }

  const allWallets = getStorageItem<Record<string, DemoWallet>>(STORAGE_KEYS.WALLETS, {});
  if (allWallets[userId]) {
    return allWallets[userId];
  }

  // Initialize every newly registered user with clean 100 VIRTUAL SOL and 0 trades
  const newWallet: DemoWallet = {
    userId,
    virtualSolBalance: 100.0,
    initialSolBalance: 100.0,
    totalDepositedSol: 0,
    totalTradesCount: 0,
  };
  allWallets[userId] = newWallet;
  setStorageItem(STORAGE_KEYS.WALLETS, allWallets);
  return newWallet;
}

export function updateWalletForUser(wallet: DemoWallet): void {
  if (!wallet.userId || wallet.userId === 'user_demo_guest') return;
  const allWallets = getStorageItem<Record<string, DemoWallet>>(STORAGE_KEYS.WALLETS, {});
  allWallets[wallet.userId] = wallet;
  setStorageItem(STORAGE_KEYS.WALLETS, allWallets);
}

// Positions Management: Strictly Isolated by User ID (Clean 0 positions for new users)
export function getPositionsForUser(userId: string): Position[] {
  if (!userId || userId === 'user_demo_guest') return [];
  const allPositions = getStorageItem<Position[]>(STORAGE_KEYS.POSITIONS, []);
  return allPositions.filter(p => p.userId === userId);
}

export function savePositionsForUser(userId: string, userPositions: Position[]): void {
  if (!userId || userId === 'user_demo_guest') return;
  const allPositions = getStorageItem<Position[]>(STORAGE_KEYS.POSITIONS, []);
  // Preserve ALL other users' positions untouched; replace only this userId's positions
  const otherUsersPositions = allPositions.filter(
    p => p.userId && p.userId !== 'user_demo_guest' && p.userId !== userId
  );
  const cleanUserPositions = userPositions.map(p => ({ ...p, userId }));
  setStorageItem(STORAGE_KEYS.POSITIONS, [...cleanUserPositions, ...otherUsersPositions]);
}

// Trade History: Strictly Isolated by User ID (Empty for new users)
export function getTradesForUser(userId: string): TradeOrder[] {
  if (!userId || userId === 'user_demo_guest') return [];
  const allTrades = getStorageItem<TradeOrder[]>(STORAGE_KEYS.TRADES, []);
  return allTrades.filter(t => t.userId === userId).sort((a, b) => b.timestamp - a.timestamp);
}

export function addTradeOrder(trade: TradeOrder): void {
  if (!trade.userId || trade.userId === 'user_demo_guest') return;
  const allTrades = getStorageItem<TradeOrder[]>(STORAGE_KEYS.TRADES, []);
  allTrades.unshift(trade);
  const cleanTrades = allTrades.filter(t => t.userId !== 'user_demo_guest');
  setStorageItem(STORAGE_KEYS.TRADES, cleanTrades.slice(0, 1000));
}

// =========================================================================
// REAL USER LEADERBOARD: CALCULATED STRICTLY FROM REAL DATABASE TRADES
// NO FAKE TRADERS. NO PLACEHOLDERS. NO INVENTED PROFITS.
// =========================================================================
export function getRealDatabaseLeaderboard(
  currentUserId?: string,
  tokenPrices?: Record<string, { priceSol: number }>
): LeaderboardTrader[] {
  const users = getAllUsers();
  const allTrades = getStorageItem<TradeOrder[]>(STORAGE_KEYS.TRADES, []);
  const allPositions = getStorageItem<Position[]>(STORAGE_KEYS.POSITIONS, []);

  const eligibleTraders: LeaderboardTrader[] = [];

  users.forEach(u => {
    // Only real registered users
    if (!u.id || u.id === 'user_demo_guest') return;

    const userTrades = allTrades.filter(t => t.userId === u.id);
    // Rule: Never count a new account as an active trader. Do not display users who have not completed any trades.
    if (userTrades.length === 0) return;

    const userPositions = allPositions.filter(p => p.userId === u.id);
    const closedPositions = userPositions.filter(p => p.status === 'closed');
    const openPositions = userPositions.filter(p => p.status === 'open');
    const sellTrades = userTrades.filter(t => t.type === 'sell');

    // Realized PNL from actual simulated sell proceeds minus cost basis of tokens sold
    const realizedFromSells = sellTrades.reduce((sum, t) => sum + (t.pnlSol || 0), 0);
    const realizedFromClosedPos = closedPositions.reduce((sum, p) => sum + (p.realizedPnlSol || 0), 0);
    const realizedPnlSol = sellTrades.length > 0 ? realizedFromSells : realizedFromClosedPos;

    // Unrealized PNL strictly from open positions (never closed)
    let unrealizedPnlSol = 0;
    openPositions.forEach(p => {
      const livePrice =
        tokenPrices?.[p.tokenAddress]?.priceSol ??
        Object.entries(tokenPrices || {}).find(([k]) => k.toLowerCase() === p.tokenAddress.toLowerCase())?.[1]?.priceSol ??
        p.entryPriceSol;
      const curValue = p.amountTokens * livePrice;
      unrealizedPnlSol += (curValue - p.totalSolInvested);
    });

    const totalPnlSol = realizedPnlSol + unrealizedPnlSol;
    const initialSol = 100.0;
    const totalPnlPercent = (totalPnlSol / initialSol) * 100;

    // Win rate: percentage of closed/sell orders that yielded positive PNL
    let winRatePercent = 0;
    if (sellTrades.length > 0) {
      const profitableSells = sellTrades.filter(t => (t.pnlSol || 0) > 0).length;
      winRatePercent = Math.round((profitableSells / sellTrades.length) * 100);
    } else if (openPositions.length > 0) {
      const profitableOpen = openPositions.filter(p => {
        const livePrice =
          tokenPrices?.[p.tokenAddress]?.priceSol ??
          Object.entries(tokenPrices || {}).find(([k]) => k.toLowerCase() === p.tokenAddress.toLowerCase())?.[1]?.priceSol ??
          p.entryPriceSol;
        return (p.amountTokens * livePrice) > p.totalSolInvested;
      }).length;
      winRatePercent = Math.round((profitableOpen / openPositions.length) * 100);
    }

    eligibleTraders.push({
      rank: 0,
      username: u.username,
      referralCode: u.referralCode,
      totalPnlSol: Number(totalPnlSol.toFixed(2)),
      totalPnlPercent: Number(totalPnlPercent.toFixed(1)),
      winRatePercent,
      totalTrades: userTrades.length,
      isCurrentUser: currentUserId === u.id,
    });
  });

  // Sort descending by simulated PNL
  eligibleTraders.sort((a, b) => b.totalPnlSol - a.totalPnlSol);

  // Assign accurate rankings
  return eligibleTraders.map((trader, idx) => ({
    ...trader,
    rank: idx + 1,
  }));
}

// =========================================================================
// WATCHLIST: STRICTLY USER-ISOLATED & USER-CONTROLLED WITH FULL METADATA
// Never automatically adds tokens. Never uses hardcoded default items.
// =========================================================================
export function getWatchlistForUser(userId: string): WatchlistItem[] {
  if (!userId || userId === 'user_demo_guest') return [];
  const allWatchlists = getStorageItem<Record<string, (WatchlistItem | string)[]>>(STORAGE_KEYS.WATCHLIST, {});
  const rawList = allWatchlists[userId];
  if (!Array.isArray(rawList) || rawList.length === 0) return [];

  // Normalize any legacy string entries into full WatchlistItem objects without losing data
  let needsSave = false;
  const normalized: WatchlistItem[] = [];
  const seen = new Set<string>();

  const userPositions = getPositionsForUser(userId);
  const userTrades = getTradesForUser(userId);

  for (const entry of rawList) {
    if (typeof entry === 'string') {
      needsSave = true;
      const addr = entry.trim();
      if (!addr || seen.has(addr.toLowerCase())) continue;
      seen.add(addr.toLowerCase());

      const pop = POPULAR_SOLANA_TOKENS.find(t => t.address.toLowerCase() === addr.toLowerCase());
      const pos = userPositions.find(p => p.tokenAddress.toLowerCase() === addr.toLowerCase());
      const trd = userTrades.find(t => t.tokenAddress.toLowerCase() === addr.toLowerCase());

      normalized.push({
        userId,
        tokenAddress: pop?.address || pos?.tokenAddress || trd?.tokenAddress || addr,
        tokenName: pop?.name || pos?.tokenName || trd?.tokenName || `Solana Token`,
        tokenSymbol: pop?.symbol || pos?.tokenSymbol || trd?.tokenSymbol || addr.slice(0, 4).toUpperCase(),
        tokenLogo: pop?.logoUrl || pos?.tokenLogo || trd?.tokenLogo || `https://api.dicebear.com/7.x/identicon/svg?seed=${addr}`,
        addedAt: Date.now(),
      });
    } else if (entry && typeof entry === 'object' && entry.tokenAddress) {
      const key = entry.tokenAddress.toLowerCase();
      if (seen.has(key)) {
        needsSave = true;
        continue;
      }
      seen.add(key);
      normalized.push({
        ...entry,
        userId,
      });
    }
  }

  if (needsSave) {
    allWatchlists[userId] = normalized;
    setStorageItem(STORAGE_KEYS.WATCHLIST, allWatchlists);
  }

  return normalized;
}

export function toggleWatchlistToken(
  userId: string,
  token: { address: string; name: string; symbol: string; logoUrl: string }
): { items: WatchlistItem[]; action: 'added' | 'removed' } {
  if (!userId || userId === 'user_demo_guest') {
    return { items: [], action: 'removed' };
  }
  const allWatchlists = getStorageItem<Record<string, WatchlistItem[]>>(STORAGE_KEYS.WATCHLIST, {});
  const current = getWatchlistForUser(userId);
  const cleanAddress = token.address.trim();

  const existingIndex = current.findIndex(
    item => item.tokenAddress.toLowerCase() === cleanAddress.toLowerCase()
  );

  let updated: WatchlistItem[];
  let action: 'added' | 'removed';

  if (existingIndex !== -1) {
    updated = current.filter((_, idx) => idx !== existingIndex);
    action = 'removed';
  } else {
    const newItem: WatchlistItem = {
      userId,
      tokenAddress: cleanAddress,
      tokenName: token.name || token.symbol || 'Solana Token',
      tokenSymbol: token.symbol || 'TOKEN',
      tokenLogo: token.logoUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${cleanAddress}`,
      addedAt: Date.now(),
    };
    updated = [newItem, ...current];
    action = 'added';
  }

  allWatchlists[userId] = updated;
  setStorageItem(STORAGE_KEYS.WATCHLIST, allWatchlists);
  return { items: updated, action };
}

// Persisted Market Price Cache (keeps last valid price if API unavailable, never 0 or invented)
export function getCachedTokenPrices(): Record<string, TokenLivePrice> {
  const cached = getStorageItem<Record<string, TokenLivePrice>>(STORAGE_KEYS.PRICE_CACHE, {});
  // Mark restored cached prices as stale until verified fresh from live API
  const marked: Record<string, TokenLivePrice> = {};
  Object.entries(cached).forEach(([addr, info]) => {
    if (info && info.priceSol > 0 && info.priceUsd > 0) {
      marked[addr] = {
        ...info,
        isStale: true,
      };
    }
  });
  return marked;
}

export function saveCachedTokenPrices(prices: Record<string, TokenLivePrice>): void {
  setStorageItem(STORAGE_KEYS.PRICE_CACHE, prices);
}

// Announcements
export function getAnnouncements(): Announcement[] {
  const stored = getStorageItem<Announcement[]>(STORAGE_KEYS.ANNOUNCEMENTS, []);
  if (stored.length === 0) {
    setStorageItem(STORAGE_KEYS.ANNOUNCEMENTS, INITIAL_ANNOUNCEMENTS);
    return INITIAL_ANNOUNCEMENTS;
  }
  return stored;
}

export function addAnnouncement(ann: Announcement): void {
  const current = getAnnouncements();
  current.unshift(ann);
  setStorageItem(STORAGE_KEYS.ANNOUNCEMENTS, current);
}

// Reset System State (Dev / Admin tool)
export function resetSystemData(): void {
  localStorage.removeItem(STORAGE_KEYS.POSITIONS);
  localStorage.removeItem(STORAGE_KEYS.TRADES);
  localStorage.removeItem(STORAGE_KEYS.WALLETS);
  localStorage.removeItem(STORAGE_KEYS.WATCHLIST);
  localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
}
