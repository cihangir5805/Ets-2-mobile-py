import React, { useState } from 'react';
import { Check, Lock, Play, ShoppingBag, Smartphone, Tablet, Truck, X } from 'lucide-react';
import { ROUTES, RouteJob, TONNAGE_OPTIONS, TransmissionMode } from '../sim/physics';
import { PlayerGarageSave, TRUCK_FLEET, getTruckById } from '../sim/trucks';

export type TouchSteerMode = 'wheel' | 'tilt';

interface TitleScreenProps {
  garageSave: PlayerGarageSave;
  onSelectOrBuyTruck: (truckId: string) => void;
  selectedRoute: RouteJob;
  onSelectRoute: (route: RouteJob) => void;
  cargoTons: number;
  onSelectTonnage: (tons: number) => void;
  transmission: TransmissionMode;
  onSelectTransmission: (mode: TransmissionMode) => void;
  touchSteerMode: TouchSteerMode;
  onSelectTouchSteerMode: (mode: TouchSteerMode) => void;
  onStart: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  garageSave,
  onSelectOrBuyTruck,
  selectedRoute,
  onSelectRoute,
  cargoTons,
  onSelectTonnage,
  transmission,
  onSelectTransmission,
  touchSteerMode,
  onSelectTouchSteerMode,
  onStart,
}) => {
  const [galleryOpen, setGalleryOpen] = useState(false);
  const activeTruck = getTruckById(garageSave.selectedTruckId);

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto"
      style={{
        background:
          'linear-gradient(155deg, rgba(11,15,20,0.88) 0%, rgba(11,15,20,0.76) 55%, rgba(11,15,20,0.45) 100%)',
      }}
    >
      {/* Top App Bar */}
      <header className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-800/70 bg-[#0b0f14]/88 px-4 py-1.5 lg:border-b-0 lg:bg-transparent lg:px-10 lg:pt-4">
        <div className="flex min-w-0 items-center gap-2 lg:gap-3">
          <svg
            viewBox="0 0 44 44"
            className="h-7 w-7 shrink-0 lg:h-9 lg:w-9"
            aria-hidden="true"
          >
            <rect
              x="2"
              y="2"
              width="40"
              height="40"
              rx="8"
              fill="#131a24"
              stroke="#f59e0b"
              strokeWidth="2"
            />
            <path
              d="M9 28h26M12 28V16h13l6 6v6"
              fill="none"
              stroke="#f8fafc"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="16" cy="29" r="3" fill="#f59e0b" />
            <circle cx="29" cy="29" r="3" fill="#f59e0b" />
            <path
              d="M16 19h7v4h-7z"
              fill="#f59e0b"
              fillOpacity="0.3"
              stroke="#f59e0b"
              strokeWidth="1.2"
            />
          </svg>
          <div className="min-w-0">
            <div className="truncate font-display text-lg font-bold tracking-wide text-slate-100 lg:text-2xl">
              EUROTRUCK 3D KABİN
            </div>
            <div className="truncate text-[10px] text-slate-400 lg:text-xs">
              V8 Motor · Kafa Çevirme · Canlı Yan Aynalar · 8 Çekici
            </div>
          </div>
        </div>

        {/* Career Balance + Truck Gallery Trigger */}
        <div className="flex shrink-0 items-center gap-2">
          <div
            data-testid="garage-balance"
            className="rounded-lg border border-emerald-500/40 bg-[#0d1613] px-2.5 py-1 font-mono-tabular text-xs font-bold text-emerald-400 lg:text-sm"
          >
            Kasa: €{garageSave.balanceEur.toLocaleString('tr-TR')}
          </div>
          <button
            type="button"
            data-testid="open-gallery-btn"
            onClick={() => setGalleryOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/60 bg-[#1a222d] px-2.5 py-1 text-xs font-bold text-amber-300 transition-colors hover:border-amber-400 hover:text-amber-200 cursor-pointer lg:px-3 lg:py-1.5 lg:text-sm"
          >
            <Truck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate max-w-[140px] sm:max-w-none">
              {activeTruck.brand} {activeTruck.hp} HP
            </span>
            <span className="hidden sm:inline text-slate-400 font-normal">· Galeri (8)</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-1.5 px-4 py-1 lg:gap-3 lg:px-10">
        <div className="max-w-2xl space-y-0.5">
          <h1
            className="font-display text-xl font-bold leading-tight tracking-tight text-white lg:text-4xl"
            style={{ textWrap: 'balance' }}
          >
            Gerçekçi V8 Dizel &amp; Detaylı 3D İç Kokpit
          </h1>
          <p className="hidden lg:block text-sm leading-relaxed text-slate-300">
            Ön camı sürükleyip kafanızı çevirin, yan aynalardan trafiği kontrol edin, kırmızı ışık ve
            dik yokuş hız cezalarına dikkat edin. Kazandığınız parayla 8 farklı tır satın alın.
          </p>
        </div>

        {/* Route Job Cards */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400 lg:text-xs">
            <span>Sefer Rotası</span>
            <span className="font-mono-tabular text-amber-400">
              Ödül: €{selectedRoute.rewardEur} · {cargoTons} Ton · {activeTruck.sound.label}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {ROUTES.map((route) => {
              const active = selectedRoute.id === route.id;
              return (
                <button
                  key={route.id}
                  type="button"
                  onClick={() => onSelectRoute(route)}
                  className={`flex min-h-[46px] flex-col items-start justify-between rounded-xl border p-2 text-left transition-colors lg:p-3 cursor-pointer ${
                    active
                      ? 'border-amber-500 bg-[#1a222d] text-white'
                      : 'border-slate-800 bg-[#121820]/90 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div>
                    <div className="font-display text-sm font-bold tracking-wide lg:text-lg">
                      {route.origin} → {route.destination}
                    </div>
                    <div className="text-[10px] text-slate-400 lg:text-xs">
                      {route.cargo}
                    </div>
                  </div>
                  <div className="mt-0.5 font-mono-tabular text-[10px] text-amber-400 lg:text-xs">
                    {route.displayKm} km · {route.massTons}T
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tonnage + Gearbox + Steering Settings Row */}
        <div className="grid grid-cols-3 gap-2">
          {/* Tonnage Selector */}
          <div className="space-y-0.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 lg:text-[11px]">
              Dorse Yük Tonajı
            </div>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-[#11171f] p-1">
              {TONNAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`tonnage-${opt.massTons}`}
                  onClick={() => onSelectTonnage(opt.massTons)}
                  className={`min-h-[30px] lg:min-h-[38px] rounded-lg px-1 py-1 text-[10px] lg:text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    cargoTons === opt.massTons
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.massTons}T
                </button>
              ))}
            </div>
          </div>

          {/* Transmission Mode */}
          <div className="space-y-0.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 lg:text-[11px]">
              Şanzıman Modu
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-[#11171f] p-1">
              <button
                type="button"
                onClick={() => onSelectTransmission('manual')}
                className={`min-h-[30px] lg:min-h-[38px] rounded-lg px-1.5 py-1 text-[10px] lg:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  transmission === 'manual'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Manuel (C)
              </button>
              <button
                type="button"
                onClick={() => onSelectTransmission('automatic')}
                className={`min-h-[30px] lg:min-h-[38px] rounded-lg px-1.5 py-1 text-[10px] lg:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  transmission === 'automatic'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Otomatik
              </button>
            </div>
          </div>

          {/* Touch Steering Mode */}
          <div className="space-y-0.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 lg:text-[11px]">
              Direksiyon Kontrolü
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-[#11171f] p-1">
              <button
                type="button"
                onClick={() => onSelectTouchSteerMode('wheel')}
                className={`inline-flex min-h-[30px] lg:min-h-[38px] items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[10px] lg:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  touchSteerMode === 'wheel'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Tablet className="h-3 w-3 shrink-0" />
                Simit
              </button>
              <button
                type="button"
                onClick={() => onSelectTouchSteerMode('tilt')}
                className={`inline-flex min-h-[30px] lg:min-h-[38px] items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[10px] lg:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  touchSteerMode === 'tilt'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Smartphone className="h-3 w-3 shrink-0" />
                Tuşlar
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Start Dock */}
      <footer className="shrink-0 border-t border-slate-800/80 bg-[#0b0f14]/92 px-4 py-1.5 lg:border-t-0 lg:bg-transparent lg:px-10 lg:pb-5">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="inline-flex min-h-[44px] items-center justify-center gap-2.5 rounded-xl bg-amber-500 px-7 py-2 text-base font-bold text-slate-950 transition-transform hover:bg-amber-400 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="h-5 w-5 fill-current" />
            Sürüşe Başla
          </button>

          <div className="hidden flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400 md:flex">
            <span>W/S Gaz-Fren</span>
            <span aria-hidden="true">·</span>
            <span>C Debriyaj</span>
            <span aria-hidden="true">·</span>
            <span>B Retarder</span>
            <span aria-hidden="true">·</span>
            <span>Cam Sürükle: Kafa Çevir</span>
            <span aria-hidden="true">·</span>
            <span>Space El Freni</span>
            <span aria-hidden="true">·</span>
            <span>K Kontak</span>
          </div>
        </div>
      </footer>

      {/* 8-Truck Dealership / Garage Modal */}
      {galleryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tır Galerisi"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3 sm:p-5"
        >
          <div className="flex max-h-full w-full max-w-4xl flex-col rounded-xl border border-slate-700 bg-[#0f151e] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  TIR GALERİSİ &amp; MOTOR SESLERİ (8 ÇEKİCİ)
                </h2>
                <p className="text-xs text-slate-400">
                  Her tır farklı V8 / Sıralı 6 dizel ses profiline ve çekiş torkuna sahiptir.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono-tabular text-sm font-bold text-emerald-400">
                  Kasa: €{garageSave.balanceEur.toLocaleString('tr-TR')}
                </span>
                <button
                  type="button"
                  aria-label="Galeriyi Kapat"
                  onClick={() => setGalleryOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-[#18202c] text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 overflow-y-auto p-4 sm:grid-cols-2 lg:grid-cols-4">
              {TRUCK_FLEET.map((t) => {
                const owned = garageSave.unlockedIds.includes(t.id);
                const selected = garageSave.selectedTruckId === t.id;
                const affordable = garageSave.balanceEur >= t.priceEur;
                const swatch = `#${t.cabColorHex.toString(16).padStart(6, '0')}`;

                return (
                  <div
                    key={t.id}
                    data-testid={`truck-card-${t.id}`}
                    className={`flex flex-col justify-between rounded-xl border p-3 ${
                      selected
                        ? 'border-amber-500 bg-[#1a222e]'
                        : 'border-slate-800 bg-[#131a24]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: swatch }}
                        />
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-amber-300">
                          {t.sound.engineType.toUpperCase()} · {t.hp} HP
                        </span>
                      </div>
                      <div className="mt-1.5 font-display text-base font-bold text-white">
                        {t.brand} {t.model}
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-sky-300">
                        {t.sound.label}
                      </div>
                      <div className="mt-1 font-mono-tabular text-[11px] text-slate-400">
                        Tork: {t.torqueNm} Nm
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!owned && !affordable}
                      onClick={() => onSelectOrBuyTruck(t.id)}
                      className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
                        selected
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 cursor-default'
                          : owned
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer'
                          : affordable
                          ? 'bg-sky-500 text-slate-950 hover:bg-sky-400 cursor-pointer'
                          : 'bg-slate-800/70 text-slate-500 border border-slate-800 cursor-not-allowed'
                      }`}
                    >
                      {selected ? (
                        <>
                          <Check className="h-3.5 w-3.5" /> Seçili
                        </>
                      ) : owned ? (
                        'Seç ve Sür'
                      ) : affordable ? (
                        <>
                          <ShoppingBag className="h-3.5 w-3.5" /> Satın Al (€{t.priceEur.toLocaleString('tr-TR')})
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" /> €{t.priceEur.toLocaleString('tr-TR')}
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
