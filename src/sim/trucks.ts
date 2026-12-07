export interface TruckSoundProfile {
  engineType: 'v8' | 'i6';
  label: string;
  baseHz: number;
  maxHz: number;
  bankDetuneHz: number;
  subRatio: number;
  exhaustRatio: number;
  lfoMult: number;
  filterBaseHz: number;
  filterSpanHz: number;
  saturation: number;
  rumbleGain: number;
}

export interface TruckSpec {
  id: string;
  brand: string;
  model: string;
  hp: number;
  torqueNm: number;
  maxRpm: number;
  priceEur: number;
  cabColorHex: number;
  accentHex: number;
  sound: TruckSoundProfile;
}

export const TRUCK_FLEET: TruckSpec[] = [
  {
    id: 'daf-xf',
    brand: 'DAF',
    model: 'XF 480 SuperSpace',
    hp: 480,
    torqueNm: 2500,
    maxRpm: 2400,
    priceEur: 0,
    cabColorHex: 0xd9480f,
    accentHex: 0xf59e0b,
    sound: {
      engineType: 'i6',
      label: 'MX-13 Sıralı 6 Dizel',
      baseHz: 25,
      maxHz: 86,
      bankDetuneHz: 0.8,
      subRatio: 0.5,
      exhaustRatio: 1.5,
      lfoMult: 1.5,
      filterBaseHz: 145,
      filterSpanHz: 390,
      saturation: 2.3,
      rumbleGain: 0.085,
    },
  },
  {
    id: 'ford-fmax',
    brand: 'Ford Trucks',
    model: 'F-MAX 500',
    hp: 500,
    torqueNm: 2550,
    maxRpm: 2400,
    priceEur: 5500,
    cabColorHex: 0x1d4ed8,
    accentHex: 0x38bdf8,
    sound: {
      engineType: 'i6',
      label: 'Ecotorq 12.7L Tok Dizel',
      baseHz: 24,
      maxHz: 82,
      bankDetuneHz: 1.1,
      subRatio: 0.5,
      exhaustRatio: 1.35,
      lfoMult: 1.45,
      filterBaseHz: 135,
      filterSpanHz: 370,
      saturation: 2.5,
      rumbleGain: 0.09,
    },
  },
  {
    id: 'iveco-sway',
    brand: 'Iveco',
    model: 'S-Way 530 XP',
    hp: 530,
    torqueNm: 2650,
    maxRpm: 2450,
    priceEur: 8500,
    cabColorHex: 0xb91c1c,
    accentHex: 0xfbbf24,
    sound: {
      engineType: 'i6',
      label: 'Cursor 13 Sert Egzoz',
      baseHz: 27,
      maxHz: 92,
      bankDetuneHz: 1.4,
      subRatio: 0.5,
      exhaustRatio: 1.65,
      lfoMult: 1.6,
      filterBaseHz: 160,
      filterSpanHz: 420,
      saturation: 2.7,
      rumbleGain: 0.09,
    },
  },
  {
    id: 'renault-thigh',
    brand: 'Renault Trucks',
    model: 'T-High 520 Evolution',
    hp: 520,
    torqueNm: 2600,
    maxRpm: 2450,
    priceEur: 11500,
    cabColorHex: 0x334155,
    accentHex: 0xef4444,
    sound: {
      engineType: 'i6',
      label: 'DTI 13 Metalik Kükreme',
      baseHz: 26,
      maxHz: 89,
      bankDetuneHz: 1.2,
      subRatio: 0.5,
      exhaustRatio: 1.55,
      lfoMult: 1.55,
      filterBaseHz: 155,
      filterSpanHz: 410,
      saturation: 2.6,
      rumbleGain: 0.088,
    },
  },
  {
    id: 'man-tgx',
    brand: 'MAN',
    model: 'TGX 18.640 D38',
    hp: 640,
    torqueNm: 3050,
    maxRpm: 2450,
    priceEur: 16500,
    cabColorHex: 0x0f766e,
    accentHex: 0x34d399,
    sound: {
      engineType: 'i6',
      label: 'D38 15.2L Kalın Bas',
      baseHz: 21,
      maxHz: 75,
      bankDetuneHz: 1.8,
      subRatio: 0.5,
      exhaustRatio: 1.33,
      lfoMult: 1.35,
      filterBaseHz: 125,
      filterSpanHz: 350,
      saturation: 2.9,
      rumbleGain: 0.10,
    },
  },
  {
    id: 'mb-actros',
    brand: 'Mercedes-Benz',
    model: 'Actros 1863 GigaSpace',
    hp: 630,
    torqueNm: 3100,
    maxRpm: 2450,
    priceEur: 21500,
    cabColorHex: 0x475569,
    accentHex: 0x60a5fa,
    sound: {
      engineType: 'v8',
      label: 'OM473 Ağır Bariton',
      baseHz: 20,
      maxHz: 72,
      bankDetuneHz: 3.1,
      subRatio: 0.5,
      exhaustRatio: 1.5,
      lfoMult: 1.75,
      filterBaseHz: 130,
      filterSpanHz: 360,
      saturation: 3.0,
      rumbleGain: 0.105,
    },
  },
  {
    id: 'volvo-fh16',
    brand: 'Volvo',
    model: 'FH16 750 Globetrotter',
    hp: 750,
    torqueNm: 3550,
    maxRpm: 2500,
    priceEur: 27500,
    cabColorHex: 0x1e3a8a,
    accentHex: 0xfacc15,
    sound: {
      engineType: 'v8',
      label: 'D16K Derin İsveç Gücü',
      baseHz: 19,
      maxHz: 70,
      bankDetuneHz: 3.8,
      subRatio: 0.5,
      exhaustRatio: 1.4,
      lfoMult: 1.85,
      filterBaseHz: 120,
      filterSpanHz: 340,
      saturation: 3.1,
      rumbleGain: 0.11,
    },
  },
  {
    id: 'scania-r770',
    brand: 'Scania',
    model: '770 S V8 Açık Egzoz',
    hp: 770,
    torqueNm: 3700,
    maxRpm: 2500,
    priceEur: 35000,
    cabColorHex: 0x7c2d12,
    accentHex: 0xf59e0b,
    sound: {
      engineType: 'v8',
      label: '16.4L Saf V8 Açık Boru',
      baseHz: 17.5,
      maxHz: 68,
      bankDetuneHz: 5.2,
      subRatio: 0.5,
      exhaustRatio: 1.5,
      lfoMult: 2.0,
      filterBaseHz: 118,
      filterSpanHz: 390,
      saturation: 3.5,
      rumbleGain: 0.125,
    },
  },
];

export function getTruckById(id: string): TruckSpec {
  return TRUCK_FLEET.find((t) => t.id === id) ?? TRUCK_FLEET[0];
}

export interface PlayerGarageSave {
  balanceEur: number;
  unlockedIds: string[];
  selectedTruckId: string;
}

const GARAGE_STORAGE_KEY = 'eurotruck_3d_garage_v1';

export function loadGarageSave(): PlayerGarageSave {
  const fallback: PlayerGarageSave = {
    balanceEur: 6000,
    unlockedIds: ['daf-xf'],
    selectedTruckId: 'daf-xf',
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(GARAGE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlayerGarageSave>;
    const unlocked = Array.isArray(parsed.unlockedIds) && parsed.unlockedIds.length > 0
      ? parsed.unlockedIds.filter((x) => TRUCK_FLEET.some((t) => t.id === x))
      : ['daf-xf'];
    if (!unlocked.includes('daf-xf')) unlocked.unshift('daf-xf');
    const selected = typeof parsed.selectedTruckId === 'string' && unlocked.includes(parsed.selectedTruckId)
      ? parsed.selectedTruckId
      : unlocked[0];
    return {
      balanceEur: typeof parsed.balanceEur === 'number' && Number.isFinite(parsed.balanceEur)
        ? Math.max(0, Math.round(parsed.balanceEur))
        : fallback.balanceEur,
      unlockedIds: unlocked,
      selectedTruckId: selected,
    };
  } catch {
    return fallback;
  }
}

export function saveGarageSave(save: PlayerGarageSave): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GARAGE_STORAGE_KEY, JSON.stringify(save));
  } catch {
    // ignore storage quota errors
  }
}

export function purchaseTruck(
  save: PlayerGarageSave,
  truckId: string,
): { ok: boolean; save: PlayerGarageSave; reason?: string } {
  const spec = TRUCK_FLEET.find((t) => t.id === truckId);
  if (!spec) return { ok: false, save, reason: 'Tır bulunamadı.' };
  if (save.unlockedIds.includes(truckId)) {
    const next = { ...save, selectedTruckId: truckId };
    saveGarageSave(next);
    return { ok: true, save: next };
  }
  if (save.balanceEur < spec.priceEur) {
    return { ok: false, save, reason: `Yetersiz bakiye (€${spec.priceEur - save.balanceEur} eksik).` };
  }
  const next: PlayerGarageSave = {
    balanceEur: save.balanceEur - spec.priceEur,
    unlockedIds: [...save.unlockedIds, truckId],
    selectedTruckId: truckId,
  };
  saveGarageSave(next);
  return { ok: true, save: next };
}
