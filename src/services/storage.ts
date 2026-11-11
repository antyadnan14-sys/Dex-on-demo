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

// Simple secure hash simulation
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
  const clean = username.slice(0, 4).toUpperCase();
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

export const INITIAL_LEADERBOARD: LeaderboardTrader[] = [
  {
    rank: 1,
    username: 'SolanaWhale_99',
    referralCode: 'DOD-WHAL-8821',
    totalPnlSol: 1482.5,
    totalPnlPercent: 1482.5,
    winRatePercent: 88,
    totalTrades: 142,
  },
  {
    rank: 2,
    username: 'RaydiumSniper',
    referralCode: 'DOD-RAYD-4310',
    totalPnlSol: 924.8,
    totalPnlPercent: 924.8,
    winRatePercent: 79,
    totalTrades: 98,
  },
  {
    rank: 3,
    username: 'MemeGod_HA',
    referralCode: 'DOD-MEME-7762',
    totalPnlSol: 680.2,
    totalPnlPercent: 680.2,
    winRatePercent: 74,
    totalTrades: 86,
  },
  {
    rank: 4,
    username: 'PumpFunNinja',
    referralCode: 'DOD-NINJ-3109',
    totalPnlSol: 450.0,
    totalPnlPercent: 450.0,
    winRatePercent: 71,
    totalTrades: 64,
  },
  {
    rank: 5,
    username: 'BornoTrader',
    referralCode: 'DOD-BORN-5520',
    totalPnlSol: 312.4,
    totalPnlPercent: 312.4,
    winRatePercent: 68,
    totalTrades: 51,
  },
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

// User & Auth Management
export function getAllUsers(): User[] {
  return getStorageItem<User[]>(STORAGE_KEYS.USERS, []);
}

export function getCurrentUser(): User | null {
  const current = getStorageItem<User | null>(STORAGE_KEYS.CURRENT_USER, null);
  if (current) return current;

  // Auto-seed a default guest user so the user can interact instantly without mandatory sign up friction
  const defaultUser: User = {
    id: 'user_demo_guest',
    username: 'SolanaTrader_Demo',
    email: 'trader@dexondemo.sol',
    passwordHash: hashPassword('solana123'),
    referralCode: 'DOD-SOL-1001',
    createdAt: Date.now(),
    isAdmin: false,
  };
  setStorageItem(STORAGE_KEYS.CURRENT_USER, defaultUser);
  const users = getAllUsers();
  if (!users.some(u => u.id === defaultUser.id)) {
    users.push(defaultUser);
    setStorageItem(STORAGE_KEYS.USERS, users);
  }
  return defaultUser;
}

export function setCurrentUser(user: User | null): void {
  setStorageItem(STORAGE_KEYS.CURRENT_USER, user);
}

// Demo Wallet Management (Strictly 100 Virtual SOL initially)
export function getWalletForUser(userId: string): DemoWallet {
  const allWallets = getStorageItem<Record<string, DemoWallet>>(STORAGE_KEYS.WALLETS, {});
  if (allWallets[userId]) {
    return allWallets[userId];
  }
  // Initialize new user with 100 VIRTUAL SOL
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
  const allWallets = getStorageItem<Record<string, DemoWallet>>(STORAGE_KEYS.WALLETS, {});
  allWallets[wallet.userId] = wallet;
  setStorageItem(STORAGE_KEYS.WALLETS, allWallets);
}

// Positions Management
export function getPositionsForUser(userId: string): Position[] {
  const allPositions = getStorageItem<Position[]>(STORAGE_KEYS.POSITIONS, []);
  return allPositions.filter(p => p.userId === userId);
}

export function saveAllPositions(positions: Position[]): void {
  setStorageItem(STORAGE_KEYS.POSITIONS, positions);
}

// Trade History
export function getTradesForUser(userId: string): TradeOrder[] {
  const allTrades = getStorageItem<TradeOrder[]>(STORAGE_KEYS.TRADES, []);
  return allTrades.filter(t => t.userId === userId).sort((a, b) => b.timestamp - a.timestamp);
}

export function addTradeOrder(trade: TradeOrder): void {
  const allTrades = getStorageItem<TradeOrder[]>(STORAGE_KEYS.TRADES, []);
  allTrades.unshift(trade);
  setStorageItem(STORAGE_KEYS.TRADES, allTrades.slice(0, 300)); // Cap to recent 300
}

// Watchlist
export function getWatchlistForUser(userId: string): string[] {
  const allWatchlists = getStorageItem<Record<string, string[]>>(STORAGE_KEYS.WATCHLIST, {});
  return allWatchlists[userId] || ['DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'];
}

export function toggleWatchlistToken(userId: string, tokenAddress: string): string[] {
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

// Reset System State
export function resetSystemData(): void {
  localStorage.removeItem(STORAGE_KEYS.POSITIONS);
  localStorage.removeItem(STORAGE_KEYS.TRADES);
  localStorage.removeItem(STORAGE_KEYS.WALLETS);
  localStorage.removeItem(STORAGE_KEYS.WATCHLIST);
}
