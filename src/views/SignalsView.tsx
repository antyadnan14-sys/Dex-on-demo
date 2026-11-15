import React, { useState, useMemo } from 'react';
import {
  Flame,
  Copy,
  Check,
  TrendingUp,
  TrendingDown,
  ArrowRight,
  Star,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { POPULAR_SOLANA_TOKENS } from '../services/tokens';
import { TokenMarketData } from '../types';

export const SignalsView: React.FC = () => {
  const { openTokenInTrade, getTokenPrice, isWatched, toggleWatchlist, currency, t, addToast } = useApp();
  const [tab, setTab] = useState<'24h' | 'top20' | 'trending'>('24h');
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null);

  const handleCopyCa = (address: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(address);
    setCopiedAddress(address);
    addToast('success', t('copyCa'), t('copiedCa'));
    setTimeout(() => setCopiedAddress(null), 2000);
  };

  const handleTrade = (token: TokenMarketData) => {
    openTokenInTrade(token);
  };

  const tokens = useMemo(() => {
    const list = POPULAR_SOLANA_TOKENS.map(tok => {
      const live = getTokenPrice(tok.address);
      if (!live) return tok;
      return {
        ...tok,
        priceSol: live.priceSol,
        priceUsd: live.priceUsd,
        marketCapUsd: live.marketCapUsd || tok.marketCapUsd,
        volume24hUsd: live.volume24hUsd || tok.volume24hUsd,
        priceChange24h: live.change24h,
      };
    });
    if (tab === '24h') {
      return list.sort((a, b) => b.priceChange24h - a.priceChange24h);
    } else if (tab === 'top20') {
      return list.sort((a, b) => b.volume24hUsd - a.volume24hUsd);
    } else {
      return list.sort((a, b) => b.marketCapUsd - a.marketCapUsd);
    }
  }, [tab, getTokenPrice]);

  return (
    <div className="space-y-4 pb-20">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg sm:text-xl font-bold text-white">
              {t('navSignals')}
            </h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800">
              SOLANA LIVE · {currency}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {t('simulatedDisclaimer')}
          </p>
        </div>

        {/* Tab Filters: 24H, Top 20, Trending */}
        <div className="flex items-center gap-1 bg-[#0D1527] p-1 rounded-xl border border-slate-800">
          <button
            onClick={() => setTab('24h')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === '24h'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('signals24h')}
          </button>
          <button
            onClick={() => setTab('top20')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === 'top20'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('signalsTop20')}
          </button>
          <button
            onClick={() => setTab('trending')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === 'trending'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('signalsNew')}
          </button>
        </div>
      </div>

      {/* Signals Token Cards List */}
      <div className="space-y-2.5">
        {tokens.map((token, index) => {
          const isGreen = token.priceChange24h >= 0;
          const isCopied = copiedAddress === token.address;

          return (
            <div
              key={token.address}
              onClick={() => handleTrade(token)}
              className="cursor-pointer p-4 bg-[#0D1527] hover:bg-[#111C35] border border-slate-800 hover:border-cyan-500/40 rounded-2xl transition-all shadow-md group"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                
                {/* Left: Token info & Age */}
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs font-mono font-bold text-slate-500 w-5 text-center">
                    #{index + 1}
                  </span>
                  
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
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm sm:text-base text-white group-hover:text-cyan-300 transition-colors">
                        ${token.symbol}
                      </span>
                      <span className="text-xs text-slate-400 truncate max-w-[120px]">
                        {token.name}
                      </span>
                      <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950/60 px-1.5 py-0.2 rounded border border-cyan-800/40">
                        {token.ageDays ? `${token.ageDays}d` : '14d'}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs font-mono text-slate-400 mt-0.5">
                      <span>MCap: ${(token.marketCapUsd / 1000000).toFixed(1)}M</span>
                      <span>·</span>
                      <span>Vol: ${(token.volume24hUsd / 1000000).toFixed(1)}M</span>
                    </div>
                  </div>
                </div>

                {/* Right: Price, 24h Change, Copy CA & Buy Button */}
                <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800">
                  <div className="text-left sm:text-right font-mono">
                    <div className="text-sm sm:text-base font-bold text-white">
                      {currency === 'USDT'
                        ? `$${token.priceUsd < 0.01 ? token.priceUsd.toFixed(6) : token.priceUsd.toFixed(4)}`
                        : `${token.priceSol.toFixed(6)} SOL`}
                    </div>
                    <div className={`text-xs font-bold flex items-center sm:justify-end ${
                      isGreen ? 'text-[#00FFA3]' : 'text-rose-400'
                    }`}>
                      {isGreen ? <TrendingUp className="w-3.5 h-3.5 mr-0.5" /> : <TrendingDown className="w-3.5 h-3.5 mr-0.5" />}
                      <span>{isGreen ? '+' : ''}{token.priceChange24h.toFixed(2)}%</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleWatchlist({
                          address: token.address,
                          name: token.name,
                          symbol: token.symbol,
                          logoUrl: token.logoUrl,
                        });
                      }}
                      title={isWatched(token.address) ? t('removeFromWatchlist') : t('addToWatchlist')}
                      className={`p-2 rounded-xl border transition-colors min-h-[38px] ${
                        isWatched(token.address)
                          ? 'bg-amber-500/15 text-amber-400 border-amber-500/40'
                          : 'bg-[#070B14] text-slate-400 hover:text-amber-300 border-slate-800'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${isWatched(token.address) ? 'fill-amber-400' : ''}`} />
                    </button>

                    <button
                      onClick={(e) => handleCopyCa(token.address, e)}
                      title={t('copyCa')}
                      className="p-2 sm:px-2.5 sm:py-2 bg-[#070B14] hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1 min-h-[38px]"
                    >
                      {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span className="hidden md:inline">{isCopied ? 'Copied' : 'CA'}</span>
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTrade(token);
                      }}
                      className="px-3.5 py-2 bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-bold text-xs rounded-xl hover:brightness-110 active:scale-95 transition-all flex items-center gap-1 shadow-md shadow-cyan-500/20 min-h-[38px]"
                    >
                      <span>{t('tradeToken')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

              </div>
            </div>
          );
        })}
      </div>

    </div>
  );
};
