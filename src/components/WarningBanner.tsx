import React from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const WarningBanner: React.FC = () => {
  const { t } = useApp();

  return (
    <div className="bg-amber-500/10 border-b border-amber-500/20 px-3 py-1.5 sm:px-4 text-center">
      <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 text-[11px] sm:text-xs font-semibold text-amber-300 tracking-wide">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
        <span className="uppercase tracking-wider">{t('warningBanner')}</span>
        <span className="hidden md:inline text-amber-400/60">·</span>
        <span className="hidden md:inline text-amber-200/80 font-normal">
          {t('warningSub')}
        </span>
        <div className="hidden sm:flex items-center gap-1 text-[10px] text-cyan-400/90 ml-2 font-mono">
          <ShieldCheck className="w-3 h-3 text-cyan-400" />
          <span>ZERO REAL FUNDS AT RISK</span>
        </div>
      </div>
    </div>
  );
};
