import React from 'react';
import {
  LayoutDashboard,
  ArrowLeftRight,
  PieChart,
  Star,
  Trophy,
  Radar,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const BottomNav: React.FC = () => {
  const { activeTab, setActiveTab, t, positions, marketCapAlerts } = useApp();

  const openPositionsCount = positions.filter(p => p.status === 'open').length;
  const activeAlertsCount = marketCapAlerts.filter(a => a.status === 'active').length;

  const navItems = [
    {
      id: 'dashboard' as const,
      label: t('navDashboard'),
      icon: LayoutDashboard,
    },
    {
      id: 'trade' as const,
      label: t('navTrade'),
      icon: ArrowLeftRight,
    },
    {
      id: 'portfolio' as const,
      label: t('navPortfolio'),
      icon: PieChart,
      badge: openPositionsCount > 0 ? openPositionsCount : undefined,
    },
    {
      id: 'watchlist' as const,
      label: t('navWatchlist'),
      icon: Star,
    },
    {
      id: 'leaderboard' as const,
      label: t('navLeaderboard'),
      icon: Trophy,
    },
    {
      id: 'tracker' as const,
      label: t('navTracker'),
      icon: Radar,
      badge: activeAlertsCount > 0 ? activeAlertsCount : undefined,
    },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-[#070B14]/95 backdrop-blur-lg border-t border-slate-800/80 pb-safe">
      <div className="max-w-2xl mx-auto grid grid-cols-6 items-center h-16 px-1">
        {navItems.map(item => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`relative flex flex-col items-center justify-center h-full w-full py-1 min-h-[44px] transition-all group ${
                isActive ? 'text-[#00FFA3]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {/* Active glow pill indicator on top */}
              {isActive && (
                <div className="absolute top-0 w-8 h-0.5 bg-gradient-to-r from-cyan-400 to-[#00FFA3] rounded-full shadow-[0_0_8px_#00FFA3]" />
              )}

              <div className="relative">
                <Icon
                  className={`w-5 h-5 transition-transform duration-200 ${
                    isActive ? 'scale-110 text-[#00FFA3]' : 'group-hover:scale-105'
                  }`}
                />
                {item.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2 bg-cyan-500 text-slate-950 text-[10px] font-black rounded-full px-1 py-0 min-w-[14px] text-center leading-tight">
                    {item.badge}
                  </span>
                )}
              </div>

              <span
                className={`text-[10px] font-medium tracking-tight mt-1 truncate max-w-full px-0.5 ${
                  isActive ? 'font-bold text-[#00FFA3]' : 'text-slate-400'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
