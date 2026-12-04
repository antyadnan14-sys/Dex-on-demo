import React, { useCallback, useEffect, useState } from 'react';
import {
  Trophy,
  Crown,
  Medal,
  RefreshCw,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  ArrowLeftRight,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiGetLeaderboard } from '../services/api';
import { LeaderboardResponse } from '../types';

function formatSolPnl(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe > 0 ? '+' : safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const decimals = abs >= 100 ? 2 : abs >= 1 ? 3 : 4;
  return `${sign}${abs.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} SOL`;
}

function formatPct(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe > 0 ? '+' : safe < 0 ? '-' : '';
  return `${sign}${Math.abs(safe).toFixed(2)}%`;
}

export const LeaderboardView: React.FC = () => {
  const { user, solUsdtPrice, setActiveTab, t } = useApp();
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async (isManual = false) => {
    if (isManual) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    const res = await apiGetLeaderboard();
    if (res.ok && res.data) {
      setData({
        leaderboard: Array.isArray(res.data.leaderboard) ? res.data.leaderboard.slice(0, 20) : [],
        totalRankedTraders: Number(res.data.totalRankedTraders || 0),
        currentUserRank: res.data.currentUserRank || null,
        generatedAt: Number(res.data.generatedAt || Date.now()),
      });
    } else {
      setError(res.error || 'Unable to load global leaderboard.');
    }

    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    if (user?.id) {
      loadLeaderboard(false);
    }
  }, [user?.id, loadLeaderboard]);

  const entries = data?.leaderboard?.slice(0, 20) || [];
  const currentUserRank = data?.currentUserRank || null;

  return (
    <div className="space-y-4 pb-20">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0D1527] via-[#0B162C] to-[#070B14] border border-amber-500/25 p-4 sm:p-5 shadow-xl">
        <div className="absolute -top-8 -right-8 w-36 h-36 bg-amber-400/10 rounded-full blur-2xl pointer-events-none" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Trophy className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                  {t('leaderboardTitle')}
                </h2>
                <span className="text-[10px] font-mono font-bold text-[#00FFA3] bg-[#00FFA3]/10 border border-[#00FFA3]/30 px-2 py-0.5 rounded">
                  {t('leaderboardTopBadge')}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1">
                {t('leaderboardSub')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => loadLeaderboard(true)}
            disabled={loading || refreshing}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-cyan-300 bg-[#070B14] hover:bg-slate-900 border border-slate-700/80 transition-colors disabled:opacity-50 min-h-[38px] shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{t('leaderboardRefresh')}</span>
          </button>
        </div>

        {/* Shared Meta Row */}
        {data && !error && (
          <div className="mt-4 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
            <span className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-cyan-400" />
              <span>
                {t('leaderboardRankedCount')}:{' '}
                <strong className="text-white">{data.totalRankedTraders}</strong>
              </span>
            </span>
            <span>
              {t('leaderboardUpdated')}: {new Date(data.generatedAt).toLocaleTimeString()}
            </span>
          </div>
        )}
      </div>

      {/* Current User Standing Card */}
      {!loading && !error && data && (
        <div className="rounded-2xl bg-[#0D1527] border border-cyan-500/30 p-3.5 sm:p-4">
          {currentUserRank ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-400 to-[#00FFA3] text-slate-950 font-black font-mono text-sm flex items-center justify-center shrink-0">
                  #{currentUserRank.rank}
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-cyan-300 uppercase tracking-wider">
                      {t('leaderboardYourRank')}
                    </span>
                    <span className="text-xs font-bold text-white">@{currentUserRank.username}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                    {currentUserRank.sellTradesCount} {t('leaderboardSellTrades')} ·{' '}
                    {currentUserRank.winRate.toFixed(0)}% {t('leaderboardWinRate')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 sm:text-right font-mono">
                <div>
                  <span className="text-[10px] text-slate-400 block uppercase">
                    {t('leaderboardRealizedSol')}
                  </span>
                  <span
                    className={`text-sm font-black tabular-nums ${
                      currentUserRank.realizedPnlSol >= 0 ? 'text-[#00FFA3]' : 'text-rose-400'
                    }`}
                  >
                    {formatSolPnl(currentUserRank.realizedPnlSol)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block uppercase">
                    {t('leaderboardPnlPercent')}
                  </span>
                  <span
                    className={`text-sm font-black tabular-nums ${
                      currentUserRank.pnlPercent >= 0 ? 'text-[#00FFA3]' : 'text-rose-400'
                    }`}
                  >
                    {formatPct(currentUserRank.pnlPercent)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-white">{t('leaderboardUnrankedTitle')}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{t('leaderboardUnrankedSub')}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('trade')}
                className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] hover:brightness-110 transition-all shrink-0 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>{t('goToTrade')}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-rose-300 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-rose-200">{t('leaderboardErrorTitle')}</p>
              <p className="mt-0.5 text-rose-300/90">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadLeaderboard(true)}
            className="px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-xs font-bold text-rose-200 shrink-0 cursor-pointer"
          >
            {t('leaderboardRetry')}
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-2.5">
          {[1, 2, 3, 4, 5].map((row) => (
            <div
              key={row}
              className="h-16 rounded-2xl bg-[#0D1527] border border-slate-800/80 animate-pulse"
            />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && entries.length === 0 && (
        <div className="p-8 rounded-2xl bg-[#0D1527] border border-slate-800 text-center space-y-2">
          <Trophy className="w-10 h-10 text-slate-600 mx-auto" />
          <h3 className="text-sm font-bold text-white">{t('leaderboardEmptyTitle')}</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">{t('leaderboardEmptySub')}</p>
        </div>
      )}

      {/* Top 20 Rankings List */}
      {!loading && !error && entries.length > 0 && (
        <div className="rounded-2xl bg-[#0D1527] border border-slate-800 overflow-hidden shadow-xl">
          {/* Desktop Table Header */}
          <div className="hidden sm:grid grid-cols-12 gap-2 px-4 py-3 bg-[#070B14]/80 border-b border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <div className="col-span-2">{t('leaderboardColRank')}</div>
            <div className="col-span-4">{t('leaderboardColTrader')}</div>
            <div className="col-span-3 text-right">{t('leaderboardRealizedSol')}</div>
            <div className="col-span-3 text-right">{t('leaderboardPnlPercent')}</div>
          </div>

          <div className="divide-y divide-slate-800/70">
            {entries.map((entry) => {
              const isProfit = entry.realizedPnlSol >= 0;
              const isPctProfit = entry.pnlPercent >= 0;
              const isTop1 = entry.rank === 1;
              const isTop2 = entry.rank === 2;
              const isTop3 = entry.rank === 3;

              return (
                <div
                  key={`${entry.rank}-${entry.username}`}
                  className={`px-3.5 sm:px-4 py-3.5 transition-colors ${
                    entry.isCurrentUser
                      ? 'bg-cyan-500/10 border-l-2 border-l-[#00FFA3]'
                      : isTop1
                      ? 'bg-amber-500/[0.04]'
                      : 'hover:bg-[#111C35]/60'
                  }`}
                >
                  <div className="grid grid-cols-12 items-center gap-2">
                    {/* Rank Badge */}
                    <div className="col-span-2 flex items-center gap-1.5">
                      {isTop1 ? (
                        <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/50 flex items-center justify-center text-amber-300 shrink-0">
                          <Crown className="w-4 h-4" />
                        </div>
                      ) : isTop2 ? (
                        <div className="w-8 h-8 rounded-xl bg-slate-300/15 border border-slate-300/40 flex items-center justify-center text-slate-200 shrink-0">
                          <Medal className="w-4 h-4" />
                        </div>
                      ) : isTop3 ? (
                        <div className="w-8 h-8 rounded-xl bg-orange-500/15 border border-orange-400/40 flex items-center justify-center text-orange-300 shrink-0">
                          <Medal className="w-4 h-4" />
                        </div>
                      ) : (
                        <div className="w-8 h-8 rounded-xl bg-[#070B14] border border-slate-800 flex items-center justify-center font-mono text-xs font-bold text-slate-300 shrink-0">
                          #{entry.rank}
                        </div>
                      )}
                      <span className="hidden sm:inline font-mono text-xs font-bold text-slate-400">
                        {isTop1 || isTop2 || isTop3 ? `#${entry.rank}` : ''}
                      </span>
                    </div>

                    {/* Username & Trade Meta */}
                    <div className="col-span-5 sm:col-span-4 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-cyan-500 to-[#00FFA3] flex items-center justify-center text-[11px] font-black text-slate-950 shrink-0">
                          {entry.username.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs sm:text-sm font-bold text-white truncate">
                              {entry.username}
                            </span>
                            {entry.isCurrentUser && (
                              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-[#00FFA3]/20 text-[#00FFA3] border border-[#00FFA3]/40 shrink-0">
                                {t('leaderboardYou')}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-mono text-slate-400 block truncate">
                            {entry.sellTradesCount} {t('leaderboardSellTrades')} ·{' '}
                            {entry.winRate.toFixed(0)}% {t('leaderboardWinRate')}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Realized PNL in SOL */}
                    <div className="col-span-5 sm:col-span-3 text-right font-mono">
                      <div
                        className={`text-xs sm:text-sm font-black tabular-nums ${
                          isProfit ? 'text-[#00FFA3]' : 'text-rose-400'
                        }`}
                      >
                        {formatSolPnl(entry.realizedPnlSol)}
                      </div>
                      <div className="text-[10px] text-slate-500 tabular-nums">
                        ≈ $
                        {(Math.abs(entry.realizedPnlSol) * solUsdtPrice).toLocaleString(
                          undefined,
                          { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                        )}
                      </div>
                      {/* Mobile-only PNL % directly under SOL */}
                      <div
                        className={`sm:hidden inline-flex items-center gap-0.5 text-[10px] font-bold mt-0.5 ${
                          isPctProfit ? 'text-[#00FFA3]' : 'text-rose-400'
                        }`}
                      >
                        {isPctProfit ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : (
                          <TrendingDown className="w-3 h-3" />
                        )}
                        <span>{formatPct(entry.pnlPercent)}</span>
                      </div>
                    </div>

                    {/* Desktop PNL Percentage */}
                    <div className="hidden sm:flex col-span-3 justify-end">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-bold tabular-nums border ${
                          isPctProfit
                            ? 'bg-emerald-500/10 text-[#00FFA3] border-emerald-500/30'
                            : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                        }`}
                      >
                        {isPctProfit ? (
                          <TrendingUp className="w-3.5 h-3.5" />
                        ) : (
                          <TrendingDown className="w-3.5 h-3.5" />
                        )}
                        <span>{formatPct(entry.pnlPercent)}</span>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
