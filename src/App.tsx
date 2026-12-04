/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { WarningBanner } from './components/WarningBanner';
import { ToastContainer } from './components/Toast';
import { AuthModal } from './components/AuthModal';
import { ReferralModal } from './components/ReferralModal';
import { AdminModal } from './components/AdminModal';
import { ShareablePnlModal } from './components/ShareablePnlModal';
import { EditTpSlModal } from './components/EditTpSlModal';

import { AuthView } from './views/AuthView';
import { DashboardView } from './views/DashboardView';
import { TradeView } from './views/TradeView';
import { PortfolioView } from './views/PortfolioView';
import { WatchlistView } from './views/WatchlistView';
import { LeaderboardView } from './views/LeaderboardView';
import { TokenTrackerView } from './views/TokenTrackerView';

const MainLayout: React.FC = () => {
  const {
    user,
    isAuthHydrating,
    activeTab,
    pnlModalPosition,
    setPnlModalPosition,
    editTpSlPosition,
    setEditTpSlPosition,
  } = useApp();

  if (isAuthHydrating) {
    return (
      <div className="min-h-screen bg-[#070B14] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/app-icon.png"
            alt="DEX ON DEMO"
            className="w-12 h-12 rounded-2xl border border-emerald-500/40 animate-pulse"
          />
          <span className="text-xs font-mono text-cyan-400">DEX ON DEMO</span>
        </div>
      </div>
    );
  }

  // If unauthenticated: protect all views and route directly to AuthView
  if (!user) {
    return (
      <>
        <AuthView />
        <ToastContainer />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col font-sans selection:bg-cyan-500/20 selection:text-cyan-300">
      {/* 1. Mandatory Top Disclaimer Banner */}
      <WarningBanner />

      {/* 2. Top Header Navigation */}
      <Header />

      {/* 3. Main Dynamic Content Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 pt-4 pb-12">
        {activeTab === 'dashboard' && <DashboardView />}
        {activeTab === 'trade' && <TradeView />}
        {activeTab === 'portfolio' && <PortfolioView />}
        {activeTab === 'watchlist' && <WatchlistView />}
        {activeTab === 'leaderboard' && <LeaderboardView />}
        {activeTab === 'tracker' && <TokenTrackerView />}
      </main>

      {/* 4. Fixed Bottom Navigation for Mobile & Desktop */}
      <BottomNav />

      {/* 5. Modals & Notifications */}
      <ToastContainer />
      <AuthModal />
      <ReferralModal />
      <AdminModal />
      
      {pnlModalPosition && (
        <ShareablePnlModal
          position={pnlModalPosition}
          onClose={() => setPnlModalPosition(null)}
        />
      )}

      {editTpSlPosition && (
        <EditTpSlModal
          position={editTpSlPosition}
          onClose={() => setEditTpSlPosition(null)}
        />
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainLayout />
    </AppProvider>
  );
}
