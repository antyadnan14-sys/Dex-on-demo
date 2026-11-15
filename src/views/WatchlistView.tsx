import React from 'react';
import {
  Star,
  Trash2,
  ArrowRight,
  RefreshCw,
  Clock,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { POPULAR_SOLANA_TOKENS } from '../services/tokens';

function formatCompactUsd(val?: number): string {
  if (!val || val <= 0) return '—';
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${val.toFixed(0)}`;
}

export const WatchlistView: React.FC = () => {
  const {
    watchlist,
    toggleWatchlist,
    openTokenInTrade,
    getTokenPrice,
    lastPriceSyncAt,
    isRefreshingPrices,
    refreshMarketPrices,
    setActiveTab,
    currency,
    solUsdtPrice,
    t,
  } = useApp();

  return (
    <div className="space-y-4 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Star className="w-5 h-5 text-amber-400 fill-amber-400" />
            <h2 className="text-lg sm:text-xl font-bold text-white">
              {t('watchlistTitle')}
            </h2>
            <span className="text-xs font-mono text-slate-400">
              ({watchlist.length} tracked) · {currency}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            User-saved Solana tokens with live DexScreener price & market cap updates.
          </p>
        </div>

        {watchlist.length > 0 && (
          <button
            type="button"
            onClick={() => refreshMarketPrices()}
            disabled={isRefreshingPrices}
            className="self-start sm:self-auto flex items-center gap-1.5 px-3 py-1.5 bg-[#0D1527] hover:bg-[#111C35] border border-slate-700 hover:border-cyan-500/40 rounded-xl text-xs font-mono text-slate-300 transition-colors min-h-[36px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isRefreshingPrices ? 'animate-spin' : ''}`} />
            <span>
              {lastPriceSyncAt
                ? `Updated ${new Date(lastPriceSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                : 'Refresh Prices'}
            </span>
          </button>
        )}
      </div>

      {watchlist.length === 0 ? (
        <div className="p-8 sm:p-10 text-center bg-[#0D1527] border border-slate-800 rounded-2xl shadow-xl space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto">
            <Star className="w-7 h-7 text-amber-400" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white">
              {t('watchlistEmptyTitle')}
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 max-w-sm mx-auto mt-1">
              {t('watchlistEmptySub')}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5 pt-2 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveTab('trade')}
              className="px-4 py-2.5 bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-bold text-xs rounded-xl shadow-md min-h-[42px] inline-flex items-center gap-1.5"
            >
              <span>{t('goToTrade')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('portfolio')}
              className="px-4 py-2.5 bg-[#070B14] hover:bg-[#111C35] text-cyan-300 border border-slate-700 font-bold text-xs rounded-xl min-h-[42px]"
            >
              {t('goToPortfolio')}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {watchlist.map(item => {
            const live = getTokenPrice(item.tokenAddress);
            const fallbackCatalog = POPULAR_SOLANA_TOKENS.find(
              pt => pt.address.toLowerCase() === item.tokenAddress.toLowerCase()
            );

            const priceUsd = live?.priceUsd ?? fallbackCatalog?.priceUsd ?? 0;
            const priceSol = live?.priceSol ?? (priceUsd > 0 ? priceUsd / solUsdtPrice : fallbackCatalog?.priceSol ?? 0);
            const marketCapUsd = live?.marketCapUsd ?? fallbackCatalog?.marketCapUsd ?? 0;
            const change24h = live?.change24h ?? fallbackCatalog?.priceChange24h ?? 0;
            const lastUpdated = live?.lastUpdated;
            const isStale = live?.isStale ?? false;
            const isGreen = change24h >= 0;

            return (
              <div
                key={item.tokenAddress}
                className="p-4 bg-[#0D1527] border border-slate-800 hover:border-cyan-500/40 rounded-2xl transition-all shadow-md space-y-3"
              >
                {/* Top Row: Token Identity + Actions */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <img
                      src={item.tokenLogo}
                      alt={item.tokenSymbol}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = `https://api.dicebear.com/7.x/identicon/svg?seed=${item.tokenSymbol}`;
                      }}
                      className="w-11 h-11 rounded-full bg-slate-800 border border-slate-700 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm sm:text-base text-white">
                          ${item.tokenSymbol}
                        </span>
                        <span className="text-xs text-slate-400 truncate max-w-[130px]">
                          {item.tokenName}
                        </span>
                        <span
                          className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                            isStale
                              ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                              : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          {isStale ? 'DELAYED' : 'LIVE'}
                        </span>
                      </div>
                      <p className="text-[10px] font-mono text-slate-500 truncate mt-0.5">
                        {item.tokenAddress}
                      </p>
                    </div>
                  </div>

                  {/* 24h Percentage Change */}
                  <div
                    className={`text-xs font-mono font-bold flex items-center gap-0.5 shrink-0 px-2 py-1 rounded-lg ${
                      isGreen
                        ? 'bg-emerald-500/10 text-[#00FFA3] border border-emerald-500/20'
                        : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                    }`}
                  >
                    {isGreen ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                    <span>{isGreen ? '+' : ''}{change24h.toFixed(2)}%</span>
                  </div>
                </div>

                {/* Middle Row: Current Price, Market Cap, Last Updated */}
                <div className="grid grid-cols-3 gap-2 p-2.5 bg-[#070B14] rounded-xl border border-slate-800/80 text-xs font-mono">
                  <div>
                    <span className="text-[10px] text-slate-500 font-sans block">Current Price</span>
                    <span className="font-bold text-white block truncate mt-0.5">
                      {priceUsd > 0 ? (
                        currency === 'USDT'
                          ? `$${priceUsd < 0.01 ? priceUsd.toFixed(6) : priceUsd.toFixed(4)}`
                          : `${priceSol < 0.0001 ? priceSol.toFixed(8) : priceSol.toFixed(6)} SOL`
                      ) : '—'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-500 font-sans block">Market Cap</span>
                    <span className="font-bold text-cyan-300 block truncate mt-0.5">
                      {formatCompactUsd(marketCapUsd)}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-500 font-sans block">Last Updated</span>
                    <span className="text-slate-300 flex items-center gap-1 mt-0.5 truncate">
                      <Clock className="w-3 h-3 text-slate-500 shrink-0" />
                      <span>
                        {lastUpdated
                          ? new Date(lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                          : 'Pending'}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Bottom Actions: Open Trade + Remove from Watchlist */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openTokenInTrade({
                        address: item.tokenAddress,
                        name: item.tokenName,
                        symbol: item.tokenSymbol,
                        logoUrl: item.tokenLogo,
                      })
                    }
                    className="flex-1 py-2.5 px-3 bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-bold text-xs rounded-xl hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 min-h-[40px]"
                  >
                    <span>Open Trade</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      toggleWatchlist({
                        address: item.tokenAddress,
                        name: item.tokenName,
                        symbol: item.tokenSymbol,
                        logoUrl: item.tokenLogo,
                      })
                    }
                    className="py-2.5 px-3 text-slate-300 hover:text-rose-400 bg-[#070B14] hover:bg-rose-950/30 border border-slate-800 hover:border-rose-500/40 rounded-xl transition-colors flex items-center gap-1.5 text-xs font-semibold min-h-[40px]"
                    title={t('removeFromWatchlist')}
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
