import React, { useState } from 'react';
import {
  PieChart,
  TrendingUp,
  TrendingDown,
  Share2,
  Sliders,
  XCircle,
  Clock,
  ArrowRight,
  ShieldAlert,
  Coins,
  History,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Position, TradeOrder } from '../types';
import { SOL_USD_PRICE } from '../services/tokens';

export const PortfolioView: React.FC = () => {
  const {
    positions,
    trades,
    tokenPrices,
    investedSol,
    realizedPnlSol,
    unrealizedPnlSol,
    totalPnlSol,
    totalPnlPercent,
    currency,
    solUsdtPrice,
    formatCurrency,
    executeSell,
    setPnlModalPosition,
    setEditTpSlPosition,
    setActiveTab,
    setSelectedToken,
    t,
  } = useApp();

  const [activeTabSub, setActiveTabSub] = useState<'open' | 'history'>('open');

  const openPositions = positions.filter(p => p.status === 'open');
  const closedPositions = positions.filter(p => p.status === 'closed');

  const isSol = currency === 'SOL';
  const totalValueSol = investedSol + unrealizedPnlSol;
  const displayMainValue = isSol
    ? totalValueSol.toFixed(3)
    : (totalValueSol * solUsdtPrice).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const displaySubValue = isSol
    ? `≈ $${(totalValueSol * solUsdtPrice).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`
    : `≈ ${totalValueSol.toFixed(3)} SOL`;

  return (
    <div className="space-y-4 pb-20">
      
      {/* Portfolio Header Overview Card */}
      <div className="p-4 sm:p-6 bg-gradient-to-br from-[#0D1527] to-[#0A101E] border border-cyan-500/20 rounded-2xl sm:rounded-3xl shadow-xl">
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

      {/* Segmented Tab Switch: Active Positions vs History */}
      <div className="flex items-center gap-1 p-1 bg-[#0D1527] border border-slate-800 rounded-xl">
        <button
          onClick={() => setActiveTabSub('open')}
          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-2 ${
            activeTabSub === 'open'
              ? 'bg-[#111C35] text-white shadow-sm border border-cyan-500/30'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <span>{t('openPositions')}</span>
          <span className="px-1.5 py-0.2 rounded-full bg-cyan-950 text-cyan-300 text-[10px] font-mono border border-cyan-800">
            {openPositions.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTabSub('history')}
          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-2 ${
            activeTabSub === 'history'
              ? 'bg-[#111C35] text-white shadow-sm border border-cyan-500/30'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>{t('tradeHistory')}</span>
          <span className="px-1.5 py-0.2 rounded-full bg-slate-800 text-slate-400 text-[10px] font-mono">
            {trades.length}
          </span>
        </button>
      </div>

      {/* TAB CONTENT: ACTIVE POSITIONS */}
      {activeTabSub === 'open' && (
        <div className="space-y-3">
          {openPositions.length === 0 ? (
            <div className="p-8 text-center bg-[#0D1527] border border-slate-800 rounded-2xl">
              <Coins className="w-10 h-10 text-slate-600 mx-auto mb-2" />
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                {t('noOpenPositions')}
              </p>
              <button
                onClick={() => setActiveTab('trade')}
                className="mt-4 px-4 py-2 bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-bold text-xs rounded-xl shadow-md min-h-[40px]"
              >
                {t('quickTrade')}
              </button>
            </div>
          ) : (
            openPositions.map(pos => {
              const livePrice = tokenPrices[pos.tokenAddress] || {
                priceSol: pos.entryPriceSol,
                priceUsd: pos.entryPriceUsd,
              };
              const currentValueSol = pos.amountTokens * livePrice.priceSol;
              const pnlSol = currentValueSol - pos.totalSolInvested;
              const pnlPercent = pos.totalSolInvested > 0 ? (pnlSol / pos.totalSolInvested) * 100 : 0;
              const isProfit = pnlPercent >= 0;

              return (
                <div
                  key={pos.id}
                  className="p-4 bg-[#0D1527] border border-slate-800 hover:border-slate-700 rounded-2xl shadow-lg space-y-3"
                >
                  {/* Position Header */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={pos.tokenLogo}
                        alt={pos.tokenSymbol}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = `https://api.dicebear.com/7.x/identicon/svg?seed=${pos.tokenSymbol}`;
                        }}
                        className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sm text-white">
                            {pos.tokenSymbol}
                          </span>
                          <span className="text-xs text-slate-400 truncate max-w-[100px] sm:max-w-none">
                            {pos.tokenName}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 block">
                          {pos.amountTokens.toLocaleString(undefined, { maximumFractionDigits: 2 })} tokens
                        </span>
                      </div>
                    </div>

                    {/* Live PNL & Percentage */}
                    <div className="text-right font-mono">
                      <div className={`text-base font-black ${isProfit ? 'text-[#00FFA3]' : 'text-rose-400'}`}>
                        {isProfit ? '+' : ''}{pnlPercent.toFixed(2)}%
                      </div>
                      <div className={`text-xs font-semibold ${isProfit ? 'text-emerald-300' : 'text-rose-300'}`}>
                        {formatCurrency(pnlSol, { showSign: true })}
                      </div>
                    </div>
                  </div>

                  {/* Pricing Details Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 bg-[#070B14] rounded-xl text-xs font-mono">
                    <div>
                      <span className="text-[10px] text-slate-500 block uppercase font-sans">
                        {t('entryPrice')}
                      </span>
                      <span className="text-slate-200 block truncate">
                        {currency === 'USDT'
                          ? `$${pos.entryPriceUsd < 0.01 ? pos.entryPriceUsd.toFixed(6) : pos.entryPriceUsd.toFixed(4)}`
                          : `${pos.entryPriceSol.toFixed(6)} SOL`}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-500 block uppercase font-sans">
                        {t('currentPrice')}
                      </span>
                      <span className="text-cyan-300 block truncate">
                        {currency === 'USDT'
                          ? `$${livePrice.priceUsd < 0.01 ? livePrice.priceUsd.toFixed(6) : livePrice.priceUsd.toFixed(4)}`
                          : `${livePrice.priceSol.toFixed(6)} SOL`}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-500 block uppercase font-sans">
                        {t('invested')}
                      </span>
                      <span className="text-slate-200 block">
                        {formatCurrency(pos.totalSolInvested)}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-500 block uppercase font-sans">
                        {t('currentValue')}
                      </span>
                      <span className="text-white font-bold block">
                        {formatCurrency(currentValueSol)}
                      </span>
                    </div>
                  </div>

                  {/* Active TP/SL Badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2">
                      {pos.tpEnabled ? (
                        <span className="flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2 py-0.5 rounded-md">
                          <TrendingUp className="w-3 h-3 text-[#00FFA3]" />
                          <span>TP: +{pos.tpValue}%</span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500">TP: Off</span>
                      )}

                      {pos.slEnabled ? (
                        <span className="flex items-center gap-1 text-[10px] font-mono font-bold text-rose-400 bg-rose-950/40 border border-rose-500/30 px-2 py-0.5 rounded-md">
                          <TrendingDown className="w-3 h-3 text-rose-400" />
                          <span>SL: -{pos.slValue}%</span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500">SL: Off</span>
                      )}
                    </div>

                    {/* Action Buttons: Share Card, Edit TP/SL, Close/Sell */}
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setPnlModalPosition(pos)}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#111C35] hover:bg-[#1A2A50] text-cyan-300 border border-cyan-500/30 rounded-lg text-xs font-semibold transition-colors min-h-[36px]"
                        title={t('shareCard')}
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{t('shareCard')}</span>
                      </button>

                      <button
                        onClick={() => setEditTpSlPosition(pos)}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#070B14] hover:bg-[#111C35] text-slate-300 border border-slate-700 rounded-lg text-xs font-semibold transition-colors min-h-[36px]"
                        title={t('editTpSl')}
                      >
                        <Sliders className="w-3.5 h-3.5 text-purple-400" />
                        <span className="hidden sm:inline">{t('editTpSl')}</span>
                      </button>

                      <button
                        onClick={() => executeSell(pos.id, 100, 1.0, 'manual')}
                        className="flex items-center gap-1 px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600/40 text-rose-300 border border-rose-500/40 rounded-lg text-xs font-bold transition-colors min-h-[36px]"
                      >
                        <XCircle className="w-3.5 h-3.5 text-rose-400" />
                        <span>{t('closePosition')}</span>
                      </button>
                    </div>
                  </div>

                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB CONTENT: TRADE HISTORY LOG */}
      {activeTabSub === 'history' && (
        <div className="space-y-2.5">
          {trades.length === 0 ? (
            <div className="p-8 text-center bg-[#0D1527] border border-slate-800 rounded-2xl">
              <Clock className="w-10 h-10 text-slate-600 mx-auto mb-2" />
              <p className="text-xs text-slate-400">
                {t('noTradeHistory')}
              </p>
            </div>
          ) : (
            trades.map(trade => {
              const isBuy = trade.type === 'buy';
              const isProfit = (trade.pnlSol || 0) >= 0;

              return (
                <div
                  key={trade.id}
                  className="p-3.5 bg-[#0D1527] border border-slate-800 rounded-xl flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-[11px] ${
                      isBuy ? 'bg-[#00FFA3]/20 text-[#00FFA3] border border-[#00FFA3]/30' : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                    }`}>
                      {trade.type.toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-white">{trade.tokenSymbol}</span>
                        {trade.triggerReason && trade.triggerReason !== 'manual' && (
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-purple-950 text-purple-300 border border-purple-800">
                            {trade.triggerReason === 'take_profit' ? 'TP Auto' : 'SL Auto'}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-slate-400">
                        {new Date(trade.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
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
            })
          )}
        </div>
      )}

    </div>
  );
};
