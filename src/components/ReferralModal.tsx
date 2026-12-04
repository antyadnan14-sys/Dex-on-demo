import React, { useState } from 'react';
import { X, Copy, Check, Users, Gift, Share2, Award, Send } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ReferralModal: React.FC = () => {
  const { referralModalOpen, setReferralModalOpen, user, t, addToast } = useApp();
  const [copied, setCopied] = useState(false);

  if (!referralModalOpen) return null;

  const referralCode = user?.referralCode || 'DOD-SOL-1001';
  const referralLink = `${window.location.origin}?ref=${referralCode}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    addToast('success', t('copyLink'), t('copiedLink'));
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-md bg-[#0D1527] border border-slate-700 rounded-2xl shadow-2xl p-5 sm:p-6">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-[#00FFA3]" />
            <h3 className="text-base sm:text-lg font-bold text-white">
              {t('referralTitle')}
            </h3>
          </div>
          <button
            onClick={() => setReferralModalOpen(false)}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-300 mt-3 leading-relaxed">
          {t('referralSub')}
        </p>

        {/* Stats Row */}
        <div className="grid grid-cols-2 gap-3 mt-4">
          <div className="p-3 bg-[#070B14] border border-slate-800 rounded-xl">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Users className="w-3.5 h-3.5 text-cyan-400" />
              <span>{t('invitedCount')}</span>
            </div>
            <p className="text-xl font-bold font-mono text-white mt-1">7 Traders</p>
          </div>
          <div className="p-3 bg-[#070B14] border border-slate-800 rounded-xl">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Award className="w-3.5 h-3.5 text-[#00FFA3]" />
              <span>{t('referralBonus')}</span>
            </div>
            <p className="text-xl font-bold font-mono text-[#00FFA3] mt-1">+35.0 SOL</p>
          </div>
        </div>

        {/* Referral Code Box */}
        <div className="mt-4 p-3.5 bg-[#070B14] border border-slate-800 rounded-xl space-y-2">
          <label className="text-xs font-semibold text-slate-400">
            {t('yourReferralCode')}
          </label>
          <div className="flex items-center justify-between bg-[#0D1527] px-3 py-2 rounded-lg border border-slate-700">
            <span className="font-mono font-bold text-sm text-cyan-400 tracking-wider">
              {referralCode}
            </span>
          </div>

          <label className="text-xs font-semibold text-slate-400 pt-1 block">
            {t('yourReferralLink')}
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={referralLink}
              className="flex-1 bg-[#0D1527] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-300 select-all"
            />
            <button
              onClick={handleCopyLink}
              className="p-2 sm:px-3 sm:py-2 bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-bold text-xs rounded-lg flex items-center gap-1 min-h-[38px] hover:brightness-110 active:scale-95 transition-all shrink-0"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span className="hidden sm:inline">Copy</span>
            </button>
          </div>
        </div>

        {/* Telegram Community Button inside referral */}
        <a
          href="https://t.me/dextrading01"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl text-xs font-bold text-cyan-300 bg-[#0088cc]/20 hover:bg-[#0088cc]/30 border border-[#0088cc]/50 transition-colors"
        >
          <Send className="w-4 h-4 text-cyan-400" />
          <span>Share in Official Telegram Community</span>
        </a>

      </div>
    </div>
  );
};
