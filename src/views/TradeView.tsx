import React, { useState, useEffect } from 'react';
import {
  Search,
  Clipboard,
  TrendingUp,
  TrendingDown,
  Loader2,
  AlertCircle,
  Check,
  Zap,
  Shield,
  Layers,
  ArrowDownUp,
  Sliders,
  DollarSign,
  PieChart,
  Star,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { InteractiveChart } from '../components/InteractiveChart';
import { POPULAR_SOLANA_TOKENS, SOL_USD_PRICE } from '../services/tokens';
import { TpSlType } from '../types';

export const TradeView: React.FC = () => {
  const {
    selectedToken,
    setSelectedToken,
    loadTokenByAddress,
    wallet,
    executeBuy,
    executeSell,
    isProcessingTrade,
    positions,
    toggleWatchlist,
    isWatched,
    getTokenPrice,
    currency,
    setCurrency,
    solUsdtPrice,
    formatCurrency,
    t,
    addToast,
  } = useApp();

  const [caInput, setCaInput] = useState('');
  const [detecting, setDetecting] = useState(false);
  const [detectionError, setDetectionError] = useState<string | null>(null);

  // Active Trade Mode: Buy vs Sell
  const [tradeMode, setTradeMode] = useState<'buy' | 'sell'>('buy');
  const [amountInput, setAmountInput] = useState<string>(currency === 'USDT' ? '100' : '1.0');
  const [slippage, setSlippage] = useState<number>(1.0);
  const [sellPercent, setSellPercent] = useState<number>(100);

  // Sync default amount when currency changes
  useEffect(() => {
    if (currency === 'USDT') {
      setAmountInput(prev => {
        const num = parseFloat(prev);
        return (!num || num < 5) ? '100' : prev;
      });
    } else {
      setAmountInput(prev => {
        const num = parseFloat(prev);
        return (!num || num > 20) ? '1.0' : prev;
      });
    }
  }, [currency]);

  // Take Profit State (Configured BEFORE buying)
  const [tpEnabled, setTpEnabled] = useState<boolean>(true);
  const [tpType, setTpType] = useState<TpSlType>('percentage');
  const [tpPercentValue, setTpPercentValue] = useState<number>(50); // Default +50%
  const [tpMcapValue, setTpMcapValue] = useState<number>(0);

  // Stop Loss State (Configured BEFORE buying)
  const [slEnabled, setSlEnabled] = useState<boolean>(true);
  const [slType, setSlType] = useState<TpSlType>('percentage');
  const [slPercentValue, setSlPercentValue] = useState<number>(15); // Default -15%
  const [slMcapValue, setSlMcapValue] = useState<number>(0);

  // Update target Mcap defaults when token changes
  useEffect(() => {
    if (selectedToken.marketCapUsd > 0) {
      setTpMcapValue(Math.round(selectedToken.marketCapUsd * 1.5));
      setSlMcapValue(Math.round(selectedToken.marketCapUsd * 0.85));
    }
  }, [selectedToken]);

  // Check if user currently holds this token
  const openPositionsForToken = positions.filter(
    p => p.tokenAddress.toLowerCase() === selectedToken.address.toLowerCase() && p.status === 'open'
  );
  const totalTokensHeld = openPositionsForToken.reduce((acc, p) => acc + p.amountTokens, 0);
  const totalInvestedInToken = openPositionsForToken.reduce((acc, p) => acc + p.totalSolInvested, 0);

  // Auto-detect when valid CA is typed / pasted
  const handleCaChange = async (val: string) => {
    setCaInput(val);
    setDetectionError(null);
    const clean = val.trim();

    if (clean.length >= 30) {
      setDetecting(true);
      const success = await loadTokenByAddress(clean);
      setDetecting(false);
      if (!success) {
        setDetectionError(t('tokenNotFound'));
      }
    }
  };

  const handlePasteCa = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        handleCaChange(text);
      }
    } catch (err) {
      addToast('error', 'Clipboard Error', 'Please paste manually into the input box.');
    }
  };

  // Calculate triggers
  const calculatedTpPriceSol = () => {
    if (tpType === 'percentage') {
      return selectedToken.priceSol * (1 + tpPercentValue / 100);
    } else {
      const ratio = tpMcapValue / (selectedToken.marketCapUsd || 1000000);
      return selectedToken.priceSol * Math.max(1.05, ratio);
    }
  };

  const calculatedSlPriceSol = () => {
    if (slType === 'percentage') {
      return selectedToken.priceSol * (1 - slPercentValue / 100);
    } else {
      const ratio = slMcapValue / (selectedToken.marketCapUsd || 1000000);
      return selectedToken.priceSol * Math.min(0.95, ratio);
    }
  };

  const parsedInputAmount = parseFloat(amountInput) || 0;
  const solAmountToSpend = currency === 'USDT'
    ? (parsedInputAmount / solUsdtPrice)
    : parsedInputAmount;

  const estimatedTokenReceive = selectedToken.priceSol > 0
    ? solAmountToSpend / (selectedToken.priceSol * (1 + (slippage / 100) * 0.5))
    : 0;

  const handleBuy = () => {
    if (isProcessingTrade) return;
    if (parsedInputAmount <= 0) {
      addToast('error', 'Invalid Amount', `Please enter a valid ${currency} amount.`);
      return;
    }

    const tpTrigger = tpEnabled ? calculatedTpPriceSol() : 0;
    const slTrigger = slEnabled ? calculatedSlPriceSol() : 0;

    executeBuy(
      selectedToken,
      parsedInputAmount,
      slippage,
      {
        enabled: tpEnabled,
        type: tpType,
        value: tpType === 'percentage' ? tpPercentValue : tpMcapValue,
        triggerPriceSol: tpTrigger,
      },
      {
        enabled: slEnabled,
        type: slType,
        value: slType === 'percentage' ? slPercentValue : slMcapValue,
        triggerPriceSol: slTrigger,
      },
      currency
    );
  };

  const handleSell = () => {
    if (isProcessingTrade) return;
    if (openPositionsForToken.length === 0) {
      addToast('error', 'No Holdings', 'You do not own any active position in this token.');
      return;
    }
    executeSell(openPositionsForToken[0].id, sellPercent, slippage, 'manual');
  };

  const selectedLivePrice = getTokenPrice(selectedToken.address);
  const isGreen = selectedToken.priceChange24h >= 0;

  return (
    <div className="space-y-4 pb-20">
      
      {/* Contract Address Search Bar */}
      <div className="p-3.5 bg-[#0D1527] border border-slate-800 rounded-2xl shadow-lg">
        <label className="block text-xs font-semibold text-slate-400 mb-1.5">
          Solana Contract Address (CA) Detection
        </label>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
            <input
              type="text"
              value={caInput}
              onChange={e => handleCaChange(e.target.value)}
              placeholder={t('tokenSearchPlaceholder')}
              className="w-full bg-[#070B14] border border-slate-700 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-slate-500 font-mono focus:outline-none focus:border-cyan-400"
            />
            {detecting && (
              <Loader2 className="w-4 h-4 text-cyan-400 animate-spin absolute right-3 top-3" />
            )}
          </div>

          <button
            onClick={handlePasteCa}
            className="flex items-center gap-1.5 px-3 py-2.5 bg-[#111C35] hover:bg-[#1A2A50] text-cyan-300 border border-slate-700 rounded-xl text-xs font-semibold shrink-0 min-h-[42px] transition-colors"
          >
            <Clipboard className="w-4 h-4 text-cyan-400" />
            <span>{t('pasteCa')}</span>
          </button>
        </div>

        {detectionError && (
          <p className="text-xs text-rose-400 mt-2 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>{detectionError}</span>
          </p>
        )}

        {/* Popular Token Quick Selector Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-2.5 pb-0.5 no-scrollbar">
          <span className="text-[11px] text-slate-500 shrink-0 font-medium mr-1">Hot:</span>
          {POPULAR_SOLANA_TOKENS.slice(0, 8).map(token => {
            const isSelected = selectedToken.address === token.address;
            const livePill = getTokenPrice(token.address);
            const changeVal = livePill?.change24h ?? token.priceChange24h;
            return (
              <button
                key={token.address}
                onClick={() => {
                  const synced = livePill
                    ? {
                        ...token,
                        priceSol: livePill.priceSol,
                        priceUsd: livePill.priceUsd,
                        marketCapUsd: livePill.marketCapUsd || token.marketCapUsd,
                        priceChange24h: livePill.change24h,
                      }
                    : token;
                  setSelectedToken(synced);
                  setCaInput(token.address);
                }}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg shrink-0 transition-colors flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50'
                    : 'bg-[#070B14] text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                <span>${token.symbol}</span>
                <span className={`text-[10px] font-mono ${changeVal >= 0 ? 'text-[#00FFA3]' : 'text-rose-400'}`}>
                  {changeVal >= 0 ? '+' : ''}{changeVal.toFixed(0)}%
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Token Header Banner */}
      <div className="p-4 bg-[#0D1527] border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src={selectedToken.logoUrl}
            alt={selectedToken.symbol}
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.target as HTMLImageElement).src = `https://api.dicebear.com/7.x/identicon/svg?seed=${selectedToken.symbol}`;
            }}
            className="w-12 h-12 rounded-full bg-slate-800 border-2 border-slate-700 shrink-0"
          />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                {selectedToken.symbol}
              </h2>
              <span className="text-xs text-slate-400 truncate max-w-[120px] sm:max-w-none">
                {selectedToken.name}
              </span>
              <button
                type="button"
                onClick={() =>
                  toggleWatchlist({
                    address: selectedToken.address,
                    name: selectedToken.name,
                    symbol: selectedToken.symbol,
                    logoUrl: selectedToken.logoUrl,
                  })
                }
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                  isWatched(selectedToken.address)
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/50'
                    : 'bg-[#070B14] text-slate-400 border-slate-700 hover:text-amber-300'
                }`}
                title={isWatched(selectedToken.address) ? t('removeFromWatchlist') : t('addToWatchlist')}
              >
                <Star className={`w-3.5 h-3.5 ${isWatched(selectedToken.address) ? 'fill-amber-400 text-amber-400' : ''}`} />
                <span className="hidden sm:inline">{isWatched(selectedToken.address) ? 'Watchlisted' : 'Watchlist'}</span>
              </button>
            </div>
            
            <div className="flex items-center gap-2 mt-0.5 text-xs font-mono text-slate-400">
              <span className="text-slate-500">CA:</span>
              <span className="truncate max-w-[140px] sm:max-w-[220px]">
                {selectedToken.address}
              </span>
            </div>
          </div>
        </div>

        {/* Live Price & Change */}
        <div className="text-right font-mono">
          <div className="flex items-center justify-end gap-1.5">
            <span
              className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                selectedLivePrice?.isStale
                  ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                  : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
              }`}
            >
              {selectedLivePrice?.isStale ? 'DELAYED' : 'LIVE'}
            </span>
            <div className="text-lg sm:text-2xl font-black text-white tabular-nums">
              ${selectedToken.priceUsd < 0.01 ? selectedToken.priceUsd.toFixed(6) : selectedToken.priceUsd.toFixed(4)}
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 text-xs">
            <span className="text-slate-400">
              ≈ {selectedToken.priceSol < 0.0001 ? selectedToken.priceSol.toFixed(8) : selectedToken.priceSol.toFixed(6)} SOL
            </span>
            <span className={`font-bold flex items-center ${isGreen ? 'text-[#00FFA3]' : 'text-rose-400'}`}>
              {isGreen ? <TrendingUp className="w-3.5 h-3.5 mr-0.5" /> : <TrendingDown className="w-3.5 h-3.5 mr-0.5" />}
              {isGreen ? '+' : ''}{selectedToken.priceChange24h.toFixed(2)}%
            </span>
          </div>
          {selectedLivePrice?.lastUpdated && (
            <span className="text-[10px] text-slate-500 block">
              Updated {new Date(selectedLivePrice.lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          )}
        </div>
      </div>

      {/* Market Stats Grid: MCap, Liquidity, 24h Vol, Token Age */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 bg-[#0D1527] border border-slate-800 rounded-xl">
          <span className="text-[11px] text-slate-400 block">{t('marketCap')}</span>
          <span className="text-sm font-bold font-mono text-white mt-0.5 block">
            {selectedToken.marketCapUsd >= 1_000_000
              ? `$${(selectedToken.marketCapUsd / 1_000_000).toFixed(2)}M`
              : selectedToken.marketCapUsd >= 1_000
              ? `$${(selectedToken.marketCapUsd / 1_000).toFixed(1)}K`
              : `$${selectedToken.marketCapUsd.toFixed(0)}`}
          </span>
        </div>
        <div className="p-3 bg-[#0D1527] border border-slate-800 rounded-xl">
          <span className="text-[11px] text-slate-400 block">{t('liquidity')}</span>
          <span className="text-sm font-bold font-mono text-white mt-0.5 block">
            {selectedToken.liquidityUsd >= 1_000_000
              ? `$${(selectedToken.liquidityUsd / 1_000_000).toFixed(2)}M`
              : selectedToken.liquidityUsd >= 1_000
              ? `$${(selectedToken.liquidityUsd / 1_000).toFixed(1)}K`
              : `$${selectedToken.liquidityUsd.toFixed(0)}`}
          </span>
        </div>
        <div className="p-3 bg-[#0D1527] border border-slate-800 rounded-xl">
          <span className="text-[11px] text-slate-400 block">{t('vol24h')}</span>
          <span className="text-sm font-bold font-mono text-white mt-0.5 block">
            {selectedToken.volume24hUsd >= 1_000_000
              ? `$${(selectedToken.volume24hUsd / 1_000_000).toFixed(2)}M`
              : selectedToken.volume24hUsd >= 1_000
              ? `$${(selectedToken.volume24hUsd / 1_000).toFixed(1)}K`
              : `$${selectedToken.volume24hUsd.toFixed(0)}`}
          </span>
        </div>
        <div className="p-3 bg-[#0D1527] border border-slate-800 rounded-xl">
          <span className="text-[11px] text-slate-400 block">{t('tokenAge')}</span>
          <span className="text-sm font-bold font-mono text-cyan-300 mt-0.5 block">
            {selectedToken.ageDays ? `${selectedToken.ageDays}d` : '30d'}
          </span>
        </div>
      </div>

      {/* Token Chart */}
      <InteractiveChart token={selectedToken} />

      {/* Holdings Banner (if holding this token) */}
      {totalTokensHeld > 0 && (
        <div className="p-3.5 bg-emerald-950/20 border border-emerald-500/30 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wider block">
              {t('holding')} {selectedToken.symbol}
            </span>
            <span className="text-sm font-bold font-mono text-white mt-0.5 block">
              {totalTokensHeld.toLocaleString(undefined, { maximumFractionDigits: 2 })} tokens
            </span>
          </div>
          <div className="text-right font-mono">
            <span className="text-[11px] text-slate-400 block">Initial Cost</span>
            <span className="text-xs font-bold text-slate-200 block">
              {totalInvestedInToken.toFixed(3)} SOL
            </span>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. TP AND SL CONTROLS - VERY IMPORTANT: PLACED ABOVE BUY & SELL BUTTONS */}
      {/* ========================================================================= */}
      <div className="p-4 sm:p-5 bg-gradient-to-br from-[#0D1527] to-[#0A1121] border-2 border-cyan-500/30 rounded-2xl shadow-xl space-y-4">
        
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs sm:text-sm font-black text-white tracking-wide uppercase">
              {t('tpSlControls')}
            </h3>
          </div>
          <span className="text-[10px] font-mono text-cyan-300 bg-cyan-950/80 px-2 py-0.5 rounded border border-cyan-800/40">
            AUTO-TRIGGER
          </span>
        </div>

        {/* Take Profit (TP) Section */}
        <div className={`p-3.5 rounded-xl border transition-all ${
          tpEnabled ? 'bg-emerald-950/25 border-emerald-500/50' : 'bg-[#070B14] border-slate-800 opacity-70'
        }`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#00FFA3]" />
              <span className="text-xs font-bold text-emerald-300">
                {t('takeProfit')}
              </span>
              <span className="text-[10px] text-emerald-400/80 font-mono">
                {tpEnabled ? `(${t('tpActive')})` : `(${t('tpDisabled')})`}
              </span>
            </div>

            {/* Enable / Disable Toggle */}
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={tpEnabled}
                onChange={e => setTpEnabled(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
            </label>
          </div>

          {tpEnabled && (
            <div className="space-y-3 pt-1">
              {/* Type Switcher: % vs Market Cap */}
              <div className="flex items-center gap-2">
                <div className="flex items-center bg-[#070B14] p-0.5 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setTpType('percentage')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                      tpType === 'percentage'
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t('setByPercent')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTpType('marketCap')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                      tpType === 'marketCap'
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t('setByMcap')}
                  </button>
                </div>

                {tpType === 'percentage' && (
                  <div className="flex items-center gap-1 flex-1 overflow-x-auto no-scrollbar">
                    {[25, 50, 100, 200].map(pct => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setTpPercentValue(pct)}
                        className={`flex-1 py-1 px-2 text-xs font-mono font-bold rounded transition-colors ${
                          tpPercentValue === pct
                            ? 'bg-emerald-400 text-slate-950'
                            : 'bg-[#070B14] text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        +{pct}%
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Input for Value */}
              <div className="flex items-center gap-2">
                {tpType === 'percentage' ? (
                  <div className="relative flex-1">
                    <input
                      type="number"
                      min="1"
                      max="10000"
                      value={tpPercentValue}
                      onChange={e => setTpPercentValue(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-emerald-400"
                      placeholder="e.g. 50"
                    />
                    <span className="absolute right-3 top-1.5 text-xs font-bold text-slate-400">%</span>
                  </div>
                ) : (
                  <div className="relative flex-1">
                    <input
                      type="number"
                      min="1"
                      value={tpMcapValue}
                      onChange={e => setTpMcapValue(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-emerald-400"
                      placeholder="Target MCap in USD"
                    />
                    <span className="absolute right-3 top-1.5 text-xs font-bold text-slate-400">USD</span>
                  </div>
                )}
                
                <div className="text-right text-[11px] font-mono text-emerald-300 shrink-0">
                  Target: ~${(calculatedTpPriceSol() * SOL_USD_PRICE).toFixed(6)}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Stop Loss (SL) Section */}
        <div className={`p-3.5 rounded-xl border transition-all ${
          slEnabled ? 'bg-rose-950/25 border-rose-500/50' : 'bg-[#070B14] border-slate-800 opacity-70'
        }`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-rose-400" />
              <span className="text-xs font-bold text-rose-300">
                {t('stopLoss')}
              </span>
              <span className="text-[10px] text-rose-400/80 font-mono">
                {slEnabled ? `(${t('slActive')})` : `(${t('slDisabled')})`}
              </span>
            </div>

            {/* Enable / Disable Toggle */}
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={slEnabled}
                onChange={e => setSlEnabled(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-rose-500"></div>
            </label>
          </div>

          {slEnabled && (
            <div className="space-y-3 pt-1">
              {/* Type Switcher: % vs Market Cap */}
              <div className="flex items-center gap-2">
                <div className="flex items-center bg-[#070B14] p-0.5 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSlType('percentage')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                      slType === 'percentage'
                        ? 'bg-rose-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t('setByPercent')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlType('marketCap')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors ${
                      slType === 'marketCap'
                        ? 'bg-rose-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t('setByMcap')}
                  </button>
                </div>

                {slType === 'percentage' && (
                  <div className="flex items-center gap-1 flex-1 overflow-x-auto no-scrollbar">
                    {[10, 15, 25, 50].map(pct => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setSlPercentValue(pct)}
                        className={`flex-1 py-1 px-2 text-xs font-mono font-bold rounded transition-colors ${
                          slPercentValue === pct
                            ? 'bg-rose-400 text-slate-950'
                            : 'bg-[#070B14] text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        -{pct}%
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Input for Value */}
              <div className="flex items-center gap-2">
                {slType === 'percentage' ? (
                  <div className="relative flex-1">
                    <input
                      type="number"
                      min="1"
                      max="95"
                      value={slPercentValue}
                      onChange={e => setSlPercentValue(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-rose-400"
                      placeholder="e.g. 15"
                    />
                    <span className="absolute right-3 top-1.5 text-xs font-bold text-slate-400">%</span>
                  </div>
                ) : (
                  <div className="relative flex-1">
                    <input
                      type="number"
                      min="1"
                      value={slMcapValue}
                      onChange={e => setSlMcapValue(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-rose-400"
                      placeholder="Stop MCap in USD"
                    />
                    <span className="absolute right-3 top-1.5 text-xs font-bold text-slate-400">USD</span>
                  </div>
                )}

                <div className="text-right text-[11px] font-mono text-rose-300 shrink-0">
                  Trigger: ~${(calculatedSlPriceSol() * SOL_USD_PRICE).toFixed(6)}
                </div>
              </div>
            </div>
          )}
        </div>

        <p className="text-[11px] text-slate-400 italic leading-snug">
          {t('autoCloseNotice')}
        </p>

      </div>

      {/* ========================================================================= */}
      {/* 7. BUY AND SELL PANEL (DIRECTLY UNDER TP/SL CONTROLS) */}
      {/* ========================================================================= */}
      <div className="p-4 sm:p-5 bg-[#0D1527] border border-slate-800 rounded-2xl shadow-xl space-y-4">
        
        {/* Currency Switcher in Trade Panel */}
        <div className="flex items-center justify-between pb-1 border-b border-slate-800/60">
          <span className="text-xs font-semibold text-slate-400">
            {t('currencyToggle')}:
          </span>
          <div className="flex items-center bg-[#070B14] border border-cyan-500/30 rounded-lg p-0.5 shadow-sm">
            <button
              type="button"
              onClick={() => setCurrency('SOL')}
              className={`px-2.5 py-1 text-xs font-mono font-bold rounded transition-colors ${
                currency === 'SOL'
                  ? 'bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-black shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              SOL
            </button>
            <button
              type="button"
              onClick={() => setCurrency('USDT')}
              className={`px-2.5 py-1 text-xs font-mono font-bold rounded transition-colors ${
                currency === 'USDT'
                  ? 'bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-black shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              USDT
            </button>
          </div>
        </div>

        {/* Buy / Sell Mode Tabs */}
        <div className="grid grid-cols-2 p-1 bg-[#070B14] rounded-xl border border-slate-800">
          <button
            onClick={() => setTradeMode('buy')}
            className={`py-2.5 rounded-lg text-xs sm:text-sm font-black transition-all ${
              tradeMode === 'buy'
                ? 'bg-[#00FFA3] text-slate-950 shadow-md shadow-[#00FFA3]/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('buy')} {selectedToken.symbol}
          </button>
          <button
            onClick={() => setTradeMode('sell')}
            className={`py-2.5 rounded-lg text-xs sm:text-sm font-black transition-all ${
              tradeMode === 'sell'
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('sell')} {selectedToken.symbol}
          </button>
        </div>

        {tradeMode === 'buy' ? (
          /* BUY FORM */
          <div className="space-y-3.5">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1">
                <span>{currency === 'USDT' ? t('buyAmountUsdt') : t('buyAmountSol')}</span>
                <span className="font-mono text-slate-400">
                  {t('balance')}: <strong className="text-white">{formatCurrency(wallet.virtualSolBalance)}</strong>
                </span>
              </div>

              <div className="relative">
                <input
                  type="number"
                  step={currency === 'USDT' ? '10' : '0.1'}
                  min={currency === 'USDT' ? '1' : '0.01'}
                  value={amountInput}
                  onChange={e => setAmountInput(e.target.value)}
                  className="w-full bg-[#070B14] border border-slate-700 rounded-xl px-4 py-2.5 text-sm sm:text-base font-mono font-bold text-white focus:outline-none focus:border-[#00FFA3]"
                  placeholder="0.0"
                />
                <span className="absolute right-4 top-3 text-xs font-bold text-cyan-400 font-mono">
                  {currency}
                </span>
              </div>

              {/* Conversion Subtext */}
              <div className="text-[11px] font-mono text-slate-400 mt-1 flex items-center justify-between">
                <span>
                  {currency === 'USDT'
                    ? `≈ ${(parsedInputAmount / solUsdtPrice).toFixed(4)} SOL`
                    : `≈ $${(parsedInputAmount * solUsdtPrice).toFixed(2)} USDT`}
                </span>
                <span className="text-slate-500">1 SOL = ${solUsdtPrice.toFixed(2)} USDT</span>
              </div>
            </div>

            {/* Quick Presets (SOL or USDT) */}
            <div className="grid grid-cols-6 gap-1.5">
              {(currency === 'USDT' ? ['25', '50', '100', '250', '500'] : ['0.5', '1', '2', '5', '10']).map(val => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmountInput(val)}
                  className="py-1.5 px-2 bg-[#070B14] hover:bg-[#111C35] border border-slate-800 rounded-lg text-xs font-mono font-bold text-slate-300 hover:text-white transition-colors"
                >
                  {currency === 'USDT' ? `$${val}` : `${val}`}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  if (currency === 'USDT') {
                    const maxUsdt = Math.max(0, (wallet.virtualSolBalance - 0.005) * solUsdtPrice).toFixed(1);
                    setAmountInput(maxUsdt);
                  } else {
                    const maxSol = Math.max(0, wallet.virtualSolBalance - 0.005).toFixed(2);
                    setAmountInput(maxSol);
                  }
                }}
                className="py-1.5 px-2 bg-[#070B14] hover:bg-[#111C35] border border-slate-800 rounded-lg text-xs font-mono font-bold text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                MAX
              </button>
            </div>

            {/* Slippage & Priority Fee */}
            <div className="flex items-center justify-between p-2.5 bg-[#070B14] rounded-xl border border-slate-800 text-xs">
              <span className="text-slate-400">{t('slippage')}:</span>
              <div className="flex items-center gap-1">
                {[0.5, 1.0, 2.5].map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSlippage(s)}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold transition-colors ${
                      slippage === s
                        ? 'bg-cyan-500/30 text-cyan-300 border border-cyan-500/50'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {s}%
                  </button>
                ))}
              </div>
            </div>

            {/* Estimated Token Output */}
            <div className="p-3 bg-[#070B14] rounded-xl border border-slate-800 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-slate-400">
                <span>{t('estOutput')}:</span>
                <span className="font-mono font-bold text-white">
                  ≈ {estimatedTokenReceive.toLocaleString(undefined, { maximumFractionDigits: 2 })} {selectedToken.symbol}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>{t('priorityFee')}:</span>
                <span className="font-mono text-slate-300">
                  {currency === 'USDT' ? `~$${(0.0005 * solUsdtPrice).toFixed(3)} USDT (0.0005 SOL)` : '0.0005 SOL (Simulated)'}
                </span>
              </div>
            </div>

            {/* BUY BUTTON */}
            <button
              type="button"
              onClick={handleBuy}
              disabled={isProcessingTrade}
              className="w-full py-3.5 px-4 rounded-xl font-black text-sm sm:text-base text-slate-950 bg-[#00FFA3] hover:bg-[#05F292] disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98] transition-all shadow-xl shadow-[#00FFA3]/25 flex items-center justify-center gap-2 min-h-[48px]"
            >
              {isProcessingTrade ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                  <span>Processing Buy...</span>
                </>
              ) : (
                <>
                  <span>{t('confirmBuy')}</span>
                  <span className="text-xs font-mono bg-slate-950/20 px-2 py-0.5 rounded">
                    {currency === 'USDT' ? `$${amountInput} USDT` : `${amountInput} SOL`}
                  </span>
                </>
              )}
            </button>
          </div>
        ) : (
          /* SELL FORM */
          <div className="space-y-3.5">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1">
                <span>{t('sellPercentage')}</span>
                <span className="font-mono text-slate-400">
                  {t('holding')}: <strong className="text-white">{totalTokensHeld.toLocaleString(undefined, { maximumFractionDigits: 2 })} {selectedToken.symbol}</strong> ({formatCurrency(totalTokensHeld * selectedToken.priceSol)})
                </span>
              </div>

              {/* Sell Percentage Buttons (25%, 50%, 75%, 100%) */}
              <div className="grid grid-cols-4 gap-2">
                {[25, 50, 75, 100].map(pct => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setSellPercent(pct)}
                    className={`py-2 px-2 rounded-xl text-xs sm:text-sm font-mono font-bold transition-all ${
                      sellPercent === pct
                        ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25'
                        : 'bg-[#070B14] text-slate-300 hover:bg-slate-800 border border-slate-800'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            {/* Estimated Return in active currency */}
            <div className="p-3 bg-[#070B14] rounded-xl border border-slate-800 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-slate-400">
                <span>{t('estReturn')}:</span>
                <span className="font-mono font-bold text-white">
                  ≈ {formatCurrency((totalTokensHeld * (sellPercent / 100)) * selectedToken.priceSol)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Network Fee:</span>
                <span className="font-mono text-slate-300">0.0005 SOL (Simulated)</span>
              </div>
            </div>

            {/* SELL BUTTON */}
            <button
              type="button"
              onClick={handleSell}
              disabled={totalTokensHeld <= 0 || isProcessingTrade}
              className={`w-full py-3.5 px-4 rounded-xl font-black text-sm sm:text-base text-white transition-all shadow-xl flex items-center justify-center gap-2 min-h-[48px] ${
                totalTokensHeld > 0 && !isProcessingTrade
                  ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/30 active:scale-[0.98]'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              {isProcessingTrade ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Processing Sell...</span>
                </>
              ) : (
                <span>{t('confirmSell')} ({sellPercent}%)</span>
              )}
            </button>
          </div>
        )}

      </div>

    </div>
  );
};
