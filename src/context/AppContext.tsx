import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import confetti from 'canvas-confetti';
import {
  User,
  DemoWallet,
  Position,
  TradeOrder,
  TokenMarketData,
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
  saveAllPositions,
  getTradesForUser,
  addTradeOrder,
  getWatchlistForUser,
  toggleWatchlistToken,
  getAnnouncements,
  addAnnouncement as persistAnnouncement,
  hashPassword,
  generateReferralCode,
  INITIAL_LEADERBOARD,
  resetSystemData
} from '../services/storage';
import { POPULAR_SOLANA_TOKENS, SOL_USD_PRICE, fetchTokenByAddress, fetchLiveSolPrice } from '../services/tokens';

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
  
  // Positions & PNL
  positions: Position[];
  trades: TradeOrder[];
  investedSol: number;
  realizedPnlSol: number;
  unrealizedPnlSol: number;
  totalPnlSol: number;
  totalPnlPercent: number;
  
  // Trade actions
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
  
  // Watchlist
  watchlist: string[];
  isWatched: (address: string) => boolean;
  toggleWatchlist: (address: string) => void;
  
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

  // Price cache & ticker
  tokenPrices: Record<string, { priceSol: number; priceUsd: number; change24h: number }>;

  // Toasts
  toasts: NotificationToast[];
  addToast: (type: NotificationToast['type'], title: string, message: string) => void;
  removeToast: (id: string) => void;
  
  // Reset system
  resetSimulator: () => void;
}

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUserState] = useState<User | null>(() => getCurrentUser());
  const [wallet, setWallet] = useState<DemoWallet>(() => getWalletForUser(user?.id || 'guest'));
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

  // Sync live SOL/USDT price from network
  useEffect(() => {
    fetchLiveSolPrice().then(price => {
      if (price) setSolUsdtPrice(price);
    });
    const solInterval = setInterval(() => {
      fetchLiveSolPrice().then(price => {
        if (price) setSolUsdtPrice(price);
      });
    }, 15000);
    return () => clearInterval(solInterval);
  }, []);

  const [activeTab, setActiveTab] = useState<'dashboard' | 'trade' | 'portfolio' | 'watchlist' | 'signals' | 'leaderboard'>('dashboard');
  
  const [selectedToken, setSelectedToken] = useState<TokenMarketData>(POPULAR_SOLANA_TOKENS[0]);
  const [positions, setPositions] = useState<Position[]>(() => getPositionsForUser(user?.id || 'guest'));
  const [trades, setTrades] = useState<TradeOrder[]>(() => getTradesForUser(user?.id || 'guest'));
  const [watchlist, setWatchlist] = useState<string[]>(() => getWatchlistForUser(user?.id || 'guest'));
  const [announcements, setAnnouncements] = useState<Announcement[]>(() => getAnnouncements());
  
  // Modals state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [referralModalOpen, setReferralModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [pnlModalPosition, setPnlModalPosition] = useState<Position | null>(null);
  const [editTpSlPosition, setEditTpSlPosition] = useState<Position | null>(null);
  const [toasts, setToasts] = useState<NotificationToast[]>([]);

  // Token prices dictionary (address -> price info)
  const [tokenPrices, setTokenPrices] = useState<Record<string, { priceSol: number; priceUsd: number; change24h: number }>>(() => {
    const initial: Record<string, { priceSol: number; priceUsd: number; change24h: number }> = {};
    POPULAR_SOLANA_TOKENS.forEach(t => {
      initial[t.address] = {
        priceSol: t.priceSol,
        priceUsd: t.priceUsd,
        change24h: t.priceChange24h,
      };
    });
    return initial;
  });

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('dexondemo_lang', lang);
  };

  const t = useCallback((key: keyof typeof translations.en) => {
    const dict = translations[language] || translations.en;
    return dict[key] || translations.en[key] || key;
  }, [language]);

  const addToast = useCallback((type: NotificationToast['type'], title: string, message: string) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev.slice(-4), { id, type, title, message }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // Sync user state changes
  useEffect(() => {
    if (user) {
      setWallet(getWalletForUser(user.id));
      setPositions(getPositionsForUser(user.id));
      setTrades(getTradesForUser(user.id));
      setWatchlist(getWatchlistForUser(user.id));
    }
  }, [user]);

  // Price Simulation / High-Frequency Live Ticks
  useEffect(() => {
    const interval = setInterval(() => {
      setTokenPrices(prev => {
        const next = { ...prev };
        Object.keys(next).forEach(addr => {
          const current = next[addr];
          // Micro-fluctuation between -0.4% and +0.4%
          const deltaPct = (Math.random() - 0.495) * 0.008;
          const newSol = Math.max(0.00000001, current.priceSol * (1 + deltaPct));
          const newUsd = newSol * SOL_USD_PRICE;
          next[addr] = {
            priceSol: newSol,
            priceUsd: newUsd,
            change24h: Number((current.change24h + deltaPct * 10).toFixed(2)),
          };
        });
        return next;
      });
    }, 3500);

    return () => clearInterval(interval);
  }, []);

  // Update selected token when its price ticks
  useEffect(() => {
    if (tokenPrices[selectedToken.address]) {
      const live = tokenPrices[selectedToken.address];
      setSelectedToken(prev => ({
        ...prev,
        priceSol: live.priceSol,
        priceUsd: live.priceUsd,
        priceChange24h: live.change24h,
      }));
    }
  }, [tokenPrices, selectedToken.address]);

  // Load token by address
  const loadTokenByAddress = async (address: string): Promise<boolean> => {
    const fetched = await fetchTokenByAddress(address);
    if (fetched) {
      setSelectedToken(fetched);
      setTokenPrices(prev => ({
        ...prev,
        [fetched.address]: {
          priceSol: fetched.priceSol,
          priceUsd: fetched.priceUsd,
          change24h: fetched.priceChange24h,
        }
      }));
      return true;
    }
    return false;
  };

  // Buy Execution (Solana Simulator)
  const executeBuy = (
    token: TokenMarketData,
    amount: number,
    slippagePercent: number,
    tpConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    slConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    inputCurrency?: Currency
  ) => {
    if (!user) return { success: false, error: 'User session required' };
    if (amount <= 0) return { success: false, error: 'Enter a valid amount' };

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
      // Merge multiple buys of same token: calculate weighted average entry price
      const existing = currentPositions[existingOpenIndex];
      const newTotalTokens = existing.amountTokens + tokensReceived;
      const newTotalInvestedSol = existing.totalSolInvested + solAmount;
      const weightedAvgEntrySol = newTotalInvestedSol / newTotalTokens;
      const weightedAvgEntryUsd = weightedAvgEntrySol * solUsdtPrice;

      const mergedPos: Position = {
        ...existing,
        amountTokens: newTotalTokens,
        totalSolInvested: newTotalInvestedSol,
        entryPriceSol: weightedAvgEntrySol,
        entryPriceUsd: weightedAvgEntryUsd,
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
      // Create new Position
      const newPosition: Position = {
        id: 'pos_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        userId: user.id,
        tokenAddress: token.address,
        tokenSymbol: token.symbol,
        tokenName: token.name,
        tokenLogo: token.logoUrl,
        amountTokens: tokensReceived,
        entryPriceSol: effectivePriceSol,
        entryPriceUsd: effectivePriceSol * solUsdtPrice,
        entryMarketCapUsd: token.marketCapUsd,
        totalSolInvested: solAmount,
        entryTimestamp: Date.now(),
        tpEnabled: tpConfig.enabled,
        tpType: tpConfig.type,
        tpValue: tpConfig.value,
        tpTriggerPriceSol: tpConfig.triggerPriceSol,
        slEnabled: slConfig.enabled,
        slType: slConfig.type,
        slValue: slConfig.value,
        slTriggerPriceSol: slConfig.triggerPriceSol,
        status: 'open',
      };
      updatedPositions = [newPosition, ...currentPositions];
    }

    setPositions(updatedPositions);
    saveAllPositions(updatedPositions);

    // Record Trade Order
    const order: TradeOrder = {
      id: 'trade_' + Date.now(),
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

    const formattedCost = formatCurrency(solAmount);
    addToast('success', t('buySuccess'), `Bought ${tokensReceived.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${token.symbol} for ${formattedCost}`);
    return { success: true };
  };

  // Sell Execution
  const executeSell = (
    positionId: string,
    sellPercent: number,
    slippagePercent: number,
    reason: 'manual' | 'take_profit' | 'stop_loss' = 'manual'
  ) => {
    if (!user) return { success: false, error: 'User session required' };

    const pos = positions.find(p => p.id === positionId && p.status === 'open');
    if (!pos) return { success: false, error: 'Position not found' };

    const fraction = Math.min(100, Math.max(1, sellPercent)) / 100;
    const tokensToSell = pos.amountTokens * fraction;
    const currentPriceInfo = tokenPrices[pos.tokenAddress] || {
      priceSol: pos.entryPriceSol,
      priceUsd: pos.entryPriceUsd,
    };

    // Apply slippage to sell
    const effectiveSellPriceSol = currentPriceInfo.priceSol * (1 - (slippagePercent / 100) * 0.5);
    const solReturned = tokensToSell * effectiveSellPriceSol;
    const priorityFee = 0.0005;
    const netSol = Math.max(0, solReturned - priorityFee);

    // Calculate PNL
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

    // Update or close position
    let updatedPositions: Position[];
    if (fraction >= 0.99) {
      // Full close
      updatedPositions = positions.map(p => {
        if (p.id === positionId) {
          return {
            ...p,
            status: 'closed' as const,
            closePriceSol: effectiveSellPriceSol,
            closeTimestamp: Date.now(),
            closeReason: reason,
            realizedPnlSol: pnlSol,
            realizedPnlPercent: pnlPercent,
          };
        }
        return p;
      });
    } else {
      // Partial sell
      updatedPositions = positions.map(p => {
        if (p.id === positionId) {
          return {
            ...p,
            amountTokens: p.amountTokens - tokensToSell,
            totalSolInvested: p.totalSolInvested - costBasisSol,
          };
        }
        return p;
      });
    }

    setPositions(updatedPositions);
    saveAllPositions(updatedPositions);

    // Trade History record
    const order: TradeOrder = {
      id: 'trade_' + Date.now(),
      userId: user.id,
      type: 'sell',
      tokenAddress: pos.tokenAddress,
      tokenSymbol: pos.tokenSymbol,
      tokenName: pos.tokenName,
      tokenLogo: pos.tokenLogo,
      solAmount: netSol,
      tokenAmount: tokensToSell,
      priceSol: effectiveSellPriceSol,
      priceUsd: effectiveSellPriceSol * SOL_USD_PRICE,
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
      addToast('tp', 'Take Profit Triggered!', `Auto-sold ${pos.tokenSymbol} for ${formatCurrency(pnlSol, { showSign: true })} profit (+${pnlPercent.toFixed(1)}%)`);
    } else if (reason === 'stop_loss') {
      addToast('sl', 'Stop Loss Triggered', `Auto-sold ${pos.tokenSymbol} at ${pnlPercent.toFixed(1)}% to preserve capital`);
    } else {
      addToast('success', t('sellSuccess'), `Sold ${pos.tokenSymbol} for ${formatCurrency(netSol)} (${pnlPercent >= 0 ? '+' : ''}${pnlPercent.toFixed(1)}%)`);
    }

    return { success: true };
  };

  // Update TP/SL settings for an open position
  const updatePositionTpSl = (
    positionId: string,
    tpConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number },
    slConfig: { enabled: boolean; type: TpSlType; value: number; triggerPriceSol: number }
  ) => {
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
    saveAllPositions(updated);
    addToast('info', 'TP/SL Updated', 'Automated targets successfully configured.');
  };

  // Automated TP/SL Monitoring Engine
  useEffect(() => {
    if (!user) return;
    const openPositions = positions.filter(p => p.status === 'open');
    if (openPositions.length === 0) return;

    openPositions.forEach(pos => {
      const priceInfo = tokenPrices[pos.tokenAddress];
      if (!priceInfo) return;
      const currentPriceSol = priceInfo.priceSol;

      // Check Take Profit Trigger
      if (pos.tpEnabled && pos.tpTriggerPriceSol > 0 && currentPriceSol >= pos.tpTriggerPriceSol) {
        executeSell(pos.id, 100, 1.0, 'take_profit');
        return;
      }

      // Check Stop Loss Trigger
      if (pos.slEnabled && pos.slTriggerPriceSol > 0 && currentPriceSol <= pos.slTriggerPriceSol) {
        executeSell(pos.id, 100, 1.0, 'stop_loss');
        return;
      }
    });
  }, [tokenPrices, positions, user]);

  // Calculations for Portfolio PNL
  const { investedSol, realizedPnlSol, unrealizedPnlSol, totalPnlSol, totalPnlPercent } = useMemo(() => {
    const openPositions = positions.filter(p => p.status === 'open');
    const closedPositions = positions.filter(p => p.status === 'closed');

    let totalInvested = 0;
    let totalUnrealized = 0;

    openPositions.forEach(p => {
      totalInvested += p.totalSolInvested;
      const currentPrice = tokenPrices[p.tokenAddress]?.priceSol ?? p.entryPriceSol;
      const currentValue = p.amountTokens * currentPrice;
      const pnl = currentValue - p.totalSolInvested;
      totalUnrealized += pnl;
    });

    let totalRealized = 0;
    closedPositions.forEach(p => {
      totalRealized += (p.realizedPnlSol || 0);
    });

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
  }, [positions, tokenPrices, wallet.initialSolBalance]);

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

  // Watchlist
  const isWatched = useCallback((address: string) => watchlist.includes(address), [watchlist]);

  const toggleWatchlist = (address: string) => {
    if (!user) return;
    const updated = toggleWatchlistToken(user.id, address);
    setWatchlist(updated);
    addToast('info', 'Watchlist', updated.includes(address) ? t('addToWatchlist') : t('removeFromWatchlist'));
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

  // Leaderboard including current user
  const leaderboard = useMemo(() => {
    const base = [...INITIAL_LEADERBOARD];
    if (user) {
      const userRankEntry: LeaderboardTrader = {
        rank: 0,
        username: user.username,
        referralCode: user.referralCode,
        totalPnlSol: Number(totalPnlSol.toFixed(2)),
        totalPnlPercent: Number(totalPnlPercent.toFixed(1)),
        winRatePercent: trades.length > 0
          ? Math.round((trades.filter(t => (t.pnlSol || 0) > 0).length / trades.length) * 100)
          : 75,
        totalTrades: trades.length,
        isCurrentUser: true,
      };

      const combined = [...base, userRankEntry].sort((a, b) => b.totalPnlSol - a.totalPnlSol);
      return combined.map((entry, index) => ({
        ...entry,
        rank: index + 1,
      }));
    }
    return base;
  }, [user, totalPnlSol, totalPnlPercent, trades]);

  // Auth Functions
  const signUp = (username: string, email: string, pass: string) => {
    const users = getAllUsers();
    const cleanUser = username.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (users.some(u => u.username.toLowerCase() === cleanUser.toLowerCase() || u.email.toLowerCase() === cleanEmail)) {
      return { success: false, error: t('authErrorUserExists') };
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

    // Initial 100 Virtual SOL
    const initialWallet: DemoWallet = {
      userId: newUser.id,
      virtualSolBalance: 100.0,
      initialSolBalance: 100.0,
      totalDepositedSol: 0,
      totalTradesCount: 0,
    };
    updateWalletForUser(initialWallet);
    setWallet(initialWallet);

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
    addToast('success', t('authSuccess'), `Logged in as ${matched.username}`);
    setAuthModalOpen(false);
    return { success: true };
  };

  const signOut = () => {
    persistCurrentUser(null);
    setUserState(null);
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
        positions,
        trades,
        investedSol,
        realizedPnlSol,
        unrealizedPnlSol,
        totalPnlSol,
        totalPnlPercent,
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
