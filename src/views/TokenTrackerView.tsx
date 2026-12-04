import React, { useState, useEffect, useMemo } from 'react';
import {
  Radar,
  Plus,
  Bell,
  BellOff,
  BellRing,
  Search,
  ClipboardPaste,
  RefreshCw,
  Pause,
  Play,
  Trash2,
  Copy,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Pencil,
  RotateCcw,
  X,
  ArrowUpRight,
  SlidersHorizontal,
  ShieldAlert,
  Send,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PWAInstallButton } from '../components/PWAInstallButton';
import type {
  TrackedToken,
  MarketCapAlert,
  AlertDirection,
  TrackerLookupSnapshot,
} from '../types';

const QUICK_MC_PRESETS = [
  { label: '$10K', value: 10_000 },
  { label: '$20K', value: 20_000 },
  { label: '$50K', value: 50_000 },
  { label: '$100K', value: 100_000 },
  { label: '$250K', value: 250_000 },
  { label: '$500K', value: 500_000 },
];

function formatCompactUsd(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '$0';
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `$${(val / 1e3).toFixed(val >= 10000 ? 1 : 2)}K`;
  return `$${val.toFixed(0)}`;
}

function formatPriceUsd(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '$0.00';
  if (val < 0.00001) return `$${val.toExponential(3)}`;
  if (val < 0.01) return `$${val.toFixed(6)}`;
  if (val < 1) return `$${val.toFixed(4)}`;
  return `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
}

function shortCa(ca: string): string {
  if (!ca || ca.length <= 12) return ca;
  return `${ca.slice(0, 6)}...${ca.slice(-6)}`;
}

function formatTimeAgo(ts: number | null | undefined): string {
  if (!ts) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString();
}

export const TokenTrackerView: React.FC = () => {
  const {
    t,
    trackedTokens,
    marketCapAlerts,
    triggeredAlerts,
    notificationLogs,
    pushSubscriptionCount,
    trackerMonitorConfig,
    trackerDiagnostics,
    isTrackerLoading,
    isRefreshingTracker,
    selectedTrackerCa,
    setSelectedTrackerCa,
    refreshTrackerState,
    lookupTrackerToken,
    addTrackedToken,
    toggleTrackedTokenPause,
    removeTrackedToken,
    createMarketCapAlert,
    updateMarketCapAlert,
    deleteMarketCapAlert,
    pushSupported,
    pushPermission,
    isPushSubscribed,
    isPushWorking,
    backendReachable,
    hasServerSession,
    isInIframe,
    pushSetupError,
    localPushEndpoint,
    enablePushNotifications,
    disablePushNotifications,
    sendTestPushNotification,
    setAuthModalOpen,
    openTokenInTrade,
    addToast,
  } = useApp();

  const [subTab, setSubTab] = useState<'tokens' | 'alerts'>('tokens');
  const [alertFilter, setAlertFilter] = useState<'all' | 'active' | 'triggered' | 'paused'>('all');
  const [alertTokenFilterCa, setAlertTokenFilterCa] = useState<string>('all');

  // Add Token by CA state
  const [caInput, setCaInput] = useState('');
  const [isAddingToken, setIsAddingToken] = useState(false);
  const [previewSnapshot, setPreviewSnapshot] = useState<TrackerLookupSnapshot | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);

  // Modals: Token Details & Add/Edit Alert
  const [detailTokenId, setDetailTokenId] = useState<string | null>(null);
  const [alertModalToken, setAlertModalToken] = useState<TrackedToken | null>(null);
  const [editingAlert, setEditingAlert] = useState<MarketCapAlert | null>(null);
  const [selectedPresetUsd, setSelectedPresetUsd] = useState<number | 'custom'>(20_000);
  const [customTargetInput, setCustomTargetInput] = useState('20000');
  const [alertDirection, setAlertDirection] = useState<AlertDirection>('rises_to');
  const [alreadyMetMode, setAlreadyMetMode] = useState<'trigger_now' | 'wait_for_recross'>('trigger_now');
  const [isSavingAlert, setIsSavingAlert] = useState(false);
  const [showDeliveryLogs, setShowDeliveryLogs] = useState(false);

  // Handle notification deep-link (?token=<CA> or Service Worker postMessage)
  useEffect(() => {
    if (!selectedTrackerCa || trackedTokens.length === 0) return;
    const match = trackedTokens.find(
      tk => tk.tokenAddress.toLowerCase() === selectedTrackerCa.toLowerCase()
    );
    if (match) {
      setSubTab('tokens');
      setDetailTokenId(match.id);
      setSelectedTrackerCa(null);
    }
  }, [selectedTrackerCa, trackedTokens, setSelectedTrackerCa]);

  const detailToken = useMemo(
    () => trackedTokens.find(tk => tk.id === detailTokenId) || null,
    [trackedTokens, detailTokenId]
  );

  const alertsByTokenId = useMemo(() => {
    const map = new Map<string, MarketCapAlert[]>();
    for (const a of marketCapAlerts) {
      const list = map.get(a.trackedTokenId) || [];
      list.push(a);
      map.set(a.trackedTokenId, list);
    }
    return map;
  }, [marketCapAlerts]);

  const activeAlertsCount = useMemo(
    () => marketCapAlerts.filter(a => a.status === 'active').length,
    [marketCapAlerts]
  );

  const filteredAlerts = useMemo(() => {
    return marketCapAlerts.filter(a => {
      if (alertFilter !== 'all' && a.status !== alertFilter) return false;
      if (alertTokenFilterCa !== 'all' && a.tokenAddress.toLowerCase() !== alertTokenFilterCa.toLowerCase()) {
        return false;
      }
      return true;
    });
  }, [marketCapAlerts, alertFilter, alertTokenFilterCa]);

  const handlePasteCa = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        const cleaned = text.trim();
        setCaInput(cleaned);
        handleLookupCa(cleaned);
      }
    } catch {
      addToast('info', 'Paste Contract Address', 'Long-press the input box and tap Paste.');
    }
  };

  const handleLookupCa = async (caOverride?: string) => {
    const trimmed = (caOverride ?? caInput).trim();
    if (trimmed.length < 20) {
      setPreviewSnapshot(null);
      return;
    }
    setIsLookingUp(true);
    try {
      const res = await lookupTrackerToken(trimmed);
      if (res.token) {
        setPreviewSnapshot(res.token);
      } else {
        setPreviewSnapshot(null);
        if (res.error) {
          addToast('error', 'Lookup Failed', res.error);
        }
      }
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleAddTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = caInput.trim();
    if (!cleaned || isAddingToken) return;
    setIsAddingToken(true);
    try {
      const res = await addTrackedToken(cleaned);
      if (res.success) {
        setCaInput('');
        setPreviewSnapshot(null);
      }
    } finally {
      setIsAddingToken(false);
    }
  };

  const openCreateAlertModal = (token: TrackedToken) => {
    setEditingAlert(null);
    setAlertModalToken(token);
    setAlertDirection('rises_to');
    setAlreadyMetMode('trigger_now');

    const currMc = token.marketCapSource === 'marketCap' ? token.currentMarketCapUsd : 0;
    if (currMc > 0) {
      const nextPreset = QUICK_MC_PRESETS.find(p => p.value > currMc * 1.05);
      if (nextPreset) {
        setSelectedPresetUsd(nextPreset.value);
        setCustomTargetInput(String(nextPreset.value));
      } else {
        const suggested = Math.max(1000, Math.round(currMc * 1.5));
        setSelectedPresetUsd('custom');
        setCustomTargetInput(String(suggested));
      }
    } else {
      setSelectedPresetUsd(20_000);
      setCustomTargetInput('20000');
    }
  };

  const openEditAlertModal = (alert: MarketCapAlert) => {
    const parentToken = trackedTokens.find(tk => tk.id === alert.trackedTokenId) || null;
    setEditingAlert(alert);
    setAlertModalToken(parentToken);
    const matchingPreset = QUICK_MC_PRESETS.find(p => p.value === alert.targetMarketCapUsd);
    setSelectedPresetUsd(matchingPreset ? matchingPreset.value : 'custom');
    setCustomTargetInput(String(alert.targetMarketCapUsd));
    setAlertDirection(alert.direction);
    setAlreadyMetMode(alert.alreadyPassedAtCreation ? 'wait_for_recross' : 'trigger_now');
  };

  const effectiveTargetUsd = useMemo(() => {
    if (selectedPresetUsd !== 'custom') return selectedPresetUsd;
    const parsed = Number(customTargetInput.replace(/[^0-9.]/g, ''));
    return Number.isFinite(parsed) ? parsed : 0;
  }, [selectedPresetUsd, customTargetInput]);

  const modalAlreadyPassedWarning = useMemo(() => {
    if (!alertModalToken || effectiveTargetUsd <= 0) return false;
    if (alertModalToken.marketCapSource !== 'marketCap' || alertModalToken.currentMarketCapUsd <= 0) {
      return false;
    }
    return alertDirection === 'rises_to'
      ? alertModalToken.currentMarketCapUsd >= effectiveTargetUsd
      : alertModalToken.currentMarketCapUsd <= effectiveTargetUsd;
  }, [alertModalToken, effectiveTargetUsd, alertDirection]);

  const handleSaveAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveTargetUsd || effectiveTargetUsd <= 0) {
      addToast('error', 'Invalid Target', 'Enter a valid Market Cap target in USD.');
      return;
    }
    setIsSavingAlert(true);
    try {
      if (editingAlert) {
        const res = await updateMarketCapAlert(editingAlert.id, {
          targetMarketCapUsd: effectiveTargetUsd,
          direction: alertDirection,
          alreadyMetMode: modalAlreadyPassedWarning ? alreadyMetMode : 'trigger_now',
        });
        if (res.success) {
          setEditingAlert(null);
          setAlertModalToken(null);
        }
      } else if (alertModalToken) {
        const res = await createMarketCapAlert({
          trackedTokenId: alertModalToken.id,
          targetMarketCapUsd: effectiveTargetUsd,
          direction: alertDirection,
          alreadyMetMode: modalAlreadyPassedWarning ? alreadyMetMode : 'trigger_now',
        });
        if (res.success) {
          setAlertModalToken(null);
        }
      }
    } finally {
      setIsSavingAlert(false);
    }
  };

  const latestTrigByAlertId = useMemo(() => {
    const map = new Map<string, typeof triggeredAlerts[number]>();
    for (const tr of triggeredAlerts) {
      if (!map.has(tr.alertId)) map.set(tr.alertId, tr);
    }
    return map;
  }, [triggeredAlerts]);

  const latestLogByAlertId = useMemo(() => {
    const map = new Map<string, typeof notificationLogs[number]>();
    for (const log of notificationLogs) {
      if (log.alertId && !map.has(log.alertId)) map.set(log.alertId, log);
    }
    return map;
  }, [notificationLogs]);

  const getAlertBadgeInfo = (al: MarketCapAlert) => {
    const trig = latestTrigByAlertId.get(al.id);
    const log = latestLogByAlertId.get(al.id);

    if (al.status === 'paused') {
      return {
        label: 'Paused',
        badgeClass: 'bg-slate-800 text-slate-400 border-slate-700',
        deliveryText: 'Monitoring paused by user',
        deliveryTone: 'text-slate-400',
      };
    }

    if (al.status === 'triggered') {
      if (al.notificationStatus === 'failed' || log?.status === 'failed' || log?.status === 'expired_removed') {
        const detail = log?.errorMessage
          ? `${log.httpStatus ? `HTTP ${log.httpStatus}: ` : ''}${log.errorMessage}`
          : trig?.deliverySummary || 'Push delivery failed';
        return {
          label: 'Failed',
          badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
          deliveryText: detail,
          deliveryTone: 'text-rose-300',
        };
      }
      if (al.notificationStatus === 'no_subscription' || log?.status === 'no_subscription') {
        return {
          label: 'No subscription',
          badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
          deliveryText: trig?.deliverySummary || 'Triggered, but no active push subscription registered',
          deliveryTone: 'text-amber-300',
        };
      }
      if (al.notificationStatus === 'delivered' || al.notificationStatus === 'partial') {
        return {
          label: 'Triggered',
          badgeClass: 'bg-emerald-500/15 text-[#00FFA3] border-emerald-500/30',
          deliveryText: trig?.deliverySummary || 'Push notification delivered',
          deliveryTone: 'text-emerald-300',
        };
      }
      return {
        label: 'Triggered',
        badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
        deliveryText: trig?.deliverySummary || al.notificationStatus || 'Triggered',
        deliveryTone: 'text-cyan-300',
      };
    }

    if (al.alreadyPassedAtCreation) {
      return {
        label: 'Waiting Pullback',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        deliveryText: 'Target passed at creation — waits for pullback or tap Trigger Now',
        deliveryTone: 'text-amber-300',
      };
    }

    if (pushSubscriptionCount <= 0) {
      return {
        label: 'No subscription',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        deliveryText: 'Alert active, but Push Alerts not enabled on this device yet',
        deliveryTone: 'text-amber-300',
      };
    }

    return {
      label: 'Active',
      badgeClass: 'bg-emerald-500/15 text-[#00FFA3] border-emerald-500/30',
      deliveryText: 'Armed for real Market Cap crossing push',
      deliveryTone: 'text-slate-400',
    };
  };

  const copyAddress = (ca: string, symbol: string) => {
    navigator.clipboard.writeText(ca).catch(() => undefined);
    addToast('info', 'Copied CA', `${symbol} contract address copied.`);
  };

  const renderMcBadge = (tk: TrackedToken) => {
    if (tk.marketCapSource === 'marketCap' && tk.currentMarketCapUsd > 0) {
      return (
        <div>
          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
            Market Cap (USD)
          </span>
          <span className="text-base sm:text-lg font-black font-mono text-white tabular-nums">
            {formatCompactUsd(tk.currentMarketCapUsd)}
          </span>
          <span className="text-[10px] font-mono text-slate-400 block">
            ${Math.round(tk.currentMarketCapUsd).toLocaleString()}
          </span>
        </div>
      );
    }
    if (tk.marketCapSource === 'fdv' && tk.fdvUsd > 0) {
      return (
        <div>
          <span className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" />
            FDV (MC Unavailable)
          </span>
          <span className="text-base sm:text-lg font-black font-mono text-amber-200 tabular-nums">
            {formatCompactUsd(tk.fdvUsd)}
          </span>
          <span className="text-[10px] text-amber-400/80 block">
            Alerts paused until real MC is reported
          </span>
        </div>
      );
    }
    return (
      <div>
        <span className="text-[10px] uppercase tracking-wider text-rose-300 font-semibold block">
          Market Cap
        </span>
        <span className="text-sm font-bold text-rose-300">Unavailable</span>
      </div>
    );
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Page Header */}
      <div className="bg-gradient-to-br from-[#0D1527] via-[#0B1221] to-[#070B14] border border-cyan-500/20 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-[#00FFA3]">
                <Radar className="w-4 h-4" />
              </div>
              <h1 className="text-lg sm:text-xl font-black text-white tracking-tight">
                {t('trackerTitle')}
              </h1>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[#00FFA3]">
                LIVE · {Math.round(trackerMonitorConfig.pollIntervalMs / 1000)}s
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">{t('trackerSub')}</p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => refreshTrackerState(true)}
              disabled={isRefreshingTracker}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-cyan-300 bg-[#070B14] hover:bg-slate-800/80 border border-slate-700/80 disabled:opacity-60 transition-all cursor-pointer min-h-[38px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingTracker ? 'animate-spin text-[#00FFA3]' : ''}`} />
              <span>{isRefreshingTracker ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Android Web Push Notification Control Strip */}
        <div className="mt-4 pt-3.5 border-t border-slate-800/80 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                  isPushSubscribed
                    ? 'bg-emerald-500/15 text-[#00FFA3] border border-emerald-500/30'
                    : 'bg-amber-500/10 text-amber-300 border border-amber-500/30'
                }`}
              >
                {isPushSubscribed ? <BellRing className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
              </div>
              <div>
                <div className="text-xs font-bold text-white flex flex-wrap items-center gap-2">
                  <span>Android & Browser Push Alerts</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                      isPushSubscribed
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : pushPermission === 'denied'
                        ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                        : 'bg-slate-800 text-slate-300 border border-slate-700'
                    }`}
                  >
                    {isPushSubscribed
                      ? `Enabled (${pushSubscriptionCount} device${pushSubscriptionCount === 1 ? '' : 's'})`
                      : pushPermission === 'denied'
                      ? 'Blocked in Browser'
                      : pushPermission === 'granted' && localPushEndpoint
                      ? 'Pending Server Sync'
                      : pushSupported
                      ? 'Not Enabled'
                      : 'Unsupported Browser'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  {isPushSubscribed
                    ? 'Backend server monitoring is actively tracking your alerts 24/7 even when the browser or app is closed.'
                    : pushPermission === 'denied'
                    ? 'Notifications were blocked. Open Android Chrome Site Settings → Notifications to allow DEX ON DEMO.'
                    : 'Enable push alerts to subscribe this device with the DEX ON DEMO server and receive background Market Cap notifications.'}
                </p>
                {trackerMonitorConfig.lastCycleAt && (
                  <p className="text-[10px] font-mono text-slate-500 mt-1">
                    Server Monitor: {trackerMonitorConfig.lastCycleStatus} · Checked{' '}
                    {formatTimeAgo(trackerMonitorConfig.lastCycleAt)}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!hasServerSession && backendReachable !== false ? (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-300 to-[#00FFA3] hover:brightness-110 transition-all cursor-pointer min-h-[38px]"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Sign In to Sync</span>
                </button>
              ) : !isPushSubscribed ? (
                <button
                  type="button"
                  onClick={enablePushNotifications}
                  disabled={isPushWorking || !pushSupported}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] hover:brightness-110 disabled:opacity-50 transition-all cursor-pointer min-h-[38px]"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>
                    {isPushWorking
                      ? 'Activating...'
                      : localPushEndpoint && pushPermission === 'granted'
                      ? 'Verify & Sync Push'
                      : t('trackerEnablePush')}
                  </span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={sendTestPushNotification}
                    disabled={isPushWorking}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-cyan-200 bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/40 disabled:opacity-50 transition-all cursor-pointer min-h-[38px]"
                  >
                    <Send className="w-3.5 h-3.5 text-[#00FFA3]" />
                    <span>{t('trackerTestPush')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={disablePushNotifications}
                    disabled={isPushWorking}
                    className="px-2.5 py-2 rounded-xl text-[11px] font-semibold text-slate-400 hover:text-rose-300 bg-[#070B14] border border-slate-800 transition-colors cursor-pointer min-h-[38px]"
                  >
                    Disable
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Embedded Preview Frame Notice */}
          {isInIframe && !isPushSubscribed && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-amber-200">
              <span>
                Embedded preview frames often block browser Notification permissions. For full Android Chrome Web Push & PWA install, open DEX ON DEMO in its own tab.
              </span>
              <a
                href={typeof window !== 'undefined' ? window.location.href : '/?tab=tracker'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 text-amber-100 font-bold shrink-0 self-start sm:self-center"
              >
                <span>Open Full Tab</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}

          {/* Clear Backend / Push Setup Diagnostic Error */}
          {pushSetupError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-rose-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{pushSetupError}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSubTab('alerts');
                  setShowDeliveryLogs(true);
                }}
                className="text-[11px] font-bold text-rose-300 underline hover:text-white shrink-0 self-start sm:self-center cursor-pointer"
              >
                Delivery Logs ({notificationLogs.length})
              </button>
            </div>
          )}

          {/* Monitoring Diagnostics Strip */}
          {hasServerSession && (
            <div className="pt-2 border-t border-slate-800/70">
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                <div className="bg-[#070B14] border border-slate-800/80 rounded-xl px-2 py-1.5">
                  <span className="text-[9px] uppercase tracking-wider text-slate-500 block">Last Checked</span>
                  <span className="text-[11px] font-mono font-bold text-white">
                    {formatTimeAgo(trackerDiagnostics?.lastCycleAt ?? trackerMonitorConfig.lastCycleAt)}
                  </span>
                </div>
                <div className="bg-[#070B14] border border-slate-800/80 rounded-xl px-2 py-1.5">
                  <span className="text-[9px] uppercase tracking-wider text-slate-500 block">Monitor</span>
                  <span
                    className={`text-[11px] font-mono font-bold uppercase ${
                      (trackerDiagnostics?.lastCycleStatus ?? trackerMonitorConfig.lastCycleStatus) === 'ok'
                        ? 'text-[#00FFA3]'
                        : (trackerDiagnostics?.lastCycleStatus ?? trackerMonitorConfig.lastCycleStatus) === 'error'
                        ? 'text-rose-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {trackerDiagnostics?.lastCycleStatus ?? trackerMonitorConfig.lastCycleStatus}
                  </span>
                </div>
                <div className="bg-[#070B14] border border-slate-800/80 rounded-xl px-2 py-1.5">
                  <span className="text-[9px] uppercase tracking-wider text-slate-500 block">Checked</span>
                  <span className="text-[11px] font-mono font-bold text-cyan-300">
                    {trackerDiagnostics?.checkedTokensCount ?? trackerMonitorConfig.lastCycleCheckedTokens ?? 0}
                  </span>
                </div>
                <div className="bg-[#070B14] border border-slate-800/80 rounded-xl px-2 py-1.5">
                  <span className="text-[9px] uppercase tracking-wider text-slate-500 block">Triggered</span>
                  <span className="text-[11px] font-mono font-bold text-white">
                    {trackerDiagnostics?.userTotals.triggeredAlerts ?? triggeredAlerts.length}
                  </span>
                </div>
                <div className="bg-[#070B14] border border-slate-800/80 rounded-xl px-2 py-1.5">
                  <span className="text-[9px] uppercase tracking-wider text-slate-500 block">Delivered</span>
                  <span className="text-[11px] font-mono font-bold text-[#00FFA3]">
                    {trackerDiagnostics?.userTotals.deliveredNotifications ?? trackerMonitorConfig.userDeliveredCount ?? 0}
                  </span>
                </div>
                <div className="bg-[#070B14] border border-slate-800/80 rounded-xl px-2 py-1.5">
                  <span className="text-[9px] uppercase tracking-wider text-slate-500 block">Failed / Subs</span>
                  <span className="text-[11px] font-mono font-bold text-slate-200">
                    <span className={(trackerDiagnostics?.userTotals.failedNotifications ?? 0) > 0 ? 'text-rose-400' : ''}>
                      {trackerDiagnostics?.userTotals.failedNotifications ?? trackerMonitorConfig.userFailedCount ?? 0}
                    </span>
                    <span className="text-slate-500"> / </span>
                    <span className={pushSubscriptionCount > 0 ? 'text-[#00FFA3]' : 'text-amber-300'}>
                      {trackerDiagnostics?.activePushSubscriptionsCount ?? pushSubscriptionCount}
                    </span>
                  </span>
                </div>
              </div>
              {trackerMonitorConfig.executionMode === 'vercel-cron' && (
                <p className="text-[10px] text-slate-500 mt-1.5 leading-snug">
                  Vercel Cron active · Hobby plan schedules `/api/cron/monitor` 1× daily (`0 0 * * *`); live tab checks every 25s while open, or trigger `/api/cron/monitor` externally each minute on Pro/Cron.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sub-Tabs Switcher */}
      <div className="grid grid-cols-2 bg-[#0D1527] p-1 rounded-2xl border border-slate-800">
        <button
          type="button"
          onClick={() => setSubTab('tokens')}
          className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            subTab === 'tokens'
              ? 'bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 shadow-md'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Radar className="w-4 h-4" />
          <span>{t('trackerTrackedTab')}</span>
          <span
            className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
              subTab === 'tokens' ? 'bg-slate-950/20 text-slate-950 font-black' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {trackedTokens.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('alerts')}
          className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            subTab === 'alerts'
              ? 'bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 shadow-md'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>{t('trackerAlertsTab')}</span>
          <span
            className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
              subTab === 'alerts' ? 'bg-slate-950/20 text-slate-950 font-black' : 'bg-cyan-950 text-cyan-300'
            }`}
          >
            {activeAlertsCount} active
          </span>
        </button>
      </div>

      {/* SUBTAB 1: TRACKED TOKENS */}
      {subTab === 'tokens' && (
        <div className="space-y-4">
          {/* Add Solana Token by CA Card */}
          <div className="bg-[#0D1527] border border-slate-800 rounded-2xl p-4 shadow-lg">
            <form onSubmit={handleAddTokenSubmit} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={caInput}
                    onChange={e => {
                      setCaInput(e.target.value);
                      if (!e.target.value.trim()) setPreviewSnapshot(null);
                    }}
                    placeholder={t('trackerAddPlaceholder')}
                    className="w-full bg-[#070B14] border border-slate-700/80 rounded-xl pl-10 pr-20 py-2.5 text-xs sm:text-sm font-mono text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition-colors min-h-[44px]"
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handlePasteCa}
                      className="px-2 py-1 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-[10px] font-bold text-cyan-300 flex items-center gap-1 cursor-pointer"
                    >
                      <ClipboardPaste className="w-3 h-3" />
                      <span>Paste</span>
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleLookupCa()}
                    disabled={isLookingUp || caInput.trim().length < 20}
                    className="px-3 py-2.5 rounded-xl text-xs font-bold text-slate-200 bg-[#111C35] hover:bg-[#19284A] border border-slate-700 disabled:opacity-50 cursor-pointer min-h-[44px]"
                  >
                    {isLookingUp ? 'Checking...' : 'Preview'}
                  </button>
                  <button
                    type="submit"
                    disabled={isAddingToken || caInput.trim().length < 20}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] hover:brightness-110 disabled:opacity-50 transition-all cursor-pointer min-h-[44px]"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isAddingToken ? 'Adding...' : t('trackerAddBtn')}</span>
                  </button>
                </div>
              </div>

              {/* Live Preview Box before adding */}
              {previewSnapshot && (
                <div className="p-3 rounded-xl bg-[#070B14] border border-cyan-500/30 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={previewSnapshot.logoUrl}
                      alt={previewSnapshot.symbol}
                      referrerPolicy="no-referrer"
                      onError={e => {
                        (e.target as HTMLImageElement).src = `https://api.dicebear.com/7.x/identicon/svg?seed=${previewSnapshot.tokenAddress}`;
                      }}
                      className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-white truncate">{previewSnapshot.name}</span>
                        <span className="text-xs font-mono text-cyan-400">${previewSnapshot.symbol}</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 block">
                        {shortCa(previewSnapshot.tokenAddress)}
                      </span>
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <span className="text-[10px] text-slate-400 block">
                      {previewSnapshot.marketCapSource === 'marketCap'
                        ? 'Verified Market Cap'
                        : previewSnapshot.marketCapSource === 'fdv'
                        ? 'FDV (MC Unavailable)'
                        : 'MC Unavailable'}
                    </span>
                    <span className="text-sm font-black text-[#00FFA3]">
                      {previewSnapshot.marketCapSource === 'marketCap'
                        ? formatCompactUsd(previewSnapshot.marketCapUsd)
                        : previewSnapshot.marketCapSource === 'fdv'
                        ? formatCompactUsd(previewSnapshot.fdvUsd)
                        : 'Unavailable'}
                    </span>
                  </div>
                </div>
              )}
            </form>
          </div>

          {/* Tracked Tokens List */}
          {isTrackerLoading && trackedTokens.length === 0 ? (
            <div className="bg-[#0D1527] border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-400">
              Loading your tracked tokens...
            </div>
          ) : trackedTokens.length === 0 ? (
            <div className="bg-[#0D1527] border border-slate-800 rounded-2xl p-8 text-center">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 mx-auto mb-3">
                <Radar className="w-6 h-6" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-white">{t('trackerNoTokens')}</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto mt-1.5 leading-relaxed">
                {t('trackerNoTokensSub')}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {trackedTokens.map(tk => {
                const tokenAlerts = alertsByTokenId.get(tk.id) || [];
                const activeCount = tokenAlerts.filter(a => a.status === 'active').length;
                const triggeredCount = tokenAlerts.filter(a => a.status === 'triggered').length;
                const isUp24h = tk.priceChange24h >= 0;

                return (
                  <div
                    key={tk.id}
                    className={`bg-[#0D1527] border rounded-2xl p-4 shadow-lg transition-all ${
                      tk.isPaused
                        ? 'border-slate-800/80 opacity-85'
                        : 'border-slate-800 hover:border-cyan-500/40'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={tk.tokenLogo}
                          alt={tk.tokenSymbol}
                          referrerPolicy="no-referrer"
                          onError={e => {
                            (e.target as HTMLImageElement).src = `https://api.dicebear.com/7.x/identicon/svg?seed=${tk.tokenAddress}`;
                          }}
                          className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm sm:text-base font-bold text-white truncate max-w-[140px]">
                              {tk.tokenName}
                            </span>
                            <span className="text-xs font-mono font-bold text-cyan-400">
                              ${tk.tokenSymbol}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <button
                              type="button"
                              onClick={() => copyAddress(tk.tokenAddress, tk.tokenSymbol)}
                              className="text-[11px] font-mono text-slate-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
                              title="Copy Contract Address"
                            >
                              <span>{shortCa(tk.tokenAddress)}</span>
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Status Badges */}
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            tk.isPaused
                              ? 'bg-slate-800 text-slate-300 border-slate-700'
                              : tk.dataStatus === 'delayed'
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : tk.dataStatus === 'unavailable'
                              ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                              : 'bg-emerald-500/15 text-[#00FFA3] border-emerald-500/30'
                          }`}
                        >
                          {tk.isPaused
                            ? 'Paused'
                            : tk.dataStatus === 'delayed'
                            ? 'Delayed'
                            : tk.dataStatus === 'unavailable'
                            ? 'Unavailable'
                            : 'Active'}
                        </span>

                        <span className="text-[10px] font-mono text-slate-400">
                          {activeCount} active{triggeredCount > 0 ? ` · ${triggeredCount} hit` : ''}
                        </span>
                      </div>
                    </div>

                    {/* Prominent Market Cap & Price Grid */}
                    <div className="mt-3.5 p-3 rounded-xl bg-[#070B14] border border-slate-800/80 grid grid-cols-2 gap-3">
                      {renderMcBadge(tk)}

                      <div className="text-right font-mono">
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                          Price / 24h
                        </span>
                        <span className="text-sm sm:text-base font-bold text-white tabular-nums block">
                          {formatPriceUsd(tk.priceUsd)}
                        </span>
                        <span
                          className={`text-xs font-bold inline-flex items-center gap-0.5 ${
                            isUp24h ? 'text-[#00FFA3]' : 'text-rose-400'
                          }`}
                        >
                          {isUp24h ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                          {isUp24h ? '+' : ''}
                          {tk.priceChange24h.toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    {/* Secondary Liquidity / Volume / Timestamp */}
                    <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono text-slate-400 px-0.5">
                      <span>Liq: {tk.liquidityUsd > 0 ? formatCompactUsd(tk.liquidityUsd) : 'N/A'}</span>
                      <span>Vol 24h: {tk.volume24hUsd > 0 ? formatCompactUsd(tk.volume24hUsd) : 'N/A'}</span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-500" />
                        {formatTimeAgo(tk.lastMarketDataAt)}
                      </span>
                    </div>

                    {/* Actions Row */}
                    <div className="mt-3.5 pt-3 border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <button
                        type="button"
                        onClick={() => openCreateAlertModal(tk)}
                        className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] hover:brightness-110 cursor-pointer min-h-[38px]"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span>{t('trackerAddAlert')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDetailTokenId(tk.id)}
                        className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold text-white bg-[#111C35] hover:bg-[#19284A] border border-slate-700 cursor-pointer min-h-[38px]"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Details</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setAlertTokenFilterCa(tk.tokenAddress);
                          setSubTab('alerts');
                        }}
                        className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold text-cyan-300 bg-[#070B14] hover:bg-slate-800/80 border border-slate-800 cursor-pointer min-h-[38px]"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>Alerts ({tokenAlerts.length})</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleTrackedTokenPause(tk.id, !tk.isPaused)}
                          title={tk.isPaused ? 'Resume Tracking' : 'Pause Tracking'}
                          className="flex-1 flex items-center justify-center py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white bg-[#070B14] border border-slate-800 cursor-pointer min-h-[38px]"
                        >
                          {tk.isPaused ? <Play className="w-3.5 h-3.5 text-[#00FFA3]" /> : <Pause className="w-3.5 h-3.5 text-amber-300" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeTrackedToken(tk.id)}
                          title="Remove Token"
                          className="flex-1 flex items-center justify-center py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-rose-400 bg-[#070B14] border border-slate-800 cursor-pointer min-h-[38px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: ALERT MANAGEMENT & TRIGGERED HISTORY */}
      {subTab === 'alerts' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="bg-[#0D1527] border border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'active', 'triggered', 'paused'] as const).map(f => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setAlertFilter(f)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-colors cursor-pointer ${
                    alertFilter === f
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : 'bg-[#070B14] text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={alertTokenFilterCa}
                onChange={e => setAlertTokenFilterCa(e.target.value)}
                className="bg-[#070B14] border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
              >
                <option value="all">All Tokens ({marketCapAlerts.length})</option>
                {trackedTokens.map(tk => (
                  <option key={tk.id} value={tk.tokenAddress}>
                    ${tk.tokenSymbol} ({shortCa(tk.tokenAddress)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Alerts List */}
          {filteredAlerts.length === 0 ? (
            <div className="bg-[#0D1527] border border-slate-800 rounded-2xl p-8 text-center">
              <Bell className="w-8 h-8 text-slate-500 mx-auto mb-2" />
              <p className="text-sm font-bold text-white">No Market Cap alerts matching filter</p>
              <p className="text-xs text-slate-400 mt-1">
                Select a tracked token to set custom Market Cap alerts ($10K, $20K, $50K, $100K, or Custom).
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredAlerts.map(al => {
                const parentToken = trackedTokens.find(tk => tk.id === al.trackedTokenId);
                const currMc = parentToken?.currentMarketCapUsd || 0;
                const badge = getAlertBadgeInfo(al);
                return (
                  <div
                    key={al.id}
                    className="bg-[#0D1527] border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-white">{al.tokenName}</span>
                        <span className="text-xs font-mono text-cyan-400">${al.tokenSymbol}</span>
                        <span className="text-[10px] font-mono text-slate-500">{shortCa(al.tokenAddress)}</span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${badge.badgeClass}`}
                        >
                          {badge.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono">
                        <span
                          className={`inline-flex items-center gap-1 font-bold ${
                            al.direction === 'rises_to' ? 'text-[#00FFA3]' : 'text-rose-400'
                          }`}
                        >
                          {al.direction === 'rises_to' ? (
                            <TrendingUp className="w-3.5 h-3.5" />
                          ) : (
                            <TrendingDown className="w-3.5 h-3.5" />
                          )}
                          {al.direction === 'rises_to' ? 'Rises to' : 'Falls to'}{' '}
                          {formatCompactUsd(al.targetMarketCapUsd)} (${Math.round(al.targetMarketCapUsd).toLocaleString()})
                        </span>

                        {currMc > 0 && (
                          <span className="text-slate-400">Now: {formatCompactUsd(currMc)}</span>
                        )}
                      </div>

                      {al.status === 'triggered' && al.triggeredAt && (
                        <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                          <span className="text-cyan-300 font-mono font-semibold">
                            Hit at {formatCompactUsd(al.triggeredMarketCapUsd || 0)}
                          </span>
                          <span className="text-slate-400">
                            {new Date(al.triggeredAt).toLocaleString()}
                          </span>
                        </div>
                      )}

                      {badge.deliveryText && (
                        <p className={`text-[11px] mt-1 ${badge.deliveryTone}`}>
                          {badge.deliveryText}
                        </p>
                      )}
                    </div>

                    {/* Alert Action Controls */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {al.status === 'active' && al.alreadyPassedAtCreation && (
                        <button
                          type="button"
                          onClick={() => updateMarketCapAlert(al.id, { action: 'trigger_now' })}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-300 to-[#00FFA3] cursor-pointer min-h-[34px]"
                        >
                          <BellRing className="w-3.5 h-3.5" />
                          <span>Trigger Now</span>
                        </button>
                      )}

                      {al.status === 'triggered' && (
                        <button
                          type="button"
                          onClick={() => updateMarketCapAlert(al.id, { action: 'rearm' })}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] cursor-pointer min-h-[34px]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Re-arm</span>
                        </button>
                      )}

                      {al.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => updateMarketCapAlert(al.id, { action: 'pause' })}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-amber-300 bg-[#070B14] border border-slate-800 hover:border-amber-500/40 cursor-pointer min-h-[34px]"
                        >
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause</span>
                        </button>
                      )}

                      {al.status === 'paused' && (
                        <button
                          type="button"
                          onClick={() => updateMarketCapAlert(al.id, { action: 'resume' })}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[#00FFA3] bg-[#070B14] border border-slate-800 hover:border-emerald-500/40 cursor-pointer min-h-[34px]"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Resume</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditAlertModal(al)}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-200 bg-[#070B14] border border-slate-800 hover:border-cyan-500/40 cursor-pointer min-h-[34px]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteMarketCapAlert(al.id)}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-400 bg-[#070B14] border border-slate-800 cursor-pointer min-h-[34px]"
                        title="Delete Alert"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Triggered History & Notification Delivery Logs */}
          <div className="bg-[#0D1527] border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#00FFA3]" />
                <span>Triggered Alert History ({triggeredAlerts.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowDeliveryLogs(prev => !prev)}
                className="text-[11px] font-semibold text-cyan-400 hover:underline cursor-pointer"
              >
                {showDeliveryLogs ? 'Hide Push Logs' : `View Push Delivery Logs (${notificationLogs.length})`}
              </button>
            </div>

            {triggeredAlerts.length === 0 ? (
              <p className="text-xs text-slate-400">No Market Cap alerts have triggered yet.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {triggeredAlerts.map(tr => (
                  <div
                    key={tr.id}
                    className="p-2.5 rounded-xl bg-[#070B14] border border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-white">${tr.tokenSymbol}</span>{' '}
                      <span className="text-slate-400">
                        {tr.direction === 'rises_to' ? 'crossed above' : 'crossed below'}{' '}
                        {formatCompactUsd(tr.targetMarketCapUsd)}
                      </span>{' '}
                      <span className="font-mono text-[#00FFA3]">
                        (Hit: {formatCompactUsd(tr.triggeredMarketCapUsd)})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                      <span>{tr.deliverySummary || tr.notificationStatus}</span>
                      <span>·</span>
                      <span>{new Date(tr.triggeredAt).toLocaleString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {showDeliveryLogs && (
              <div className="pt-3 border-t border-slate-800 space-y-2">
                <h4 className="text-xs font-bold text-slate-300">Web Push Delivery Logs</h4>
                {notificationLogs.length === 0 ? (
                  <p className="text-[11px] text-slate-500">No push notifications dispatched yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                    {notificationLogs.map(log => (
                      <div
                        key={log.id}
                        className="p-2.5 rounded-xl bg-[#070B14] border border-slate-800 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">
                            {log.title} · ${log.tokenSymbol}
                          </span>
                          <span
                            className={`font-mono px-1.5 py-0.5 rounded ${
                              log.status === 'delivered'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : log.status === 'no_subscription'
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {log.status}
                            {log.httpStatus ? ` (${log.httpStatus})` : ''}
                          </span>
                        </div>
                        <p className="text-slate-300 mt-1 whitespace-pre-line">{log.body}</p>
                        {log.errorMessage && (
                          <p className="text-rose-400 mt-0.5 font-mono">{log.errorMessage}</p>
                        )}
                        <span className="text-[10px] text-slate-500 font-mono block mt-1">
                          {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 1: ADD / EDIT MARKET CAP ALERT */}
      {(alertModalToken || editingAlert) && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-[#0D1527] border border-cyan-500/30 rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-white">
                  {editingAlert ? 'Edit Market Cap Alert' : 'Create Market Cap Alert'}
                </h3>
                <p className="text-xs text-slate-400">
                  {alertModalToken?.tokenName || editingAlert?.tokenName} ($
                  {alertModalToken?.tokenSymbol || editingAlert?.tokenSymbol})
                  {alertModalToken && alertModalToken.currentMarketCapUsd > 0
                    ? ` · Now: ${formatCompactUsd(alertModalToken.currentMarketCapUsd)}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAlertModalToken(null);
                  setEditingAlert(null);
                }}
                className="p-2 rounded-xl text-slate-400 hover:text-white bg-[#070B14] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAlert} className="space-y-4">
              {/* Alert Direction */}
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1.5">
                  Trigger Condition
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAlertDirection('rises_to')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border cursor-pointer ${
                      alertDirection === 'rises_to'
                        ? 'bg-emerald-500/15 text-[#00FFA3] border-emerald-500/50'
                        : 'bg-[#070B14] text-slate-400 border-slate-800'
                    }`}
                  >
                    <TrendingUp className="w-4 h-4" />
                    <span>Rises to</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAlertDirection('falls_to')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border cursor-pointer ${
                      alertDirection === 'falls_to'
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/50'
                        : 'bg-[#070B14] text-slate-400 border-slate-800'
                    }`}
                  >
                    <TrendingDown className="w-4 h-4" />
                    <span>Falls to</span>
                  </button>
                </div>
              </div>

              {/* Quick Select Target Market Cap Presets */}
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1.5">
                  Target Market Cap (USD)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {QUICK_MC_PRESETS.map(p => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => {
                        setSelectedPresetUsd(p.value);
                        setCustomTargetInput(String(p.value));
                      }}
                      className={`py-2 rounded-xl text-xs font-mono font-bold border transition-all cursor-pointer ${
                        selectedPresetUsd === p.value
                          ? 'bg-gradient-to-r from-cyan-400 to-[#00FFA3] text-slate-950 border-transparent'
                          : 'bg-[#070B14] text-slate-300 border-slate-800 hover:border-cyan-500/40'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedPresetUsd('custom')}
                  className={`mt-2 w-full py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    selectedPresetUsd === 'custom'
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                      : 'bg-[#070B14] text-slate-400 border-slate-800'
                  }`}
                >
                  Custom Market Cap Amount
                </button>

                {selectedPresetUsd === 'custom' && (
                  <div className="mt-2 relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm">
                      $
                    </span>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={customTargetInput}
                      onChange={e => setCustomTargetInput(e.target.value)}
                      placeholder="e.g. 20000 or 1500000"
                      className="w-full bg-[#070B14] border border-slate-700 rounded-xl pl-8 pr-4 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                )}

                {effectiveTargetUsd > 0 && (
                  <p className="text-[11px] font-mono text-cyan-300 mt-1.5">
                    Selected Target: ${Math.round(effectiveTargetUsd).toLocaleString()} ({formatCompactUsd(effectiveTargetUsd)})
                  </p>
                )}
              </div>

              {modalAlreadyPassedWarning && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs space-y-2.5">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <span>
                        Current Market Cap ({formatCompactUsd(alertModalToken?.currentMarketCapUsd || 0)}) is already{' '}
                        {alertDirection === 'rises_to' ? 'at or above' : 'at or below'} {formatCompactUsd(effectiveTargetUsd)}.
                      </span>
                      <button
                        type="button"
                        onClick={() => setAlertDirection(alertDirection === 'rises_to' ? 'falls_to' : 'rises_to')}
                        className="block text-[11px] font-bold text-cyan-300 underline hover:text-white cursor-pointer"
                      >
                        Switch to &ldquo;{alertDirection === 'rises_to' ? 'Falls to' : 'Rises to'}&rdquo; instead
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAlreadyMetMode('trigger_now')}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        alreadyMetMode === 'trigger_now'
                          ? 'bg-[#00FFA3]/20 text-[#00FFA3] border-[#00FFA3]/50'
                          : 'bg-[#070B14] text-slate-400 border-slate-800'
                      }`}
                    >
                      Trigger Immediately
                    </button>
                    <button
                      type="button"
                      onClick={() => setAlreadyMetMode('wait_for_recross')}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        alreadyMetMode === 'wait_for_recross'
                          ? 'bg-amber-400/20 text-amber-200 border-amber-400/50'
                          : 'bg-[#070B14] text-slate-400 border-slate-800'
                      }`}
                    >
                      Wait for Pullback
                    </button>
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAlertModalToken(null);
                    setEditingAlert(null);
                  }}
                  className="flex-1 py-3 rounded-xl text-xs font-bold text-slate-300 bg-[#070B14] border border-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingAlert || effectiveTargetUsd <= 0}
                  className="flex-1 py-3 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] hover:brightness-110 disabled:opacity-50 cursor-pointer"
                >
                  {isSavingAlert
                    ? 'Saving...'
                    : editingAlert
                    ? 'Save Alert'
                    : modalAlreadyPassedWarning && alreadyMetMode === 'trigger_now'
                    ? 'Trigger Push Now'
                    : 'Arm Push Alert'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: TRACKED TOKEN DETAILS */}
      {detailToken && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-[#0D1527] border border-cyan-500/30 rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={detailToken.tokenLogo}
                  alt={detailToken.tokenSymbol}
                  referrerPolicy="no-referrer"
                  onError={e => {
                    (e.target as HTMLImageElement).src = `https://api.dicebear.com/7.x/identicon/svg?seed=${detailToken.tokenAddress}`;
                  }}
                  className="w-11 h-11 rounded-full bg-slate-800 border border-slate-700"
                />
                <div>
                  <h3 className="text-base font-black text-white">
                    {detailToken.tokenName} (${detailToken.tokenSymbol})
                  </h3>
                  <button
                    type="button"
                    onClick={() => copyAddress(detailToken.tokenAddress, detailToken.tokenSymbol)}
                    className="text-[11px] font-mono text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer break-all text-left"
                  >
                    <span>{detailToken.tokenAddress}</span>
                    <Copy className="w-3 h-3 shrink-0" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDetailTokenId(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-white bg-[#070B14] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 p-3 rounded-2xl bg-[#070B14] border border-slate-800">
              {renderMcBadge(detailToken)}
              <div className="text-right font-mono">
                <span className="text-[10px] text-slate-400 uppercase block">Price (USD / SOL)</span>
                <span className="text-sm font-bold text-white block">{formatPriceUsd(detailToken.priceUsd)}</span>
                <span className="text-[10px] text-slate-400 block">
                  {detailToken.priceSol > 0 ? `${detailToken.priceSol.toExponential(3)} SOL` : 'N/A'}
                </span>
              </div>
              <div className="font-mono text-xs">
                <span className="text-slate-400">Liquidity: </span>
                <span className="text-white font-bold">
                  {detailToken.liquidityUsd > 0 ? formatCompactUsd(detailToken.liquidityUsd) : 'Unavailable'}
                </span>
              </div>
              <div className="font-mono text-xs text-right">
                <span className="text-slate-400">24h Vol: </span>
                <span className="text-white font-bold">
                  {detailToken.volume24hUsd > 0 ? formatCompactUsd(detailToken.volume24hUsd) : 'Unavailable'}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">
                  Token Alerts ({(alertsByTokenId.get(detailToken.id) || []).length})
                </span>
                <button
                  type="button"
                  onClick={() => openCreateAlertModal(detailToken)}
                  className="text-xs font-bold text-[#00FFA3] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add MC Alert</span>
                </button>
              </div>

              {(alertsByTokenId.get(detailToken.id) || []).length === 0 ? (
                <p className="text-xs text-slate-400 bg-[#070B14] p-3 rounded-xl border border-slate-800">
                  No Market Cap alerts set for {detailToken.tokenSymbol} yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {(alertsByTokenId.get(detailToken.id) || []).map(al => {
                    const badge = getAlertBadgeInfo(al);
                    return (
                      <div
                        key={al.id}
                        className="p-2.5 rounded-xl bg-[#070B14] border border-slate-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-bold text-white">
                              {al.direction === 'rises_to' ? 'Rises to' : 'Falls to'}{' '}
                              {formatCompactUsd(al.targetMarketCapUsd)}
                            </span>
                            <span className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded border ${badge.badgeClass}`}>
                              {badge.label}
                            </span>
                          </div>
                          {badge.deliveryText && (
                            <span className={`text-[10px] block mt-0.5 ${badge.deliveryTone}`}>
                              {badge.deliveryText}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {al.status === 'active' && al.alreadyPassedAtCreation && (
                            <button
                              type="button"
                              onClick={() => updateMarketCapAlert(al.id, { action: 'trigger_now' })}
                              className="px-2 py-1 rounded-lg bg-amber-400/20 text-amber-200 text-[10px] font-bold cursor-pointer"
                            >
                              Trigger Now
                            </button>
                          )}
                          {al.status === 'triggered' && (
                            <button
                              type="button"
                              onClick={() => updateMarketCapAlert(al.id, { action: 'rearm' })}
                              className="px-2 py-1 rounded-lg bg-emerald-500/20 text-[#00FFA3] text-[10px] font-bold cursor-pointer"
                            >
                              Re-arm
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteMarketCapAlert(al.id)}
                            className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  openTokenInTrade({
                    address: detailToken.tokenAddress,
                    name: detailToken.tokenName,
                    symbol: detailToken.tokenSymbol,
                    logoUrl: detailToken.tokenLogo,
                  });
                  setDetailTokenId(null);
                }}
                className="flex-1 py-3 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Open in Simulator Trade</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
