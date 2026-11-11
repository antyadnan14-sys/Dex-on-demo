import { User, DemoWallet, Position, TradeOrder, Announcement, LeaderboardTrader } from '../types';

const STORAGE_KEYS = {
  USERS: 'dexondemo_users_v2',
  CURRENT_USER: 'dexondemo_current_user_v2',
  WALLETS: 'dexondemo_wallets_v2',
  POSITIONS: 'dexondemo_positions_v2',
  TRADES: 'dexondemo_trades_v2',
  WATCHLIST: 'dexondemo_watchlist_v2',
  ANNOUNCEMENTS: 'dexondemo_announcements_v2',
  LANGUAGE: 'dexondemo_language_v2',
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

export function saveAllPositions(positions: Position[]): void {
  // Purge any guest entries to maintain database integrity
  const cleanPositions = positions.filter(p => p.userId && p.userId !== 'user_demo_guest');
  setStorageItem(STORAGE_KEYS.POSITIONS, cleanPositions);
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
  // Cap history to recent 500 clean trades
  const cleanTrades = allTrades.filter(t => t.userId !== 'user_demo_guest');
  setStorageItem(STORAGE_KEYS.TRADES, cleanTrades.slice(0, 500));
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

    // Realized PNL from closed positions
    let realizedPnlSol = 0;
    closedPositions.forEach(p => {
      realizedPnlSol += (p.realizedPnlSol || 0);
    });

    // Unrealized PNL from open positions
    let unrealizedPnlSol = 0;
    openPositions.forEach(p => {
      const livePrice = tokenPrices?.[p.tokenAddress]?.priceSol ?? p.entryPriceSol;
      const curValue = p.amountTokens * livePrice;
      unrealizedPnlSol += (curValue - p.totalSolInvested);
    });

    const totalPnlSol = realizedPnlSol + unrealizedPnlSol;
    const initialSol = 100.0;
    const totalPnlPercent = (totalPnlSol / initialSol) * 100;

    // Win rate: percentage of closed/sell orders that yielded positive PNL
    const sellTrades = userTrades.filter(t => t.type === 'sell');
    let winRatePercent = 0;
    if (sellTrades.length > 0) {
      const profitableSells = sellTrades.filter(t => (t.pnlSol || 0) > 0).length;
      winRatePercent = Math.round((profitableSells / sellTrades.length) * 100);
    } else if (openPositions.length > 0) {
      const profitableOpen = openPositions.filter(p => {
        const livePrice = tokenPrices?.[p.tokenAddress]?.priceSol ?? p.entryPriceSol;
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

// Watchlist: User-isolated
export function getWatchlistForUser(userId: string): string[] {
  if (!userId || userId === 'user_demo_guest') return [];
  const allWatchlists = getStorageItem<Record<string, string[]>>(STORAGE_KEYS.WATCHLIST, {});
  return allWatchlists[userId] || ['DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'];
}

export function toggleWatchlistToken(userId: string, tokenAddress: string): string[] {
  if (!userId || userId === 'user_demo_guest') return [];
  const allWatchlists = getStorageItem<Record<string, string[]>>(STORAGE_KEYS.WATCHLIST, {});
  const current = allWatchlists[userId] || [];
  let updated: string[];
  if (current.includes(tokenAddress)) {
    updated = current.filter(a => a !== tokenAddress);
  } else {
    updated = [...current, tokenAddress];
  }
  allWatchlists[userId] = updated;
  setStorageItem(STORAGE_KEYS.WATCHLIST, allWatchlists);
  return updated;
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
