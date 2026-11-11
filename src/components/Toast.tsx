import React from 'react';
import { CheckCircle2, AlertCircle, Info, Zap, TrendingUp, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-3 pointer-events-none">
      {toasts.map(toast => {
        let borderClass = 'border-slate-800 bg-[#0D1527]/95 text-slate-100';
        let icon = <Info className="w-5 h-5 text-cyan-400 shrink-0" />;

        if (toast.type === 'success') {
          borderClass = 'border-emerald-500/40 bg-[#0A1A24]/95 text-emerald-100 glow-green';
          icon = <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />;
        } else if (toast.type === 'error') {
          borderClass = 'border-rose-500/40 bg-[#1F0F1A]/95 text-rose-100 glow-red';
          icon = <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />;
        } else if (toast.type === 'tp') {
          borderClass = 'border-emerald-400 bg-gradient-to-r from-[#062419] to-[#0A1A2F] text-emerald-300 shadow-lg shadow-emerald-500/20';
          icon = <TrendingUp className="w-5 h-5 text-emerald-300 shrink-0 animate-bounce" />;
        } else if (toast.type === 'sl') {
          borderClass = 'border-amber-500/40 bg-[#1D1408]/95 text-amber-200';
          icon = <Zap className="w-5 h-5 text-amber-400 shrink-0" />;
        }

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border backdrop-blur-md shadow-xl transition-all duration-300 ${borderClass}`}
          >
            {icon}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold tracking-tight text-white">{toast.title}</p>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">{toast.message}</p>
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
