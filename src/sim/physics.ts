import { getTruckById } from './trucks';

export type Gear = 'R' | 'N' | 1 | 2 | 3 | 4 | 5 | 6;
export type TransmissionMode = 'manual' | 'automatic';

export interface TonnageOption {
  id: 'light' | 'standard' | 'heavy';
  label: string;
  massTons: number;
  desc: string;
}

export const TONNAGE_OPTIONS: TonnageOption[] = [
  { id: 'light', label: '10 Ton (Hafif)', massTons: 10.0, desc: 'Seri kalkış, kısa fren' },
  { id: 'standard', label: '22 Ton (Standart)', massTons: 22.0, desc: 'Dengeli dorse yükü' },
  { id: 'heavy', label: '42 Ton (Ağır)', massTons: 42.0, desc: 'Yüksek atalet, uzun fren' },
];

export interface RouteJob {
  id: string;
  origin: string;
  destination: string;
  cargo: string;
  massTons: number;
  displayKm: number;
  simLengthM: number;
  rewardEur: number;
  skyTheme: 'dusk' | 'day' | 'night';
}

export const ROUTES: RouteJob[] = [
  {
    id: 'ist-ank',
    origin: 'İstanbul',
    destination: 'Ankara',
    cargo: 'Otomotiv Yedek Parça',
    massTons: 22.0,
    displayKm: 450,
    simLengthM: 3600,
    rewardEur: 4250,
    skyTheme: 'dusk',
  },
  {
    id: 'mun-ber',
    origin: 'Münih',
    destination: 'Berlin',
    cargo: 'Hassas Medikal Cihaz',
    massTons: 14.0,
    displayKm: 585,
    simLengthM: 4800,
    rewardEur: 5800,
    skyTheme: 'day',
  },
  {
    id: 'rot-par',
    origin: 'Rotterdam',
    destination: 'Paris',
    cargo: 'Endüstriyel Çelik Rulo',
    massTons: 42.0,
    displayKm: 490,
    simLengthM: 4200,
    rewardEur: 5950,
    skyTheme: 'night',
  },
];

export const GEAR_RATIOS: Record<Gear, number> = {
  R: -6.2,
  N: 0,
  1: 9.8,
  2: 6.5,
  3: 4.45,
  4: 3.1,
  5: 2.18,
  6: 1.54,
};

export const FINAL_DRIVE_RATIO = 3.18;
export const WHEEL_RADIUS_M = 0.52;
export const IDLE_RPM = 620;
export const STALL_RPM = 430;
export const REDLINE_RPM = 2300;
export const MAX_RPM = 2500;
export const MAX_STEER_DEG = 450;

export interface TrafficVehicle {
  id: number;
  kind: 'sedan' | 'suv' | 'box_truck';
  laneOffset: number;
  zM: number;
  speedMs: number;
  cruiseSpeedMs: number;
  color: string;
  braking: boolean;
}

export interface TrafficSignal {
  id: number;
  zM: number;
  phase: 'green' | 'yellow' | 'red';
  timerSec: number;
  crossed: boolean;
}

export interface FineEvent {
  type: 'red_light' | 'speeding' | 'collision' | 'barrier';
  label: string;
  amountEur: number;
  timeSec: number;
}

export interface ControlInputs {
  throttle: number;
  brake: number;
  clutch: number;
  steerInput: number;
  wheelTargetDeg: number | null;
}

export interface TruckState {
  truckId: string;
  route: RouteJob;
  cargoTons: number;
  transmission: TransmissionMode;
  engineRunning: boolean;
  engineStalled: boolean;
  gear: Gear;
  rpm: number;
  speedMs: number;
  speedKmh: number;
  accelMs2: number;
  turboBar: number;
  airPressureBar: number;
  waterTempC: number;
  fuelPct: number;
  damagePct: number;
  handbrake: boolean;
  cruiseTargetKmh: number | null;
  retarderActive: boolean;
  headlights: boolean;
  highBeams: boolean;
  wipers: boolean;
  blinkerLeft: boolean;
  blinkerRight: boolean;
  hazardLights: boolean;
  steerDeg: number;
  laneOffset: number;
  yawDeg: number;
  cabPitchDeg: number;
  cabRollDeg: number;
  cabBounceM: number;
  trailerYawDeg: number;
  wheelRotRad: number;
  distanceM: number;
  roadCurvature: number;
  roadSlope: number;
  speedLimitKmh: number;
  hillAlert: 'up' | 'down' | null;
  elapsedSec: number;
  statusBanner: string | null;
  statusBannerTimer: number;
  traffic: TrafficVehicle[];
  signals: TrafficSignal[];
  finesTotalEur: number;
  lastFine: FineEvent | null;
  speedFineCooldown: number;
  outcome: 'none' | 'delivered' | 'breakdown';
  collisionCooldown: number;
  stallTimer: number;
}

const SIGNAL_DURATIONS: Record<TrafficSignal['phase'], number> = {
  green: 11.0,
  yellow: 3.0,
  red: 9.5,
};

export function createInitialTruckState(
  route: RouteJob = ROUTES[0],
  transmission: TransmissionMode = 'manual',
  cargoTons: number = route.massTons,
  truckId: string = 'daf-xf',
): TruckState {
  const traffic: TrafficVehicle[] = [
    // Two vehicles trailing behind so side mirrors immediately reflect active highway traffic
    { id: 1, kind: 'sedan', laneOffset: -0.58, zM: -22, speedMs: 21.0, cruiseSpeedMs: 21.0, color: '#38bdf8', braking: false },
    { id: 2, kind: 'box_truck', laneOffset: 0.0, zM: -36, speedMs: 18.5, cruiseSpeedMs: 18.5, color: '#f59e0b', braking: false },
    // Vehicles ahead across 3 lanes
    { id: 3, kind: 'box_truck', laneOffset: 0.58, zM: 120, speedMs: 17.5, cruiseSpeedMs: 17.5, color: '#cbd5e1', braking: false },
    { id: 4, kind: 'sedan', laneOffset: 0.0, zM: 225, speedMs: 23.0, cruiseSpeedMs: 23.0, color: '#3b82f6', braking: false },
    { id: 5, kind: 'suv', laneOffset: -0.58, zM: 355, speedMs: 27.5, cruiseSpeedMs: 27.5, color: '#e2e8f0', braking: false },
    { id: 6, kind: 'box_truck', laneOffset: 0.58, zM: 495, speedMs: 18.0, cruiseSpeedMs: 18.0, color: '#f59e0b', braking: false },
    { id: 7, kind: 'sedan', laneOffset: 0.0, zM: 660, speedMs: 24.5, cruiseSpeedMs: 24.5, color: '#ef4444', braking: false },
    { id: 8, kind: 'suv', laneOffset: -0.58, zM: 840, speedMs: 28.5, cruiseSpeedMs: 28.5, color: '#94a3b8', braking: false },
    { id: 9, kind: 'sedan', laneOffset: 0.0, zM: 1020, speedMs: 24.0, cruiseSpeedMs: 24.0, color: '#10b981', braking: false },
  ];

  const signals: TrafficSignal[] = [];
  let sigId = 1;
  for (let z = 560; z < route.simLengthM - 240; z += 680) {
    const startPhase: TrafficSignal['phase'] = sigId % 2 === 1 ? 'green' : 'red';
    signals.push({
      id: sigId++,
      zM: z,
      phase: startPhase,
      timerSec: startPhase === 'green' ? 8.5 : 6.0,
      crossed: false,
    });
  }

  const truckSpec = getTruckById(truckId);

  return {
    truckId: truckSpec.id,
    route,
    cargoTons,
    transmission,
    engineRunning: false,
    engineStalled: false,
    gear: 'N',
    rpm: 0,
    speedMs: 0,
    speedKmh: 0,
    accelMs2: 0,
    turboBar: 0,
    airPressureBar: 9.2,
    waterTempC: 72,
    fuelPct: 92,
    damagePct: 0,
    handbrake: true,
    cruiseTargetKmh: null,
    retarderActive: false,
    headlights: route.skyTheme !== 'day',
    highBeams: false,
    wipers: false,
    blinkerLeft: false,
    blinkerRight: false,
    hazardLights: false,
    steerDeg: 0,
    laneOffset: 0.58,
    yawDeg: 0,
    cabPitchDeg: 0,
    cabRollDeg: 0,
    cabBounceM: 0,
    trailerYawDeg: 0,
    wheelRotRad: 0,
    distanceM: 0,
    roadCurvature: 0,
    roadSlope: 0,
    speedLimitKmh: 85,
    hillAlert: null,
    elapsedSec: 0,
    statusBanner: `${truckSpec.brand} ${truckSpec.model} (${cargoTons}T) — Kontak (K) ile çalıştırın, el frenini indirin (Space).`,
    statusBannerTimer: 7.0,
    traffic,
    signals,
    finesTotalEur: 0,
    lastFine: null,
    speedFineCooldown: 0,
    outcome: 'none',
    collisionCooldown: 0,
    stallTimer: 0,
  };
}

export function getEngineTorqueNm(rpm: number): number {
  if (rpm < 400) return 220;
  if (rpm < 950) return 1100 + ((rpm - 400) / 550) * 1150;
  if (rpm <= 1550) return 2450;
  if (rpm <= 2200) return 2450 - ((rpm - 1550) / 650) * 750;
  return Math.max(400, 1700 - ((rpm - 2200) / 300) * 1300);
}

export function attemptGearShift(
  state: TruckState,
  targetGear: Gear,
  clutchPressed: number,
): TruckState {
  if (targetGear === state.gear) return state;

  if (state.transmission === 'automatic') {
    if (targetGear === 'R' && state.speedKmh > 6) {
      return {
        ...state,
        statusBanner: 'Geri vites için hızı 5 km/s altına düşürün.',
        statusBannerTimer: 2.5,
      };
    }
    return {
      ...state,
      gear: targetGear,
      statusBanner: null,
      statusBannerTimer: 0,
    };
  }

  if (targetGear === 'N') {
    return { ...state, gear: 'N' };
  }

  if (targetGear === 'R' && state.speedKmh > 5) {
    return {
      ...state,
      statusBanner: 'Geri vitese (R) geçmek için tırı durdurun.',
      statusBannerTimer: 2.5,
    };
  }

  if (clutchPressed < 0.45) {
    return {
      ...state,
      statusBanner: 'Vites cızırdadı! Debriyaja (C) basarak vites değiştirin.',
      statusBannerTimer: 2.6,
    };
  }

  return {
    ...state,
    gear: targetGear,
    statusBanner: null,
    statusBannerTimer: 0,
  };
}

export function toggleIgnition(state: TruckState, clutchPressed: number): TruckState {
  if (state.engineRunning) {
    return {
      ...state,
      engineRunning: false,
      engineStalled: false,
      rpm: 0,
      turboBar: 0,
      cruiseTargetKmh: null,
      statusBanner: 'Kontak kapatıldı.',
      statusBannerTimer: 2.0,
    };
  }

  if (state.gear !== 'N' && clutchPressed < 0.45) {
    return {
      ...state,
      statusBanner: 'Motoru çalıştırmak için boşa (N) alın veya debriyaja (C) basın.',
      statusBannerTimer: 2.8,
    };
  }

  return {
    ...state,
    engineRunning: true,
    engineStalled: false,
    rpm: IDLE_RPM + 180,
    statusBanner: 'Motor çalıştırıldı.',
    statusBannerTimer: 2.0,
  };
}

export function getNextGearUp(gear: Gear): Gear {
  if (gear === 'R') return 'N';
  if (gear === 'N') return 1;
  if (typeof gear === 'number' && gear < 6) return (gear + 1) as Gear;
  return 6;
}

export function getNextGearDown(gear: Gear): Gear {
  if (gear === 1) return 'N';
  if (gear === 'N') return 'R';
  if (typeof gear === 'number' && gear > 1) return (gear - 1) as Gear;
  return 'R';
}

export function computeRoadCurvature(distanceM: number): number {
  return (
    Math.sin(distanceM * 0.0042) * 0.45 +
    Math.sin(distanceM * 0.0017 + 1.1) * 0.3
  );
}

// Steep mountain grades up to +/-8.4% matching 3D analytical roadElevation()
export function computeRoadSlope(distanceM: number): number {
  return (
    Math.sin(distanceM * 0.0034 + 0.45) * 0.056 +
    Math.sin(distanceM * 0.0014) * 0.028
  );
}

export function stepTruckPhysics(
  prev: TruckState,
  inputs: ControlInputs,
  rawDt: number,
): TruckState {
  if (prev.outcome !== 'none') return prev;

  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt <= 0) return prev;

  const truckSpec = getTruckById(prev.truckId);
  const maxRpm = truckSpec.maxRpm;

  const next: TruckState = {
    ...prev,
    elapsedSec: prev.elapsedSec + dt,
    collisionCooldown: Math.max(0, prev.collisionCooldown - dt),
    speedFineCooldown: Math.max(0, prev.speedFineCooldown - dt),
    statusBannerTimer: Math.max(0, prev.statusBannerTimer - dt),
  };

  if (next.statusBannerTimer <= 0) {
    next.statusBanner = null;
  }

  let effectiveThrottle = Math.min(1, Math.max(0, inputs.throttle));
  const effectiveBrake = Math.min(1, Math.max(0, inputs.brake));
  const effectiveClutch =
    next.transmission === 'automatic'
      ? Math.abs(next.speedMs) < 1.2 && effectiveThrottle > 0.05
        ? Math.max(0, 1 - effectiveThrottle * 2.5)
        : 0
      : Math.min(1, Math.max(0, inputs.clutch));

  if (effectiveBrake > 0.1 || effectiveClutch > 0.35 || next.handbrake || !next.engineRunning) {
    next.cruiseTargetKmh = null;
  } else if (next.cruiseTargetKmh !== null && effectiveThrottle < 0.05) {
    const err = next.cruiseTargetKmh - next.speedKmh;
    if (err > 0.5) {
      effectiveThrottle = Math.min(0.85, err * 0.08);
    }
  }

  if (next.transmission === 'automatic' && next.gear !== 'N' && next.gear !== 'R') {
    if (next.rpm > 1950 && typeof next.gear === 'number' && next.gear < 6) {
      next.gear = (next.gear + 1) as Gear;
    } else if (next.rpm < 950 && typeof next.gear === 'number' && next.gear > 1 && next.speedKmh > 1) {
      next.gear = (next.gear - 1) as Gear;
    }
  }

  const totalMassKg = 8400 + next.cargoTons * 1000;
  const loadFactor = totalMassKg / 24000;
  const ratio = GEAR_RATIOS[next.gear] * FINAL_DRIVE_RATIO;

  const rawEngage = Math.max(0, Math.min(1, 1 - effectiveClutch));
  const clutchEngagement = Math.pow(rawEngage, 1.25);

  const wheelRpm = (next.speedMs / (2 * Math.PI * WHEEL_RADIUS_M)) * 60;
  const coupledEngineRpm = Math.abs(wheelRpm * ratio);

  if (!next.engineRunning) {
    next.rpm = Math.max(0, next.rpm - 900 * dt);
    next.turboBar = Math.max(0, next.turboBar - 1.5 * dt);
  } else if (next.gear === 'N' || clutchEngagement < 0.12) {
    const targetFreeRpm = IDLE_RPM + effectiveThrottle * (maxRpm - IDLE_RPM - 140);
    const revRate = effectiveThrottle > 0.1 ? 2150 : 1200;
    if (next.rpm < targetFreeRpm) {
      next.rpm = Math.min(targetFreeRpm, next.rpm + revRate * dt);
    } else {
      next.rpm = Math.max(IDLE_RPM, next.rpm - 1100 * dt);
    }
  } else {
    const blendedTargetRpm =
      coupledEngineRpm * clutchEngagement +
      (IDLE_RPM + effectiveThrottle * (1300 - Math.min(350, next.cargoTons * 6))) * (1 - clutchEngagement);

    const loadDrag = next.handbrake ? 420 * clutchEngagement : 0;
    next.rpm += (blendedTargetRpm - next.rpm) * Math.min(1, (11 / Math.max(0.85, loadFactor * 0.72)) * dt) - loadDrag * dt;
    next.rpm = Math.max(0, Math.min(maxRpm, next.rpm));

    const isLugging =
      next.transmission === 'manual' &&
      clutchEngagement > 0.65 &&
      Math.abs(next.speedKmh) < 4.5 &&
      effectiveThrottle < 0.16 &&
      (next.rpm < STALL_RPM || next.handbrake);

    if (isLugging) {
      next.stallTimer += dt;
      if (next.stallTimer >= 0.55) {
        next.engineRunning = false;
        next.engineStalled = true;
        next.stallTimer = 0;
        next.rpm = 0;
        next.turboBar = 0;
        next.statusBanner = next.handbrake
          ? 'El freni çekiliyken kalkış yapıldı — Motor Stop Etti! (Debriyaj + K ile çalıştır)'
          : 'Motor Stop Etti! Debriyaja (C) basıp gaz vererek kalkış yapın. (K: Marş)';
        next.statusBannerTimer = 4.5;
      }
    } else {
      next.stallTimer = Math.max(0, next.stallTimer - dt * 2);
    }
  }

  if (next.engineRunning) {
    const loadSpoolBonus = Math.min(0.45, next.cargoTons * 0.009);
    const targetBoost =
      effectiveThrottle > 0.2 && next.rpm > 980
        ? Math.min(2.6, (((next.rpm - 900) / 1150) * effectiveThrottle + loadSpoolBonus * effectiveThrottle) * 2.3)
        : 0.06;
    next.turboBar += (targetBoost - next.turboBar) * Math.min(1, 4.5 * dt);
  }

  // Longitudinal Forces scaled by active TruckSpec torqueNm
  let driveForceN = 0;
  if (next.engineRunning && next.gear !== 'N' && clutchEngagement > 0.05) {
    const truckTorqueScale = truckSpec.torqueNm / 2500;
    const torque = getEngineTorqueNm(Math.max(IDLE_RPM, next.rpm)) * truckTorqueScale;
    const throttleTorque = torque * (0.12 + 0.88 * effectiveThrottle);
    const wheelTorque = throttleTorque * ratio * 0.88 * clutchEngagement;
    driveForceN = wheelTorque / WHEEL_RADIUS_M;

    if (effectiveThrottle < 0.05 && Math.abs(next.speedMs) > 0.8) {
      const sign = next.speedMs > 0 ? 1 : -1;
      driveForceN -= sign * (2400 + Math.abs(ratio) * 340) * clutchEngagement;
    }
  }

  const aeroDragN = 0.5 * 1.225 * 0.72 * 8.6 * next.speedMs * Math.abs(next.speedMs);
  const rollingResN =
    next.speedMs !== 0 ? Math.sign(next.speedMs) * totalMassKg * 9.81 * 0.0072 : 0;
  const slopeForceN = totalMassKg * 9.81 * next.roadSlope;

  const brakePowerFactor = next.airPressureBar > 3.5 ? 1 : 0.42;
  const serviceBrakeN = effectiveBrake * 145000 * brakePowerFactor;
  const retarderBrakeN = next.retarderActive && next.speedMs > 2 ? 52000 : 0;
  const handbrakeN = next.handbrake ? 220000 : 0;
  const totalBrakeN = serviceBrakeN + retarderBrakeN + handbrakeN;

  const netPropulsionN = driveForceN - aeroDragN - rollingResN - slopeForceN;
  const prevSpeedMs = next.speedMs;

  if (Math.abs(next.speedMs) < 0.2 && effectiveBrake + (next.handbrake ? 1 : 0) > 0.1 && totalBrakeN >= Math.abs(netPropulsionN)) {
    next.speedMs = 0;
  } else {
    const brakeSign = next.speedMs !== 0 ? Math.sign(next.speedMs) : Math.sign(netPropulsionN);
    const totalForceN = netPropulsionN - brakeSign * Math.min(totalBrakeN, totalMassKg * Math.abs(next.speedMs) / Math.max(0.01, dt) + Math.abs(netPropulsionN));
    const accelMs2 = totalForceN / totalMassKg;
    const newSpeed = next.speedMs + accelMs2 * dt;

    if (next.speedMs > 0 && newSpeed < 0 && effectiveBrake > 0.05 && slopeForceN <= 0) {
      next.speedMs = 0;
    } else if (next.speedMs < 0 && newSpeed > 0 && effectiveBrake > 0.05 && slopeForceN >= 0) {
      next.speedMs = 0;
    } else {
      next.speedMs = Math.max(-9.5, Math.min(33.5, newSpeed));
    }
  }

  next.accelMs2 = (next.speedMs - prevSpeedMs) / dt;
  next.speedKmh = Math.abs(next.speedMs) * 3.6;
  next.wheelRotRad = (next.wheelRotRad + (next.speedMs / WHEEL_RADIUS_M) * dt) % (Math.PI * 200);

  if (effectiveBrake > 0.25 && next.speedKmh > 2) {
    next.airPressureBar = Math.max(2.5, next.airPressureBar - effectiveBrake * 0.25 * dt);
  } else if (next.engineRunning) {
    next.airPressureBar = Math.min(10.0, next.airPressureBar + 0.18 * dt);
  }

  if (next.engineRunning) {
    const burnRate = (0.004 + effectiveThrottle * 0.028 * (next.rpm / maxRpm)) * (0.75 + loadFactor * 0.35);
    next.fuelPct = Math.max(0, next.fuelPct - burnRate * dt);
    if (next.fuelPct <= 0) {
      next.engineRunning = false;
      next.statusBanner = 'Yakıt bitti!';
      next.statusBannerTimer = 4.0;
    }
  }

  if (inputs.wheelTargetDeg !== null) {
    const clampedTarget = Math.max(-MAX_STEER_DEG, Math.min(MAX_STEER_DEG, inputs.wheelTargetDeg));
    next.steerDeg += (clampedTarget - next.steerDeg) * Math.min(1, 14 * dt);
  } else if (Math.abs(inputs.steerInput) > 0.05) {
    next.steerDeg = Math.max(
      -MAX_STEER_DEG,
      Math.min(MAX_STEER_DEG, next.steerDeg + inputs.steerInput * 340 * dt),
    );
  } else if (Math.abs(next.speedMs) > 0.8) {
    const centerRate = Math.min(260, 75 + next.speedKmh * 2.2);
    if (Math.abs(next.steerDeg) <= centerRate * dt) {
      next.steerDeg = 0;
    } else {
      next.steerDeg -= Math.sign(next.steerDeg) * centerRate * dt;
    }
  }

  const prevDistanceM = next.distanceM;
  next.distanceM = Math.max(0, next.distanceM + next.speedMs * dt);
  next.roadCurvature = computeRoadCurvature(next.distanceM);
  next.roadSlope = computeRoadSlope(next.distanceM);
  next.hillAlert = next.roadSlope > 0.042 ? 'up' : next.roadSlope < -0.042 ? 'down' : null;
  next.speedLimitKmh = next.roadSlope < -0.045 ? 70 : 85;

  const steerNorm = next.steerDeg / MAX_STEER_DEG;
  const lateralRate =
    steerNorm * next.speedMs * 0.095 - next.roadCurvature * next.speedMs * 0.011;
  next.laneOffset += lateralRate * dt;

  const weightSuspensionScale = 0.72 + loadFactor * 0.32;
  const targetPitchDeg = Math.max(-4.0, Math.min(4.8, -next.accelMs2 * 0.65 * weightSuspensionScale));
  next.cabPitchDeg += (targetPitchDeg - next.cabPitchDeg) * Math.min(1, 7.0 * dt);

  const lateralG = steerNorm * Math.min(1.6, Math.abs(next.speedMs) * 0.068);
  const targetRollDeg = Math.max(-5.5, Math.min(5.5, -lateralG * 3.1 * weightSuspensionScale));
  next.cabRollDeg += (targetRollDeg - next.cabRollDeg) * Math.min(1, 6.5 * dt);

  const engineVibe = next.engineRunning ? Math.sin(next.elapsedSec * (18 + next.rpm * 0.01)) * 0.0045 : 0;
  const roadBump =
    Math.abs(next.speedMs) > 0.5
      ? Math.sin(next.distanceM * 0.48) * 0.016 * weightSuspensionScale * Math.min(1, next.speedKmh / 42)
      : 0;
  next.cabBounceM += (engineVibe + roadBump - next.cabBounceM) * Math.min(1, 14 * dt);

  const targetYawDeg = Math.max(-14, Math.min(14, steerNorm * (next.speedMs >= 0 ? 11 : -11)));
  next.yawDeg += (targetYawDeg - next.yawDeg) * Math.min(1, 8.5 * dt);

  const followRate = Math.min(6.0, (0.5 + Math.abs(next.speedMs) * 0.25) / Math.max(0.8, loadFactor * 0.75));
  next.trailerYawDeg += (next.yawDeg * 0.24 - next.trailerYawDeg) * Math.min(1, followRate * dt);

  const issueFine = (type: FineEvent['type'], label: string, amountEur: number) => {
    next.finesTotalEur += amountEur;
    next.lastFine = { type, label, amountEur, timeSec: next.elapsedSec };
    next.statusBanner = `CEZA (-€${amountEur}): ${label}`;
    next.statusBannerTimer = 3.2;
  };

  // Update Traffic Signal Cycles + Red-Light Crossing Check
  next.signals = next.signals.map((sig) => {
    let phase = sig.phase;
    let timerSec = sig.timerSec - dt;
    while (timerSec <= 0) {
      phase = phase === 'green' ? 'yellow' : phase === 'yellow' ? 'red' : 'green';
      timerSec += SIGNAL_DURATIONS[phase];
    }

    let crossed = sig.crossed;
    if (!crossed && prevDistanceM < sig.zM && next.distanceM >= sig.zM) {
      crossed = true;
      if (sig.phase === 'red' && next.speedKmh > 6) {
        issueFine('red_light', 'Kırmızı ışıkta geçildi!', 450);
      }
    }

    return { ...sig, phase, timerSec, crossed };
  });

  // Speeding Fine Enforcement
  if (next.speedKmh > next.speedLimitKmh + 5 && next.speedFineCooldown <= 0) {
    next.speedFineCooldown = 8.0;
    issueFine('speeding', `Hız sınırı (${next.speedLimitKmh} km/s) aşıldı`, 300);
  }

  // Guardrail Scrape + Barrier Fine
  if (next.laneOffset < -0.96 || next.laneOffset > 0.96) {
    next.laneOffset = Math.max(-0.98, Math.min(0.98, next.laneOffset));
    if (next.speedKmh > 12 && next.collisionCooldown <= 0) {
      next.damagePct = Math.min(100, next.damagePct + 3.5);
      next.speedMs *= 0.86;
      next.cabBounceM = 0.05;
      next.collisionCooldown = 0.7;
      issueFine('barrier', 'Bariyere sürtüldü! Şeride dönün.', 150);
    }
  }

  // Traffic AI (obeys red/yellow lights ahead + keeps rear mirrors lively!)
  next.traffic = next.traffic.map((v) => {
    const blockingSignal = next.signals.find(
      (s) => (s.phase === 'red' || s.phase === 'yellow') && s.zM - v.zM > 4 && s.zM - v.zM < 42,
    );
    let speedMs = v.speedMs;
    let braking = false;

    if (blockingSignal) {
      const gap = blockingSignal.zM - v.zM;
      const targetSpd = gap < 12 ? 0 : (gap / 42) * v.cruiseSpeedMs * 0.55;
      speedMs = Math.max(0, speedMs + (targetSpd - speedMs) * Math.min(1, 3.8 * dt));
      braking = speedMs < v.cruiseSpeedMs - 1.5;
    } else {
      speedMs += (v.cruiseSpeedMs - speedMs) * Math.min(1, 1.4 * dt);
    }

    let zM = v.zM + speedMs * dt;
    if (zM < next.distanceM - 65) {
      // Every odd ID keeps trailing near the side mirrors when lagging behind
      if (v.id <= 2) {
        zM = next.distanceM - 24 - v.id * 9;
      } else {
        zM = next.distanceM + 520 + ((v.id * 97) % 340);
      }
    } else if (zM > next.distanceM + 950) {
      zM = next.distanceM + 190 + ((v.id * 61) % 240);
    }

    const dz = zM - next.distanceM;
    const dl = Math.abs(v.laneOffset - next.laneOffset);
    if (dz > -6 && dz < 14 && dl < 0.28 && next.collisionCooldown <= 0) {
      braking = true;
      const relSpeed = Math.abs(next.speedMs - speedMs);
      const dmg = Math.max(4, Math.min(28, relSpeed * 1.4));
      next.damagePct = Math.min(100, next.damagePct + dmg);
      next.speedMs = Math.max(0, speedMs * 0.65);
      next.cabPitchDeg = 3.2;
      next.collisionCooldown = 1.2;
      issueFine('collision', `Trafik kazası! Hasar %${Math.round(next.damagePct)}`, 350);
    }

    return { ...v, zM, speedMs, braking };
  });

  if (next.damagePct >= 100) {
    next.outcome = 'breakdown';
    next.engineRunning = false;
    next.speedMs = 0;
    next.speedKmh = 0;
  } else if (next.distanceM >= next.route.simLengthM) {
    next.outcome = 'delivered';
  }

  return next;
}
