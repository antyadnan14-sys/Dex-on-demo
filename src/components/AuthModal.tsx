import React, { useState } from 'react';
import { X, Lock, User as UserIcon, Mail, Sparkles, ArrowRight, KeyRound } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const AuthModal: React.FC = () => {
  const { authModalOpen, setAuthModalOpen, signUp, signIn, resetPassword, user, t } = useApp();
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>(() => (user ? 'login' : 'signup'));
  const [username, setUsername] = useState(() => user?.username || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'signup') {
        if (!username || !email || !password) {
          setError('All fields are required.');
          return;
        }
        if (password.length < 6) {
          setError('Password must be at least 6 characters.');
          return;
        }
        const res = await signUp(username, email, password);
        if (!res.success) {
          setError(res.error || 'Registration failed.');
        }
      } else if (mode === 'login') {
        if (!username || !password) {
          setError('Please enter your username/email and password.');
          return;
        }
        const res = await signIn(username, password);
        if (!res.success) {
          setError(res.error || 'Login failed.');
        }
      } else if (mode === 'forgot') {
        if (!email || !newPassword) {
          setError('Please enter your email and a new password.');
          return;
        }
        const res = await resetPassword(email, newPassword);
        if (!res.success) {
          setError(res.error || 'Password reset failed.');
        } else {
          setMode('login');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-md bg-[#0D1527] border border-slate-700 rounded-2xl shadow-2xl p-5 sm:p-7">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <img
              src="/app-icon.png"
              alt="DEX ON DEMO"
              className="w-7 h-7 rounded-lg object-cover border border-emerald-500/40 shadow-sm"
            />
            <h3 className="text-base sm:text-lg font-bold text-white">
              {mode === 'signup' ? t('createAccount') : mode === 'login' ? t('signIn') : t('resetPassword')}
            </h3>
          </div>
          <button
            onClick={() => setAuthModalOpen(false)}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Gift Callout */}
        <div className="mt-4 p-3 rounded-xl bg-gradient-to-r from-cyan-950/40 to-emerald-950/40 border border-cyan-500/30 flex items-center gap-2.5">
          <Sparkles className="w-5 h-5 text-[#00FFA3] shrink-0" />
          <p className="text-xs text-cyan-200 font-semibold leading-relaxed">
            {t('initialSolGift')}
          </p>
        </div>

        {/* Error message */}
        {error && (
          <div className="mt-3 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {t('username')}
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  placeholder="e.g. solanaking"
                  className="w-full bg-[#070B14] border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          )}

          {mode === 'login' && (
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {t('username')} or {t('email')}
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  placeholder="Username or Email"
                  className="w-full bg-[#070B14] border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          )}

          {(mode === 'signup' || mode === 'forgot') && (
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {t('email')}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="trader@domain.com"
                  className="w-full bg-[#070B14] border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          )}

          {(mode === 'signup' || mode === 'login') && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-300">
                  {t('password')}
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setMode('forgot');
                    }}
                    className="text-[11px] text-cyan-400 hover:underline"
                  >
                    {t('forgotPassword')}
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#070B14] border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          )}

          {mode === 'forgot' && (
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {t('newPassword')}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="New password"
                  className="w-full bg-[#070B14] border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl font-bold text-xs sm:text-sm text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] hover:brightness-110 active:scale-[0.98] disabled:opacity-60 transition-all flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 min-h-[44px]"
          >
            <span>{mode === 'signup' ? t('createAccount') : mode === 'login' ? t('login') : t('resetPassword')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Toggle between signup / login */}
        <div className="mt-4 pt-3 border-t border-slate-800 text-center">
          {mode === 'signup' ? (
            <button
              onClick={() => {
                setError(null);
                setMode('login');
              }}
              className="text-xs text-slate-400 hover:text-cyan-300"
            >
              {t('alreadyHaveAccount')}
            </button>
          ) : (
            <button
              onClick={() => {
                setError(null);
                setMode('signup');
              }}
              className="text-xs text-slate-400 hover:text-cyan-300"
            >
              {t('needAccount')}
            </button>
          )}
        </div>

      </div>
    </div>
  );
};
