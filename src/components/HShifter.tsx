import React, { useRef, useState } from 'react';
import { Gear, TransmissionMode } from '../sim/physics';

interface HShifterProps {
  gear: Gear;
  transmission: TransmissionMode;
  onShiftGear: (gear: Gear) => void;
}

interface GateCoord {
  gear: Gear;
  xPct: number;
  yPct: number;
}

// 4-column H-gate:
// Cols: 16%, 38.5%, 61.5%, 84%
// Rows: Top 22% (1, 3, 5, R), Mid 50% (N), Bot 78% (2, 4, 6)
const GATE_COORDS: GateCoord[] = [
  { gear: 1, xPct: 16, yPct: 22 },
  { gear: 3, xPct: 38.5, yPct: 22 },
  { gear: 5, xPct: 61.5, yPct: 22 },
  { gear: 'R', xPct: 84, yPct: 22 },
  { gear: 'N', xPct: 50, yPct: 50 },
  { gear: 2, xPct: 16, yPct: 78 },
  { gear: 4, xPct: 38.5, yPct: 78 },
  { gear: 6, xPct: 61.5, yPct: 78 },
];

function getCoordForGear(gear: Gear): { xPct: number; yPct: number } {
  return GATE_COORDS.find((g) => g.gear === gear) ?? { xPct: 50, yPct: 50 };
}

function findNearestGate(xPct: number, yPct: number): GateCoord {
  // Neutral deadzone band across horizontal rail (40%..60% Y)
  if (yPct >= 41 && yPct <= 59) {
    return { gear: 'N', xPct: Math.max(16, Math.min(84, xPct)), yPct: 50 };
  }
  let best = GATE_COORDS[0];
  let bestDist = Infinity;
  for (const g of GATE_COORDS) {
    if (g.gear === 'N') continue;
    const dx = xPct - g.xPct;
    const dy = yPct - g.yPct;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = g;
    }
  }
  return best;
}

export const HShifter: React.FC<HShifterProps> = ({
  gear,
  transmission,
  onShiftGear,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const lastDragGearRef = useRef<Gear>(gear);
  const [dragPos, setDragPos] = useState<{ xPct: number; yPct: number } | null>(null);

  const activeCoord = dragPos ?? getCoordForGear(gear);

  const toLocalPct = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return { xPct: 50, yPct: 50 };
    const rect = el.getBoundingClientRect();
    const xPct = Math.max(10, Math.min(90, ((clientX - rect.left) / Math.max(1, rect.width)) * 100));
    const yPct = Math.max(14, Math.min(86, ((clientY - rect.top) / Math.max(1, rect.height)) * 100));
    return { xPct, yPct };
  };

  const handleKnobPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    lastDragGearRef.current = gear;
    const pos = toLocalPct(e.clientX, e.clientY);
    setDragPos(pos);
  };

  const handleKnobPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const pos = toLocalPct(e.clientX, e.clientY);
    // Snap visual knob softly inside H-gate channels
    let snappedX = pos.xPct;
    let snappedY = pos.yPct;
    if (pos.yPct >= 41 && pos.yPct <= 59) {
      snappedY = 50;
    } else {
      // Lock X near nearest vertical leg when inside top/bottom gate
      const legs = [16, 38.5, 61.5, 84];
      snappedX = legs.reduce((a, b) => (Math.abs(b - pos.xPct) < Math.abs(a - pos.xPct) ? b : a));
      if (snappedX === 84 && pos.yPct > 50) snappedY = 50; // No bottom-right slot under R
    }
    setDragPos({ xPct: snappedX, yPct: snappedY });

    const candidate = findNearestGate(pos.xPct, pos.yPct);
    const threshold = candidate.gear === 'N' ? true : Math.abs(pos.yPct - candidate.yPct) < 20;
    if (threshold && candidate.gear !== lastDragGearRef.current) {
      lastDragGearRef.current = candidate.gear;
      onShiftGear(candidate.gear);
    }
  };

  const handleKnobPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const pos = toLocalPct(e.clientX, e.clientY);
    const nearest = findNearestGate(pos.xPct, pos.yPct);
    if (nearest.gear !== gear) {
      onShiftGear(nearest.gear);
    }
    setDragPos(null);
  };

  return (
    <div
      data-testid="h-shifter"
      role="group"
      aria-label="H Vites Kutusu"
      className="pointer-events-auto flex w-full flex-col rounded-xl border border-slate-700/90 bg-[#0d131c]/95 p-1 lg:p-2 select-none"
    >
      <div className="mb-0.5 lg:mb-1 flex items-center justify-between px-1">
        <span className="font-display text-[10px] font-bold uppercase tracking-wider text-slate-300 lg:text-xs">
          H-Vites {transmission === 'manual' ? '(Manuel)' : '(Oto)'}
        </span>
        <span
          className={`rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold leading-none ${
            gear === 'R'
              ? 'bg-red-500/20 text-red-400'
              : gear === 'N'
              ? 'bg-emerald-500/20 text-emerald-300'
              : 'bg-amber-500/20 text-amber-300'
          }`}
        >
          {gear === 'N' ? 'BOŞ (N)' : gear === 'R' ? 'GERİ (R)' : `${gear}. VİTES`}
        </span>
      </div>

      {/* H-Gate Track Plate */}
      <div
        ref={padRef}
        className="relative h-[82px] lg:h-[118px] w-full rounded-lg border border-slate-800 bg-[#070a0f] touch-none"
      >
        {/* Engraved H-Pattern Metal Channels */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {/* Horizontal Neutral Rail */}
          <line x1="16" y1="50" x2="84" y2="50" stroke="#1e293b" strokeWidth="7" strokeLinecap="round" />
          {/* Vertical Leg 1-2 */}
          <line x1="16" y1="22" x2="16" y2="78" stroke="#1e293b" strokeWidth="7" strokeLinecap="round" />
          {/* Vertical Leg 3-4 */}
          <line x1="38.5" y1="22" x2="38.5" y2="78" stroke="#1e293b" strokeWidth="7" strokeLinecap="round" />
          {/* Vertical Leg 5-6 */}
          <line x1="61.5" y1="22" x2="61.5" y2="78" stroke="#1e293b" strokeWidth="7" strokeLinecap="round" />
          {/* Vertical Leg R (top right) */}
          <line x1="84" y1="22" x2="84" y2="50" stroke="#1e293b" strokeWidth="7" strokeLinecap="round" />

          {/* Inner bright groove */}
          <line x1="16" y1="50" x2="84" y2="50" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
          <line x1="16" y1="22" x2="16" y2="78" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
          <line x1="38.5" y1="22" x2="38.5" y2="78" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
          <line x1="61.5" y1="22" x2="61.5" y2="78" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
          <line x1="84" y1="22" x2="84" y2="50" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
        </svg>

        {/* Tappable Gear Gate Slots */}
        {GATE_COORDS.map((slot) => {
          const isCurrent = gear === slot.gear;
          const isNeutral = slot.gear === 'N';
          return (
            <button
              key={String(slot.gear)}
              type="button"
              tabIndex={-1}
              aria-label={`Vites ${slot.gear}`}
              onClick={(e) => {
                e.currentTarget.blur();
                onShiftGear(slot.gear);
              }}
              style={{
                left: `${slot.xPct}%`,
                top: `${slot.yPct}%`,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute z-10 flex items-center justify-center rounded-md font-display font-bold cursor-pointer ${
                isNeutral
                  ? 'h-5 w-7 text-[10px] md:h-7 md:w-9 md:text-xs'
                  : 'h-6 w-6 text-[11px] md:h-8 md:w-8 md:text-sm'
              } ${
                isCurrent
                  ? slot.gear === 'R'
                    ? 'bg-red-600/35 text-red-300 border border-red-500/70'
                    : isNeutral
                    ? 'bg-emerald-600/35 text-emerald-300 border border-emerald-500/70'
                    : 'bg-amber-500/30 text-amber-300 border border-amber-400/70'
                  : 'bg-[#121924]/90 text-slate-300 border border-slate-700/80 hover:border-slate-500 hover:text-white'
              }`}
            >
              {slot.gear}
            </button>
          );
        })}

        {/* Draggable Shift Knob */}
        <div
          onPointerDown={handleKnobPointerDown}
          onPointerMove={handleKnobPointerMove}
          onPointerUp={handleKnobPointerUp}
          onPointerCancel={handleKnobPointerUp}
          title="Vites Topuzunu Sürükleyin"
          style={{
            left: `${activeCoord.xPct}%`,
            top: `${activeCoord.yPct}%`,
            transform: 'translate(-50%, -50%)',
          }}
          className={`absolute z-20 flex h-7 w-7 md:h-9 md:w-9 items-center justify-center rounded-full border-2 cursor-grab active:cursor-grabbing touch-none ${
            gear === 'R'
              ? 'border-red-400 bg-gradient-to-b from-red-600 to-red-900 text-white'
              : gear === 'N'
              ? 'border-emerald-400 bg-gradient-to-b from-slate-700 to-slate-900 text-emerald-300'
              : 'border-amber-400 bg-gradient-to-b from-slate-700 to-slate-950 text-amber-300'
          }`}
        >
          <span className="font-display text-xs sm:text-sm font-bold leading-none">
            {gear}
          </span>
        </div>
      </div>
    </div>
  );
};
