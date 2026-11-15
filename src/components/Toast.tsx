import React from 'react';
import { CheckCircle2, AlertCircle, Info, Zap, TrendingUp, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-3 left-3 right-3 sm:left-auto sm:top-4 sm:right-4 z-50 flex flex-col gap-2 sm:max-w-sm sm:w-full pointer-events-none">
      {toasts.map(toast => {
        let borderClass = 'border-slate-800 bg-[#0D1527]/95 text-slate-100';
        let icon = <Info className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />;
        let badgeClass = '';

        if (toast.type === 'buy') {
          borderClass = 'border-emerald-500/50 bg-[#071F18]/95 text-emerald-100 shadow-lg shadow-emerald-500/15';
          icon = <CheckCircle2 className="w-5 h-5 text-[#00FFA3] shrink-0 mt-0.5" />;
          badgeClass = 'bg-emerald-500/20 text-[#00FFA3] border border-emerald-500/40';
        } else if (toast.type === 'sell') {
          borderClass = 'border-rose-500/50 bg-[#210C16]/95 text-rose-100 shadow-lg shadow-rose-500/15';
          icon = <CheckCircle2 className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />;
          badgeClass = 'bg-rose-500/20 text-rose-300 border border-rose-500/40';
        } else if (toast.type === 'success') {
          borderClass = 'border-emerald-500/40 bg-[#0A1A24]/95 text-emerald-100 glow-green';
          icon = <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />;
        } else if (toast.type === 'error') {
          borderClass = 'border-rose-500/40 bg-[#1F0F1A]/95 text-rose-100 glow-red';
          icon = <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />;
        } else if (toast.type === 'tp') {
          borderClass = 'border-emerald-400 bg-gradient-to-r from-[#062419] to-[#0A1A2F] text-emerald-300 shadow-lg shadow-emerald-500/20';
          icon = <TrendingUp className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />;
        } else if (toast.type === 'sl') {
          borderClass = 'border-amber-500/40 bg-[#1D1408]/95 text-amber-200';
          icon = <Zap className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />;
        }

        return (
          <div
            key={toast.id}
            role="status"
            aria-live="polite"
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border backdrop-blur-md shadow-xl transition-all duration-300 ${borderClass}`}
          >
            {icon}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-xs font-black tracking-wide text-white">{toast.title}</p>
                {toast.tradeType && (
                  <span className={`text-[9px] font-mono font-black px-1.5 py-0.5 rounded uppercase ${badgeClass}`}>
                    {toast.tradeType}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-200 mt-0.5 leading-relaxed">{toast.message}</p>
              {toast.amountText && (
                <p className="text-[11px] font-mono font-bold text-cyan-300 mt-1">
                  {toast.amountText}
                </p>
              )}
            </div>
            <button
              onClick={() => removeToast(toast.id)}
              className="text-slate-400 hover:text-white p-1 transition-colors min-h-[32px] min-w-[32px] flex items-center justify-center -mr-1 -mt-1"
              aria-label="Close notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
