import React, { useState, useMemo } from 'react';
import { BarChart3, TrendingUp, TrendingDown, Layers, Maximize2 } from 'lucide-react';
import { TokenMarketData } from '../types';
import { SOL_USD_PRICE } from '../services/tokens';

interface InteractiveChartProps {
  token: TokenMarketData;
}

export const InteractiveChart: React.FC<InteractiveChartProps> = ({ token }) => {
  const [chartMode, setChartMode] = useState<'candles' | 'dexscreener'>('candles');
  const [timeframe, setTimeframe] = useState<'1m' | '5m' | '15m' | '1H' | '24H'>('15m');
  const [hoveredCandle, setHoveredCandle] = useState<{
    open: number;
    high: number;
    low: number;
    close: number;
    time: string;
    volume: number;
    isGreen: boolean;
  } | null>(null);

  // Generate deterministic candlestick data based on token address and price history
  const candles = useMemo(() => {
    const count = 36;
    const basePrice = token.priceUsd;
    const volatility = 0.04;
    const result = [];
    let currentOpen = basePrice * (1 - (token.priceChange24h / 100) * 0.5);

    const now = Date.now();
    const stepMs = timeframe === '1m' ? 60000 : timeframe === '5m' ? 300000 : timeframe === '15m' ? 900000 : timeframe === '1H' ? 3600000 : 86400000;

    for (let i = count; i >= 0; i--) {
      const timeMs = now - i * stepMs;
      const seed = Math.sin(timeMs + token.symbol.charCodeAt(0)) * 10000;
      const changePercent = (seed - Math.floor(seed) - 0.48) * volatility;
      
      const open = currentOpen;
      const close = i === 0 ? token.priceUsd : open * (1 + changePercent);
      const high = Math.max(open, close) * (1 + Math.abs((seed * 3) % 0.015));
      const low = Math.min(open, close) * (1 - Math.abs((seed * 7) % 0.015));
      const volume = Math.abs(Math.sin(timeMs) * token.volume24hUsd * 0.04) + 12000;

      const d = new Date(timeMs);
      const timeStr = timeframe === '24H'
        ? `${d.getMonth() + 1}/${d.getDate()}`
        : `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;

      result.push({
        open,
        high,
        low,
        close,
        volume,
        time: timeStr,
        isGreen: close >= open,
      });

      currentOpen = close;
    }
    return result;
  }, [token.priceUsd, token.symbol, token.priceChange24h, timeframe, token.volume24hUsd]);

  // Chart dimensions & scaling
  const chartHeight = 240;
  const chartWidth = 600;
  const padding = { top: 20, right: 65, bottom: 25, left: 10 };

  const minPrice = Math.min(...candles.map(c => c.low)) * 0.995;
  const maxPrice = Math.max(...candles.map(c => c.high)) * 1.005;
  const priceRange = maxPrice - minPrice || 1;

  const maxVolume = Math.max(...candles.map(c => c.volume)) || 1;

  const getY = (price: number) => {
    return padding.top + (chartHeight - padding.top - padding.bottom) * (1 - (price - minPrice) / priceRange);
  };

  const candleSlotWidth = (chartWidth - padding.left - padding.right) / candles.length;
  const candleBodyWidth = Math.max(4, candleSlotWidth * 0.65);

  const activeCandle = hoveredCandle || candles[candles.length - 1];

  return (
    <div className="bg-[#0D1527] border border-slate-800 rounded-2xl overflow-hidden flex flex-col">
      {/* Chart Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#0A0F1D] border-b border-slate-800 text-xs">
        {/* Timeframe Selectors */}
        <div className="flex items-center gap-1 bg-[#070B14] p-0.5 rounded-lg border border-slate-800">
          {(['1m', '5m', '15m', '1H', '24H'] as const).map(tf => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`px-2 py-1 font-mono font-medium rounded transition-colors ${
                timeframe === tf
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>

        {/* OHLC Readout */}
        <div className="hidden sm:flex items-center gap-3 font-mono text-[11px] text-slate-300">
          <span>
            O: <strong className="text-white">${activeCandle?.open.toFixed(6)}</strong>
          </span>
          <span>
            H: <strong className="text-[#00FFA3]">${activeCandle?.high.toFixed(6)}</strong>
          </span>
          <span>
            L: <strong className="text-rose-400">${activeCandle?.low.toFixed(6)}</strong>
          </span>
          <span>
            C: <strong className={activeCandle?.isGreen ? 'text-[#00FFA3]' : 'text-rose-400'}>
              ${activeCandle?.close.toFixed(6)}
            </strong>
          </span>
        </div>

        {/* Chart View Toggle: Candlesticks vs DexScreener Embed */}
        <div className="flex items-center gap-1 bg-[#070B14] p-0.5 rounded-lg border border-slate-800">
          <button
            onClick={() => setChartMode('candles')}
            className={`px-2.5 py-1 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors ${
              chartMode === 'candles'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Candles</span>
          </button>
          <button
            onClick={() => setChartMode('dexscreener')}
            className={`px-2.5 py-1 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors ${
              chartMode === 'dexscreener'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>DexScreener</span>
          </button>
        </div>
      </div>

      {/* Chart Canvas Area */}
      <div className="relative w-full h-[300px] sm:h-[340px] bg-[#070B14]">
        {chartMode === 'dexscreener' ? (
          <div className="w-full h-full relative">
            <iframe
              src={`https://dexscreener.com/solana/${token.pairAddress || token.address}?embed=1&theme=dark&trades=0&info=0`}
              title={`${token.symbol} DexScreener Chart`}
              className="w-full h-full border-0"
              loading="lazy"
            />
          </div>
        ) : (
          <div className="w-full h-full relative select-none">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="w-full h-full"
              preserveAspectRatio="none"
              onMouseLeave={() => setHoveredCandle(null)}
            >
              <defs>
                <linearGradient id="volGradGreen" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#00FFA3" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#00FFA3" stopOpacity="0.05" />
                </linearGradient>
                <linearGradient id="volGradRed" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.05" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              {[0.2, 0.4, 0.6, 0.8].map((ratio, idx) => {
                const y = padding.top + (chartHeight - padding.top - padding.bottom) * ratio;
                const priceAtY = maxPrice - ratio * priceRange;
                return (
                  <g key={idx}>
                    <line
                      x1={padding.left}
                      y1={y}
                      x2={chartWidth - padding.right}
                      y2={y}
                      stroke="#1E293B"
                      strokeDasharray="2 3"
                      strokeWidth="1"
                    />
                    <text
                      x={chartWidth - padding.right + 6}
                      y={y + 3}
                      fill="#64748B"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      ${priceAtY.toFixed(priceAtY < 0.01 ? 6 : 4)}
                    </text>
                  </g>
                );
              })}

              {/* Volume Bars at Bottom */}
              {candles.map((candle, idx) => {
                const x = padding.left + idx * candleSlotWidth + candleSlotWidth / 2;
                const volHeight = (candle.volume / maxVolume) * 45;
                const y = chartHeight - padding.bottom - volHeight;
                return (
                  <rect
                    key={`vol-${idx}`}
                    x={x - candleBodyWidth / 2}
                    y={y}
                    width={candleBodyWidth}
                    height={volHeight}
                    fill={candle.isGreen ? 'url(#volGradGreen)' : 'url(#volGradRed)'}
                    opacity="0.8"
                  />
                );
              })}

              {/* Candlesticks */}
              {candles.map((candle, idx) => {
                const x = padding.left + idx * candleSlotWidth + candleSlotWidth / 2;
                const yOpen = getY(candle.open);
                const yClose = getY(candle.close);
                const yHigh = getY(candle.high);
                const yLow = getY(candle.low);

                const topY = Math.min(yOpen, yClose);
                const bodyHeight = Math.max(2, Math.abs(yClose - yOpen));
                const color = candle.isGreen ? '#00FFA3' : '#F43F5E';

                return (
                  <g
                    key={`candle-${idx}`}
                    className="cursor-crosshair group"
                    onMouseEnter={() => setHoveredCandle(candle)}
                  >
                    {/* Wick */}
                    <line
                      x1={x}
                      y1={yHigh}
                      x2={x}
                      y2={yLow}
                      stroke={color}
                      strokeWidth="1.2"
                    />
                    {/* Candle Body */}
                    <rect
                      x={x - candleBodyWidth / 2}
                      y={topY}
                      width={candleBodyWidth}
                      height={bodyHeight}
                      fill={color}
                      rx="1"
                    />
                  </g>
                );
              })}

              {/* Current Price Line */}
              {(() => {
                const currentY = getY(token.priceUsd);
                return (
                  <g>
                    <line
                      x1={padding.left}
                      y1={currentY}
                      x2={chartWidth - padding.right}
                      y2={currentY}
                      stroke="#00F0FF"
                      strokeWidth="1.2"
                      strokeDasharray="3 3"
                    />
                    <rect
                      x={chartWidth - padding.right}
                      y={currentY - 9}
                      width={62}
                      height={18}
                      fill="#00F0FF"
                      rx="3"
                    />
                    <text
                      x={chartWidth - padding.right + 4}
                      y={currentY + 4}
                      fill="#070B14"
                      fontSize="9"
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      ${token.priceUsd.toFixed(token.priceUsd < 0.01 ? 6 : 3)}
                    </text>
                  </g>
                );
              })()}
            </svg>

            {/* Bottom time labels */}
            <div className="absolute bottom-1 left-2 right-16 flex justify-between text-[9px] font-mono text-slate-500 pointer-events-none">
              <span>{candles[0]?.time}</span>
              <span>{candles[Math.floor(candles.length / 2)]?.time}</span>
              <span>{candles[candles.length - 1]?.time}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
