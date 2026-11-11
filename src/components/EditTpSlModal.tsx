import React, { useState } from 'react';
import { X, TrendingUp, Zap, Check } from 'lucide-react';
import { Position, TpSlType } from '../types';
import { useApp } from '../context/AppContext';
import { SOL_USD_PRICE } from '../services/tokens';

interface EditTpSlModalProps {
  position: Position;
  onClose: () => void;
}

export const EditTpSlModal: React.FC<EditTpSlModalProps> = ({ position, onClose }) => {
  const { updatePositionTpSl, t } = useApp();

  const [tpEnabled, setTpEnabled] = useState(position.tpEnabled);
  const [tpType, setTpType] = useState<TpSlType>(position.tpType);
  const [tpValue, setTpValue] = useState<number>(position.tpValue || 50);

  const [slEnabled, setSlEnabled] = useState(position.slEnabled);
  const [slType, setSlType] = useState<TpSlType>(position.slType);
  const [slValue, setSlValue] = useState<number>(position.slValue || 20);

  // Calculated triggers
  const calcTpPrice = () => {
    if (tpType === 'percentage') {
      return position.entryPriceSol * (1 + tpValue / 100);
    } else {
      // Market cap
      const ratio = tpValue / (position.entryMarketCapUsd || 1000000);
      return position.entryPriceSol * Math.max(1.05, ratio);
    }
  };

  const calcSlPrice = () => {
    if (slType === 'percentage') {
      return position.entryPriceSol * (1 - slValue / 100);
    } else {
      const ratio = tpValue / (position.entryMarketCapUsd || 1000000);
      return position.entryPriceSol * Math.min(0.95, ratio);
    }
  };

  const handleSave = () => {
    const triggerTp = tpEnabled ? calcTpPrice() : 0;
    const triggerSl = slEnabled ? calcSlPrice() : 0;

    updatePositionTpSl(
      position.id,
      {
        enabled: tpEnabled,
        type: tpType,
        value: tpValue,
        triggerPriceSol: triggerTp,
      },
      {
        enabled: slEnabled,
        type: slType,
        value: slValue,
        triggerPriceSol: triggerSl,
      }
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-md bg-[#0D1527] border border-slate-700 rounded-2xl shadow-2xl p-4 sm:p-6">
        
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[#00FFA3]" />
            <h3 className="text-base font-bold text-white">
              {t('editTpSl')} · {position.tokenSymbol}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          
          {/* Take Profit Section */}
          <div className={`p-3.5 rounded-xl border transition-all ${
            tpEnabled ? 'bg-emerald-950/20 border-emerald-500/40' : 'bg-[#070B14] border-slate-800'
          }`}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-emerald-400">{t('takeProfit')}</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={tpEnabled}
                  onChange={e => setTpEnabled(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
              </label>
            </div>

            {tpEnabled && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center gap-1.5 text-xs">
                  {[25, 50, 100, 200].map(pct => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        setTpType('percentage');
                        setTpValue(pct);
                      }}
                      className={`flex-1 py-1 px-2 rounded font-mono font-semibold text-xs transition-colors ${
                        tpType === 'percentage' && tpValue === pct
                          ? 'bg-emerald-500 text-slate-950 font-bold'
                          : 'bg-[#0D1527] text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      +{pct}%
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max="10000"
                    value={tpValue}
                    onChange={e => setTpValue(parseFloat(e.target.value) || 0)}
                    className="flex-1 bg-[#0A0F1D] border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-emerald-400"
                    placeholder="Enter percentage"
                  />
                  <span className="text-xs font-bold text-slate-400">%</span>
                </div>
                <div className="text-[11px] font-mono text-emerald-300/80">
                  Target Price: ~${(calcTpPrice() * SOL_USD_PRICE).toFixed(6)}
                </div>
              </div>
            )}
          </div>

          {/* Stop Loss Section */}
          <div className={`p-3.5 rounded-xl border transition-all ${
            slEnabled ? 'bg-rose-950/20 border-rose-500/40' : 'bg-[#070B14] border-slate-800'
          }`}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-rose-400">{t('stopLoss')}</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={slEnabled}
                  onChange={e => setSlEnabled(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-rose-500"></div>
              </label>
            </div>

            {slEnabled && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center gap-1.5 text-xs">
                  {[10, 15, 25, 50].map(pct => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        setSlType('percentage');
                        setSlValue(pct);
                      }}
                      className={`flex-1 py-1 px-2 rounded font-mono font-semibold text-xs transition-colors ${
                        slType === 'percentage' && slValue === pct
                          ? 'bg-rose-500 text-slate-950 font-bold'
                          : 'bg-[#0D1527] text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      -{pct}%
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max="95"
                    value={slValue}
                    onChange={e => setSlValue(parseFloat(e.target.value) || 0)}
                    className="flex-1 bg-[#0A0F1D] border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-rose-400"
                    placeholder="Enter percentage"
                  />
                  <span className="text-xs font-bold text-slate-400">%</span>
                </div>
                <div className="text-[11px] font-mono text-rose-300/80">
                  Trigger Price: ~${(calcSlPrice() * SOL_USD_PRICE).toFixed(6)}
                </div>
              </div>
            )}
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed italic">
            {t('autoCloseNotice')}
          </p>
        </div>

        <div className="flex items-center gap-3 mt-5">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-slate-300 bg-[#070B14] hover:bg-slate-800 border border-slate-800 transition-colors min-h-[44px]"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-cyan-400 to-[#00FFA3] hover:brightness-110 transition-all flex items-center justify-center gap-1.5 shadow-md shadow-cyan-500/20 min-h-[44px]"
          >
            <Check className="w-4 h-4" />
            <span>Save Settings</span>
          </button>
        </div>

      </div>
    </div>
  );
};
