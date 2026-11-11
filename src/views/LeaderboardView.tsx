import React from 'react';
import {
  Trophy,
  Medal,
  Award,
  TrendingUp,
  User,
  Sparkles,
  ArrowRight,
  Flame,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const LeaderboardView: React.FC = () => {
  const { leaderboard, user, totalPnlSol, totalPnlPercent, currency, formatCurrency, t, setActiveTab } = useApp();

  return (
    <div className="space-y-4 pb-20">
      
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-amber-400" />
          <h2 className="text-lg sm:text-xl font-bold text-white">
            {t('leaderboardTitle')}
          </h2>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30">
            SIMULATED PNL · {currency}
          </span>
        </div>
        <p className="text-xs text-slate-400 mt-0.5">
          {t('leaderboardSub')}
        </p>
      </div>

      {/* Content: Empty State vs Podium & Table */}
      {leaderboard.length === 0 ? (
        <div className="p-8 sm:p-12 text-center bg-[#0D1527] border border-slate-800 rounded-2xl sm:rounded-3xl shadow-xl my-4 space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400 shadow-lg shadow-amber-500/10">
            <Trophy className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-lg sm:text-xl font-bold text-white">
              {t('noTradersYet')}
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto mt-1">
              {t('noTradersSub')}
            </p>
          </div>
          <button
            onClick={() => setActiveTab('trade')}
            className="px-6 py-3 rounded-xl font-bold text-xs sm:text-sm text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] hover:brightness-110 active:scale-95 transition-all shadow-lg shadow-cyan-500/20 inline-flex items-center gap-2 min-h-[44px]"
          >
            <span>{t('startTradingBtn')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <>
          {/* Top 3 Podium (Visual Showcase) */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-2">
            {leaderboard.slice(0, 3).map((trader, idx) => {
              let rankColor = 'border-slate-800 text-slate-300';
              let crown = null;
              let heightClass = 'h-36 sm:h-44';

              if (trader.rank === 1) {
                rankColor = 'border-amber-400/50 bg-gradient-to-t from-amber-500/10 via-[#0D1527] to-[#14233C]';
                crown = <Trophy className="w-6 h-6 text-amber-400 mx-auto mb-1 animate-pulse" />;
                heightClass = 'h-40 sm:h-48 -mt-2';
              } else if (trader.rank === 2) {
                rankColor = 'border-slate-400/40 bg-gradient-to-t from-slate-400/10 via-[#0D1527] to-[#111C35]';
                crown = <Medal className="w-5 h-5 text-slate-300 mx-auto mb-1" />;
              } else if (trader.rank === 3) {
                rankColor = 'border-amber-700/40 bg-gradient-to-t from-amber-700/10 via-[#0D1527] to-[#111C35]';
                crown = <Award className="w-5 h-5 text-amber-600 mx-auto mb-1" />;
              }

              return (
                <div
                  key={trader.referralCode}
                  className={`p-3 rounded-2xl border flex flex-col justify-between text-center relative ${rankColor} ${heightClass}`}
                >
                  <div>
                    {crown}
                    <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">
                      Rank #{trader.rank}
                    </span>
                    <p className="font-bold text-xs sm:text-sm text-white truncate px-1 mt-0.5">
                      {trader.username}
                    </p>
                  </div>

                  <div className="font-mono mt-1">
                    <span className="text-xs sm:text-sm font-black text-[#00FFA3] block">
                      {formatCurrency(trader.totalPnlSol, { showSign: true, decimals: currency === 'USDT' ? 0 : 1 })}
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      {trader.winRatePercent}% Win
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Full Leaderboard Table */}
          <div className="bg-[#0D1527] border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
            <div className="grid grid-cols-12 px-4 py-2.5 bg-[#0A0F1D] border-b border-slate-800 text-[11px] font-semibold text-slate-400 uppercase">
              <div className="col-span-2 sm:col-span-1">{t('rank')}</div>
              <div className="col-span-5 sm:col-span-5">{t('trader')}</div>
              <div className="col-span-2 sm:col-span-3 text-right">{t('pnl')}</div>
              <div className="col-span-3 text-right">{t('winRate')}</div>
            </div>

            <div className="divide-y divide-slate-800/60">
              {leaderboard.map(trader => {
                const isUser = trader.isCurrentUser;
                const isProfit = trader.totalPnlSol >= 0;

                return (
                  <div
                    key={trader.referralCode}
                    className={`grid grid-cols-12 items-center px-4 py-3 text-xs transition-colors ${
                      isUser
                        ? 'bg-cyan-950/30 border-l-2 border-l-cyan-400'
                        : 'hover:bg-[#111C35]'
                    }`}
                  >
                    {/* Rank */}
                    <div className="col-span-2 sm:col-span-1 font-mono font-bold">
                      {trader.rank === 1 ? (
                        <span className="text-amber-400">🥇 1</span>
                      ) : trader.rank === 2 ? (
                        <span className="text-slate-300">🥈 2</span>
                      ) : trader.rank === 3 ? (
                        <span className="text-amber-600">🥉 3</span>
                      ) : (
                        <span className="text-slate-400">#{trader.rank}</span>
                      )}
                    </div>

                    {/* Trader Name & Tag */}
                    <div className="col-span-5 sm:col-span-5 flex items-center gap-2 truncate">
                      <div className="w-6 h-6 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[10px] font-black text-cyan-300 shrink-0">
                        {trader.username.charAt(0).toUpperCase()}
                      </div>
                      <div className="truncate">
                        <span className="font-bold text-white block truncate">
                          {trader.username}
                          {isUser && (
                            <span className="ml-1 text-[9px] font-bold text-cyan-400 bg-cyan-950 px-1 py-0.2 rounded border border-cyan-800">
                              YOU
                            </span>
                          )}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 block truncate">
                          {trader.referralCode}
                        </span>
                      </div>
                    </div>

                    {/* PNL in Active Currency */}
                    <div className="col-span-2 sm:col-span-3 text-right font-mono">
                      <span className={`font-bold block ${isProfit ? 'text-[#00FFA3]' : 'text-rose-400'}`}>
                        {formatCurrency(trader.totalPnlSol, { showSign: true, decimals: currency === 'USDT' ? 0 : 1 })}
                      </span>
                      <span className={`text-[10px] block ${isProfit ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {isProfit ? '+' : ''}{trader.totalPnlPercent.toFixed(0)}%
                      </span>
                    </div>

                    {/* Win Rate */}
                    <div className="col-span-3 text-right font-mono">
                      <span className="text-white font-bold block">
                        {trader.winRatePercent}%
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        {trader.totalTrades} {t('totalTrades')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

    </div>
  );
};
