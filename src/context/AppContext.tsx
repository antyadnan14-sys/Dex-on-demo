import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import confetti from 'canvas-confetti';
import {
  User,
  DemoWallet,
  Position,
  TradeOrder,
  TokenMarketData,
  TokenLivePrice,
  WatchlistItem,
  Announcement,
  Language,
  Currency,
  NotificationToast,
  LeaderboardTrader,
  TpSlType
} from '../types';
import { translations } from '../i18n/translations';
import {
  getCurrentUser,
  setCurrentUser as persistCurrentUser,
  getAllUsers,
  getWalletForUser,
  updateWalletForUser,
  getPositionsForUser,
  savePositionsForUser,
  getTradesForUser,
  addTradeOrder,
  getWatchlistForUser,
  toggleWatchlistToken,
  getCachedTokenPrices,
  saveCachedTokenPrices,
  getAnnouncements,
  addAnnouncement as persistAnnouncement,
  hashPassword,
  generateReferralCode,
  getRealDatabaseLeaderboard,
  resetSystemData
} from '../services/storage';
import {
  POPULAR_SOLANA_TOKENS,
  SOL_USD_PRICE,
  fetchTokenByAddress,
  fetchLiveSolPrice,
  fetchLiveTokenPricesBatch
} from '../services/tokens';

interface AppContextType {
  user: User | null;
  wallet: DemoWallet;
  language: Language;
  setLanguage: (lang: Language) => void;
  currency: Currency;
  setCurrency: (c: Currency) => void;
  solUsdtPrice: number;
  formatCurrency: (solAmount: number, options?: { forceCurrency?: Currency; showSign?: boolean; decimals?: number; showUnit?: boolean }) => string;
  toCurrentCurrency: (solAmount: number) => number;
  fromCurrentCurrency: (amount: number) => number;
  t: (key: keyof typeof translations.en) => string;
  activeTab: 'dashboard' | 'trade' | 'portfolio' | 'watchlist' | 'signals' | 'leaderboard';
  setActiveTab: (tab: 'dashboard' | 'trade' | 'portfolio' | 'watchlist' | 'signals' | 'leaderboard') => void;

  // Selected token for Trade
  selectedToken: TokenMarketData;
  setSelectedToken: (token: TokenMarketData) => void;
  loadTokenByAddress: (address: string) => Promise<boolean>;
  openTokenInTrade: (token: { address: string; name?: string; symbol?: string; logoUrl?: string }) => Promise<void>;

  // Positions & PNL
  positions: Position[];
  trades: TradeOrder[];
  investedSol: number;
  realizedPnlSol: number;
  unrealizedPnlSol: number;
  totalPnlSol: number;
  totalPnlPercent: number;

  // Trade actions & lock
  isProcessingTrade: boolean;
  executeBuy: (
    token: TokenMarketData,
    amount: number,
    slippagePercent: number,
    tpConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    slConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    inputCurrency?: Currency
  ) => { success: boolean; error?: string };

  executeSell: (
    positionId: string,
    sellPercent: number,
    slippagePercent: number,
    reason?: 'manual' | 'take_profit' | 'stop_loss'
  ) => { success: boolean; error?: string };

  updatePositionTpSl: (
    positionId: string,
    tpConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    slConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number }
  ) => void;

  // Faucet
  claimFaucet: () => void;

  // Watchlist (User-controlled & User-isolated)
  watchlist: WatchlistItem[];
  isWatched: (address: string) => boolean;
  toggleWatchlist: (token: { address: string; name: string; symbol: string; logoUrl: string }) => void;

  // Announcements
  announcements: Announcement[];
  addAnnouncement: (titleEn: string, titleHa: string, contentEn: string, contentHa: string) => void;

  // Leaderboard
  leaderboard: LeaderboardTrader[];

  // Auth
  signUp: (username: string, email: string, pass: string) => { success: boolean; error?: string };
  signIn: (identifier: string, pass: string) => { success: boolean; error?: string };
  signOut: () => void;
  resetPassword: (email: string, newPass: string) => { success: boolean; error?: string };

  // Modals
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  referralModalOpen: boolean;
  setReferralModalOpen: (open: boolean) => void;
  adminModalOpen: boolean;
  setAdminModalOpen: (open: boolean) => void;
  pnlModalPosition: Position | null;
  setPnlModalPosition: (pos: Position | null) => void;
  editTpSlPosition: Position | null;
  setEditTpSlPosition: (pos: Position | null) => void;

  // Price cache & live ticker
  tokenPrices: Record<string, TokenLivePrice>;
  getTokenPrice: (address: string) => TokenLivePrice | undefined;
  lastPriceSyncAt: number | null;
  isRefreshingPrices: boolean;
  marketDataStale: boolean;
  refreshMarketPrices: (extraAddresses?: string[]) => Promise<void>;

  // Toasts
  toasts: NotificationToast[];
  addToast: (type: NotificationToast['type'], title: string, message: string, extra?: Partial<NotificationToast>) => void;
  removeToast: (id: string) => void;

  // Reset system
  resetSimulator: () => void;
}

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUserState] = useState<User | null>(() => getCurrentUser());
  const [wallet, setWallet] = useState<DemoWallet>(() => getWalletForUser(user?.id || ''));
  const [language, setLanguageState] = useState<Language>(() => {
    return (localStorage.getItem('dexondemo_lang') as Language) || 'en';
  });
  const [currency, setCurrencyState] = useState<Currency>(() => {
    return (localStorage.getItem('dexondemo_currency_v2') as Currency) || 'SOL';
  });
  const [solUsdtPrice, setSolUsdtPrice] = useState<number>(SOL_USD_PRICE);

  const setCurrency = (c: Currency) => {
    setCurrencyState(c);
    localStorage.setItem('dexondemo_currency_v2', c);
  };

  const toCurrentCurrency = useCallback((solAmount: number): number => {
    return currency === 'USDT' ? solAmount * solUsdtPrice : solAmount;
  }, [currency, solUsdtPrice]);

  const fromCurrentCurrency = useCallback((amount: number): number => {
    return currency === 'USDT' ? (amount / solUsdtPrice) : amount;
  }, [currency, solUsdtPrice]);

  const formatCurrency = useCallback((
    solAmount: number,
    options?: {
      forceCurrency?: Currency;
      showSign?: boolean;
      decimals?: number;
      showUnit?: boolean;
    }
  ): string => {
    const targetCurrency = options?.forceCurrency || currency;
    const showUnit = options?.showUnit !== false;
    const showSign = options?.showSign || false;
    const isPositive = solAmount > 0;
    const sign = showSign && isPositive ? '+' : '';

    if (targetCurrency === 'USDT') {
      const usdtVal = solAmount * solUsdtPrice;
      const dec = options?.decimals !== undefined ? options.decimals : 2;
      const formatted = Math.abs(usdtVal).toLocaleString(undefined, {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
      });
      const prefix = usdtVal < 0 ? '-' : sign;
      return `${prefix}$${formatted}${showUnit ? ' USDT' : ''}`;
    } else {
      const dec = options?.decimals !== undefined ? options.decimals : 3;
      const formatted = Math.abs(solAmount).toLocaleString(undefined, {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
      });
      const prefix = solAmount < 0 ? '-' : sign;
      return `${prefix}${formatted}${showUnit ? ' SOL' : ''}`;
    }
  }, [currency, solUsdtPrice]);

  const [activeTab, setActiveTab] = useState<'dashboard' | 'trade' | 'portfolio' | 'watchlist' | 'signals' | 'leaderboard'>('dashboard');

  const [selectedToken, setSelectedToken] = useState<TokenMarketData>(POPULAR_SOLANA_TOKENS[0]);
  const [positions, setPositions] = useState<Position[]>(() => getPositionsForUser(user?.id || ''));
  const [trades, setTrades] = useState<TradeOrder[]>(() => getTradesForUser(user?.id || ''));
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() => getWatchlistForUser(user?.id || ''));
  const [announcements, setAnnouncements] = useState<Announcement[]>(() => getAnnouncements());

  // Duplicate transaction lock & loading flag
  const [isProcessingTrade, setIsProcessingTrade] = useState(false);
  const tradeLockRef = useRef(false);

  // Modals state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [referralModalOpen, setReferralModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [pnlModalPosition, setPnlModalPosition] = useState<Position | null>(null);
  const [editTpSlPosition, setEditTpSlPosition] = useState<Position | null>(null);
  const [toasts, setToasts] = useState<NotificationToast[]>([]);

  // Token prices dictionary (exact contract address -> live/last valid price)
  const [tokenPrices, setTokenPrices] = useState<Record<string, TokenLivePrice>>(() => {
    const initial: Record<string, TokenLivePrice> = {};
    const now = Date.now();
    POPULAR_SOLANA_TOKENS.forEach(t => {
      initial[t.address] = {
        priceSol: t.priceSol,
        priceUsd: t.priceUsd,
        marketCapUsd: t.marketCapUsd,
        liquidityUsd: t.liquidityUsd,
        volume24hUsd: t.volume24hUsd,
        change24h: t.priceChange24h,
        lastUpdated: now,
        isStale: true, // Marked stale until verified fresh by live API
      };
    });
    const cached = getCachedTokenPrices();
    return { ...initial, ...cached };
  });

  const [lastPriceSyncAt, setLastPriceSyncAt] = useState<number | null>(null);
  const [isRefreshingPrices, setIsRefreshingPrices] = useState(false);
  const [marketDataStale, setMarketDataStale] = useState(false);

  // Exact address lookup with safe case-insensitive fallback
  const getTokenPrice = useCallback((address: string): TokenLivePrice | undefined => {
    if (!address) return undefined;
    if (tokenPrices[address]) return tokenPrices[address];
    const lower = address.toLowerCase();
    const matchKey = Object.keys(tokenPrices).find(k => k.toLowerCase() === lower);
    return matchKey ? tokenPrices[matchKey] : undefined;
  }, [tokenPrices]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('dexondemo_lang', lang);
  };

  const t = useCallback((key: keyof typeof translations.en) => {
    const dict = translations[language] || translations.en;
    return dict[key] || translations.en[key] || key;
  }, [language]);

  const addToast = useCallback((
    type: NotificationToast['type'],
    title: string,
    message: string,
    extra?: Partial<NotificationToast>
  ) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev.slice(-4), { id, type, title, message, ...extra }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4200);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // Sync user state changes cleanly
  useEffect(() => {
    if (user) {
      setWallet(getWalletForUser(user.id));
      setPositions(getPositionsForUser(user.id));
      setTrades(getTradesForUser(user.id));
      setWatchlist(getWatchlistForUser(user.id));
    } else {
      setPositions([]);
      setTrades([]);
      setWatchlist([]);
    }
  }, [user]);

  // Keep refs of current tracked addresses for interval polling without resetting interval
  const trackedAddressesRef = useRef<string[]>([]);
  useEffect(() => {
    const set = new Set<string>();
    if (selectedToken?.address) set.add(selectedToken.address);
    positions.forEach(p => { if (p.tokenAddress) set.add(p.tokenAddress); });
    watchlist.forEach(w => { if (w.tokenAddress) set.add(w.tokenAddress); });
    POPULAR_SOLANA_TOKENS.forEach(pt => set.add(pt.address));
    trackedAddressesRef.current = Array.from(set);
  }, [selectedToken?.address, positions, watchlist]);

  // Live Market Data Polling (Real DexScreener Solana API — zero fake/random prices)
  const isFetchingRef = useRef(false);
  const refreshMarketPrices = useCallback(async (extraAddresses?: string[]) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setIsRefreshingPrices(true);

    try {
      const solRes = await fetchLiveSolPrice();
      const effectiveSolPrice = solRes.price;
      if (solRes.ok) {
        setSolUsdtPrice(effectiveSolPrice);
      }

      const addressesToFetch = Array.from(
        new Set([...trackedAddressesRef.current, ...(extraAddresses || [])])
      );

      const batchResult = await fetchLiveTokenPricesBatch(addressesToFetch, effectiveSolPrice);

      setTokenPrices(prev => {
        const next: Record<string, TokenLivePrice> = { ...prev };
        let anyFailed = !batchResult.apiAvailable;

        // First mark existing tracked items that didn't get a fresh price as stale (keeping last valid price)
        addressesToFetch.forEach(addr => {
          const fresh = batchResult.prices[addr] ||
            Object.entries(batchResult.prices).find(([k]) => k.toLowerCase() === addr.toLowerCase())?.[1];

          if (fresh && fresh.priceUsd > 0 && fresh.priceSol > 0) {
            next[addr] = fresh;
          } else if (next[addr]) {
            next[addr] = {
              ...next[addr],
              isStale: true,
            };
            anyFailed = true;
          }
        });

        setMarketDataStale(anyFailed && Object.keys(batchResult.prices).length === 0);
        saveCachedTokenPrices(next);
        return next;
      });

      if (Object.keys(batchResult.prices).length > 0) {
        const syncTime = Date.now();
        setLastPriceSyncAt(syncTime);
        setMarketDataStale(false);
      } else {
        setMarketDataStale(true);
      }
    } catch (err) {
      setMarketDataStale(true);
      setTokenPrices(prev => {
        const next: Record<string, TokenLivePrice> = {};
        Object.entries(prev).forEach(([k, v]) => {
          next[k] = { ...v, isStale: true };
        });
        return next;
      });
    } finally {
      isFetchingRef.current = false;
      setIsRefreshingPrices(false);
    }
  }, []);

  // Poll live prices on mount, on login, every 10 seconds, and on tab visibility focus
  useEffect(() => {
    refreshMarketPrices();
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshMarketPrices();
      }
    }, 10000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshMarketPrices();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [refreshMarketPrices, user?.id]);

  // Sync live market pricing onto selectedToken
  useEffect(() => {
    const live = getTokenPrice(selectedToken.address);
    if (live && live.priceUsd > 0 && live.priceSol > 0) {
      setSelectedToken(prev => {
        if (
          prev.priceSol === live.priceSol &&
          prev.priceUsd === live.priceUsd &&
          prev.marketCapUsd === live.marketCapUsd
        ) {
          return prev;
        }
        return {
          ...prev,
          priceSol: live.priceSol,
          priceUsd: live.priceUsd,
          marketCapUsd: live.marketCapUsd > 0 ? live.marketCapUsd : prev.marketCapUsd,
          liquidityUsd: live.liquidityUsd > 0 ? live.liquidityUsd : prev.liquidityUsd,
          volume24hUsd: live.volume24hUsd > 0 ? live.volume24hUsd : prev.volume24hUsd,
          priceChange24h: live.change24h,
        };
      });
    }
  }, [tokenPrices, selectedToken.address, getTokenPrice]);

  // Load token by contract address
  const loadTokenByAddress = async (address: string): Promise<boolean> => {
    const fetched = await fetchTokenByAddress(address);
    if (fetched) {
      setSelectedToken(fetched);
      setTokenPrices(prev => {
        const next = {
          ...prev,
          [fetched.address]: {
            priceSol: fetched.priceSol,
            priceUsd: fetched.priceUsd,
            marketCapUsd: fetched.marketCapUsd,
            liquidityUsd: fetched.liquidityUsd,
            volume24hUsd: fetched.volume24hUsd,
            change24h: fetched.priceChange24h,
            lastUpdated: Date.now(),
            isStale: false,
          }
        };
        saveCachedTokenPrices(next);
        return next;
      });
      setLastPriceSyncAt(Date.now());
      return true;
    }
    return false;
  };

  // Open a Watchlist / Portfolio token directly in Trade tab using its exact contract address
  const openTokenInTrade = async (token: { address: string; name?: string; symbol?: string; logoUrl?: string }) => {
    const cachedPrice = getTokenPrice(token.address);
    const catalogMatch = POPULAR_SOLANA_TOKENS.find(
      p => p.address.toLowerCase() === token.address.toLowerCase()
    );

    if (catalogMatch) {
      setSelectedToken({
        ...catalogMatch,
        priceSol: cachedPrice?.priceSol || catalogMatch.priceSol,
        priceUsd: cachedPrice?.priceUsd || catalogMatch.priceUsd,
        marketCapUsd: cachedPrice?.marketCapUsd || catalogMatch.marketCapUsd,
        priceChange24h: cachedPrice?.change24h ?? catalogMatch.priceChange24h,
      });
    } else {
      setSelectedToken({
        address: token.address,
        symbol: token.symbol || 'TOKEN',
        name: token.name || 'Solana Token',
        logoUrl: token.logoUrl || `https://api.dicebear.com/7.x/identicon/svg?seed=${token.address}`,
        priceUsd: cachedPrice?.priceUsd || 0,
        priceSol: cachedPrice?.priceSol || 0,
        liquidityUsd: cachedPrice?.liquidityUsd || 0,
        marketCapUsd: cachedPrice?.marketCapUsd || 0,
        volume24hUsd: cachedPrice?.volume24hUsd || 0,
        priceChange24h: cachedPrice?.change24h || 0,
      });
    }
    setActiveTab('trade');
    // Refresh live price immediately in background for this exact contract address
    await loadTokenByAddress(token.address);
  };

  // Release duplicate transaction lock after brief debounce
  const acquireTradeLock = (): boolean => {
    if (tradeLockRef.current) return false;
    tradeLockRef.current = true;
    setIsProcessingTrade(true);
    return true;
  };

  const releaseTradeLock = () => {
    setTimeout(() => {
      tradeLockRef.current = false;
      setIsProcessingTrade(false);
    }, 350);
  };

  // Buy Execution (Solana Simulator — never auto-adds to Watchlist)
  const executeBuy = (
    token: TokenMarketData,
    amount: number,
    slippagePercent: number,
    tpConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    slConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    inputCurrency?: Currency
  ) => {
    if (!user) {
      addToast('error', 'Authentication Required', 'Please sign in to place simulated trades.');
      return { success: false, error: 'User session required' };
    }
    if (amount <= 0 || !Number.isFinite(amount)) {
      addToast('error', 'Invalid Amount', 'Please enter a valid positive amount.');
      return { success: false, error: 'Enter a valid amount' };
    }
    if (token.priceSol <= 0 || !Number.isFinite(token.priceSol)) {
      addToast('error', 'Price Unavailable', 'Token price data is currently unavailable.');
      return { success: false, error: 'Token price unavailable' };
    }
    if (!acquireTradeLock()) {
      return { success: false, error: 'Transaction already processing' };
    }

    try {
      const activeCurr = inputCurrency || currency;
      const solAmount = activeCurr === 'USDT' ? (amount / solUsdtPrice) : amount;

      const priorityFee = 0.0005; // Simulated Solana fee
      const totalDeduction = solAmount + priorityFee;

      if (wallet.virtualSolBalance < totalDeduction) {
        addToast('error', t('insufficientSol'), `Available: ${formatCurrency(wallet.virtualSolBalance)}`);
        return { success: false, error: t('insufficientSol') };
      }

      // Apply simulated slippage
      const effectivePriceSol = token.priceSol * (1 + (slippagePercent / 100) * 0.5);
      const tokensReceived = solAmount / effectivePriceSol;

      // Deduct SOL
      const updatedWallet: DemoWallet = {
        ...wallet,
        virtualSolBalance: Number((wallet.virtualSolBalance - totalDeduction).toFixed(5)),
        totalTradesCount: wallet.totalTradesCount + 1,
      };
      setWallet(updatedWallet);
      updateWalletForUser(updatedWallet);

      const currentPositions = getPositionsForUser(user.id);
      const existingOpenIndex = currentPositions.findIndex(
        p => p.tokenAddress.toLowerCase() === token.address.toLowerCase() && p.status === 'open'
      );

      let updatedPositions: Position[];
      if (existingOpenIndex !== -1) {
        // Merge multiple buys of same token: calculate exact weighted average entry price
        // Remaining Cost Basis increases by solAmount; entryPrice = totalRemainingCostBasis / totalTokensHeld
        const existing = currentPositions[existingOpenIndex];
        const newTotalTokens = existing.amountTokens + tokensReceived;
        const newTotalInvestedSol = existing.totalSolInvested + solAmount;
        const weightedAvgEntrySol = newTotalInvestedSol / newTotalTokens;
        const weightedAvgEntryUsd = weightedAvgEntrySol * solUsdtPrice;

        const mergedPos: Position = {
          ...existing,
          amountTokens: newTotalTokens,
          totalTokensBought: (existing.totalTokensBought ?? existing.amountTokens) + tokensReceived,
          totalSolInvested: newTotalInvestedSol,
          entryPriceSol: weightedAvgEntrySol,
          entryPriceUsd: weightedAvgEntryUsd,
          lastPriceUpdatedAt: Date.now(),
          tpEnabled: tpConfig.enabled ? true : existing.tpEnabled,
          tpType: tpConfig.enabled ? tpConfig.type : existing.tpType,
          tpValue: tpConfig.enabled ? tpConfig.value : existing.tpValue,
          tpTriggerPriceSol: tpConfig.enabled ? tpConfig.triggerPriceSol : existing.tpTriggerPriceSol,
          slEnabled: slConfig.enabled ? true : existing.slEnabled,
          slType: slConfig.enabled ? slConfig.type : existing.slType,
          slValue: slConfig.enabled ? slConfig.value : existing.slValue,
          slTriggerPriceSol: slConfig.enabled ? slConfig.triggerPriceSol : existing.slTriggerPriceSol,
        };

        updatedPositions = [...currentPositions];
        updatedPositions[existingOpenIndex] = mergedPos;
      } else {
        // Create new Position preserving exact contract address & entry market cap
        const newPosition: Position = {
          id: 'pos_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
          userId: user.id,
          tokenAddress: token.address,
          tokenSymbol: token.symbol,
          tokenName: token.name,
          tokenLogo: token.logoUrl,
          amountTokens: tokensReceived,
          totalTokensBought: tokensReceived,
          entryPriceSol: effectivePriceSol,
          entryPriceUsd: effectivePriceSol * solUsdtPrice,
          entryMarketCapUsd: token.marketCapUsd || 0,
          totalSolInvested: solAmount,
          entryTimestamp: Date.now(),
          lastPriceUpdatedAt: Date.now(),
          tpEnabled: tpConfig.enabled,
          tpType: tpConfig.type,
          tpValue: tpConfig.value,
          tpTriggerPriceSol: tpConfig.triggerPriceSol,
          slEnabled: slConfig.enabled,
          slType: slConfig.type,
          slValue: slConfig.value,
          slTriggerPriceSol: slConfig.triggerPriceSol,
          status: 'open',
          realizedPnlSol: 0,
        };
        updatedPositions = [newPosition, ...currentPositions];
      }

      setPositions(updatedPositions);
      savePositionsForUser(user.id, updatedPositions);

      // Record Trade Order
      const order: TradeOrder = {
        id: 'trade_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
        userId: user.id,
        type: 'buy',
        tokenAddress: token.address,
        tokenSymbol: token.symbol,
        tokenName: token.name,
        tokenLogo: token.logoUrl,
        solAmount,
        tokenAmount: tokensReceived,
        priceSol: effectivePriceSol,
        priceUsd: effectivePriceSol * solUsdtPrice,
        slippagePercent,
        feeSol: priorityFee,
        timestamp: Date.now(),
        triggerReason: 'manual',
      };
      addTradeOrder(order);
      setTrades(prev => [order, ...prev]);

      // Ensure live price cache has an entry for this token immediately
      setTokenPrices(prev => {
        if (prev[token.address]) return prev;
        return {
          ...prev,
          [token.address]: {
            priceSol: token.priceSol,
            priceUsd: token.priceUsd,
            marketCapUsd: token.marketCapUsd,
            liquidityUsd: token.liquidityUsd,
            volume24hUsd: token.volume24hUsd,
            change24h: token.priceChange24h,
            lastUpdated: Date.now(),
            isStale: false,
          }
        };
      });

      const formattedCost = formatCurrency(solAmount);
      addToast('buy', t('buySuccessful'), `${token.name} ($${token.symbol}) ${t('tokenBoughtSuccess')}`, {
        tokenSymbol: token.symbol,
        tokenName: token.name,
        tradeType: 'BUY',
        amountText: `${tokensReceived.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${token.symbol} (${formattedCost})`,
      });
      return { success: true };
    } finally {
      releaseTradeLock();
    }
  };

  // Sell Execution (never auto-adds to Watchlist)
  const executeSell = (
    positionId: string,
    sellPercent: number,
    slippagePercent: number,
    reason: 'manual' | 'take_profit' | 'stop_loss' = 'manual'
  ) => {
    if (!user) return { success: false, error: 'User session required' };

    const pos = positions.find(p => p.id === positionId && p.status === 'open');
    if (!pos) {
      if (reason === 'manual') {
        addToast('error', 'No Holdings', 'Active position not found.');
      }
      return { success: false, error: 'Position not found' };
    }

    if (reason === 'manual' && !acquireTradeLock()) {
      return { success: false, error: 'Transaction already processing' };
    }

    try {
      const fraction = Math.min(100, Math.max(1, sellPercent)) / 100;
      const tokensToSell = pos.amountTokens * fraction;
      const currentPriceInfo = getTokenPrice(pos.tokenAddress);
      const currentPriceSol = currentPriceInfo?.priceSol ?? pos.entryPriceSol;

      // Apply slippage to sell
      const effectiveSellPriceSol = currentPriceSol * (1 - (slippagePercent / 100) * 0.5);
      const solReturned = tokensToSell * effectiveSellPriceSol;
      const priorityFee = 0.0005;
      const netSol = Math.max(0, solReturned - priorityFee);

      // Calculate Realized PNL = Actual simulated sale proceeds - Cost Basis of Tokens Sold
      const costBasisSol = pos.totalSolInvested * fraction;
      const pnlSol = netSol - costBasisSol;
      const pnlPercent = costBasisSol > 0 ? (pnlSol / costBasisSol) * 100 : 0;

      // Credit SOL to demo wallet
      const updatedWallet: DemoWallet = {
        ...wallet,
        virtualSolBalance: Number((wallet.virtualSolBalance + netSol).toFixed(5)),
        totalTradesCount: wallet.totalTradesCount + 1,
      };
      setWallet(updatedWallet);
      updateWalletForUser(updatedWallet);

      // Update or close position (preserving original entry price & accumulating realized PNL)
      let updatedPositions: Position[];
      if (fraction >= 0.99) {
        updatedPositions = positions.map(p => {
          if (p.id === positionId) {
            const cumulativeRealized = (p.realizedPnlSol || 0) + pnlSol;
            return {
              ...p,
              status: 'closed' as const,
              amountTokens: 0,
              totalSolInvested: 0,
              closePriceSol: effectiveSellPriceSol,
              closeTimestamp: Date.now(),
              closeReason: reason,
              realizedPnlSol: cumulativeRealized,
              realizedPnlPercent: pnlPercent,
            };
          }
          return p;
        });
      } else {
        updatedPositions = positions.map(p => {
          if (p.id === positionId) {
            return {
              ...p,
              amountTokens: p.amountTokens - tokensToSell,
              totalSolInvested: p.totalSolInvested - costBasisSol,
              realizedPnlSol: (p.realizedPnlSol || 0) + pnlSol,
            };
          }
          return p;
        });
      }

      setPositions(updatedPositions);
      savePositionsForUser(user.id, updatedPositions);

      // Trade History record
      const order: TradeOrder = {
        id: 'trade_' + Date.now() + '_' + Math.random().toString(36).substring(2, 5),
        userId: user.id,
        type: 'sell',
        tokenAddress: pos.tokenAddress,
        tokenSymbol: pos.tokenSymbol,
        tokenName: pos.tokenName,
        tokenLogo: pos.tokenLogo,
        solAmount: netSol,
        tokenAmount: tokensToSell,
        priceSol: effectiveSellPriceSol,
        priceUsd: effectiveSellPriceSol * solUsdtPrice,
        slippagePercent,
        feeSol: priorityFee,
        timestamp: Date.now(),
        triggerReason: reason,
        pnlSol,
        pnlPercent,
      };
      addTradeOrder(order);
      setTrades(prev => [order, ...prev]);

      if (reason === 'take_profit') {
        confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } });
        addToast('tp', 'Take Profit Triggered!', `Auto-sold ${pos.tokenSymbol} for ${formatCurrency(pnlSol, { showSign: true })} (+${pnlPercent.toFixed(1)}%)`);
      } else if (reason === 'stop_loss') {
        addToast('sl', 'Stop Loss Triggered', `Auto-sold ${pos.tokenSymbol} at ${pnlPercent.toFixed(1)}% to preserve capital`);
      } else {
        addToast('sell', t('sellSuccessful'), `${pos.tokenName} ($${pos.tokenSymbol}) ${t('tokenSoldSuccess')}`, {
          tokenSymbol: pos.tokenSymbol,
          tokenName: pos.tokenName,
          tradeType: 'SELL',
          amountText: `${tokensToSell.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${pos.tokenSymbol} (${formatCurrency(netSol)})`,
        });
      }

      return { success: true };
    } finally {
      if (reason === 'manual') {
        releaseTradeLock();
      }
    }
  };

  // Update TP/SL settings for an open position
  const updatePositionTpSl = (
    positionId: string,
    tpConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    slConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number }
  ) => {
    if (!user) return;
    const updated = positions.map(p => {
      if (p.id === positionId) {
        return {
          ...p,
          tpEnabled: tpConfig.enabled,
          tpType: tpConfig.type,
          tpValue: tpConfig.value,
          tpTriggerPriceSol: tpConfig.triggerPriceSol,
          slEnabled: slConfig.enabled,
          slType: slConfig.type,
          slValue: slConfig.value,
          slTriggerPriceSol: slConfig.triggerPriceSol,
        };
      }
      return p;
    });
    setPositions(updated);
    savePositionsForUser(user.id, updated);
    addToast('info', 'TP/SL Updated', 'Automated targets successfully configured.');
  };

  // Automated TP/SL Monitoring Engine
  const autoClosingRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!user) return;
    const openPositions = positions.filter(p => p.status === 'open');
    if (openPositions.length === 0) return;

    openPositions.forEach(pos => {
      if (autoClosingRef.current.has(pos.id)) return;
      const priceInfo = getTokenPrice(pos.tokenAddress);
      if (!priceInfo || priceInfo.isStale) return; // Never auto-close on stale/unavailable price
      const currentPriceSol = priceInfo.priceSol;

      if (pos.tpEnabled && pos.tpTriggerPriceSol > 0 && currentPriceSol >= pos.tpTriggerPriceSol) {
        autoClosingRef.current.add(pos.id);
        executeSell(pos.id, 100, 1.0, 'take_profit');
        return;
      }

      if (pos.slEnabled && pos.slTriggerPriceSol > 0 && currentPriceSol <= pos.slTriggerPriceSol) {
        autoClosingRef.current.add(pos.id);
        executeSell(pos.id, 100, 1.0, 'stop_loss');
        return;
      }
    });
  }, [tokenPrices, positions, user, getTokenPrice]);

  // Calculations for Portfolio PNL (Strictly adheres to formulas)
  const { investedSol, realizedPnlSol, unrealizedPnlSol, totalPnlSol, totalPnlPercent } = useMemo(() => {
    const openPositions = positions.filter(p => p.status === 'open');
    const closedPositions = positions.filter(p => p.status === 'closed');

    let totalInvested = 0;
    let totalUnrealized = 0;

    // Unrealized PNL = Current Position Value - Remaining Position Cost Basis (OPEN positions only)
    openPositions.forEach(p => {
      totalInvested += p.totalSolInvested;
      const currentPrice = getTokenPrice(p.tokenAddress)?.priceSol ?? p.entryPriceSol;
      const currentValue = p.amountTokens * currentPrice;
      const pnl = currentValue - p.totalSolInvested;
      totalUnrealized += pnl;
    });

    // Realized PNL = Sum of (Actual simulated sale proceeds - Cost Basis of Tokens Sold)
    const sellTrades = trades.filter(tr => tr.type === 'sell');
    let totalRealized = 0;
    if (sellTrades.length > 0) {
      totalRealized = sellTrades.reduce((sum, tr) => sum + (tr.pnlSol || 0), 0);
    } else {
      totalRealized = closedPositions.reduce((sum, p) => sum + (p.realizedPnlSol || 0), 0);
    }

    const totalPnl = totalRealized + totalUnrealized;
    const initialSol = wallet.initialSolBalance || 100;
    const totalPct = (totalPnl / initialSol) * 100;

    return {
      investedSol: totalInvested,
      realizedPnlSol: totalRealized,
      unrealizedPnlSol: totalUnrealized,
      totalPnlSol: totalPnl,
      totalPnlPercent: totalPct,
    };
  }, [positions, trades, tokenPrices, wallet.initialSolBalance, getTokenPrice]);

  // Faucet
  const claimFaucet = () => {
    const updatedWallet: DemoWallet = {
      ...wallet,
      virtualSolBalance: Number((wallet.virtualSolBalance + 20).toFixed(4)),
      totalDepositedSol: wallet.totalDepositedSol + 20,
    };
    setWallet(updatedWallet);
    updateWalletForUser(updatedWallet);
    addToast('success', t('faucetButton'), t('faucetSuccess'));
  };

  // Watchlist: Strictly User-Controlled & User-Isolated
  const isWatched = useCallback(
    (address: string) => watchlist.some(w => w.tokenAddress.toLowerCase() === address.toLowerCase()),
    [watchlist]
  );

  const toggleWatchlist = (token: { address: string; name: string; symbol: string; logoUrl: string }) => {
    if (!user) return;
    const { items, action } = toggleWatchlistToken(user.id, token);
    setWatchlist(items);
    if (action === 'added') {
      refreshMarketPrices([token.address]);
      addToast('success', t('addToWatchlist'), `$${token.symbol} ${t('addedToWatchlist')}.`);
    } else {
      addToast('info', t('removeFromWatchlist'), `$${token.symbol} ${t('removedFromWatchlist')}.`);
    }
  };

  // Announcements
  const addAnnouncement = (titleEn: string, titleHa: string, contentEn: string, contentHa: string) => {
    const ann: Announcement = {
      id: 'ann_' + Date.now(),
      title: titleEn,
      titleHa,
      content: contentEn,
      contentHa,
      date: new Date().toISOString().split('T')[0],
      category: 'announcement',
    };
    persistAnnouncement(ann);
    setAnnouncements(prev => [ann, ...prev]);
    addToast('success', 'Announcement Published', titleEn);
  };

  // Real Database Leaderboard: strictly calculated from actual verified database trades
  const leaderboard = useMemo(() => {
    return getRealDatabaseLeaderboard(user?.id, tokenPrices);
  }, [user?.id, tokenPrices, trades, positions]);

  // Auth Functions
  const signUp = (username: string, email: string, pass: string) => {
    const users = getAllUsers();
    const cleanUser = username.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (users.some(u => u.username.toLowerCase() === cleanUser.toLowerCase())) {
      return { success: false, error: 'Username is already taken. Please choose another.' };
    }
    if (users.some(u => u.email.toLowerCase() === cleanEmail)) {
      return { success: false, error: 'An account with this email already exists.' };
    }

    const newUser: User = {
      id: 'user_' + Date.now(),
      username: cleanUser,
      email: cleanEmail,
      passwordHash: hashPassword(pass),
      referralCode: generateReferralCode(cleanUser),
      createdAt: Date.now(),
      isAdmin: false,
    };

    users.push(newUser);
    localStorage.setItem('dexondemo_users_v2', JSON.stringify(users));
    persistCurrentUser(newUser);
    setUserState(newUser);

    // Initial 100 Virtual SOL with 0 trades, 0 positions, empty watchlist
    const initialWallet: DemoWallet = {
      userId: newUser.id,
      virtualSolBalance: 100.0,
      initialSolBalance: 100.0,
      totalDepositedSol: 0,
      totalTradesCount: 0,
    };
    updateWalletForUser(initialWallet);
    setWallet(initialWallet);
    setPositions([]);
    setTrades([]);
    setWatchlist([]);
    setActiveTab('dashboard');

    addToast('success', t('authSuccess'), t('initialSolGift'));
    setAuthModalOpen(false);
    return { success: true };
  };

  const signIn = (identifier: string, pass: string) => {
    const users = getAllUsers();
    const clean = identifier.trim().toLowerCase();
    const matched = users.find(u =>
      (u.username.toLowerCase() === clean || u.email.toLowerCase() === clean) &&
      u.passwordHash === hashPassword(pass)
    );

    if (!matched) {
      return { success: false, error: t('authErrorInvalid') };
    }

    persistCurrentUser(matched);
    setUserState(matched);
    setActiveTab('dashboard');
    addToast('success', t('authSuccess'), `Logged in as ${matched.username}`);
    setAuthModalOpen(false);
    return { success: true };
  };

  const signOut = () => {
    persistCurrentUser(null);
    setUserState(null);
    setWallet({
      userId: '',
      virtualSolBalance: 0,
      initialSolBalance: 100.0,
      totalDepositedSol: 0,
      totalTradesCount: 0,
    });
    setPositions([]);
    setTrades([]);
    setWatchlist([]);
    setActiveTab('dashboard');
    addToast('info', 'Logged Out', 'You have been logged out.');
  };

  const resetPassword = (email: string, newPass: string) => {
    const users = getAllUsers();
    const cleanEmail = email.trim().toLowerCase();
    const userIndex = users.findIndex(u => u.email.toLowerCase() === cleanEmail);

    if (userIndex === -1) {
      return { success: false, error: 'No account registered with this email.' };
    }

    users[userIndex].passwordHash = hashPassword(newPass);
    localStorage.setItem('dexondemo_users_v2', JSON.stringify(users));
    addToast('success', 'Password Reset Successful', 'Please log in with your new password.');
    return { success: true };
  };

  const resetSimulator = () => {
    resetSystemData();
    if (user) {
      const resetW = {
        userId: user.id,
        virtualSolBalance: 100.0,
        initialSolBalance: 100.0,
        totalDepositedSol: 0,
        totalTradesCount: 0,
      };
      updateWalletForUser(resetW);
      setWallet(resetW);
    }
    setPositions([]);
    setTrades([]);
    setWatchlist([]);
    addToast('info', 'Simulator Reset', 'Positions and balances have been reset to 100 SOL.');
  };

  return (
    <AppContext.Provider
      value={{
        user,
        wallet,
        language,
        setLanguage,
        currency,
        setCurrency,
        solUsdtPrice,
        formatCurrency,
        toCurrentCurrency,
        fromCurrentCurrency,
        t,
        activeTab,
        setActiveTab,
        selectedToken,
        setSelectedToken,
        loadTokenByAddress,
        openTokenInTrade,
        positions,
        trades,
        investedSol,
        realizedPnlSol,
        unrealizedPnlSol,
        totalPnlSol,
        totalPnlPercent,
        isProcessingTrade,
        executeBuy,
        executeSell,
        updatePositionTpSl,
        claimFaucet,
        watchlist,
        isWatched,
        toggleWatchlist,
        announcements,
        addAnnouncement,
        leaderboard,
        signUp,
        signIn,
        signOut,
        resetPassword,
        authModalOpen,
        setAuthModalOpen,
        referralModalOpen,
        setReferralModalOpen,
        adminModalOpen,
        setAdminModalOpen,
        pnlModalPosition,
        setPnlModalPosition,
        editTpSlPosition,
        setEditTpSlPosition,
        tokenPrices,
        getTokenPrice,
        lastPriceSyncAt,
        isRefreshingPrices,
        marketDataStale,
        refreshMarketPrices,
        toasts,
        addToast,
        removeToast,
        resetSimulator,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
