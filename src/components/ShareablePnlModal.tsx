import React, { useRef, useState, useEffect } from 'react';
import {
  X,
  Download,
  Share2,
  Check,
  Sparkles,
  AlertTriangle,
  Send,
  Twitter,
} from 'lucide-react';
import { Position, Currency } from '../types';
import { useApp } from '../context/AppContext';

interface ShareablePnlModalProps {
  position: Position;
  onClose: () => void;
}

export const ShareablePnlModal: React.FC<ShareablePnlModalProps> = ({ position, onClose }) => {
  const { getTokenPrice, user, currency, solUsdtPrice, t, addToast } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [theme, setTheme] = useState<'neon' | 'navy' | 'obsidian'>('neon');
  const [cardCurrency, setCardCurrency] = useState<Currency>(currency);
  const [copied, setCopied] = useState(false);

  const priceInfo = getTokenPrice(position.tokenAddress) || {
    priceSol: position.entryPriceSol,
    priceUsd: position.entryPriceUsd,
  };

  const currentPriceSol = position.status === 'closed'
    ? (position.closePriceSol || position.entryPriceSol)
    : priceInfo.priceSol;

  const currentPriceUsd = currentPriceSol * solUsdtPrice;
  const currentValueSol = position.amountTokens * currentPriceSol;
  const pnlSol = position.status === 'closed'
    ? (position.realizedPnlSol ?? (currentValueSol - position.totalSolInvested))
    : (currentValueSol - position.totalSolInvested);

  const pnlPercent = position.status === 'closed' && position.realizedPnlPercent !== undefined
    ? position.realizedPnlPercent
    : (position.totalSolInvested > 0 ? (pnlSol / position.totalSolInvested) * 100 : 0);

  const isProfit = pnlPercent >= 0;
  const formattedDate = new Date().toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // Render High-DPI Canvas for Crisp Download and Social Share
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 1200;
    const height = 675;
    canvas.width = width;
    canvas.height = height;

    // Background Gradient based on Theme
    if (theme === 'neon') {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#060B18');
      grad.addColorStop(0.5, '#0B1528');
      grad.addColorStop(1, '#040711');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Subtle Cyber Grid
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.05)';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 50) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += 50) {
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
      ctx.fillRect(0, 0, width, 7);
    } else if (theme === 'navy') {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#0A1224');
      grad.addColorStop(1, '#050811');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = 'rgba(16, 185, 129, 0.05)';
      ctx.beginPath();
      ctx.arc(width * 0.75, height * 0.35, 320, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Obsidian Stealth
      ctx.fillStyle = '#07090E';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 2;
      ctx.strokeRect(30, 30, width - 60, height - 60);
    }

    // Outer Decorative Border Frame
    ctx.strokeStyle = 'rgba(0, 255, 163, 0.2)';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, width - 72, height - 72);

    // Header: DEX ON DEMO branding
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('DEX ON DEMO', 75, 95);

    // Mode Tag (SOL or USDT)
    ctx.fillStyle = '#00F0FF';
    ctx.font = 'bold 15px "JetBrains Mono", monospace';
    ctx.fillText(`SOLANA DEX TRADING SIMULATOR · ${cardCurrency} MODE`, 75, 125);

    // Trader Tag & Referral Code
    ctx.fillStyle = '#94A3B8';
    ctx.font = '16px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`TRADER: @${user?.username || 'SolanaTrader'}`, width - 75, 95);
    ctx.fillStyle = '#00FFA3';
    ctx.font = 'bold 14px "JetBrains Mono", monospace';
    ctx.fillText(`REF: ${user?.referralCode || 'DOD-SOL-1001'}`, width - 75, 125);
    ctx.textAlign = 'left';

    // Divider Line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.beginPath();
    ctx.moveTo(75, 150);
    ctx.lineTo(width - 75, 150);
    ctx.stroke();

    // Token Badge Box
    ctx.fillStyle = 'rgba(17, 28, 53, 0.9)';
    ctx.beginPath();
    ctx.roundRect(75, 175, 420, 68, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.35)';
    ctx.stroke();

    // Token Symbol & Name
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`$${position.tokenSymbol}`, 95, 218);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '15px "Plus Jakarta Sans", sans-serif';
    const cleanName = position.tokenName.length > 18 ? position.tokenName.slice(0, 18) + '...' : position.tokenName;
    ctx.fillText(cleanName, 210, 218);

    // Position Status Tag (OPEN or CLOSED)
    const isClosed = position.status === 'closed';
    ctx.fillStyle = isClosed ? '#64748B' : '#00FFA3';
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(isClosed ? 'CLOSED' : 'OPEN POSITION', 475, 218);
    ctx.textAlign = 'left';

    // HERO: Large PNL Percentage in Center
    const pnlColor = isProfit ? '#00FFA3' : '#F43F5E';
    ctx.fillStyle = pnlColor;
    ctx.font = '900 88px "Plus Jakarta Sans", sans-serif';
    const pnlSign = isProfit ? '+' : '';
    const pnlText = `${pnlSign}${pnlPercent.toFixed(2)}%`;
    ctx.fillText(pnlText, 75, 345);

    // PNL Amount in Selected Currency
    ctx.fillStyle = isProfit ? '#A7F3D0' : '#FECDD3';
    ctx.font = 'bold 30px "JetBrains Mono", monospace';
    const solPnlSign = pnlSol >= 0 ? '+' : '';

    if (cardCurrency === 'USDT') {
      const pnlUsdt = pnlSol * solUsdtPrice;
      const usdtSign = pnlUsdt >= 0 ? '+' : '';
      ctx.fillText(`${usdtSign}$${pnlUsdt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT (${solPnlSign}${pnlSol.toFixed(3)} SOL)`, 75, 395);
    } else {
      ctx.fillText(`${solPnlSign}${pnlSol.toFixed(3)} SOL ($${(pnlSol * solUsdtPrice).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`, 75, 395);
    }

    // =========================================================================
    // TWO SEPARATE BOXES: ENTRY PRICE AND CURRENT PRICE (SPECIFIC REQUIREMENT)
    // =========================================================================
    const boxY = 430;
    const boxH = 120;
    const boxW = 505;

    // BOX 1: ENTRY PRICE
    const box1X = 75;
    ctx.fillStyle = 'rgba(13, 21, 39, 0.9)';
    ctx.beginPath();
    ctx.roundRect(box1X, boxY, boxW, boxH, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Box 1 Label
    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 14px "JetBrains Mono", monospace';
    ctx.fillText('ENTRY PRICE', box1X + 24, boxY + 36);

    // Box 1 Value in Selected Currency
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px "JetBrains Mono", monospace';
    if (cardCurrency === 'USDT') {
      ctx.fillText(`$${position.entryPriceUsd < 0.01 ? position.entryPriceUsd.toFixed(6) : position.entryPriceUsd.toFixed(4)} USDT`, box1X + 24, boxY + 74);
      ctx.fillStyle = '#64748B';
      ctx.font = '13px "JetBrains Mono", monospace';
      ctx.fillText(`≈ ${position.entryPriceSol.toFixed(6)} SOL · Invested: $${(position.totalSolInvested * solUsdtPrice).toFixed(2)}`, box1X + 24, boxY + 102);
    } else {
      ctx.fillText(`${position.entryPriceSol.toFixed(6)} SOL`, box1X + 24, boxY + 74);
      ctx.fillStyle = '#64748B';
      ctx.font = '13px "JetBrains Mono", monospace';
      ctx.fillText(`≈ $${position.entryPriceUsd < 0.01 ? position.entryPriceUsd.toFixed(6) : position.entryPriceUsd.toFixed(4)} · Invested: ${position.totalSolInvested.toFixed(3)} SOL`, box1X + 24, boxY + 102);
    }

    // BOX 2: CURRENT PRICE
    const box2X = width - 75 - boxW;
    ctx.fillStyle = 'rgba(13, 21, 39, 0.9)';
    ctx.beginPath();
    ctx.roundRect(box2X, boxY, boxW, boxH, 16);
    ctx.fill();
    ctx.strokeStyle = isProfit ? 'rgba(0, 255, 163, 0.35)' : 'rgba(244, 63, 94, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Box 2 Label
    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 14px "JetBrains Mono", monospace';
    ctx.fillText('CURRENT PRICE', box2X + 24, boxY + 36);

    // Box 2 Value in Selected Currency
    ctx.fillStyle = isProfit ? '#00FFA3' : '#F43F5E';
    ctx.font = 'bold 24px "JetBrains Mono", monospace';
    if (cardCurrency === 'USDT') {
      ctx.fillText(`$${currentPriceUsd < 0.01 ? currentPriceUsd.toFixed(6) : currentPriceUsd.toFixed(4)} USDT`, box2X + 24, boxY + 74);
      ctx.fillStyle = '#64748B';
      ctx.font = '13px "JetBrains Mono", monospace';
      ctx.fillText(`≈ ${currentPriceSol.toFixed(6)} SOL · Holding: ${position.amountTokens.toLocaleString(undefined, { maximumFractionDigits: 2 })} tokens`, box2X + 24, boxY + 102);
    } else {
      ctx.fillText(`${currentPriceSol.toFixed(6)} SOL`, box2X + 24, boxY + 74);
      ctx.fillStyle = '#64748B';
      ctx.font = '13px "JetBrains Mono", monospace';
      ctx.fillText(`≈ $${currentPriceUsd < 0.01 ? currentPriceUsd.toFixed(6) : currentPriceUsd.toFixed(4)} · Holding: ${position.amountTokens.toLocaleString(undefined, { maximumFractionDigits: 2 })} tokens`, box2X + 24, boxY + 102);
    }

    // Footer Watermark & Warning (MANDATORY REQUIREMENT)
    ctx.fillStyle = '#FACC15';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('DEMO TRADING ONLY · NOT REAL PROFITS', width / 2, height - 58);

    ctx.fillStyle = '#64748B';
    ctx.font = '13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`Generated on DEX ON DEMO · ${formattedDate} · Rate: 1 SOL = $${solUsdtPrice.toFixed(2)} USDT · https://t.me/dexondemo`, width / 2, height - 34);
    ctx.textAlign = 'left';

  }, [position, theme, cardCurrency, isProfit, pnlPercent, pnlSol, currentPriceUsd, currentPriceSol, user, formattedDate, solUsdtPrice]);

  // 1. DOWNLOAD BUTTON HANDLER
  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const imageUri = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `DEX_ON_DEMO_${position.tokenSymbol}_${pnlPercent >= 0 ? 'PROFIT' : 'LOSS'}_${Math.abs(pnlPercent).toFixed(0)}pct.png`;
      link.href = imageUri;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      addToast('success', 'Image Downloaded', `Saved ${position.tokenSymbol} PNL PNG image.`);
    } catch {
      addToast('error', 'Download Failed', 'Could not export canvas image.');
    }
  };

  // 2. SHARE IMAGE BUTTON HANDLER (NATIVE SHARING OPTIONS)
  const handleShareImage = async () => {
    const canvas = canvasRef.current;
    const shareText = `🚀 Simulated ${isProfit ? '+' : ''}${pnlPercent.toFixed(1)}% on $${position.tokenSymbol} with DEX ON DEMO! Trade Solana memecoins with 100 Virtual SOL: https://t.me/dexondemo`;

    if (canvas && navigator.share) {
      try {
        const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/png'));
        if (blob && navigator.canShare) {
          const file = new File([blob], `DEX_ON_DEMO_${position.tokenSymbol}_PNL.png`, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `DEX ON DEMO - ${position.tokenSymbol} PNL`,
              text: shareText,
              files: [file],
            });
            addToast('success', 'Shared Successfully', 'PNL image shared via device.');
            return;
          }
        }

        // Native text/URL share fallback
        await navigator.share({
          title: `DEX ON DEMO - ${position.tokenSymbol} PNL`,
          text: shareText,
          url: 'https://t.me/dexondemo',
        });
        addToast('success', 'Shared Successfully', 'Trade details shared.');
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return; // User closed share sheet
      }
    }

    // Clipboard fallback
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      addToast('info', 'Share Text Copied', t('copiedShareLink'));
      setTimeout(() => setCopied(false), 2500);
    } catch {
      addToast('info', 'Share Text', shareText);
    }
  };

  // 3. TELEGRAM BUTTON HANDLER
  const handleTelegramShare = () => {
    const shareText = `🚀 Check out my simulated trade on DEX ON DEMO! ${isProfit ? '+' : ''}${pnlPercent.toFixed(1)}% on $${position.tokenSymbol}! Trade Solana DEX on demo mode:`;
    const tgUrl = `https://t.me/share/url?url=${encodeURIComponent('https://t.me/dexondemo')}&text=${encodeURIComponent(shareText)}`;
    window.open(tgUrl, '_blank', 'noopener,noreferrer');
    addToast('info', 'Opening Telegram', 'Sharing to Telegram community...');
  };

  // 4. TWITTER / X BUTTON HANDLER
  const handleTwitterShare = () => {
    const tweetText = `Simulated ${isProfit ? '+' : ''}${pnlPercent.toFixed(1)}% on $${position.tokenSymbol} with DEX ON DEMO! ⚡ Trade Solana tokens risk-free with 100 Virtual SOL. #Solana #DEX #Trading`;
    const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent('https://t.me/dexondemo')}`;
    window.open(tweetUrl, '_blank', 'noopener,noreferrer');
    addToast('info', 'Opening Twitter / X', 'Sharing post to Twitter / X...');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-[#0D1527] border border-slate-700/80 rounded-2xl sm:rounded-3xl shadow-2xl p-4 sm:p-6 my-6 max-h-[92vh] flex flex-col justify-between overflow-y-auto">
        
        {/* Modal Top Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-cyan-400" />
            <h3 className="text-base sm:text-lg font-bold text-white">
              {t('pnlCardTitle')} · ${position.tokenSymbol}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Currency & Theme Pickers */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mt-3 mb-3 shrink-0">
          {/* Currency Toggle */}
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
        <div className="w-full aspect-[16/9] rounded-xl sm:rounded-2xl overflow-hidden border border-slate-800 bg-[#070B14] shadow-inner flex items-center justify-center shrink-0">
          <canvas
            ref={canvasRef}
            className="w-full h-full object-contain"
          />
        </div>

        {/* Mandatory Disclaimer */}
        <div className="flex items-center justify-center gap-1.5 mt-2.5 text-[11px] font-mono text-amber-300 font-bold bg-amber-500/10 py-1.5 px-3 rounded-lg border border-amber-500/20 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{t('cardDisclaimer')}</span>
        </div>

        {/* ========================================================================= */}
        {/* 5 FUNCTIONAL ACTION BUTTONS (SPECIFIC REQUIREMENT 4)                       */}
        {/* Download · Share Image · Telegram · Twitter / X · Close                   */}
        {/* ========================================================================= */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-4 shrink-0">
          
          {/* 1. Download Button */}
          <button
            onClick={handleDownload}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold text-xs text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] hover:brightness-110 active:scale-[0.98] transition-all shadow-md shadow-cyan-500/20 min-h-[44px]"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{t('downloadPng')}</span>
          </button>

          {/* 2. Share Image Button */}
          <button
            onClick={handleShareImage}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold text-xs text-cyan-200 bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/40 active:scale-[0.98] transition-all min-h-[44px]"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400 shrink-0" /> : <Share2 className="w-4 h-4 text-cyan-400 shrink-0" />}
            <span>{copied ? 'Copied!' : t('shareCardBtn')}</span>
          </button>

          {/* 3. Telegram Button */}
          <button
            onClick={handleTelegramShare}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold text-xs text-white bg-[#0088cc]/20 hover:bg-[#0088cc]/30 border border-[#0088cc]/50 active:scale-[0.98] transition-all min-h-[44px]"
          >
            <Send className="w-3.5 h-3.5 text-[#0088cc] shrink-0" />
            <span>{t('shareTelegram')}</span>
          </button>

          {/* 4. Twitter / X Button */}
          <button
            onClick={handleTwitterShare}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold text-xs text-slate-200 bg-[#070B14] hover:bg-[#111C35] border border-slate-700 active:scale-[0.98] transition-all min-h-[44px]"
          >
            <Twitter className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span>{t('shareTwitter')}</span>
          </button>

          {/* 5. Close Button */}
          <button
            onClick={onClose}
            className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold text-xs text-slate-400 hover:text-white bg-[#070B14] hover:bg-slate-800 border border-slate-800 active:scale-[0.98] transition-all min-h-[44px]"
          >
            <X className="w-4 h-4 shrink-0" />
            <span>{t('close')}</span>
          </button>

        </div>

      </div>
    </div>
  );
};
