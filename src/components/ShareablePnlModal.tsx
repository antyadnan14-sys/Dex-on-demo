import React, { useRef, useState, useEffect } from 'react';
import { X, Download, Share2, Check, Sparkles, AlertTriangle } from 'lucide-react';
import { Position, Currency } from '../types';
import { useApp } from '../context/AppContext';

interface ShareablePnlModalProps {
  position: Position;
  onClose: () => void;
}

export const ShareablePnlModal: React.FC<ShareablePnlModalProps> = ({ position, onClose }) => {
  const { tokenPrices, user, currency, solUsdtPrice, t, addToast } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [theme, setTheme] = useState<'neon' | 'navy' | 'obsidian'>('neon');
  const [cardCurrency, setCardCurrency] = useState<Currency>(currency);
  const [copied, setCopied] = useState(false);

  const priceInfo = tokenPrices[position.tokenAddress] || {
    priceSol: position.entryPriceSol,
    priceUsd: position.entryPriceUsd,
  };

  const currentPriceSol = position.status === 'closed'
    ? (position.closePriceSol || position.entryPriceSol)
    : priceInfo.priceSol;

  const currentPriceUsd = currentPriceSol * solUsdtPrice;
  const currentValueSol = position.amountTokens * currentPriceSol;
  const pnlSol = position.status === 'closed'
    ? (position.realizedPnlSol || 0)
    : (currentValueSol - position.totalSolInvested);

  const pnlPercent = position.totalSolInvested > 0
    ? (pnlSol / position.totalSolInvested) * 100
    : 0;

  const isProfit = pnlPercent >= 0;
  const formattedDate = new Date().toLocaleString();

  // Render High-DPI Canvas for Crisp Download
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 1200;
    const height = 675;
    canvas.width = width;
    canvas.height = height;

    // Background Styling based on Theme
    if (theme === 'neon') {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#060B18');
      grad.addColorStop(0.5, '#0B1528');
      grad.addColorStop(1, '#081F26');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Subtle Cyber Grid & Glow
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += 60) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Neon Top Border Glow
      const glowGrad = ctx.createLinearGradient(0, 0, width, 0);
      glowGrad.addColorStop(0, '#00FFA3');
      glowGrad.addColorStop(0.5, '#00F0FF');
      glowGrad.addColorStop(1, '#8B5CF6');
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, width, 6);
    } else if (theme === 'navy') {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#0A1224');
      grad.addColorStop(1, '#050811');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = 'rgba(16, 185, 129, 0.04)';
      ctx.beginPath();
      ctx.arc(width * 0.8, height * 0.3, 300, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Obsidian
      ctx.fillStyle = '#07090E';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 2;
      ctx.strokeRect(30, 30, width - 60, height - 60);
    }

    // Outer Decorative Border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 2;
    ctx.strokeRect(40, 40, width - 80, height - 80);

    // Header: DEX ON DEMO branding
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('DEX ON DEMO', 80, 110);

    // Mode Tag (SOL or USDT)
    ctx.fillStyle = '#00F0FF';
    ctx.font = 'bold 16px "JetBrains Mono", monospace';
    ctx.fillText(`SOLANA TRADING SIMULATOR · ${cardCurrency} MODE`, 80, 140);

    // Trader Tag
    ctx.fillStyle = '#94A3B8';
    ctx.font = '18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`TRADER: @${user?.username || 'SolanaTrader'}`, width - 80, 110);
    ctx.fillText(`REF: ${user?.referralCode || 'DOD-SOL-1001'}`, width - 80, 140);
    ctx.textAlign = 'left';

    // Divider Line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.beginPath();
    ctx.moveTo(80, 175);
    ctx.lineTo(width - 80, 175);
    ctx.stroke();

    // Token Badge
    ctx.fillStyle = '#111C35';
    ctx.beginPath();
    ctx.roundRect(80, 210, 280, 70, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.3)';
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(position.tokenSymbol, 110, 255);

    ctx.fillStyle = '#64748B';
    ctx.font = '14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(position.tokenName.slice(0, 18), 200, 255);

    // Huge Profit / Loss Percentage
    const pnlColor = isProfit ? '#00FFA3' : '#F43F5E';
    ctx.fillStyle = pnlColor;
    ctx.font = '900 84px "Plus Jakarta Sans", sans-serif';
    const pnlSign = isProfit ? '+' : '';
    const pnlText = `${pnlSign}${pnlPercent.toFixed(2)}%`;
    ctx.fillText(pnlText, 80, 390);

    // Profit Amount in Selected Currency
    ctx.fillStyle = isProfit ? '#A7F3D0' : '#FECDD3';
    ctx.font = 'bold 32px "JetBrains Mono", monospace';
    const solPnlSign = pnlSol >= 0 ? '+' : '';

    if (cardCurrency === 'USDT') {
      const pnlUsdt = pnlSol * solUsdtPrice;
      const usdtSign = pnlUsdt >= 0 ? '+' : '';
      ctx.fillText(`${usdtSign}$${pnlUsdt.toFixed(2)} USDT (${solPnlSign}${pnlSol.toFixed(3)} SOL)`, 80, 440);
    } else {
      ctx.fillText(`${solPnlSign}${pnlSol.toFixed(3)} SOL ($${(pnlSol * solUsdtPrice).toFixed(2)})`, 80, 440);
    }

    // Key Stats Box
    const boxX = width - 480;
    const boxY = 220;
    const boxW = 400;
    const boxH = 240;

    ctx.fillStyle = 'rgba(13, 21, 39, 0.8)';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.stroke();

    const drawStatRow = (label: string, val: string, yPos: number, highlight = false) => {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '16px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(label, boxX + 24, yPos);

      ctx.fillStyle = highlight ? '#00FFA3' : '#FFFFFF';
      ctx.font = 'bold 18px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(val, boxX + boxW - 24, yPos);
      ctx.textAlign = 'left';
    };

    if (cardCurrency === 'USDT') {
      drawStatRow('Entry Price', `$${position.entryPriceUsd.toFixed(6)}`, boxY + 50);
      drawStatRow('Current Price', `$${currentPriceUsd.toFixed(6)}`, boxY + 95);
      drawStatRow('Initial Invested', `$${(position.totalSolInvested * solUsdtPrice).toFixed(2)} USDT`, boxY + 140);
      drawStatRow('Status', position.status === 'closed' ? 'Closed' : 'Active Position', boxY + 185, true);
    } else {
      drawStatRow('Entry Price', `${position.entryPriceSol.toFixed(6)} SOL`, boxY + 50);
      drawStatRow('Current Price', `${currentPriceSol.toFixed(6)} SOL`, boxY + 95);
      drawStatRow('Initial Invested', `${position.totalSolInvested.toFixed(3)} SOL`, boxY + 140);
      drawStatRow('Status', position.status === 'closed' ? 'Closed' : 'Active Position', boxY + 185, true);
    }

    // Footer Watermark & Warning (MANDATORY REQUIREMENT)
    ctx.fillStyle = '#EAB308';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('DEMO TRADING ONLY · NOT REAL PROFITS', width / 2, height - 75);

    ctx.fillStyle = '#64748B';
    ctx.font = '14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`Generated on DEX ON DEMO · ${formattedDate} · Rate: 1 SOL = $${solUsdtPrice.toFixed(2)} · https://t.me/dexondemo`, width / 2, height - 48);
    ctx.textAlign = 'left';

  }, [position, theme, cardCurrency, isProfit, pnlPercent, pnlSol, currentPriceUsd, user, formattedDate, solUsdtPrice]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const imageUri = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `DEX_ON_DEMO_${position.tokenSymbol}_${pnlPercent.toFixed(0)}pct.png`;
    link.href = imageUri;
    link.click();
    addToast('success', 'Card Downloaded', `Saved ${position.tokenSymbol} PNL card.`);
  };

  const handleShare = async () => {
    const shareText = `🚀 Simulated ${isProfit ? '+' : ''}${pnlPercent.toFixed(1)}% on $${position.tokenSymbol} with DEX ON DEMO! Trade Solana with 100 Virtual SOL: https://t.me/dexondemo`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `DEX ON DEMO - ${position.tokenSymbol} PNL`,
          text: shareText,
          url: window.location.href,
        });
        return;
      } catch (err) {
        // Fallback to clipboard
      }
    }

    navigator.clipboard.writeText(shareText);
    setCopied(true);
    addToast('info', 'Share Text Copied', t('copiedShareLink'));
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-xl bg-[#0D1527] border border-slate-700/80 rounded-2xl shadow-2xl p-4 sm:p-6 my-8">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-cyan-400" />
            <h3 className="text-base sm:text-lg font-bold text-white">
              {t('pnlCardTitle')}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls Row: Currency & Theme Pickers */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mt-3 mb-3">
          {/* Card Currency Toggle */}
          <div className="flex items-center justify-between sm:justify-start gap-2 text-xs">
            <span className="text-slate-400 font-medium">{t('pnlDisplayCurrency')}:</span>
            <div className="inline-flex items-center bg-[#070B14] p-0.5 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setCardCurrency('SOL')}
                className={`px-3 py-1 rounded text-xs font-bold transition-all ${
                  cardCurrency === 'SOL'
                    ? 'bg-gradient-to-r from-cyan-500 to-cyan-400 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                SOL
              </button>
              <button
                type="button"
                onClick={() => setCardCurrency('USDT')}
                className={`px-3 py-1 rounded text-xs font-bold transition-all ${
                  cardCurrency === 'USDT'
                    ? 'bg-gradient-to-r from-emerald-500 to-[#00FFA3] text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                USDT
              </button>
            </div>
          </div>

          {/* Theme Picker */}
          <div className="flex items-center justify-between sm:justify-end gap-2 text-xs">
            <span className="text-slate-400 font-medium">{t('cardTheme')}:</span>
            <div className="flex items-center gap-1 bg-[#070B14] p-1 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setTheme('neon')}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                  theme === 'neon' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400'
                }`}
              >
                {t('themeNeon')}
              </button>
              <button
                type="button"
                onClick={() => setTheme('navy')}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                  theme === 'navy' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400'
                }`}
              >
                {t('themeNavy')}
              </button>
              <button
                type="button"
                onClick={() => setTheme('obsidian')}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                  theme === 'obsidian' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400'
                }`}
              >
                {t('themeObsidian')}
              </button>
            </div>
          </div>
        </div>

        {/* Live Canvas Preview */}
        <div className="w-full aspect-[16/9] rounded-xl overflow-hidden border border-slate-800 bg-[#070B14] shadow-inner flex items-center justify-center">
          <canvas
            ref={canvasRef}
            className="w-full h-full object-contain"
          />
        </div>

        {/* Mandatory Warning Under Card */}
        <div className="flex items-center justify-center gap-1.5 mt-2.5 text-[11px] font-mono text-amber-300 font-bold bg-amber-500/10 py-1 px-3 rounded-lg border border-amber-500/20">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>{t('cardDisclaimer')}</span>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-3 mt-4">
          <button
            onClick={handleDownload}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-xs sm:text-sm text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] hover:brightness-110 active:scale-[0.98] transition-all shadow-lg shadow-cyan-500/20 min-h-[44px]"
          >
            <Download className="w-4 h-4" />
            <span>{t('downloadPng')}</span>
          </button>
          
          <button
            onClick={handleShare}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-xs sm:text-sm text-white bg-[#111C35] hover:bg-[#1A2A50] border border-slate-700 active:scale-[0.98] transition-all min-h-[44px]"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4 text-cyan-400" />}
            <span>{copied ? 'Copied Link!' : t('shareCardBtn')}</span>
          </button>
        </div>

      </div>
    </div>
  );
};
