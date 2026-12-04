import React, { useRef, useState, useEffect } from 'react';
import {
  X,
  Download,
  Share2,
  Check,
  Send,
  Twitter,
} from 'lucide-react';
import { Position, Currency } from '../types';
import { useApp } from '../context/AppContext';

interface ShareablePnlModalProps {
  position: Position;
  onClose: () => void;
}

function formatPriceValue(val: number, curr: Currency): string {
  if (!Number.isFinite(val) || val <= 0) {
    return curr === 'USDT' ? '$0.0000' : '0.0000 SOL';
  }
  if (curr === 'USDT') {
    if (val < 0.0001) return `$${val.toFixed(8)}`;
    if (val < 0.01) return `$${val.toFixed(6)}`;
    if (val < 1) return `$${val.toFixed(4)}`;
    return `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  } else {
    if (val < 0.00001) return `${val.toFixed(9)} SOL`;
    if (val < 0.001) return `${val.toFixed(7)} SOL`;
    if (val < 1) return `${val.toFixed(5)} SOL`;
    return `${val.toFixed(4)} SOL`;
  }
}

export const ShareablePnlModal: React.FC<ShareablePnlModalProps> = ({ position, onClose }) => {
  const { getTokenPrice, currency, solUsdtPrice, t, addToast } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cardCurrency, setCardCurrency] = useState<Currency>(currency);
  const [copied, setCopied] = useState(false);
  const [loadedLogo, setLoadedLogo] = useState<HTMLImageElement | null>(null);
  const [loadedAppIcon, setLoadedAppIcon] = useState<HTMLImageElement | null>(null);

  const priceInfo = getTokenPrice(position.tokenAddress) || {
    priceSol: position.entryPriceSol,
    priceUsd: position.entryPriceUsd,
  };

  const currentPriceSol = position.status === 'closed'
    ? (position.closePriceSol || position.entryPriceSol)
    : priceInfo.priceSol;

  const entryPriceUsd = position.entryPriceUsd > 0
    ? position.entryPriceUsd
    : position.entryPriceSol * solUsdtPrice;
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

  // Preload token logo & same-origin app icon safely for CORS-clean canvas export
  useEffect(() => {
    let active = true;

    const appImg = new Image();
    appImg.onload = () => {
      if (active) setLoadedAppIcon(appImg);
    };
    appImg.src = '/app-icon.png';

    if (position.tokenLogo) {
      const tokenImg = new Image();
      tokenImg.crossOrigin = 'anonymous';
      tokenImg.onload = () => {
        if (active) setLoadedLogo(tokenImg);
      };
      tokenImg.onerror = () => {
        if (active) setLoadedLogo(null);
      };
      tokenImg.src = position.tokenLogo;
    } else {
      setLoadedLogo(null);
    }

    return () => {
      active = false;
    };
  }, [position.tokenLogo]);

  // Render High-DPI Centered PNL Card matching exact dark navy/black + glowing neon green border layout
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 900;
    const height = 1080;
    canvas.width = width;
    canvas.height = height;

    const centerX = width / 2;

    // 1. Outer Dark Black Backdrop
    ctx.fillStyle = '#03060D';
    ctx.fillRect(0, 0, width, height);

    // 2. Main Card Container with Dark Navy & Black Gradient + Glowing Neon Green Border
    const pad = 28;
    const cardX = pad;
    const cardY = pad;
    const cardW = width - pad * 2;
    const cardH = height - pad * 2;
    const cardRadius = 38;

    const bgGrad = ctx.createLinearGradient(0, cardY, 0, cardY + cardH);
    bgGrad.addColorStop(0, '#0B162C');
    bgGrad.addColorStop(0.45, '#070E1D');
    bgGrad.addColorStop(1, '#03050A');

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, cardRadius);
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Soft ambient radial glow behind center PNL
    ctx.clip();
    const centerGlow = ctx.createRadialGradient(centerX, 490, 20, centerX, 490, 360);
    centerGlow.addColorStop(0, isProfit ? 'rgba(0, 255, 163, 0.14)' : 'rgba(244, 63, 94, 0.12)');
    centerGlow.addColorStop(0.6, 'rgba(0, 240, 255, 0.04)');
    centerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.restore();

    // Glowing Neon Green Border
    ctx.save();
    ctx.shadowColor = '#00FFA3';
    ctx.shadowBlur = 24;
    ctx.strokeStyle = '#00FFA3';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, cardRadius);
    ctx.stroke();
    ctx.restore();

    // Subtle crisp inner highlight border
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 255, 163, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(cardX + 10, cardY + 10, cardW - 20, cardH - 20, cardRadius - 8);
    ctx.stroke();
    ctx.restore();

    // 3. TOP BRANDING: DEX ON DEMO centered at top
    const brandY = 104;
    if (loadedAppIcon) {
      const iconSize = 42;
      const totalBrandWidth = 268;
      const startX = centerX - totalBrandWidth / 2;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(startX, brandY - 31, iconSize, iconSize, 10);
      ctx.clip();
      ctx.drawImage(loadedAppIcon, startX, brandY - 31, iconSize, iconSize);
      ctx.restore();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 32px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('DEX ON DEMO', startX + iconSize + 14, brandY);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 34px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DEX ON DEMO', centerX, brandY);
    }

    // Subtle divider under brand
    const divGrad = ctx.createLinearGradient(140, 0, width - 140, 0);
    divGrad.addColorStop(0, 'rgba(0, 255, 163, 0)');
    divGrad.addColorStop(0.5, 'rgba(0, 255, 163, 0.35)');
    divGrad.addColorStop(1, 'rgba(0, 255, 163, 0)');
    ctx.strokeStyle = divGrad;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(140, 140);
    ctx.lineTo(width - 140, 140);
    ctx.stroke();

    // 4. CENTERED TOKEN LOGO & TOKEN NAME
    const logoCenterY = 236;
    const logoRadius = 56;

    // Neon ring around token logo
    ctx.save();
    ctx.shadowColor = 'rgba(0, 255, 163, 0.45)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(centerX, logoCenterY, logoRadius + 4, 0, Math.PI * 2);
    ctx.fillStyle = '#0B172A';
    ctx.fill();
    ctx.strokeStyle = '#00FFA3';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    if (loadedLogo) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(centerX, logoCenterY, logoRadius, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(
        loadedLogo,
        centerX - logoRadius,
        logoCenterY - logoRadius,
        logoRadius * 2,
        logoRadius * 2
      );
      ctx.restore();
    } else {
      // Fallback monogram emblem if remote image blocks CORS
      ctx.save();
      ctx.beginPath();
      ctx.arc(centerX, logoCenterY, logoRadius, 0, Math.PI * 2);
      const tokenBg = ctx.createLinearGradient(
        centerX - logoRadius,
        logoCenterY - logoRadius,
        centerX + logoRadius,
        logoCenterY + logoRadius
      );
      tokenBg.addColorStop(0, '#0F2544');
      tokenBg.addColorStop(1, '#071426');
      ctx.fillStyle = tokenBg;
      ctx.fill();
      ctx.fillStyle = '#00FFA3';
      ctx.font = '900 34px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(position.tokenSymbol.slice(0, 4).toUpperCase(), centerX, logoCenterY);
      ctx.restore();
    }

    // Token Name & Symbol centered underneath logo
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 36px "Plus Jakarta Sans", sans-serif';
    const displayTitle = position.tokenName && position.tokenName !== position.tokenSymbol
      ? `${position.tokenName} ($${position.tokenSymbol})`
      : `$${position.tokenSymbol}`;
    const trimmedTitle = displayTitle.length > 26 ? `${displayTitle.slice(0, 24)}...` : displayTitle;
    ctx.fillText(trimmedTitle, centerX, 344);

    // 5. HERO CENTER: LARGE PNL PERCENTAGE & AMOUNT DIRECTLY UNDERNEATH
    const pnlColor = isProfit ? '#00FFA3' : '#F43F5E';
    const pnlSign = isProfit ? '+' : '';
    const pnlPctText = `${pnlSign}${pnlPercent.toFixed(2)}%`;

    ctx.save();
    ctx.shadowColor = isProfit ? 'rgba(0, 255, 163, 0.45)' : 'rgba(244, 63, 94, 0.45)';
    ctx.shadowBlur = 28;
    ctx.fillStyle = pnlColor;
    ctx.font = '900 112px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pnlPctText, centerX, 494);
    ctx.restore();

    // PNL Amount directly underneath percentage in selected currency (SOL or USDT)
    let pnlAmountText = '';
    if (cardCurrency === 'USDT') {
      const pnlUsdt = pnlSol * solUsdtPrice;
      const usdtSign = pnlUsdt >= 0 ? '+' : '-';
      pnlAmountText = `${usdtSign}$${Math.abs(pnlUsdt).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} USDT`;
    } else {
      const solSign = pnlSol >= 0 ? '+' : '-';
      pnlAmountText = `${solSign}${Math.abs(pnlSol).toFixed(3)} SOL`;
    }

    ctx.fillStyle = isProfit ? '#A7F3D0' : '#FECDD3';
    ctx.font = '800 40px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(pnlAmountText, centerX, 562);

    // 6. TWO SIDE-BY-SIDE BOXES: ENTRY PRICE AND CURRENT PRICE
    const boxY = 650;
    const boxH = 176;
    const gap = 24;
    const sidePad = 68;
    const boxW = (width - sidePad * 2 - gap) / 2;
    const box1X = sidePad;
    const box2X = sidePad + boxW + gap;

    // Box 1: ENTRY PRICE
    ctx.save();
    ctx.fillStyle = 'rgba(11, 20, 38, 0.92)';
    ctx.beginPath();
    ctx.roundRect(box1X, boxY, boxW, boxH, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 17px "JetBrains Mono", monospace';
    ctx.fillText('ENTRY PRICE', box1X + boxW / 2, boxY + 56);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 28px "JetBrains Mono", monospace';
    const entryValText = cardCurrency === 'USDT'
      ? formatPriceValue(entryPriceUsd, 'USDT')
      : formatPriceValue(position.entryPriceSol, 'SOL');
    ctx.fillText(entryValText, box1X + boxW / 2, boxY + 114);

    // Box 2: CURRENT PRICE
    ctx.save();
    ctx.fillStyle = 'rgba(11, 20, 38, 0.92)';
    ctx.beginPath();
    ctx.roundRect(box2X, boxY, boxW, boxH, 22);
    ctx.fill();
    ctx.strokeStyle = isProfit ? 'rgba(0, 255, 163, 0.45)' : 'rgba(244, 63, 94, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 17px "JetBrains Mono", monospace';
    ctx.fillText('CURRENT PRICE', box2X + boxW / 2, boxY + 56);

    ctx.fillStyle = isProfit ? '#00FFA3' : '#F43F5E';
    ctx.font = '800 28px "JetBrains Mono", monospace';
    const currentValText = cardCurrency === 'USDT'
      ? formatPriceValue(currentPriceUsd, 'USDT')
      : formatPriceValue(currentPriceSol, 'SOL');
    ctx.fillText(currentValText, box2X + boxW / 2, boxY + 114);

    // 7. BOTTOM FOOTER: Disclaimer & Generation Date
    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748B';
    ctx.font = '600 17px "JetBrains Mono", monospace';
    ctx.fillText('DEMO TRADING ONLY · NOT REAL PROFITS', centerX, height - 122);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(formattedDate, centerX, height - 80);

    ctx.textAlign = 'left';
  }, [
    position,
    cardCurrency,
    isProfit,
    pnlPercent,
    pnlSol,
    entryPriceUsd,
    currentPriceUsd,
    currentPriceSol,
    formattedDate,
    solUsdtPrice,
    loadedLogo,
    loadedAppIcon,
  ]);

  // 1. DOWNLOAD BUTTON HANDLER
  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const imageUri = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `DEX_ON_DEMO_${position.tokenSymbol}_${cardCurrency}_${pnlPercent >= 0 ? 'PROFIT' : 'LOSS'}.png`;
      link.href = imageUri;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      addToast('success', 'Image Downloaded', `Saved ${position.tokenSymbol} PNL PNG image.`);
    } catch {
      addToast('error', 'Download Failed', 'Could not export canvas image.');
    }
  };

  // 2. SHARE IMAGE BUTTON HANDLER (NATIVE SHARING ON MOBILE)
  const handleShareImage = async () => {
    const canvas = canvasRef.current;
    const shareText = `Simulated ${isProfit ? '+' : ''}${pnlPercent.toFixed(2)}% on $${position.tokenSymbol} with DEX ON DEMO!`;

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

        await navigator.share({
          title: `DEX ON DEMO - ${position.tokenSymbol} PNL`,
          text: shareText,
          url: 'https://t.me/dextrading01',
        });
        addToast('success', 'Shared Successfully', 'Trade details shared.');
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText} https://t.me/dextrading01`);
      setCopied(true);
      addToast('info', 'Share Text Copied', t('copiedShareLink'));
      setTimeout(() => setCopied(false), 2500);
    } catch {
      addToast('info', 'Share Text', shareText);
    }
  };

  // 3. TELEGRAM BUTTON HANDLER
  const handleTelegramShare = () => {
    const shareText = `Check out my simulated trade on DEX ON DEMO! ${isProfit ? '+' : ''}${pnlPercent.toFixed(2)}% on $${position.tokenSymbol}!`;
    const tgUrl = `https://t.me/share/url?url=${encodeURIComponent('https://t.me/dextrading01')}&text=${encodeURIComponent(shareText)}`;
    window.open(tgUrl, '_blank', 'noopener,noreferrer');
    addToast('info', 'Opening Telegram', 'Sharing to Telegram...');
  };

  // 4. TWITTER / X BUTTON HANDLER
  const handleTwitterShare = () => {
    const tweetText = `Simulated ${isProfit ? '+' : ''}${pnlPercent.toFixed(2)}% on $${position.tokenSymbol} with DEX ON DEMO! #Solana #DEX #Trading`;
    const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent('https://t.me/dextrading01')}`;
    window.open(tweetUrl, '_blank', 'noopener,noreferrer');
    addToast('info', 'Opening Twitter / X', 'Sharing post to Twitter / X...');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md overflow-y-auto overflow-x-hidden"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md bg-[#0A1120] border border-slate-800 rounded-3xl shadow-2xl p-4 sm:p-5 my-auto flex flex-col gap-3.5 max-h-[95vh] overflow-y-auto overflow-x-hidden">
        {/* Top Row: Currency Switch (outside generated card) + Close Icon */}
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-400">Currency:</span>
            <div className="inline-flex items-center bg-[#060B14] p-0.5 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setCardCurrency('SOL')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all min-h-[34px] ${
                  cardCurrency === 'SOL'
                    ? 'bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-black shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                SOL
              </button>
              <button
                type="button"
                onClick={() => setCardCurrency('USDT')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all min-h-[34px] ${
                  cardCurrency === 'USDT'
                    ? 'bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-black shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                USDT
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl bg-[#060B14] hover:bg-slate-800 border border-slate-800 transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Large Centered Generated PNL Card Canvas */}
        <div className="w-full flex items-center justify-center shrink-0">
          <canvas
            ref={canvasRef}
            className="w-full max-w-[380px] aspect-[5/6] rounded-2xl shadow-2xl shadow-[#00FFA3]/10 block"
          />
        </div>

        {/* 5 Action Buttons Underneath */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 shrink-0">
          {/* 1. Download */}
          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold text-xs text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] hover:brightness-110 active:scale-[0.98] transition-all shadow-md shadow-cyan-500/20 min-h-[44px]"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{t('downloadPng')}</span>
          </button>

          {/* 2. Share Image */}
          <button
            type="button"
            onClick={handleShareImage}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold text-xs text-cyan-200 bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/40 active:scale-[0.98] transition-all min-h-[44px]"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400 shrink-0" /> : <Share2 className="w-4 h-4 text-cyan-400 shrink-0" />}
            <span>{copied ? 'Copied!' : t('shareCardBtn')}</span>
          </button>

          {/* 3. Telegram */}
          <button
            type="button"
            onClick={handleTelegramShare}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold text-xs text-white bg-[#0088cc]/20 hover:bg-[#0088cc]/30 border border-[#0088cc]/50 active:scale-[0.98] transition-all min-h-[44px]"
          >
            <Send className="w-3.5 h-3.5 text-[#0088cc] shrink-0" />
            <span>{t('shareTelegram')}</span>
          </button>

          {/* 4. Twitter / X */}
          <button
            type="button"
            onClick={handleTwitterShare}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold text-xs text-slate-200 bg-[#060B14] hover:bg-[#111C35] border border-slate-700 active:scale-[0.98] transition-all min-h-[44px]"
          >
            <Twitter className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span>{t('shareTwitter')}</span>
          </button>

          {/* 5. Close */}
          <button
            type="button"
            onClick={onClose}
            className="col-span-2 sm:col-span-2 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold text-xs text-slate-300 hover:text-white bg-[#060B14] hover:bg-slate-800 border border-slate-800 active:scale-[0.98] transition-all min-h-[44px]"
          >
            <X className="w-4 h-4 shrink-0" />
            <span>{t('close')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
