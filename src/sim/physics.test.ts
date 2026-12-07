import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROUTES,
  attemptGearShift,
  createInitialTruckState,
  stepTruckPhysics,
  toggleIgnition,
  type ControlInputs,
} from './physics';
import { loadGarageSave, purchaseTruck, type PlayerGarageSave } from './trucks';

const IDLE_INPUTS: ControlInputs = {
  throttle: 0,
  brake: 0,
  clutch: 0,
  steerInput: 0,
  wheelTargetDeg: null,
};

test('truck spawns with engine turned off and survives idle safely', () => {
  let state = createInitialTruckState(ROUTES[0], 'manual');
  assert.equal(state.engineRunning, false);
  assert.equal(state.rpm, 0);

  for (let i = 0; i < 60; i++) {
    state = stepTruckPhysics(state, IDLE_INPUTS, 1 / 60);
  }
  assert.equal(state.engineRunning, false);
  assert.equal(state.speedKmh, 0);

  state = toggleIgnition(state, 0);
  assert.equal(state.engineRunning, true);
  assert.ok(state.rpm >= 620);
});

test('manual gearbox requires clutch to shift into gear 1', () => {
  const initial = createInitialTruckState(ROUTES[0], 'manual');
  const failedShift = attemptGearShift(initial, 1, 0);
  assert.equal(failedShift.gear, 'N');
  assert.ok(failedShift.statusBanner?.includes('Debriyaj'));

  const successShift = attemptGearShift(initial, 1, 0.9);
  assert.equal(successShift.gear, 1);
});

test('releasing clutch at standstill with handbrake or no gas stalls engine after flywheel grace', () => {
  let state = toggleIgnition(createInitialTruckState(ROUTES[0], 'manual'), 0);
  state = attemptGearShift(state, 1, 1.0);
  for (let i = 0; i < 3; i++) {
    state = stepTruckPhysics(state, { ...IDLE_INPUTS, clutch: 0 }, 0.033);
  }
  assert.equal(state.engineRunning, true);

  for (let i = 0; i < 25; i++) {
    state = stepTruckPhysics(state, { ...IDLE_INPUTS, clutch: 0 }, 0.03);
  }
  assert.equal(state.engineRunning, false);
  assert.equal(state.engineStalled, true);

  state = toggleIgnition(state, 1.0);
  assert.equal(state.engineRunning, true);
  assert.equal(state.engineStalled, false);
});

test('truck accelerates smoothly once engine started, handbrake released, and throttle applied', () => {
  let state = toggleIgnition(createInitialTruckState(ROUTES[0], 'manual'), 0);
  state.handbrake = false;
  state = attemptGearShift(state, 1, 1.0);

  for (let i = 0; i < 150; i++) {
    state = stepTruckPhysics(
      state,
      { throttle: 0.9, brake: 0, clutch: 0, steerInput: 0, wheelTargetDeg: null },
      1 / 30,
    );
  }
  assert.ok(state.speedKmh > 12, `Expected speedKmh > 12, got ${state.speedKmh}`);
  assert.ok(state.distanceM > 10, `Expected distanceM > 10, got ${state.distanceM}`);
  assert.ok(state.turboBar > 0.3, `Expected turbo boost > 0.3, got ${state.turboBar}`);
  assert.ok(Math.abs(state.wheelRotRad) > 1, 'Wheels should rotate while driving');
});

test('steering wheel rotates within bounds and induces suspension roll & trailer articulation', () => {
  let state = toggleIgnition(createInitialTruckState(ROUTES[0], 'automatic'), 0);
  state.handbrake = false;
  state.gear = 3;
  state.speedMs = 15;
  state.speedKmh = 54;
  const startLane = state.laneOffset;

  for (let i = 0; i < 45; i++) {
    state = stepTruckPhysics(
      state,
      { throttle: 0.4, brake: 0, clutch: 0, steerInput: -1, wheelTargetDeg: null },
      1 / 30,
    );
  }
  assert.ok(state.steerDeg < -100, `Expected negative steerDeg, got ${state.steerDeg}`);
  assert.ok(state.laneOffset < startLane, `Expected lane shift left, got ${state.laneOffset}`);
  assert.ok(Math.abs(state.cabRollDeg) > 0.2, `Expected suspension roll, got ${state.cabRollDeg}`);
  assert.ok(Math.abs(state.trailerYawDeg) > 0.2, `Expected trailer articulation, got ${state.trailerYawDeg}`);
});

test('heavy braking produces realistic suspension nose dive', () => {
  let state = toggleIgnition(createInitialTruckState(ROUTES[0], 'automatic'), 0);
  state.handbrake = false;
  state.gear = 5;
  state.speedMs = 22;
  state.speedKmh = 79;

  for (let i = 0; i < 20; i++) {
    state = stepTruckPhysics(
      state,
      { throttle: 0, brake: 1.0, clutch: 0, steerInput: 0, wheelTargetDeg: null },
      1 / 30,
    );
  }
  assert.ok(state.cabPitchDeg > 0.5, `Expected positive nose-dive pitch, got ${state.cabPitchDeg}`);
});

test('cargo tonnage significantly impacts acceleration and braking distance', () => {
  let light = toggleIgnition(createInitialTruckState(ROUTES[0], 'manual', 10), 0);
  let heavy = toggleIgnition(createInitialTruckState(ROUTES[0], 'manual', 42), 0);
  light.handbrake = false;
  heavy.handbrake = false;
  light = attemptGearShift(light, 2, 1.0);
  heavy = attemptGearShift(heavy, 2, 1.0);

  for (let i = 0; i < 120; i++) {
    light = stepTruckPhysics(
      light,
      { throttle: 1.0, brake: 0, clutch: 0, steerInput: 0, wheelTargetDeg: null },
      1 / 30,
    );
    heavy = stepTruckPhysics(
      heavy,
      { throttle: 1.0, brake: 0, clutch: 0, steerInput: 0, wheelTargetDeg: null },
      1 / 30,
    );
  }

  assert.ok(
    light.speedKmh > heavy.speedKmh + 6,
    `Expected light (10t=${light.speedKmh.toFixed(1)}) >> heavy (42t=${heavy.speedKmh.toFixed(1)})`,
  );

  light.speedMs = 16.6;
  heavy.speedMs = 16.6;
  light.gear = 'N';
  heavy.gear = 'N';

  for (let i = 0; i < 45; i++) {
    light = stepTruckPhysics(
      light,
      { throttle: 0, brake: 1.0, clutch: 0, steerInput: 0, wheelTargetDeg: null },
      1 / 30,
    );
    heavy = stepTruckPhysics(
      heavy,
      { throttle: 0, brake: 1.0, clutch: 0, steerInput: 0, wheelTargetDeg: null },
      1 / 30,
    );
  }

  assert.ok(
    light.speedMs < heavy.speedMs,
    `Expected light truck to brake faster than 42t truck (${light.speedMs.toFixed(2)} vs ${heavy.speedMs.toFixed(2)})`,
  );
});

test('crossing a red traffic signal triggers a red-light fine', () => {
  let state = toggleIgnition(createInitialTruckState(ROUTES[0], 'automatic'), 0);
  state.handbrake = false;
  state.gear = 4;
  state.speedMs = 18;
  state.speedKmh = 64.8;
  // Find first signal and force it red right ahead
  state.signals[0] = { id: 1, zM: 100, phase: 'red', timerSec: 8.0, crossed: false };
  state.distanceM = 96;

  for (let i = 0; i < 15; i++) {
    state = stepTruckPhysics(
      state,
      { throttle: 0.3, brake: 0, clutch: 0, steerInput: 0, wheelTargetDeg: null },
      1 / 30,
    );
  }
  assert.ok(state.finesTotalEur >= 450, `Expected >=450 fine for red light, got ${state.finesTotalEur}`);
  assert.equal(state.lastFine?.type, 'red_light');
});

test('exceeding highway speed limit incurs a speeding fine', () => {
  let state = toggleIgnition(createInitialTruckState(ROUTES[0], 'automatic'), 0);
  state.handbrake = false;
  state.gear = 6;
  state.speedMs = 28; // 100.8 km/h > 85 + 5 limit
  state.speedKmh = 100.8;

  state = stepTruckPhysics(
    state,
    { throttle: 0.6, brake: 0, clutch: 0, steerInput: 0, wheelTargetDeg: null },
    1 / 30,
  );
  assert.ok(state.finesTotalEur >= 300, `Expected speeding fine, got ${state.finesTotalEur}`);
  assert.equal(state.lastFine?.type, 'speeding');
});

test('Scania 770 V8 accelerates stronger with 42T heavy load than DAF 480', () => {
  let daf = toggleIgnition(createInitialTruckState(ROUTES[0], 'manual', 42, 'daf-xf'), 0);
  let scania = toggleIgnition(createInitialTruckState(ROUTES[0], 'manual', 42, 'scania-r770'), 0);
  daf.handbrake = false;
  scania.handbrake = false;
  daf = attemptGearShift(daf, 2, 1.0);
  scania = attemptGearShift(scania, 2, 1.0);

  for (let i = 0; i < 120; i++) {
    daf = stepTruckPhysics(daf, { throttle: 1.0, brake: 0, clutch: 0, steerInput: 0, wheelTargetDeg: null }, 1 / 30);
    scania = stepTruckPhysics(scania, { throttle: 1.0, brake: 0, clutch: 0, steerInput: 0, wheelTargetDeg: null }, 1 / 30);
  }
  assert.ok(
    scania.speedKmh > daf.speedKmh + 4,
    `Expected Scania 770 (${scania.speedKmh.toFixed(1)}) > DAF 480 (${daf.speedKmh.toFixed(1)})`,
  );
});

test('retarder actively slows truck down on downhill descent', () => {
  let state = toggleIgnition(createInitialTruckState(ROUTES[0], 'automatic'), 0);
  state.handbrake = false;
  state.retarderActive = true;
  state.gear = 5;
  state.speedMs = 22;
  const startSpeed = state.speedMs;

  for (let i = 0; i < 60; i++) {
    state = stepTruckPhysics(
      state,
      { throttle: 0, brake: 0, clutch: 0, steerInput: 0, wheelTargetDeg: null },
      1 / 30,
    );
  }
  assert.ok(state.speedMs < startSpeed - 2, `Expected retarder to slow truck, got ${state.speedMs}`);
});

test('truck dealership economy unlocks affordable trucks and rejects unaffordable ones', () => {
  const initial: PlayerGarageSave = loadGarageSave();
  assert.equal(initial.balanceEur, 6000);
  assert.ok(initial.unlockedIds.includes('daf-xf'));

  const buyFord = purchaseTruck(initial, 'ford-fmax');
  assert.equal(buyFord.ok, true);
  assert.equal(buyFord.save.balanceEur, 500);
  assert.equal(buyFord.save.selectedTruckId, 'ford-fmax');

  const buyScania = purchaseTruck(buyFord.save, 'scania-r770');
  assert.equal(buyScania.ok, false);
  assert.ok(buyScania.reason?.includes('Yetersiz'));
});

test('delivery completes when distance reaches route simLengthM', () => {
  let state = toggleIgnition(createInitialTruckState(ROUTES[0], 'automatic'), 0);
  state.handbrake = false;
  state.gear = 6;
  state.speedMs = 25;
  state.distanceM = ROUTES[0].simLengthM - 5;

  for (let i = 0; i < 30; i++) {
    state = stepTruckPhysics(
      state,
      { throttle: 0.6, brake: 0, clutch: 0, steerInput: 0, wheelTargetDeg: null },
      0.03,
    );
  }
  assert.equal(state.outcome, 'delivered');
});
