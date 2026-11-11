import React from 'react';
import {
  Star,
  Trash2,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Coins,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { POPULAR_SOLANA_TOKENS } from '../services/tokens';

export const WatchlistView: React.FC = () => {
  const { watchlist, toggleWatchlist, setSelectedToken, setActiveTab, currency, t } = useApp();

  const watchedTokens = POPULAR_SOLANA_TOKENS.filter(t =>
    watchlist.includes(t.address)
  );

  return (
    <div className="space-y-4 pb-20">
      
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <Star className="w-5 h-5 text-amber-400 fill-amber-400" />
          <h2 className="text-lg sm:text-xl font-bold text-white">
            {t('watchlistTitle')}
          </h2>
          <span className="text-xs font-mono text-slate-400">
            ({watchedTokens.length} tracked) · {currency}
          </span>
        </div>
        <p className="text-xs text-slate-400 mt-0.5">
          Starred Solana tokens for quick monitoring and rapid trade entry.
        </p>
      </div>

      {watchedTokens.length === 0 ? (
        <div className="p-8 text-center bg-[#0D1527] border border-slate-800 rounded-2xl">
          <Star className="w-10 h-10 text-slate-600 mx-auto mb-2" />
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {t('watchlistEmpty')}
          </p>
          <button
            onClick={() => setActiveTab('signals')}
            className="mt-4 px-4 py-2 bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-bold text-xs rounded-xl shadow-md min-h-[40px]"
          >
            Explore Solana Signals
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {watchedTokens.map(token => {
            const isGreen = token.priceChange24h >= 0;

            return (
              <div
                key={token.address}
                className="p-4 bg-[#0D1527] border border-slate-800 hover:border-cyan-500/30 rounded-2xl transition-all shadow-md flex items-center justify-between"
              >
                <div
                  onClick={() => {
                    setSelectedToken(token);
                    setActiveTab('trade');
                  }}
                  className="cursor-pointer flex items-center gap-3 min-w-0 flex-1"
                >
                  <img
                    src={token.logoUrl}
                    alt={token.symbol}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = `https://api.dicebear.com/7.x/identicon/svg?seed=${token.symbol}`;
                    }}
                    className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 shrink-0"
                  />
                  <div className="truncate">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-sm text-white hover:text-cyan-300">
                        ${token.symbol}
                      </span>
                      <span className="text-xs text-slate-400 truncate max-w-[100px]">
                        {token.name}
                      </span>
                    </div>
                    <span className="text-xs font-mono font-bold text-slate-200 block mt-0.5">
                      {currency === 'USDT'
                        ? `$${token.priceUsd < 0.01 ? token.priceUsd.toFixed(6) : token.priceUsd.toFixed(4)}`
                        : `${token.priceSol.toFixed(6)} SOL`}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className={`text-xs font-mono font-bold flex items-center ${
                    isGreen ? 'text-[#00FFA3]' : 'text-rose-400'
                  }`}>
                    {isGreen ? '+' : ''}{token.priceChange24h.toFixed(1)}%
                  </div>

                  <button
                    onClick={() => {
                      setSelectedToken(token);
                      setActiveTab('trade');
                    }}
                    className="p-2 bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-bold rounded-lg hover:brightness-110 min-h-[36px]"
                    title="Trade"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => toggleWatchlist(token.address)}
                    className="p-2 text-slate-500 hover:text-rose-400 bg-[#070B14] border border-slate-800 rounded-lg transition-colors min-h-[36px]"
                    title="Remove from Watchlist"
                  >
                    <Trash2 className="w-4 h-4" />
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
