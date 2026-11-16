import React, { useState } from 'react';
import {
  Lock,
  User as UserIcon,
  Mail,
  Sparkles,
  ArrowRight,
  KeyRound,
  ShieldCheck,
  Send,
  Zap,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { WarningBanner } from '../components/WarningBanner';

export const AuthView: React.FC = () => {
  const {
    signUp,
    signIn,
    resetPassword,
    language,
    setLanguage,
    currency,
    setCurrency,
    t,
  } = useApp();

  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'signup') {
        const cleanUser = username.trim();
        const cleanEmail = email.trim();

        if (!cleanUser || !cleanEmail || !password) {
          setError(language === 'ha' ? 'Duk bayanan ana bukatarsu.' : 'All fields are required.');
          return;
        }
        if (cleanUser.length < 3) {
          setError(language === 'ha' ? 'Sunan mai amfani dole ya kai a kalla haruffa 3.' : 'Username must be at least 3 characters.');
          return;
        }
        if (!/^[a-zA-Z0-9_]+$/.test(cleanUser)) {
          setError(language === 'ha' ? 'Sunan mai amfani dole ya kunshi haruffa, lambobi ko _ kawai.' : 'Username can only contain letters, numbers, and underscores.');
          return;
        }
        if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
          setError(language === 'ha' ? 'Shigar da ingantaccen adireshin email.' : 'Please enter a valid email address.');
          return;
        }
        if (password.length < 6) {
          setError(language === 'ha' ? 'Kalmar sirri dole ta kai a kalla haruffa 6.' : 'Password must be at least 6 characters.');
          return;
        }

        const res = await signUp(cleanUser, cleanEmail, password);
        if (!res.success) {
          setError(res.error || (language === 'ha' ? 'An kasa yin rajista.' : 'Registration failed.'));
        }
      } else if (mode === 'login') {
        const cleanId = username.trim();
        if (!cleanId || !password) {
          setError(language === 'ha' ? 'Da fatan a shigar da suna/email da kalmar sirri.' : 'Please enter your username or email and password.');
          return;
        }
        const res = await signIn(cleanId, password);
        if (!res.success) {
          setError(res.error || (language === 'ha' ? 'Sunan mai amfani ko kalmar sirri ba daidai ba ne.' : 'Invalid username/email or password.'));
        }
      } else if (mode === 'forgot') {
        const cleanEmail = email.trim();
        if (!cleanEmail || !newPassword) {
          setError(language === 'ha' ? 'Shigar da email da sabuwar kalmar sirri.' : 'Please enter your email and a new password.');
          return;
        }
        if (newPassword.length < 6) {
          setError(language === 'ha' ? 'Sabuwar kalmar sirri dole ta kai a kalla haruffa 6.' : 'New password must be at least 6 characters.');
          return;
        }
        const res = await resetPassword(cleanEmail, newPassword);
        if (!res.success) {
          setError(res.error || (language === 'ha' ? 'An kasa sabunta kalmar sirri.' : 'Password reset failed.'));
        } else {
          setSuccessMsg(language === 'ha' ? 'An yi nasarar sabunta kalmar sirri! Da fatan a shiga.' : 'Password updated! Please log in with your new password.');
          setMode('login');
          setPassword('');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col font-sans selection:bg-cyan-500/20 selection:text-cyan-300">
      {/* 1. Mandatory Top Disclaimer Banner */}
      <WarningBanner />

      {/* 2. Minimal Top Bar for unauthenticated visitors */}
      <header className="border-b border-slate-800/80 bg-[#070B14]/90 backdrop-blur-md px-4 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl overflow-hidden border border-emerald-500/40 bg-[#070B14] shadow-md shadow-[#00FFA3]/20">
              <img src="/app-icon.png" alt="DEX ON DEMO" className="w-full h-full object-cover" />
            </div>
            <span className="font-black text-base sm:text-lg text-white tracking-tight flex items-center gap-1.5">
              <span>DEX ON DEMO</span>
              <span className="text-[10px] font-mono font-bold text-cyan-400 px-1 py-0.2 bg-cyan-950/60 rounded border border-cyan-800/50">
                {currency}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Currency switch */}
            <div className="flex items-center bg-[#0D1527] border border-cyan-500/30 rounded-lg p-0.5">
              <button
                onClick={() => setCurrency('SOL')}
                className={`px-2 py-1 text-[11px] font-mono font-bold rounded min-h-[30px] transition-all ${
                  currency === 'SOL'
                    ? 'bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-black'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                SOL
              </button>
              <button
                onClick={() => setCurrency('USDT')}
                className={`px-2 py-1 text-[11px] font-mono font-bold rounded min-h-[30px] transition-all ${
                  currency === 'USDT'
                    ? 'bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 font-black'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                USDT
              </button>
            </div>

            {/* Language switch */}
            <div className="flex items-center bg-[#0D1527] border border-slate-800 rounded-lg p-0.5">
              <button
                onClick={() => setLanguage('en')}
                className={`px-2 py-1 text-[11px] font-bold rounded min-h-[30px] transition-colors ${
                  language === 'en'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                onClick={() => setLanguage('ha')}
                className={`px-2 py-1 text-[11px] font-bold rounded min-h-[30px] transition-colors ${
                  language === 'ha'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                HA
              </button>
            </div>

            {/* Official Telegram */}
            <a
              href="https://t.me/dexondemo"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-cyan-400 hover:text-white bg-[#0088cc]/15 border border-[#0088cc]/40 rounded-lg transition-all min-h-[32px]"
            >
              <Send className="w-3.5 h-3.5 text-[#00f0ff]" />
              <span>Telegram</span>
            </a>
          </div>
        </div>
      </header>

      {/* 3. Main Auth Container */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-md">
          {/* Brand Presentation Card */}
          <div className="text-center mb-6">
            <div className="relative inline-block">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 border-emerald-400/50 shadow-xl shadow-[#00FFA3]/20 mx-auto bg-[#070B14]">
                <img src="/app-icon.png" alt="DEX ON DEMO" className="w-full h-full object-cover" />
              </div>
              <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full bg-cyan-500 text-slate-950 font-black text-[9px] uppercase tracking-wider">
                SOL
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-3">
              DEX ON DEMO
            </h1>
            <p className="text-xs sm:text-sm text-cyan-300/80 mt-1 font-medium">
              {language === 'ha'
                ? 'Dandalin Gwajin Cinikin Solana DEX na Farko'
                : 'Solana DEX Trading Simulator · Practice with Zero Risk'}
            </p>
          </div>

          {/* Form Card */}
          <div className="bg-[#0D1527] border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-cyan-950/20 relative overflow-hidden">
            {/* Ambient subtle glow */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-1 bg-gradient-to-r from-transparent via-cyan-400 to-transparent" />

            {/* Mode Selector Tabs */}
            <div className="flex bg-[#070B14] p-1 rounded-2xl border border-slate-800 mb-6">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setSuccessMsg(null);
                  setMode('login');
                }}
                className={`flex-1 py-2 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                  mode === 'login'
                    ? 'bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t('signIn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setSuccessMsg(null);
                  setMode('signup');
                }}
                className={`flex-1 py-2 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                  mode === 'signup'
                    ? 'bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t('createAccount')}
              </button>
            </div>

            {/* Welcome 100 Virtual SOL callout */}
            {mode === 'signup' && (
              <div className="mb-5 p-3 rounded-2xl bg-gradient-to-r from-cyan-950/50 via-emerald-950/50 to-cyan-950/50 border border-emerald-500/40 flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center shrink-0 text-[#00FFA3] mt-0.5">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>100 VIRTUAL SOL Welcome Balance</span>
                  </h4>
                  <p className="text-[11px] text-cyan-200/90 mt-0.5 leading-relaxed">
                    {language === 'ha'
                      ? 'Kowane sabon mai amfani yana samun 100 SOL na gwaji kyauta don fara cinikin Solana memecoins.'
                      : 'Every new trader receives 100 virtual SOL automatically to practice Solana memecoins risk-free.'}
                  </p>
                </div>
              </div>
            )}

            {/* Error Message Banner */}
            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Success Message Banner */}
            {successMsg && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Interactive Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Username Input (Sign Up or Sign In identifier) */}
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    {t('username')} <span className="text-cyan-400">*</span>
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={e => setUsername(e.target.value)}
                      placeholder="e.g. solanaking"
                      autoComplete="username"
                      className="w-full bg-[#070B14] border border-slate-700/80 rounded-xl pl-10 pr-3 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-colors"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    {language === 'ha'
                      ? 'Sunan da za a nuna a kan Leaderboard bayan ciniki'
                      : 'Unique trader handle displayed on Leaderboard'}
                  </p>
                </div>
              )}

              {mode === 'login' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    {t('username')} / {t('email')} <span className="text-cyan-400">*</span>
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={e => setUsername(e.target.value)}
                      placeholder="Username or registered email"
                      autoComplete="username"
                      className="w-full bg-[#070B14] border border-slate-700/80 rounded-xl pl-10 pr-3 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-colors"
                    />
                  </div>
                </div>
              )}

              {/* Email Input (Sign Up or Forgot) */}
              {(mode === 'signup' || mode === 'forgot') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    {t('email')} <span className="text-cyan-400">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="trader@domain.com"
                      autoComplete="email"
                      className="w-full bg-[#070B14] border border-slate-700/80 rounded-xl pl-10 pr-3 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-colors"
                    />
                  </div>
                </div>
              )}

              {/* Password Input (Sign Up or Sign In) */}
              {(mode === 'signup' || mode === 'login') && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-300">
                      {t('password')} <span className="text-cyan-400">*</span>
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setSuccessMsg(null);
                          setMode('forgot');
                        }}
                        className="text-[11px] text-cyan-400 hover:text-cyan-300 hover:underline"
                      >
                        {t('forgotPassword')}
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      className="w-full bg-[#070B14] border border-slate-700/80 rounded-xl pl-10 pr-3 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-colors"
                    />
                  </div>
                </div>
              )}

              {/* Forgot Password Mode: New Password */}
              {mode === 'forgot' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    {t('newPassword')} <span className="text-cyan-400">*</span>
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onChange={e => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      className="w-full bg-[#070B14] border border-slate-700/80 rounded-xl pl-10 pr-3 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-colors"
                    />
                  </div>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 rounded-xl font-bold text-xs sm:text-sm text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] hover:brightness-110 active:scale-[0.98] disabled:opacity-60 transition-all flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 min-h-[46px] mt-2 cursor-pointer"
              >
                <span>
                  {mode === 'signup'
                    ? (language === 'ha' ? 'Bude Asusun Ciniki (100 SOL)' : 'Create Account & Claim 100 SOL')
                    : mode === 'login'
                    ? (language === 'ha' ? 'Shiga Dandalin Ciniki' : 'Sign In to Dashboard')
                    : (language === 'ha' ? 'Saita Sabuwar Kalmar Sirri' : 'Reset Password')}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Toggle Modes Footer */}
            <div className="mt-5 pt-4 border-t border-slate-800 text-center">
              {mode === 'signup' && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMsg(null);
                    setMode('login');
                  }}
                  className="text-xs text-slate-400 hover:text-cyan-300 transition-colors"
                >
                  {t('alreadyHaveAccount')}
                </button>
              )}

              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMsg(null);
                    setMode('signup');
                  }}
                  className="text-xs text-slate-400 hover:text-cyan-300 transition-colors"
                >
                  {t('needAccount')}
                </button>
              )}

              {mode === 'forgot' && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMsg(null);
                    setMode('login');
                  }}
                  className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors font-medium"
                >
                  {language === 'ha' ? 'Komawa zuwa Shiga' : 'Back to Sign In'}
                </button>
              )}
            </div>
          </div>

          {/* Value Props Footer */}
          <div className="mt-6 grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-[#0D1527]/70 border border-slate-800/80">
              <Zap className="w-4 h-4 text-cyan-400 mx-auto mb-1" />
              <span className="text-[11px] font-bold text-white block">100 SOL</span>
              <span className="text-[9px] text-slate-400 block">Demo Wallet</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#0D1527]/70 border border-slate-800/80">
              <ShieldCheck className="w-4 h-4 text-[#00FFA3] mx-auto mb-1" />
              <span className="text-[11px] font-bold text-white block">No Real Risk</span>
              <span className="text-[9px] text-slate-400 block">100% Simulated</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#0D1527]/70 border border-slate-800/80">
              <Sparkles className="w-4 h-4 text-purple-400 mx-auto mb-1" />
              <span className="text-[11px] font-bold text-white block">Real Traders</span>
              <span className="text-[9px] text-slate-400 block">Clean Leaderboard</span>
            </div>
          </div>

          {/* Telegram Alpha Community Link */}
          <div className="mt-5 text-center">
            <a
              href="https://t.me/dexondemo"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-xs text-cyan-400 hover:text-cyan-300 transition-colors font-medium"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Join Official Community on Telegram: @dexondemo</span>
            </a>
          </div>
        </div>
      </main>
    </div>
  );
};
