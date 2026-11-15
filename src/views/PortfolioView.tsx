import React, { useState, useMemo } from 'react';
import {
  PieChart,
  TrendingUp,
  TrendingDown,
  Sparkles,
  Sliders,
  XCircle,
  Clock,
  Coins,
  History,
  Layers,
  ArrowRight,
  Star,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Position, TokenPnlData } from '../types';
import { POPULAR_SOLANA_TOKENS } from '../services/tokens';

function formatCompactUsd(val?: number): string {
  if (!val || val <= 0) return '—';
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${val.toFixed(0)}`;
}

export const PortfolioView: React.FC = () => {
  const {
    positions,
    trades,
    tokenPrices,
    getTokenPrice,
    lastPriceSyncAt,
    isRefreshingPrices,
    refreshMarketPrices,
    investedSol,
    realizedPnlSol,
    unrealizedPnlSol,
    totalPnlSol,
    totalPnlPercent,
    currency,
    solUsdtPrice,
    formatCurrency,
    executeSell,
    isProcessingTrade,
    isWatched,
    toggleWatchlist,
    setPnlModalPosition,
    setEditTpSlPosition,
    setActiveTab,
    user,
    t,
  } = useApp();

  // PNL Filter State: All, Profitable, Losing
  const [pnlFilter, setPnlFilter] = useState<'all' | 'profitable' | 'losing'>('all');

  const isSol = currency === 'SOL';
  const totalValueSol = investedSol + unrealizedPnlSol;
  const displayMainValue = isSol
    ? totalValueSol.toFixed(3)
    : (totalValueSol * solUsdtPrice).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const displaySubValue = isSol
    ? `≈ $${(totalValueSol * solUsdtPrice).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`
    : `≈ ${totalValueSol.toFixed(3)} SOL`;

  // =========================================================================
  // 1. PNL BY TOKEN: AGGREGATE TOKEN PNL FROM REAL SIMULATED TRADES & POSITIONS
  // Preserves canonical Solana base58 contract addresses at all times
  // =========================================================================
  const tokenPnlList: TokenPnlData[] = useMemo(() => {
    const addressMap = new Map<string, {
      canonicalAddress: string;
      symbol: string;
      name: string;
      logo: string;
      description?: string;
    }>();

    positions.forEach(p => {
      const lower = p.tokenAddress.toLowerCase();
      if (!addressMap.has(lower)) {
        addressMap.set(lower, {
          canonicalAddress: p.tokenAddress,
          symbol: p.tokenSymbol,
          name: p.tokenName,
          logo: p.tokenLogo,
        });
      }
    });

    trades.forEach(t => {
      const lower = t.tokenAddress.toLowerCase();
      if (!addressMap.has(lower)) {
        addressMap.set(lower, {
          canonicalAddress: t.tokenAddress,
          symbol: t.tokenSymbol,
          name: t.tokenName,
          logo: t.tokenLogo,
        });
      }
    });

    POPULAR_SOLANA_TOKENS.forEach(pt => {
      const lower = pt.address.toLowerCase();
      if (addressMap.has(lower)) {
        const existing = addressMap.get(lower)!;
        addressMap.set(lower, {
          ...existing,
          canonicalAddress: pt.address,
          description: `${pt.symbol} · Solana SPL`,
        });
      }
    });

    const list: TokenPnlData[] = [];

    addressMap.forEach((meta, lowerKey) => {
      const canonicalAddr = meta.canonicalAddress;
      const tokenPositions = positions.filter(p => p.tokenAddress.toLowerCase() === lowerKey);
      const openPos = tokenPositions.find(p => p.status === 'open');
      const tokenTrades = trades.filter(t => t.tokenAddress.toLowerCase() === lowerKey);
      const buyTrades = tokenTrades.filter(t => t.type === 'buy');
      const sellTrades = tokenTrades.filter(t => t.type === 'sell');

      const numTrades = tokenTrades.length > 0 ? tokenTrades.length : tokenPositions.length;
      const isOpen = Boolean(openPos && openPos.amountTokens > 0.000001);
      const status: 'OPEN' | 'CLOSED' = isOpen ? 'OPEN' : 'CLOSED';

      // Total quantity bought across buys
      const quantityBought = buyTrades.length > 0
        ? buyTrades.reduce((sum, t) => sum + t.tokenAmount, 0)
        : (openPos?.totalTokensBought || openPos?.amountTokens || tokenPositions.reduce((sum, p) => sum + (p.totalTokensBought || p.amountTokens), 0));

      // Current holding (0 for fully closed positions)
      const currentHolding = isOpen && openPos ? openPos.amountTokens : 0;

      // Live market price via exact contract address
      const liveInfo = getTokenPrice(canonicalAddr);
      const popularToken = POPULAR_SOLANA_TOKENS.find(pt => pt.address.toLowerCase() === lowerKey);
      const lastValidPriceSol = liveInfo?.priceSol || openPos?.entryPriceSol || popularToken?.priceSol || tokenTrades[0]?.priceSol || 0;
      const closedPos = !isOpen ? tokenPositions.find(p => p.status === 'closed') : undefined;
      const currentPriceSol = (!isOpen && closedPos?.closePriceSol) ? closedPos.closePriceSol : lastValidPriceSol;
      const currentPriceUsd = liveInfo?.priceUsd || (currentPriceSol * solUsdtPrice);

      // Original entry price (never reset when current price moves; weighted average on multiple buys)
      let entryPriceSol = 0;
      if (openPos && openPos.entryPriceSol > 0) {
        entryPriceSol = openPos.entryPriceSol;
      } else if (buyTrades.length > 0) {
        const totalCost = buyTrades.reduce((sum, t) => sum + t.solAmount, 0);
        const totalTokens = buyTrades.reduce((sum, t) => sum + t.tokenAmount, 0);
        entryPriceSol = totalTokens > 0 ? totalCost / totalTokens : (buyTrades[0]?.priceSol || 0);
      } else if (tokenPositions.length > 0) {
        entryPriceSol = tokenPositions[0].entryPriceSol;
      }
      const entryPriceUsd = openPos?.entryPriceUsd || (entryPriceSol * solUsdtPrice);
      const entryMarketCapUsd = openPos?.entryMarketCapUsd || tokenPositions[0]?.entryMarketCapUsd || 0;
      const currentMarketCapUsd = liveInfo?.marketCapUsd || popularToken?.marketCapUsd || 0;

      // Remaining cost basis for OPEN, or total invested cost basis for CLOSED
      const remainingCostBasisSol = isOpen && openPos
        ? openPos.totalSolInvested
        : (buyTrades.reduce((sum, t) => sum + t.solAmount, 0) || tokenPositions.reduce((sum, p) => sum + p.totalSolInvested, 0));

      const currentValueSol = currentHolding * currentPriceSol;

      // Accurate PNL Formula:
      // Realized PNL = Sum of actual simulated sale proceeds - Cost basis of tokens sold
      const realizedSol = sellTrades.length > 0
        ? sellTrades.reduce((sum, t) => sum + (t.pnlSol || 0), 0)
        : tokenPositions.reduce((sum, p) => sum + (p.realizedPnlSol || 0), 0);

      // Unrealized PNL = Current Position Value - Remaining Position Cost Basis (OPEN only)
      const unrealizedSol = (isOpen && openPos)
        ? (currentValueSol - openPos.totalSolInvested)
        : 0;

      // Total PNL = Realized PNL + Unrealized PNL
      const pnlSol = isOpen ? (unrealizedSol + realizedSol) : realizedSol;
      let pnlPercent = 0;
      if (isOpen && openPos && openPos.totalSolInvested > 0) {
        pnlPercent = (unrealizedSol / openPos.totalSolInvested) * 100;
      } else if (remainingCostBasisSol > 0) {
        pnlPercent = (realizedSol / remainingCostBasisSol) * 100;
      } else {
        pnlPercent = closedPos?.realizedPnlPercent || 0;
      }

      const pnlUsd = pnlSol * solUsdtPrice;

      list.push({
        tokenAddress: canonicalAddr,
        tokenSymbol: meta.symbol,
        tokenName: meta.name,
        tokenLogo: meta.logo,
        tokenDescription: meta.description || 'Solana SPL Token',
        numTrades,
        status,
        entryPriceSol,
        entryPriceUsd,
        entryMarketCapUsd,
        currentPriceSol,
        currentPriceUsd,
        currentMarketCapUsd,
        lastUpdated: liveInfo?.lastUpdated || openPos?.lastPriceUpdatedAt,
        isStale: liveInfo?.isStale ?? false,
        quantityBought,
        currentHolding,
        totalInvestedSol: remainingCostBasisSol,
        currentValueSol,
        pnlSol,
        pnlUsd,
        pnlPercent,
        positionId: openPos?.id,
        openPosition: openPos,
      });
    });

    return list;
  }, [positions, trades, tokenPrices, solUsdtPrice, getTokenPrice]);

  // Apply filters: All, Profitable, Losing
  const filteredTokenPnl = useMemo(() => {
    if (pnlFilter === 'profitable') {
      return tokenPnlList.filter(t => t.pnlSol > 0.000001);
    }
    if (pnlFilter === 'losing') {
      return tokenPnlList.filter(t => t.pnlSol < -0.000001);
    }
    return tokenPnlList;
  }, [tokenPnlList, pnlFilter]);

  // Handle Generate PNL Image for a specific token
  const handleGeneratePnlImage = (tokenData: TokenPnlData) => {
    if (tokenData.openPosition) {
      setPnlModalPosition(tokenData.openPosition);
      return;
    }

    const syntheticPosition: Position = {
      id: `token_pnl_${tokenData.tokenAddress}`,
      userId: user?.id || 'demo_user',
      tokenAddress: tokenData.tokenAddress,
      tokenSymbol: tokenData.tokenSymbol,
      tokenName: tokenData.tokenName,
      tokenLogo: tokenData.tokenLogo,
      amountTokens: tokenData.currentHolding,
      entryPriceSol: tokenData.entryPriceSol,
      entryPriceUsd: tokenData.entryPriceUsd,
      entryMarketCapUsd: 1000000,
      totalSolInvested: tokenData.totalInvestedSol,
      entryTimestamp: Date.now(),
      tpEnabled: false,
      tpType: 'percentage',
      tpValue: 50,
      tpTriggerPriceSol: 0,
      slEnabled: false,
      slType: 'percentage',
      slValue: 20,
      slTriggerPriceSol: 0,
      status: tokenData.status === 'OPEN' ? 'open' : 'closed',
      closePriceSol: tokenData.currentPriceSol,
      realizedPnlSol: tokenData.pnlSol,
      realizedPnlPercent: tokenData.pnlPercent,
    };
    setPnlModalPosition(syntheticPosition);
  };

  return (
    <div className="space-y-4 pb-20">
      
      {/* ========================================================================= */}
      {/* SECTION 1: PNL BY TOKEN (REQUIRED AT THE TOP OF THE PORTFOLIO PAGE)       */}
      {/* ========================================================================= */}
      <div className="p-4 sm:p-5 bg-[#0D1527] border border-cyan-500/30 rounded-2xl sm:rounded-3xl shadow-xl space-y-3.5">
        
        {/* Title & Filter Controls Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Layers className="w-5 h-5 text-[#00FFA3]" />
              <h2 className="text-base sm:text-lg font-black tracking-wide text-white uppercase font-sans">
                {t('pnlByToken')}
              </h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800">
                {currency} MODE
              </span>
              <button
                type="button"
                onClick={() => refreshMarketPrices()}
                disabled={isRefreshingPrices}
                title="Refresh live token prices"
                className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#070B14] border border-slate-700 hover:border-cyan-500/50 text-slate-300 flex items-center gap-1 transition-colors"
              >
                <RefreshCw className={`w-3 h-3 text-cyan-400 ${isRefreshingPrices ? 'animate-spin' : ''}`} />
                <span>
                  {lastPriceSyncAt
                    ? new Date(lastPriceSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                    : 'Sync'}
                </span>
              </button>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Live DexScreener market tracking & simulated profit/loss per Solana token.
            </p>
          </div>

          {/* Three Filter Pills: All · Profitable · Losing */}
          <div className="flex items-center gap-1 bg-[#070B14] p-1 rounded-xl border border-slate-800 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setPnlFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all min-h-[34px] ${
                pnlFilter === 'all'
                  ? 'bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-black shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('filterAll')} ({tokenPnlList.length})
            </button>

            <button
              type="button"
              onClick={() => setPnlFilter('profitable')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all min-h-[34px] ${
                pnlFilter === 'profitable'
                  ? 'bg-emerald-500 text-slate-950 font-black shadow-sm'
                  : 'text-slate-400 hover:text-emerald-300'
              }`}
            >
              {t('filterProfitable')} ({tokenPnlList.filter(t => t.pnlSol > 0.000001).length})
            </button>

            <button
              type="button"
              onClick={() => setPnlFilter('losing')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all min-h-[34px] ${
                pnlFilter === 'losing'
                  ? 'bg-rose-500 text-white font-black shadow-sm'
                  : 'text-slate-400 hover:text-rose-300'
              }`}
            >
              {t('filterLosing')} ({tokenPnlList.filter(t => t.pnlSol < -0.000001).length})
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* TOKEN PNL CARDS LIST                                                      */}
        {/* ========================================================================= */}
        {filteredTokenPnl.length === 0 ? (
          <div className="p-8 text-center bg-[#070B14] border border-slate-800/80 rounded-2xl">
            <Coins className="w-10 h-10 text-slate-600 mx-auto mb-2" />
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              {tokenPnlList.length === 0
                ? t('noTokenPnlYet')
                : `No tokens matching the '${pnlFilter}' filter.`}
            </p>
            <button
              onClick={() => setActiveTab('trade')}
              className="mt-4 px-4 py-2 bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-bold text-xs rounded-xl shadow-md min-h-[40px] inline-flex items-center gap-1.5"
            >
              <span>{t('quickTrade')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5">
            {filteredTokenPnl.map(tokenItem => {
              const isProfit = tokenItem.pnlPercent >= 0;
              const isOpen = tokenItem.status === 'OPEN';
              const watched = isWatched(tokenItem.tokenAddress);

              return (
                <div
                  key={tokenItem.tokenAddress}
                  className="p-4 bg-[#070B14] border border-slate-800 hover:border-cyan-500/40 rounded-2xl transition-all shadow-md space-y-3"
                >
                  {/* Card Top Row: Logo, Name, Symbol, Watchlist Star, Status & PNL % */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={tokenItem.tokenLogo}
                        alt={tokenItem.tokenSymbol}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = `https://api.dicebear.com/7.x/identicon/svg?seed=${tokenItem.tokenSymbol}`;
                        }}
                        className="w-11 h-11 rounded-full bg-slate-800 border border-slate-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                          <span className="font-bold text-base sm:text-lg text-white">
                            ${tokenItem.tokenSymbol}
                          </span>

                          {/* Watchlist Star Toggle Button */}
                          <button
                            type="button"
                            onClick={() =>
                              toggleWatchlist({
                                address: tokenItem.tokenAddress,
                                name: tokenItem.tokenName,
                                symbol: tokenItem.tokenSymbol,
                                logoUrl: tokenItem.tokenLogo,
                              })
                            }
                            aria-label={watched ? t('removeFromWatchlist') : t('addToWatchlist')}
                            title={watched ? t('removeFromWatchlist') : t('addToWatchlist')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all min-h-[32px] active:scale-95 ${
                              watched
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/50 hover:bg-amber-500/25'
                                : 'bg-[#0D1527] text-slate-300 border-slate-700 hover:border-amber-400/50 hover:text-amber-300'
                            }`}
                          >
                            <Star className={`w-3.5 h-3.5 ${watched ? 'text-amber-400 fill-amber-400' : ''}`} />
                            <span>{watched ? 'Watchlisted' : t('addToWatchlist')}</span>
                          </button>

                          {/* Position Status Badge: OPEN or CLOSED */}
                          <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${
                            isOpen
                              ? 'bg-emerald-500/15 text-[#00FFA3] border-emerald-500/40'
                              : 'bg-slate-800/80 text-slate-400 border-slate-700'
                          }`}>
                            {isOpen ? t('statusOpen') : t('statusClosed')}
                          </span>

                          {/* Number of trades */}
                          <span className="text-[10px] font-mono text-cyan-300 bg-cyan-950/60 px-1.5 py-0.5 rounded border border-cyan-800/50">
                            {tokenItem.numTrades} {t('tradesCount')}
                          </span>

                          {/* Live / Delayed Price Status */}
                          {isOpen && (
                            <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                              tokenItem.isStale
                                ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                            }`}>
                              {tokenItem.isStale ? 'DELAYED' : 'LIVE'}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5 truncate flex-wrap">
                          <span className="truncate">{tokenItem.tokenName}</span>
                          {tokenItem.currentMarketCapUsd ? (
                            <>
                              <span>·</span>
                              <span className="text-cyan-300/80 text-[11px] font-mono">
                                MCap: {formatCompactUsd(tokenItem.currentMarketCapUsd)}
                                {tokenItem.entryMarketCapUsd && tokenItem.entryMarketCapUsd > 0
                                  ? ` (Entry: ${formatCompactUsd(tokenItem.entryMarketCapUsd)})`
                                  : ''}
                              </span>
                            </>
                          ) : (
                            <>
                              <span>·</span>
                              <span className="text-slate-500 text-[11px] truncate">
                                {tokenItem.tokenDescription || 'Solana SPL'}
                              </span>
                            </>
                          )}
                          {tokenItem.lastUpdated && (
                            <span className="text-slate-500 text-[10px] font-mono">
                              · {new Date(tokenItem.lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Current PNL % and Active Currency Amount */}
                    <div className="text-right font-mono shrink-0">
                      <div className={`text-lg sm:text-xl font-black ${
                        isProfit ? 'text-[#00FFA3]' : 'text-rose-400'
                      }`}>
                        {isProfit ? '+' : ''}{tokenItem.pnlPercent.toFixed(2)}%
                      </div>
                      <div className={`text-xs font-bold ${
                        isProfit ? 'text-emerald-300' : 'text-rose-300'
                      }`}>
                        {formatCurrency(tokenItem.pnlSol, { showSign: true })}
                      </div>
                    </div>
                  </div>

                  {/* 11 Required Fields Matrix (2 cols on mobile, 4 cols on desktop) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-[#0D1527] rounded-xl text-xs font-mono border border-slate-800/70">
                    
                    {/* 1. Entry Price */}
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-sans block">
                        {t('entryPrice')}
                      </span>
                      <span className="text-slate-200 block truncate font-bold mt-0.5">
                        {currency === 'USDT'
                          ? `$${tokenItem.entryPriceUsd < 0.01 ? tokenItem.entryPriceUsd.toFixed(6) : tokenItem.entryPriceUsd.toFixed(4)}`
                          : `${tokenItem.entryPriceSol.toFixed(6)} SOL`}
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        {currency === 'USDT'
                          ? `${tokenItem.entryPriceSol.toFixed(6)} SOL`
                          : `$${tokenItem.entryPriceUsd < 0.01 ? tokenItem.entryPriceUsd.toFixed(6) : tokenItem.entryPriceUsd.toFixed(4)}`}
                      </span>
                    </div>

                    {/* 2. Current Price */}
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-sans block">
                        {t('currentPrice')}
                      </span>
                      <span className="text-cyan-300 block truncate font-bold mt-0.5">
                        {currency === 'USDT'
                          ? `$${tokenItem.currentPriceUsd < 0.01 ? tokenItem.currentPriceUsd.toFixed(6) : tokenItem.currentPriceUsd.toFixed(4)}`
                          : `${tokenItem.currentPriceSol.toFixed(6)} SOL`}
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        {currency === 'USDT'
                          ? `${tokenItem.currentPriceSol.toFixed(6)} SOL`
                          : `$${tokenItem.currentPriceUsd < 0.01 ? tokenItem.currentPriceUsd.toFixed(6) : tokenItem.currentPriceUsd.toFixed(4)}`}
                      </span>
                    </div>

                    {/* 3. Quantity Bought */}
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-sans block">
                        {t('qtyBought')}
                      </span>
                      <span className="text-white block font-bold mt-0.5 truncate">
                        {tokenItem.quantityBought.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[10px] text-slate-500 block truncate">
                        {tokenItem.tokenSymbol}
                      </span>
                    </div>

                    {/* 4. Current Holding */}
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-sans block">
                        {t('currentHolding')}
                      </span>
                      <span className={`block font-bold mt-0.5 truncate ${isOpen ? 'text-[#00FFA3]' : 'text-slate-400'}`}>
                        {tokenItem.currentHolding.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[10px] text-slate-500 block truncate">
                        {tokenItem.tokenSymbol}
                      </span>
                    </div>

                    {/* 5. PNL (SOL) */}
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-sans block">
                        {t('pnlSolLabel')}
                      </span>
                      <span className={`block font-bold mt-0.5 ${isProfit ? 'text-[#00FFA3]' : 'text-rose-400'}`}>
                        {tokenItem.pnlSol >= 0 ? '+' : ''}{tokenItem.pnlSol.toFixed(3)} SOL
                      </span>
                    </div>

                    {/* 6. PNL (USD) */}
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-sans block">
                        {t('pnlUsdLabel')}
                      </span>
                      <span className={`block font-bold mt-0.5 ${isProfit ? 'text-[#00FFA3]' : 'text-rose-400'}`}>
                        {tokenItem.pnlUsd >= 0 ? '+' : ''}${tokenItem.pnlUsd.toFixed(2)} USD
                      </span>
                    </div>

                    {/* 7. Total Invested */}
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-sans block">
                        {t('invested')}
                      </span>
                      <span className="text-slate-200 block font-bold mt-0.5">
                        {formatCurrency(tokenItem.totalInvestedSol)}
                      </span>
                    </div>

                    {/* 8. Current Value */}
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-sans block">
                        {t('currentValue')}
                      </span>
                      <span className="text-white block font-bold mt-0.5">
                        {formatCurrency(tokenItem.currentValueSol)}
                      </span>
                    </div>

                  </div>

                  {/* Active TP/SL & Management for Open Position */}
                  {isOpen && tokenItem.openPosition && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <div className="flex items-center gap-2">
                        {tokenItem.openPosition.tpEnabled ? (
                          <span className="flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2 py-0.5 rounded-md">
                            <TrendingUp className="w-3 h-3 text-[#00FFA3]" />
                            <span>TP: +{tokenItem.openPosition.tpValue}%</span>
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-500">TP: Off</span>
                        )}

                        {tokenItem.openPosition.slEnabled ? (
                          <span className="flex items-center gap-1 text-[10px] font-mono font-bold text-rose-400 bg-rose-950/40 border border-rose-500/30 px-2 py-0.5 rounded-md">
                            <TrendingDown className="w-3 h-3 text-rose-400" />
                            <span>SL: -{tokenItem.openPosition.slValue}%</span>
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-500">SL: Off</span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditTpSlPosition(tokenItem.openPosition!)}
                          className="flex items-center gap-1 px-2.5 py-1.5 bg-[#070B14] hover:bg-[#111C35] text-slate-300 border border-slate-700 rounded-lg text-xs font-semibold transition-colors min-h-[34px]"
                          title={t('editTpSl')}
                        >
                          <Sliders className="w-3.5 h-3.5 text-purple-400" />
                          <span>{t('editTpSl')}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isProcessingTrade}
                          onClick={() => executeSell(tokenItem.openPosition!.id, 100, 1.0, 'manual')}
                          className="flex items-center gap-1 px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600/40 disabled:opacity-50 disabled:cursor-not-allowed text-rose-300 border border-rose-500/40 rounded-lg text-xs font-bold transition-colors min-h-[36px]"
                        >
                          {isProcessingTrade ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-rose-400" />
                          )}
                          <span>{isProcessingTrade ? 'Processing...' : t('closePosition')}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ========================================================================= */}
                  {/* SECTION 2: FULL-WIDTH "GENERATE PNL IMAGE" BUTTON (SPECIFIC REQUIREMENT)   */}
                  {/* ========================================================================= */}
                  <button
                    type="button"
                    onClick={() => handleGeneratePnlImage(tokenItem)}
                    className="w-full py-3 px-4 rounded-xl font-bold text-xs sm:text-sm text-slate-950 bg-gradient-to-r from-cyan-400 via-[#00FFA3] to-emerald-400 hover:brightness-110 active:scale-[0.99] transition-all shadow-lg shadow-cyan-500/15 flex items-center justify-center gap-2 min-h-[44px]"
                  >
                    <Sparkles className="w-4 h-4 text-slate-950" />
                    <span>{t('generatePnlImage')}</span>
                  </button>

                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* ========================================================================= */}
      {/* PORTFOLIO OVERVIEW CARD (TOTAL BALANCE & METRICS STRIP)                   */}
      {/* ========================================================================= */}
      <div className="p-4 sm:p-6 bg-gradient-to-br from-[#0D1527] to-[#0A101E] border border-slate-800 rounded-2xl sm:rounded-3xl shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400 uppercase tracking-wider">
              <PieChart className="w-4 h-4 text-cyan-400" />
              <span>{t('viewPortfolio')}</span>
              <span className="text-[10px] font-mono text-cyan-300 bg-cyan-950 px-1.5 py-0.2 rounded border border-cyan-800">
                {currency} MODE
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl sm:text-4xl font-black font-mono text-white tracking-tight tabular-nums">
                {displayMainValue}
              </span>
              <span className="text-base sm:text-xl font-bold text-cyan-400 font-mono">
                {currency}
              </span>
              <span className="text-xs text-slate-400 font-mono">
                ({displaySubValue})
              </span>
            </div>
          </div>

          {/* Overall PNL Badge */}
          <div className="p-3 bg-[#070B14] border border-slate-800 rounded-xl flex items-center gap-3">
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                {t('totalPnl')}
              </span>
              <div className={`text-base font-bold font-mono ${
                totalPnlSol >= 0 ? 'text-[#00FFA3]' : 'text-rose-400'
              }`}>
                {formatCurrency(totalPnlSol, { showSign: true })}
              </div>
            </div>
            <div className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold ${
              totalPnlSol >= 0 ? 'bg-emerald-500/20 text-[#00FFA3] border border-emerald-500/30' : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
            }`}>
              {totalPnlSol >= 0 ? '+' : ''}{totalPnlPercent.toFixed(1)}%
            </div>
          </div>
        </div>

        {/* 3 Metrics Strip */}
        <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-slate-800/80 text-center">
          <div>
            <span className="text-[10px] text-slate-400 block">{t('invested')}</span>
            <span className="text-xs sm:text-sm font-bold font-mono text-white">
              {formatCurrency(investedSol)}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block">{t('realizedPnl')}</span>
            <span className={`text-xs sm:text-sm font-bold font-mono ${realizedPnlSol >= 0 ? 'text-[#00FFA3]' : 'text-rose-400'}`}>
              {formatCurrency(realizedPnlSol, { showSign: true })}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block">{t('unrealizedPnl')}</span>
            <span className={`text-xs sm:text-sm font-bold font-mono ${unrealizedPnlSol >= 0 ? 'text-[#00FFA3]' : 'text-rose-400'}`}>
              {formatCurrency(unrealizedPnlSol, { showSign: true })}
            </span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 3: DETAILED TRADE HISTORY LOG TAB                                  */}
      {/* ========================================================================= */}
      <div className="bg-[#0D1527] border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">
              {t('tradeHistory')}
            </h3>
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-slate-800 text-slate-400">
              {trades.length}
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            Simulated Ledger
          </span>
        </div>

        {trades.length === 0 ? (
          <div className="p-6 text-center">
            <Clock className="w-8 h-8 text-slate-600 mx-auto mb-1.5" />
            <p className="text-xs text-slate-400">
              {t('noTradeHistory')}
            </p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
            {trades.map(trade => {
              const isBuy = trade.type === 'buy';
              const isProfit = (trade.pnlSol || 0) >= 0;

              return (
                <div
                  key={trade.id}
                  className="p-3 bg-[#070B14] border border-slate-800/80 rounded-xl flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-[11px] shrink-0 ${
                      isBuy ? 'bg-[#00FFA3]/20 text-[#00FFA3] border border-[#00FFA3]/30' : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                    }`}>
                      {trade.type.toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-white">${trade.tokenSymbol}</span>
                        {trade.triggerReason && trade.triggerReason !== 'manual' && (
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-purple-950 text-purple-300 border border-purple-800">
                            {trade.triggerReason === 'take_profit' ? 'TP Auto' : 'SL Auto'}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-slate-400">
                        {new Date(trade.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {trade.tokenAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })} tokens
                      </span>
                    </div>
                  </div>

                  <div className="text-right font-mono">
                    <span className="font-bold text-white block">
                      {formatCurrency(trade.solAmount)}
                    </span>
                    {trade.pnlPercent !== undefined ? (
                      <span className={`text-[11px] font-bold block ${isProfit ? 'text-[#00FFA3]' : 'text-rose-400'}`}>
                        {isProfit ? '+' : ''}{trade.pnlPercent.toFixed(1)}%
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400 block">
                        @{currency === 'USDT' ? `$${trade.priceUsd.toFixed(4)}` : `${trade.priceSol.toFixed(6)} SOL`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
};
