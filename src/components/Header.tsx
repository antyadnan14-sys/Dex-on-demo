import React from 'react';
import {
  Send,
  Users,
  Shield,
  LogOut,
  LogIn,
  Coins,
  Globe,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const Header: React.FC = () => {
  const {
    user,
    wallet,
    language,
    setLanguage,
    currency,
    setCurrency,
    solUsdtPrice,
    formatCurrency,
    t,
    setAuthModalOpen,
    setReferralModalOpen,
    setAdminModalOpen,
    signOut,
    claimFaucet,
    setActiveTab,
  } = useApp();

  return (
    <header className="sticky top-0 z-40 bg-[#070B14]/90 backdrop-blur-md border-b border-slate-800/80 px-3 sm:px-6 py-2.5">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
        
        {/* Zone 1: Brand Wordmark & Solana Tag */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2 text-left group"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-400 to-[#00FFA3] flex items-center justify-center p-0.5 shadow-md shadow-cyan-500/20 group-hover:scale-105 transition-transform">
              <div className="w-full h-full bg-[#070B14] rounded-[6px] flex items-center justify-center">
                <TrendingUp className="w-4 h-4 text-[#00FFA3]" />
              </div>
            </div>
            <div>
              <span className="text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-1.5">
                <span>DEX ON DEMO</span>
                <span className="text-[10px] font-mono font-bold text-cyan-400 px-1 py-0.2 bg-cyan-950/60 rounded border border-cyan-800/50">
                  {currency}
                </span>
              </span>
            </div>
          </button>
        </div>

        {/* Zone 2: Middle Quick Stats & Live Rate (Desktop) */}
        <div className="hidden lg:flex items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D1527] border border-slate-800">
            <Coins className="w-3.5 h-3.5 text-[#00FFA3]" />
            <span className="text-slate-400">{t('demoBalance')}:</span>
            <span className="font-mono font-bold text-white tabular-nums">
              {formatCurrency(wallet.virtualSolBalance)}
            </span>
            <button
              onClick={claimFaucet}
              title="Claim +20 Virtual SOL"
              className="ml-1 text-[10px] text-cyan-400 hover:text-cyan-300 font-semibold px-1.5 py-0.5 bg-cyan-950/70 hover:bg-cyan-900/70 rounded transition-colors"
            >
              +20 SOL
            </button>
          </div>

          {/* Live Rate Feed */}
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0D1527] border border-slate-800 text-[11px] font-mono">
            <span className="text-slate-400">1 SOL:</span>
            <span className="text-[#00FFA3] font-bold tabular-nums">${solUsdtPrice.toFixed(2)} USDT</span>
          </div>

          <a
            href="https://t.me/dexondemo"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200 transition-colors"
          >
            <Send className="w-3.5 h-3.5 text-cyan-400" />
            <span>{t('telegramHandle')}</span>
          </a>
        </div>

        {/* Zone 3: Actions & Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* CURRENCY SELECTOR [ SOL ] [ USDT ] */}
          <div className="flex items-center bg-[#0D1527] border border-cyan-500/30 rounded-lg p-0.5 shadow-sm">
            <button
              onClick={() => setCurrency('SOL')}
              className={`px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-mono font-bold rounded min-h-[32px] transition-all ${
                currency === 'SOL'
                  ? 'bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-black shadow-md shadow-cyan-500/20'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Display values in SOL"
            >
              SOL
            </button>
            <button
              onClick={() => setCurrency('USDT')}
              className={`px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-mono font-bold rounded min-h-[32px] transition-all ${
                currency === 'USDT'
                  ? 'bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-black shadow-md shadow-cyan-500/20'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Display values in USDT"
            >
              USDT
            </button>
          </div>

          {/* Official Telegram Link (Always visible & responsive) */}
          <a
            href="https://t.me/dexondemo"
            target="_blank"
            rel="noopener noreferrer"
            title="Join Telegram: @dexondemo"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-cyan-400 hover:text-white bg-[#0088cc]/15 hover:bg-[#0088cc]/30 border border-[#0088cc]/40 rounded-lg transition-all min-h-[38px]"
          >
            <Send className="w-4 h-4 text-[#00f0ff] shrink-0" />
            <span className="hidden sm:inline">Telegram</span>
          </a>

          {/* Language Switcher (EN / HA) */}
          <div className="flex items-center bg-[#0D1527] border border-slate-800 rounded-lg p-0.5">
            <button
              onClick={() => setLanguage('en')}
              className={`px-2 py-1 text-[11px] font-bold rounded min-h-[32px] transition-colors ${
                language === 'en'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="English"
            >
              EN
            </button>
            <button
              onClick={() => setLanguage('ha')}
              className={`px-2 py-1 text-[11px] font-bold rounded min-h-[32px] transition-colors ${
                language === 'ha'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Hausa"
            >
              HA
            </button>
          </div>

          {/* Referral Button */}
          <button
            onClick={() => setReferralModalOpen(true)}
            title={t('referral')}
            className="p-2 sm:px-2.5 sm:py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-[#0D1527] hover:bg-[#111C35] border border-slate-800 rounded-lg transition-colors flex items-center gap-1 min-h-[38px]"
          >
            <Users className="w-4 h-4 text-[#00FFA3]" />
            <span className="hidden md:inline">{t('referral')}</span>
          </button>

          {/* Admin Button */}
          <button
            onClick={() => setAdminModalOpen(true)}
            title={t('admin')}
            className="p-2 sm:px-2.5 sm:py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-[#0D1527] hover:bg-[#111C35] border border-slate-800 rounded-lg transition-colors flex items-center gap-1 min-h-[38px]"
          >
            <Shield className="w-4 h-4 text-purple-400" />
            <span className="hidden md:inline">{t('admin')}</span>
          </button>

          {/* User Account / Auth */}
          {user ? (
            <div className="flex items-center gap-1.5">
              <div
                onClick={() => setAuthModalOpen(true)}
                className="cursor-pointer flex items-center gap-2 pl-2 pr-2.5 py-1 bg-[#0D1527] border border-slate-800 rounded-lg hover:border-slate-700 transition-colors"
                title={`Logged in as ${user.username}`}
              >
                <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-cyan-500 to-[#00FFA3] flex items-center justify-center text-[10px] font-black text-slate-950">
                  {user.username.charAt(0).toUpperCase()}
                </div>
                <span className="text-xs font-medium text-slate-200 max-w-[90px] truncate hidden sm:inline">
                  {user.username}
                </span>
              </div>
              <button
                onClick={signOut}
                title={t('logout')}
                className="p-2 text-slate-400 hover:text-rose-400 bg-[#0D1527] hover:bg-[#1A121D] border border-slate-800 rounded-lg transition-colors min-h-[38px]"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setAuthModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] rounded-lg shadow-sm hover:brightness-110 transition-all min-h-[38px]"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t('login')}</span>
            </button>
          )}

        </div>
      </div>
    </header>
  );
};
