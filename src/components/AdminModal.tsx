import React, { useState } from 'react';
import { X, Shield, Lock, Megaphone, RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const AdminModal: React.FC = () => {
  const { adminModalOpen, setAdminModalOpen, addAnnouncement, resetSimulator, t, addToast } = useApp();
  const [pin, setPin] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Broadcast announcement form
  const [titleEn, setTitleEn] = useState('');
  const [titleHa, setTitleHa] = useState('');
  const [contentEn, setContentEn] = useState('');
  const [contentHa, setContentHa] = useState('');

  if (!adminModalOpen) return null;

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    // Default PIN: admin123 or 8888
    if (pin === 'admin123' || pin === '8888' || pin === 'solana') {
      setAuthenticated(true);
      setError(null);
      addToast('success', 'Admin Access Granted', 'Authorized admin session active.');
    } else {
      setError('Invalid Admin PIN. (Hint: admin123)');
    }
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleEn || !contentEn) return;
    addAnnouncement(
      titleEn,
      titleHa || titleEn,
      contentEn,
      contentHa || contentEn
    );
    setTitleEn('');
    setTitleHa('');
    setContentEn('');
    setContentHa('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-lg bg-[#0D1527] border border-purple-500/30 rounded-2xl shadow-2xl p-5 sm:p-6 my-8">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-purple-400" />
            <h3 className="text-base sm:text-lg font-bold text-white">
              {t('adminTitle')}
            </h3>
          </div>
          <button
            onClick={() => setAdminModalOpen(false)}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!authenticated ? (
          <form onSubmit={handleVerifyPin} className="mt-6 space-y-4">
            <div className="p-4 bg-purple-950/20 border border-purple-500/20 rounded-xl text-center">
              <Lock className="w-8 h-8 text-purple-400 mx-auto mb-2" />
              <p className="text-xs text-purple-200 font-medium">
                {t('adminPinPrompt')}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">Default development PIN: <code className="text-cyan-400 font-mono">admin123</code></p>
            </div>

            {error && (
              <p className="text-xs text-rose-400 text-center font-medium">{error}</p>
            )}

            <div>
              <input
                type="password"
                required
                value={pin}
                onChange={e => setPin(e.target.value)}
                placeholder={t('adminPinPlaceholder')}
                className="w-full bg-[#070B14] border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 text-center font-mono focus:outline-none focus:border-purple-400"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl font-bold text-xs text-white bg-purple-600 hover:bg-purple-500 active:scale-95 transition-all shadow-md shadow-purple-600/30 min-h-[44px]"
            >
              Verify Credentials
            </button>
          </form>
        ) : (
          <div className="mt-4 space-y-5">
            
            <div className="flex items-center gap-2 p-2.5 bg-emerald-950/30 border border-emerald-500/30 rounded-xl text-xs text-emerald-300 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{t('adminAccessGranted')}</span>
            </div>

            {/* Broadcast Announcement */}
            <div className="p-4 bg-[#070B14] border border-slate-800 rounded-xl">
              <div className="flex items-center gap-2 mb-3">
                <Megaphone className="w-4 h-4 text-cyan-400" />
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                  {t('broadcastAnnouncement')}
                </h4>
              </div>

              <form onSubmit={handlePublish} className="space-y-3">
                <input
                  type="text"
                  required
                  placeholder={t('announcementTitle')}
                  value={titleEn}
                  onChange={e => setTitleEn(e.target.value)}
                  className="w-full bg-[#0D1527] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                />

                <input
                  type="text"
                  placeholder={t('announcementTitleHa')}
                  value={titleHa}
                  onChange={e => setTitleHa(e.target.value)}
                  className="w-full bg-[#0D1527] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                />

                <textarea
                  required
                  rows={2}
                  placeholder={t('announcementContent')}
                  value={contentEn}
                  onChange={e => setContentEn(e.target.value)}
                  className="w-full bg-[#0D1527] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400 resize-none"
                />

                <textarea
                  rows={2}
                  placeholder={t('announcementContentHa')}
                  value={contentHa}
                  onChange={e => setContentHa(e.target.value)}
                  className="w-full bg-[#0D1527] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400 resize-none"
                />

                <button
                  type="submit"
                  className="w-full py-2 bg-gradient-to-r from-cyan-500 to-[#00FFA3] text-slate-950 font-bold text-xs rounded-lg hover:brightness-110 transition-all min-h-[38px]"
                >
                  {t('publishBtn')}
                </button>
              </form>
            </div>

            {/* Danger Zone: Reset State */}
            <div className="p-4 bg-rose-950/20 border border-rose-500/30 rounded-xl">
              <div className="flex items-center gap-2 mb-2 text-rose-300 text-xs font-bold">
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                <span>Danger Zone: Simulator Reset</span>
              </div>
              <p className="text-[11px] text-slate-400 mb-3">
                {t('resetPoolConfirm')}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (confirm(t('resetPoolConfirm'))) {
                    resetSimulator();
                  }
                }}
                className="w-full py-2 bg-rose-600/80 hover:bg-rose-600 text-white font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 min-h-[38px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('resetPoolBtn')}</span>
              </button>
            </div>

          </div>
        )}

      </div>
    </div>
  );
};
