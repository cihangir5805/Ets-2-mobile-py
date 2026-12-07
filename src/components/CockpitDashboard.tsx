import React, { useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Lightbulb,
  Maximize2,
  Power,
  Volume2,
} from 'lucide-react';
import { Gear, MAX_STEER_DEG, TruckState } from '../sim/physics';
import { HShifter } from './HShifter';
import { TouchSteerMode } from './TitleScreen';

interface CockpitDashboardProps {
  state: TruckState;
  throttle: number;
  brake: number;
  clutch: number;
  touchSteerMode: TouchSteerMode;
  onSetThrottle: (v: number) => void;
  onSetBrake: (v: number) => void;
  onSetClutch: (v: number) => void;
  onSetSteerButtons: (dir: number) => void;
  onWheelTarget: (deg: number | null) => void;
  onShiftGear: (gear: Gear) => void;
  onToggleIgnition: () => void;
  onToggleHandbrake: () => void;
  onToggleRetarder: () => void;
  onToggleHeadlights: () => void;
  onToggleWipers: () => void;
  onToggleBlinker: (side: 'left' | 'right') => void;
  onLockLandscape: () => void;
  onHorn: () => void;
}

export const CockpitDashboard: React.FC<CockpitDashboardProps> = ({
  state,
  throttle,
  brake,
  clutch,
  touchSteerMode,
  onSetThrottle,
  onSetBrake,
  onSetClutch,
  onSetSteerButtons,
  onWheelTarget,
  onShiftGear,
  onToggleIgnition,
  onToggleHandbrake,
  onToggleRetarder,
  onToggleHeadlights,
  onToggleWipers,
  onToggleBlinker,
  onLockLandscape,
  onHorn,
}) => {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const wheelDragging = useRef(false);
  const lastPointerAngle = useRef(0);
  const virtualDeg = useRef(state.steerDeg);

  const getPointerAngle = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  };

  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    wheelDragging.current = true;
    virtualDeg.current = state.steerDeg;
    lastPointerAngle.current = getPointerAngle(e.clientX, e.clientY);
    onWheelTarget(virtualDeg.current);
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!wheelDragging.current) return;
    const cur = getPointerAngle(e.clientX, e.clientY);
    let delta = cur - lastPointerAngle.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    lastPointerAngle.current = cur;
    virtualDeg.current = Math.max(
      -MAX_STEER_DEG,
      Math.min(MAX_STEER_DEG, virtualDeg.current + delta * 1.45),
    );
    onWheelTarget(virtualDeg.current);
  };

  const handleWheelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!wheelDragging.current) return;
    wheelDragging.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    onWheelTarget(null);
  };

  const rpmNormalized = Math.min(1, Math.max(0, state.rpm / 2500));
  const rpmNeedleAngle = -130 + rpmNormalized * 260;
  const speedNormalized = Math.min(1, Math.max(0, state.speedKmh / 120));
  const speedNeedleAngle = -130 + speedNormalized * 260;

  const progressPct = Math.min(
    100,
    Math.round((state.distanceM / state.route.simLengthM) * 100),
  );
  const remainingKm = Math.max(
    0,
    Math.round((1 - state.distanceM / state.route.simLengthM) * state.route.displayKm),
  );

  return (
    <section
      aria-label="Tır Kokpit Kontrol Paneli"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex flex-nowrap flex-row items-end justify-between gap-1.5 sm:gap-2 p-1.5 sm:p-2 lg:p-3 select-none"
    >
      {/* LEFT WING (Sol Taraf): Debriyaj Pedalı + Direksiyon Simidi */}
      <div
        data-testid="left-controls"
        className="pointer-events-auto flex w-[184px] sm:w-[200px] lg:w-[258px] shrink-0 items-stretch gap-1.5 rounded-xl border border-slate-700/90 bg-[#0d1218]/95 p-1.5 lg:p-2 h-[132px] lg:h-[168px]"
      >
        <div className="w-[52px] sm:w-[60px] lg:w-[74px] shrink-0">
          <PedalPad
            label="Debriyaj"
            shortcut="C"
            value={clutch}
            accentClass="bg-blue-500"
            borderClass="border-blue-500/60"
            onChange={onSetClutch}
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col items-center justify-center">
          {touchSteerMode === 'tilt' ? (
            <div className="grid w-full grid-cols-2 gap-1">
              <button
                type="button"
                aria-label="Sola Dön"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onSetSteerButtons(-1);
                }}
                onPointerUp={() => onSetSteerButtons(0)}
                onPointerCancel={() => onSetSteerButtons(0)}
                className="flex min-h-[76px] lg:min-h-[100px] items-center justify-center rounded-lg border border-slate-700 bg-[#18202c] text-white active:border-amber-500 active:bg-amber-500/20 touch-none cursor-pointer"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                aria-label="Sağa Dön"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onSetSteerButtons(1);
                }}
                onPointerUp={() => onSetSteerButtons(0)}
                onPointerCancel={() => onSetSteerButtons(0)}
                className="flex min-h-[76px] lg:min-h-[100px] items-center justify-center rounded-lg border border-slate-700 bg-[#18202c] text-white active:border-amber-500 active:bg-amber-500/20 touch-none cursor-pointer"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </div>
          ) : (
            <div
              ref={wheelRef}
              role="slider"
              aria-label="Direksiyon Simidi"
              aria-valuemin={-MAX_STEER_DEG}
              aria-valuemax={MAX_STEER_DEG}
              aria-valuenow={Math.round(state.steerDeg)}
              tabIndex={0}
              onPointerDown={handleWheelPointerDown}
              onPointerMove={handleWheelPointerMove}
              onPointerUp={handleWheelPointerUp}
              onPointerCancel={handleWheelPointerUp}
              onDoubleClick={() => onWheelTarget(0)}
              className="relative flex h-[86px] w-[86px] sm:h-[92px] sm:w-[92px] lg:h-[120px] lg:w-[120px] items-center justify-center touch-none cursor-grab active:cursor-grabbing"
            >
              <svg
                viewBox="0 0 180 180"
                className="h-full w-full"
                style={{
                  transform: `rotate(${state.steerDeg}deg)`,
                }}
              >
                <circle
                  cx="90"
                  cy="90"
                  r="76"
                  fill="none"
                  stroke="#1f2733"
                  strokeWidth="18"
                />
                <circle
                  cx="90"
                  cy="90"
                  r="76"
                  fill="none"
                  stroke="#334155"
                  strokeWidth="2"
                  strokeDasharray="6 14"
                />
                <path
                  d="M81 14 L99 14"
                  stroke="#f59e0b"
                  strokeWidth="12"
                  strokeLinecap="butt"
                />
                <path
                  d="M22 90 L66 90 M114 90 L158 90 M90 112 L90 158"
                  stroke="#273242"
                  strokeWidth="15"
                  strokeLinecap="round"
                />
                <circle
                  cx="90"
                  cy="90"
                  r="28"
                  fill="#11161d"
                  stroke="#3b485d"
                  strokeWidth="2.5"
                />
                <text
                  x="90"
                  y="94"
                  textAnchor="middle"
                  fill="#cbd5e1"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="Barlow Condensed, sans-serif"
                  letterSpacing="1"
                >
                  EURO
                </text>
              </svg>
            </div>
          )}

          <div className="mt-0.5 flex w-full items-center justify-between px-1 text-[10px] text-slate-400">
            <span>Simit</span>
            <span className="font-mono-tabular font-semibold text-amber-400">
              {state.steerDeg > 0 ? `+${Math.round(state.steerDeg)}°` : `${Math.round(state.steerDeg)}°`}
            </span>
          </div>
        </div>
      </div>

      {/* CENTER: European Instrument Cluster + Cabin Switches */}
      <div className="pointer-events-auto flex-1 min-w-0 max-w-[440px] flex flex-col justify-between gap-1 rounded-xl border border-slate-700/90 bg-[#0d1218]/95 p-1.5 lg:p-2.5">
        <div className="flex items-center justify-around gap-1 sm:gap-2">
          {/* RPM Gauge */}
          <div className="relative flex flex-col items-center">
            <svg viewBox="0 0 120 100" className="h-11 w-14 lg:h-16 lg:w-20">
              <path
                d="M 20 82 A 45 45 0 1 1 100 82"
                fill="none"
                stroke="#1e293b"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <path
                d="M 38 30 A 45 45 0 0 1 78 27"
                fill="none"
                stroke="#10b981"
                strokeWidth="6"
              />
              <path
                d="M 96 42 A 45 45 0 0 1 100 82"
                fill="none"
                stroke="#ef4444"
                strokeWidth="6"
              />
              <g transform={`translate(60 62) rotate(${rpmNeedleAngle})`}>
                <line
                  x1="0"
                  y1="6"
                  x2="0"
                  y2="-36"
                  stroke="#f59e0b"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <circle cx="0" cy="0" r="5" fill="#e2e8f0" />
              </g>
              <text
                x="60"
                y="84"
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {Math.round(state.rpm)} RPM
              </text>
            </svg>
          </div>

          {/* Center Gear & Engine/Turbo Indicator */}
          <div className="flex min-w-[74px] flex-col items-center justify-center rounded-md border border-slate-800 bg-[#080c12] px-2 py-0.5 lg:px-3 lg:py-1">
            <span className="text-[9px] uppercase tracking-wider text-slate-400">
              {state.engineRunning ? 'Vites' : 'Motor Kapalı'}
            </span>
            <span
              data-testid="hud-gear"
              className={`font-display text-lg font-bold leading-none tabular-nums lg:text-2xl ${
                state.gear === 'R'
                  ? 'text-red-400'
                  : state.gear === 'N'
                  ? 'text-emerald-400'
                  : 'text-amber-400'
              }`}
            >
              {state.gear}
            </span>
            <span className="mt-0.5 font-mono-tabular text-[9px] text-slate-400">
              {state.turboBar.toFixed(1)}b · {state.cargoTons}T
            </span>
          </div>

          {/* Speedometer Gauge */}
          <div className="relative flex flex-col items-center">
            <svg viewBox="0 0 120 104" className="h-11 w-14 lg:h-16 lg:w-20">
              <path
                d="M 20 80 A 45 45 0 1 1 100 80"
                fill="none"
                stroke="#1e293b"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <g transform={`translate(60 56) rotate(${speedNeedleAngle})`}>
                <line
                  x1="0"
                  y1="4"
                  x2="0"
                  y2="-31"
                  stroke="#f8fafc"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <circle cx="0" cy="0" r="4.5" fill="#f59e0b" />
              </g>
              <text
                x="60"
                y="93"
                textAnchor="middle"
                fill="#f8fafc"
                fontSize="14"
                fontWeight="700"
                fontFamily="Barlow Condensed, sans-serif"
              >
                {Math.round(state.speedKmh)} KM/S
              </text>
            </svg>
          </div>
        </div>

        {/* Auxiliary Metrics Strip */}
        <div className="grid grid-cols-4 gap-1 border-t border-slate-800/80 pt-0.5 text-center font-mono-tabular text-[9px] lg:text-[11px]">
          <div>
            <span className="text-slate-500">Hava </span>
            <span className={state.airPressureBar < 5.5 ? 'text-red-400 font-semibold' : 'text-slate-200'}>
              {state.airPressureBar.toFixed(1)}b
            </span>
          </div>
          <div>
            <span className="text-slate-500">Yakıt </span>
            <span className="text-slate-200">%{Math.round(state.fuelPct)}</span>
          </div>
          <div>
            <span className="text-slate-500">Hasar </span>
            <span className={state.damagePct > 25 ? 'text-red-400 font-semibold' : 'text-slate-200'}>
              %{Math.round(state.damagePct)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">Kalan </span>
            <span className="text-amber-400">
              {remainingKm}km<span className="hidden lg:inline"> ({progressPct}%)</span>
            </span>
          </div>
        </div>

        {/* Cabin Switches Row: Ignition, Handbrake, Retarder, Fullscreen Landscape, Lights, Wipers, Blinkers, Horn */}
        <div className="grid grid-cols-9 gap-1">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Kontak Aç Kapat"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleIgnition();
            }}
            title="Kontak / Marş (K)"
            className={`flex h-7 lg:h-9 items-center justify-center gap-1 rounded-md border text-[10px] font-bold transition-colors cursor-pointer ${
              state.engineRunning
                ? 'border-emerald-500/70 bg-emerald-500/20 text-emerald-300'
                : 'border-amber-400 bg-amber-500/25 text-amber-200'
            }`}
          >
            <Power className="h-3.5 w-3.5 shrink-0" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="El Freni"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleHandbrake();
            }}
            title="El Freni (Space)"
            className={`flex h-7 lg:h-9 items-center justify-center rounded-md border font-display text-xs font-bold transition-colors cursor-pointer ${
              state.handbrake
                ? 'border-red-500 bg-red-600 text-white'
                : 'border-slate-700 bg-[#18202c] text-slate-400 hover:text-white'
            }`}
          >
            (P)
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Retarder Freni"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleRetarder();
            }}
            title="Yokuş Retarder Freni (B)"
            className={`flex h-7 lg:h-9 items-center justify-center rounded-md border font-display text-[10px] font-bold transition-colors cursor-pointer ${
              state.retarderActive
                ? 'border-sky-400 bg-sky-500/25 text-sky-300'
                : 'border-slate-700 bg-[#18202c] text-slate-400 hover:text-white'
            }`}
          >
            RTD
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Tam Ekran Yatay"
            onClick={(e) => {
              e.currentTarget.blur();
              onLockLandscape();
            }}
            title="Tam Ekran Yatay Mod"
            className="flex h-7 lg:h-9 items-center justify-center rounded-md border border-slate-700 bg-[#18202c] text-slate-300 transition-colors hover:border-amber-400 hover:text-amber-300 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Farlar"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleHeadlights();
            }}
            title="Farlar (L)"
            className={`flex h-7 lg:h-9 items-center justify-center rounded-md border transition-colors cursor-pointer ${
              state.headlights
                ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                : 'border-slate-700 bg-[#18202c] text-slate-400 hover:text-white'
            }`}
          >
            <Lightbulb className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Silecekler"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleWipers();
            }}
            title="Silecekler (X)"
            className={`flex h-7 lg:h-9 items-center justify-center rounded-md border transition-colors cursor-pointer ${
              state.wipers
                ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                : 'border-slate-700 bg-[#18202c] text-slate-400 hover:text-white'
            }`}
          >
            <CloudRain className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Sol Sinyal"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleBlinker('left');
            }}
            title="Sol Sinyal (Q)"
            className={`flex h-7 lg:h-9 items-center justify-center rounded-md border transition-colors cursor-pointer ${
              state.blinkerLeft
                ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                : 'border-slate-700 bg-[#18202c] text-slate-400 hover:text-white'
            }`}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Sağ Sinyal"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleBlinker('right');
            }}
            title="Sağ Sinyal (E)"
            className={`flex h-7 lg:h-9 items-center justify-center rounded-md border transition-colors cursor-pointer ${
              state.blinkerRight
                ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                : 'border-slate-700 bg-[#18202c] text-slate-400 hover:text-white'
            }`}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Havalı Korna"
            onClick={(e) => {
              e.currentTarget.blur();
              onHorn();
            }}
            title="Korna (H)"
            className="flex h-7 lg:h-9 items-center justify-center rounded-md border border-slate-700 bg-[#18202c] text-slate-300 transition-colors hover:border-amber-400 hover:text-amber-300 active:bg-amber-500/20 cursor-pointer"
          >
            <Volume2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* RIGHT WING (Sağ Taraf): H-Vites DOĞRUDAN Fren ve Gaz Butonlarının Üzerinde */}
      <div
        data-testid="right-controls-column"
        className="pointer-events-auto flex w-[184px] sm:w-[196px] lg:w-[232px] shrink-0 flex-col items-stretch gap-1.5"
      >
        <HShifter
          gear={state.gear}
          transmission={state.transmission}
          onShiftGear={onShiftGear}
        />

        <div
          data-testid="right-pedals"
          className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-700/90 bg-[#0d1218]/95 p-1.5 lg:p-2 h-[82px] lg:h-[104px]"
        >
          <PedalPad
            label="Fren"
            shortcut="S"
            value={brake}
            accentClass="bg-red-500"
            borderClass="border-red-500/60"
            onChange={onSetBrake}
          />
          <PedalPad
            label="Gaz"
            shortcut="W"
            value={throttle}
            accentClass="bg-emerald-500"
            borderClass="border-emerald-500/60"
            onChange={onSetThrottle}
          />
        </div>
      </div>
    </section>
  );
};

interface PedalPadProps {
  label: string;
  shortcut: string;
  value: number;
  accentClass: string;
  borderClass: string;
  onChange: (v: number) => void;
}

const PedalPad: React.FC<PedalPadProps> = ({
  label,
  shortcut,
  value,
  accentClass,
  borderClass,
  onChange,
}) => {
  const dragging = useRef(false);

  const computeFromPointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = 1 - (e.clientY - rect.top) / Math.max(1, rect.height);
    onChange(Math.max(0.35, Math.min(1, rel * 1.2)));
  };

  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={`${label} Pedalı (${shortcut})`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragging.current = true;
        computeFromPointer(e);
      }}
      onPointerMove={(e) => {
        if (dragging.current) computeFromPointer(e);
      }}
      onPointerUp={(e) => {
        dragging.current = false;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        onChange(0);
      }}
      onPointerCancel={() => {
        dragging.current = false;
        onChange(0);
      }}
      className={`relative flex h-full min-h-[60px] flex-col items-center justify-between overflow-hidden rounded-md border bg-[#0b0f15] p-1 lg:p-1.5 touch-none cursor-pointer ${
        value > 0.05 ? borderClass : 'border-slate-800'
      }`}
    >
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 opacity-45 ${accentClass}`}
        style={{ height: `${Math.round(value * 100)}%` }}
      />
      <span className="relative z-10 font-mono-tabular text-[9px] font-semibold text-slate-400 lg:text-[11px]">
        {shortcut}
      </span>
      <div className="relative z-10 flex w-6 flex-col gap-1 opacity-45">
        <span className="h-1 w-full rounded bg-slate-400" />
        <span className="h-1 w-full rounded bg-slate-400" />
        <span className="h-1 w-full rounded bg-slate-400" />
      </div>
      <span className="relative z-10 text-[10px] font-semibold text-slate-100 lg:text-xs">
        {label}
      </span>
    </button>
  );
};
