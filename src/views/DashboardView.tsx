import React from 'react';
import {
  Coins,
  TrendingUp,
  TrendingDown,
  ArrowRight,
  Send,
  PieChart,
  ArrowLeftRight,
  Flame,
  PlusCircle,
  Megaphone,
  ShieldCheck,
  Star,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { POPULAR_SOLANA_TOKENS, SOL_USD_PRICE } from '../services/tokens';

export const DashboardView: React.FC = () => {
  const {
    wallet,
    investedSol,
    realizedPnlSol,
    unrealizedPnlSol,
    totalPnlSol,
    totalPnlPercent,
    currency,
    setCurrency,
    solUsdtPrice,
    formatCurrency,
    claimFaucet,
    setActiveTab,
    setSelectedToken,
    openTokenInTrade,
    getTokenPrice,
    announcements,
    language,
    t,
  } = useApp();

  const isTotalProfit = totalPnlSol >= 0;

  // Primary vs Secondary currency amounts
  const isSolMode = currency === 'SOL';
  const displayMainBalance = isSolMode
    ? wallet.virtualSolBalance.toFixed(3)
    : (wallet.virtualSolBalance * solUsdtPrice).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  
  const displaySecondaryBalance = isSolMode
    ? `≈ $${(wallet.virtualSolBalance * solUsdtPrice).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`
    : `≈ ${wallet.virtualSolBalance.toFixed(3)} SOL`;

  return (
    <div className="space-y-5 pb-20">
      
      {/* Hero Demo Balance Card */}
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#0D1527] via-[#0A1224] to-[#070B14] border border-cyan-500/20 p-4 sm:p-6 shadow-2xl">
        <div className="absolute top-0 right-0 -mt-6 -mr-6 w-36 h-36 bg-cyan-500/10 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 -mb-6 -ml-6 w-36 h-36 bg-[#00FFA3]/10 rounded-full blur-2xl pointer-events-none" />

        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
          
          {/* Main Available Balance */}
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400 uppercase tracking-wider">
              <Coins className="w-4 h-4 text-[#00FFA3]" />
              <span>{t('availableBalance')}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-950/80 text-cyan-300 font-mono border border-cyan-800/40">
                SIMULATED
              </span>
              {/* Currency Selector Pill */}
              <div className="flex items-center bg-[#070B14] border border-slate-700/80 rounded-md p-0.5 ml-1">
                <button
                  type="button"
                  onClick={() => setCurrency('SOL')}
                  className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded ${
                    currency === 'SOL' ? 'bg-[#00FFA3] text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  SOL
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency('USDT')}
                  className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded ${
                    currency === 'USDT' ? 'bg-[#00FFA3] text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  USDT
                </button>
              </div>
            </div>

            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl sm:text-5xl font-black font-mono text-white tracking-tight tabular-nums">
                {displayMainBalance}
              </span>
              <span className="text-lg sm:text-2xl font-bold text-cyan-400 font-mono">
                {currency}
              </span>
            </div>

            <p className="text-xs text-slate-400 mt-1 font-mono">
              {displaySecondaryBalance} · Rate: 1 SOL = ${solUsdtPrice.toFixed(2)} USDT
            </p>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setActiveTab('trade')}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-bold text-xs sm:text-sm text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] hover:brightness-110 active:scale-95 transition-all shadow-lg shadow-cyan-500/20 min-h-[44px]"
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>{t('quickTrade')}</span>
            </button>

            <button
              onClick={() => setActiveTab('portfolio')}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold text-xs sm:text-sm text-white bg-[#111C35] hover:bg-[#1A2A50] border border-slate-700 active:scale-95 transition-all min-h-[44px]"
            >
              <PieChart className="w-4 h-4 text-cyan-400" />
              <span>{t('viewPortfolio')}</span>
            </button>

            <button
              onClick={claimFaucet}
              title="Add 20 Simulated SOL"
              className="flex items-center justify-center gap-1.5 px-3 py-3 rounded-xl font-bold text-xs text-cyan-300 bg-cyan-950/40 hover:bg-cyan-900/50 border border-cyan-800/50 active:scale-95 transition-all min-h-[44px]"
            >
              <PlusCircle className="w-4 h-4 text-cyan-400" />
              <span className="hidden sm:inline">{t('faucetButton')}</span>
              <span className="sm:hidden">+20 SOL</span>
            </button>
          </div>

        </div>

        {/* Breakdown KPIs: Invested, Realized PNL, Unrealized PNL, Total PNL */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 mt-6 pt-5 border-t border-slate-800/80">
          
          <div className="p-3 bg-[#070B14]/70 border border-slate-800/60 rounded-xl">
            <span className="text-[11px] text-slate-400 font-medium block">
              {t('investedBalance')}
            </span>
            <span className="text-sm sm:text-base font-bold font-mono text-white mt-1 block tabular-nums">
              {formatCurrency(investedSol)}
            </span>
            <span className="text-[10px] text-slate-500 font-mono block">
              {isSolMode ? `$${(investedSol * solUsdtPrice).toFixed(2)} USDT` : `${investedSol.toFixed(3)} SOL`}
            </span>
          </div>

          <div className="p-3 bg-[#070B14]/70 border border-slate-800/60 rounded-xl">
            <span className="text-[11px] text-slate-400 font-medium block">
              {t('realizedPnl')}
            </span>
            <span className={`text-sm sm:text-base font-bold font-mono mt-1 block tabular-nums ${
              realizedPnlSol >= 0 ? 'text-[#00FFA3]' : 'text-rose-400'
            }`}>
              {formatCurrency(realizedPnlSol, { showSign: true })}
            </span>
            <span className="text-[10px] text-slate-500 font-mono block">
              {isSolMode ? `$${(realizedPnlSol * solUsdtPrice).toFixed(2)} USDT` : `${realizedPnlSol.toFixed(3)} SOL`}
            </span>
          </div>

          <div className="p-3 bg-[#070B14]/70 border border-slate-800/60 rounded-xl">
            <span className="text-[11px] text-slate-400 font-medium block">
              {t('unrealizedPnl')}
            </span>
            <span className={`text-sm sm:text-base font-bold font-mono mt-1 block tabular-nums ${
              unrealizedPnlSol >= 0 ? 'text-[#00FFA3]' : 'text-rose-400'
            }`}>
              {formatCurrency(unrealizedPnlSol, { showSign: true })}
            </span>
            <span className="text-[10px] text-slate-500 font-mono block">
              {isSolMode ? `$${(unrealizedPnlSol * solUsdtPrice).toFixed(2)} USDT` : `${unrealizedPnlSol.toFixed(3)} SOL`}
            </span>
          </div>

          <div className="p-3 bg-[#070B14]/70 border border-cyan-500/30 rounded-xl">
            <span className="text-[11px] text-cyan-300 font-semibold block">
              {t('totalPnl')}
            </span>
            <span className={`text-sm sm:text-base font-bold font-mono mt-1 block tabular-nums ${
              isTotalProfit ? 'text-[#00FFA3]' : 'text-rose-400'
            }`}>
              {formatCurrency(totalPnlSol, { showSign: true })}
            </span>
            <span className={`text-[10px] font-mono font-bold block ${
              isTotalProfit ? 'text-emerald-400' : 'text-rose-400'
            }`}>
              {isTotalProfit ? '+' : ''}{totalPnlPercent.toFixed(2)}%
            </span>
          </div>

        </div>

      </div>

      {/* PROMINENT OFFICIAL TELEGRAM COMMUNITY INTEGRATION */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0088cc]/20 via-[#0A1A2F] to-[#0A241F] border border-[#0088cc]/40 p-4 sm:p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-[#0088cc] flex items-center justify-center shrink-0 shadow-md shadow-[#0088cc]/30">
              <Send className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-white">
                  {t('officialTelegramCard')}
                </h3>
                <span className="text-[10px] font-mono font-bold text-[#00FFA3] bg-[#00FFA3]/10 border border-[#00FFA3]/30 px-1.5 py-0.2 rounded">
                  VERIFIED
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                {t('officialTelegramDesc')}
              </p>
            </div>
          </div>

          <a
            href="https://t.me/dexondemo"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-bold text-xs sm:text-sm text-white bg-[#0088cc] hover:bg-[#0099e6] active:scale-95 transition-all shadow-md shadow-[#0088cc]/40 shrink-0 min-h-[44px]"
          >
            <Send className="w-4 h-4 text-white" />
            <span>{t('joinTelegram')}</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-80" />
          </a>
        </div>
      </div>

      {/* Trending Solana Gems Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-400" />
            <h3 className="text-sm sm:text-base font-bold text-white">
              {t('hotSignals')}
            </h3>
          </div>
          <button
            onClick={() => setActiveTab('signals')}
            className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {POPULAR_SOLANA_TOKENS.slice(0, 6).map(token => {
            const live = getTokenPrice(token.address);
            const displayUsd = live?.priceUsd ?? token.priceUsd;
            const displayChange = live?.change24h ?? token.priceChange24h;
            const isGreen = displayChange >= 0;
            return (
              <div
                key={token.address}
                onClick={() => openTokenInTrade(token)}
                className="cursor-pointer p-3.5 bg-[#0D1527] hover:bg-[#111C35] border border-slate-800 hover:border-cyan-500/40 rounded-xl transition-all group flex items-center justify-between"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={token.logoUrl}
                    alt={token.symbol}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = `https://api.dicebear.com/7.x/identicon/svg?seed=${token.symbol}`;
                    }}
                    className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 shrink-0"
                  />
                  <div className="truncate">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs sm:text-sm text-white group-hover:text-cyan-300 transition-colors">
                        {token.symbol}
                      </span>
                      <span className="text-[10px] text-slate-400 uppercase">
                        {token.dexId}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400 truncate block">
                      {token.name}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0 font-mono">
                  <div className="text-xs sm:text-sm font-bold text-white">
                    ${displayUsd < 0.01 ? displayUsd.toFixed(6) : displayUsd.toFixed(3)}
                  </div>
                  <div className={`text-xs font-semibold flex items-center justify-end gap-0.5 ${
                    isGreen ? 'text-[#00FFA3]' : 'text-rose-400'
                  }`}>
                    {isGreen ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    <span>{isGreen ? '+' : ''}{displayChange.toFixed(1)}%</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Updates & Announcements Section */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center gap-2">
          <Megaphone className="w-5 h-5 text-purple-400" />
          <h3 className="text-sm sm:text-base font-bold text-white">
            {t('latestAnnouncements')}
          </h3>
        </div>

        <div className="space-y-2.5">
          {announcements.map(ann => (
            <div
              key={ann.id}
              className={`p-3.5 sm:p-4 rounded-xl border transition-all ${
                ann.isPinned
                  ? 'bg-purple-950/20 border-purple-500/30'
                  : 'bg-[#0D1527] border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-bold text-white">
                  {language === 'ha' ? ann.titleHa : ann.title}
                </span>
                <span className="text-[10px] font-mono text-slate-500 shrink-0">
                  {ann.date}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                {language === 'ha' ? ann.contentHa : ann.content}
              </p>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};
