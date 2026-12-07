import React from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { TruckState } from '../sim/physics';

interface StatusModalProps {
  mode: 'paused' | 'gameover';
  state: TruckState;
  balanceEur: number;
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  mode,
  state,
  balanceEur,
  onResume,
  onRestart,
  onBackToTitle,
}) => {
  const isDelivered = state.outcome === 'delivered';
  const elapsedMin = Math.floor(state.elapsedSec / 60);
  const elapsedSec = Math.floor(state.elapsedSec % 60);
  const formattedTime = `${String(elapsedMin).padStart(2, '0')}:${String(elapsedSec).padStart(2, '0')}`;
  const grossReward = isDelivered
    ? Math.max(500, Math.round(state.route.rewardEur * (1 - state.damagePct * 0.006)))
    : 0;
  const netReward = isDelivered ? Math.max(250, grossReward - state.finesTotalEur) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'paused' ? 'Oyun Duraklatıldı' : 'Sefer Özeti'}
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-700 bg-[#121822] p-6 shadow-2xl">
        <div className="space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            {mode === 'paused'
              ? 'Simülasyon Duraklatıldı'
              : isDelivered
              ? 'Teslimat Başarılı'
              : 'Araç Arızalandı'}
          </div>
          <h2 className="font-display text-3xl font-bold text-white">
            {mode === 'paused'
              ? `${state.route.origin} → ${state.route.destination}`
              : isDelivered
              ? `${state.route.destination} Terminaline Ulaşıldı`
              : 'Hasar Limiti Aşıldı'}
          </h2>
          <p className="text-sm text-slate-400">
            {mode === 'paused'
              ? `${state.route.cargo} (${state.cargoTons} Ton)`
              : isDelivered
              ? 'Yük teslim edildi. Net sefer kazancı kasanıza eklendi.'
              : 'Tır %100 hasar aldığı için sefer tamamlanamadı.'}
          </p>
        </div>

        <div className="mt-5 grid grid-cols-4 gap-2 rounded-lg border border-slate-800 bg-[#0c1118] p-3 text-center">
          <div>
            <div className="text-[11px] text-slate-400">Süre</div>
            <div className="mt-0.5 font-mono-tabular text-sm font-bold text-white">
              {formattedTime}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Hasar</div>
            <div className="mt-0.5 font-mono-tabular text-sm font-bold text-slate-100">
              %{Math.round(state.damagePct)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Ceza</div>
            <div className="mt-0.5 font-mono-tabular text-sm font-bold text-red-400">
              -€{state.finesTotalEur}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">
              {isDelivered ? 'Net Kazanç' : 'Mesafe'}
            </div>
            <div className="mt-0.5 font-mono-tabular text-sm font-bold text-amber-400">
              {isDelivered
                ? `+€${netReward}`
                : `${Math.round((state.distanceM / state.route.simLengthM) * state.route.displayKm)} km`}
            </div>
          </div>
        </div>

        <div className="mt-2.5 text-center font-mono-tabular text-xs text-emerald-400">
          Güncel Galeri Bakiyesi: €{balanceEur.toLocaleString('tr-TR')}
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          {mode === 'paused' ? (
            <button
              type="button"
              onClick={onResume}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              Sürüşe Devam Et
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Yeni Sefer Başlat
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="rounded-lg border border-slate-700 bg-[#18202c] px-4 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:border-slate-500 cursor-pointer"
            >
              Sıfırla
            </button>
            <button
              type="button"
              onClick={onBackToTitle}
              className="rounded-lg border border-slate-700 bg-[#18202c] px-4 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:border-slate-500 cursor-pointer"
            >
              Ana Menü
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
