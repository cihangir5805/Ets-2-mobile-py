import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Eye,
  Maximize2,
  Pause,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CockpitDashboard } from './components/CockpitDashboard';
import { StatusModal } from './components/StatusModal';
import { TitleScreen, TouchSteerMode } from './components/TitleScreen';
import { TruckAudioEngine } from './sim/audio';
import {
  ControlInputs,
  Gear,
  ROUTES,
  RouteJob,
  TransmissionMode,
  TruckState,
  attemptGearShift,
  createInitialTruckState,
  getNextGearDown,
  getNextGearUp,
  stepTruckPhysics,
  toggleIgnition,
} from './sim/physics';
import { HighwayScene3D } from './sim/scene3d';
import {
  PlayerGarageSave,
  getTruckById,
  loadGarageSave,
  purchaseTruck,
  saveGarageSave,
} from './sim/trucks';

type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

function checkPortrait(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth + 10;
}

export default function App() {
  const [garageSave, setGarageSave] = useState<PlayerGarageSave>(() => loadGarageSave());
  const [selectedRoute, setSelectedRoute] = useState<RouteJob>(ROUTES[0]);
  const [cargoTons, setCargoTons] = useState<number>(ROUTES[0].massTons);
  const [transmission, setTransmission] = useState<TransmissionMode>('manual');
  const [touchSteerMode, setTouchSteerMode] = useState<TouchSteerMode>('wheel');
  const [isPortrait, setIsPortrait] = useState<boolean>(checkPortrait);
  const [phase, setPhase] = useState<GamePhase>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'playing';
    }
    return 'title';
  });
  const [muted, setMuted] = useState(false);

  const [hudState, setHudState] = useState<TruckState>(() =>
    createInitialTruckState(ROUTES[0], 'manual', ROUTES[0].massTons, garageSave.selectedTruckId),
  );
  const [pedalDisplay, setPedalDisplay] = useState({
    throttle: 0,
    brake: 0,
    clutch: 0,
  });
  const [headYawDisplay, setHeadYawDisplay] = useState(0);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<HighwayScene3D | null>(null);
  const phaseRef = useRef<GamePhase>(phase);
  const isPortraitRef = useRef<boolean>(isPortrait);
  const scheduleRenderRef = useRef<(() => void) | null>(null);

  const garageRef = useRef<PlayerGarageSave>(garageSave);
  const simRef = useRef<TruckState>(
    createInitialTruckState(ROUTES[0], 'manual', ROUTES[0].massTons, garageSave.selectedTruckId),
  );
  const payoutSettledRef = useRef(false);
  const audioRef = useRef<TruckAudioEngine | null>(null);

  const keysHeld = useRef<Set<string>>(new Set());
  const pointerPedals = useRef({ throttle: 0, brake: 0, clutch: 0 });
  const pointerSteerDir = useRef(0);
  const wheelTargetRef = useRef<number | null>(null);
  const headLookTargetRef = useRef({ yawDeg: 0, pitchDeg: 0 });
  const headLookCurRef = useRef({ yawDeg: 0, pitchDeg: 0 });
  const headDragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const wiperPhaseRef = useRef(0);
  const shakeRef = useRef(0);
  const timeSecRef = useRef(0);
  const hudKeyRef = useRef({
    speed: 0,
    rpm: 0,
    steer: 0,
    gear: 'N' as Gear,
    banner: '',
    stalled: false,
    fines: 0,
    retarder: false,
    limit: 85,
  });

  useEffect(() => {
    garageRef.current = garageSave;
    const spec = getTruckById(garageSave.selectedTruckId);
    audioRef.current?.setProfile(spec.sound);
  }, [garageSave]);

  const lockLandscape = useCallback(async () => {
    try {
      const rootEl = document.documentElement;
      if (!document.fullscreenElement && rootEl.requestFullscreen) {
        await rootEl.requestFullscreen();
      }
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (o: 'landscape' | 'landscape-primary') => Promise<void>;
      };
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
      }
    } catch {
      // Orientation API requires fullscreen or installed PWA on some browsers
    }
  }, []);

  useEffect(() => {
    const updateOrientation = () => {
      const portrait = checkPortrait();
      setIsPortrait(portrait);
      isPortraitRef.current = portrait;
      scheduleRenderRef.current?.();
    };
    updateOrientation();
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
    };
  }, []);

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    scheduleRenderRef.current?.();
  }, [phase]);

  const getActiveInputs = useCallback((): ControlInputs => {
    const keys = keysHeld.current;
    const kbThrottle = keys.has('w') || keys.has('arrowup') ? 1 : 0;
    const kbBrake = keys.has('s') || keys.has('arrowdown') ? 1 : 0;
    const kbClutch = keys.has('c') || keys.has('shift') ? 1 : 0;
    const steerLeft = keys.has('a') || keys.has('arrowleft') ? -1 : 0;
    const steerRight = keys.has('d') || keys.has('arrowright') ? 1 : 0;
    const combinedSteer = Math.max(-1, Math.min(1, steerLeft + steerRight + pointerSteerDir.current));

    return {
      throttle: Math.max(kbThrottle, pointerPedals.current.throttle),
      brake: Math.max(kbBrake, pointerPedals.current.brake),
      clutch: Math.max(kbClutch, pointerPedals.current.clutch),
      steerInput: combinedSteer,
      wheelTargetDeg: wheelTargetRef.current,
    };
  }, []);

  const syncHudNow = useCallback(() => {
    setHudState({ ...simRef.current });
    const inputs = getActiveInputs();
    setPedalDisplay({
      throttle: inputs.throttle,
      brake: inputs.brake,
      clutch: inputs.clutch,
    });
  }, [getActiveInputs]);

  const setHeadGlance = useCallback((yawDeg: number, pitchDeg = 0) => {
    headLookTargetRef.current = {
      yawDeg: Math.max(-72, Math.min(72, yawDeg)),
      pitchDeg: Math.max(-20, Math.min(20, pitchDeg)),
    };
    setHeadYawDisplay(Math.round(headLookTargetRef.current.yawDeg));
    scheduleRenderRef.current?.();
  }, []);

  const startNewDrive = useCallback(
    (
      route: RouteJob = selectedRoute,
      mode: TransmissionMode = transmission,
      tons: number = cargoTons,
      truckId: string = garageRef.current.selectedTruckId,
    ) => {
      audioRef.current?.unlock();
      audioRef.current?.setProfile(getTruckById(truckId).sound);
      void lockLandscape();
      keysHeld.current.clear();
      pointerPedals.current = { throttle: 0, brake: 0, clutch: 0 };
      wheelTargetRef.current = null;
      headLookTargetRef.current = { yawDeg: 0, pitchDeg: 0 };
      headLookCurRef.current = { yawDeg: 0, pitchDeg: 0 };
      setHeadYawDisplay(0);
      payoutSettledRef.current = false;

      simRef.current = createInitialTruckState(route, mode, tons, truckId);
      setPhase('playing');
      phaseRef.current = 'playing';
      document.body.dataset.state = 'playing';
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      syncHudNow();
      scheduleRenderRef.current?.();
    },
    [selectedRoute, transmission, cargoTons, lockLandscape, syncHudNow],
  );

  const handleSelectOrBuyTruck = useCallback(
    (truckId: string) => {
      const res = purchaseTruck(garageRef.current, truckId);
      if (!res.ok) return;
      setGarageSave(res.save);
      garageRef.current = res.save;
      const spec = getTruckById(res.save.selectedTruckId);
      audioRef.current?.setProfile(spec.sound);
      if (phaseRef.current === 'title') {
        simRef.current = createInitialTruckState(
          selectedRoute,
          transmission,
          cargoTons,
          res.save.selectedTruckId,
        );
        setHudState({ ...simRef.current });
      }
    },
    [selectedRoute, transmission, cargoTons],
  );

  const handleShiftGear = useCallback(
    (targetGear: Gear) => {
      audioRef.current?.unlock();
      const clutch = Math.max(
        keysHeld.current.has('c') || keysHeld.current.has('shift') ? 1 : 0,
        pointerPedals.current.clutch,
      );
      const prevGear = simRef.current.gear;
      simRef.current = attemptGearShift(simRef.current, targetGear, clutch);
      if (simRef.current.gear !== prevGear) {
        audioRef.current?.playGearShift();
      } else if (
        targetGear !== prevGear &&
        simRef.current.statusBanner?.includes('cızırdadı')
      ) {
        audioRef.current?.playGearGrind();
      }
      syncHudNow();
    },
    [syncHudNow],
  );

  const handleToggleIgnition = useCallback(() => {
    audioRef.current?.unlock();
    const clutch = Math.max(
      keysHeld.current.has('c') || keysHeld.current.has('shift') ? 1 : 0,
      pointerPedals.current.clutch,
    );
    const wasRunning = simRef.current.engineRunning;
    simRef.current = toggleIgnition(simRef.current, clutch);
    if (!wasRunning && simRef.current.engineRunning) {
      audioRef.current?.playStarterCrank();
    } else if (wasRunning && !simRef.current.engineRunning) {
      audioRef.current?.playEngineStop();
    }
    syncHudNow();
  }, [syncHudNow]);

  const handleToggleHandbrake = useCallback(() => {
    audioRef.current?.unlock();
    const nextHb = !simRef.current.handbrake;
    simRef.current = { ...simRef.current, handbrake: nextHb };
    audioRef.current?.playAirBrakeHiss();
    syncHudNow();
  }, [syncHudNow]);

  const handleToggleRetarder = useCallback(() => {
    audioRef.current?.unlock();
    const nextRtd = !simRef.current.retarderActive;
    simRef.current = {
      ...simRef.current,
      retarderActive: nextRtd,
      statusBanner: nextRtd ? 'Retarder freni devreye alındı.' : 'Retarder kapatıldı.',
      statusBannerTimer: 1.8,
    };
    audioRef.current?.playAirBrakeHiss();
    syncHudNow();
  }, [syncHudNow]);

  const handleToggleHeadlights = useCallback(() => {
    const s = simRef.current;
    if (!s.headlights) {
      simRef.current = { ...s, headlights: true, highBeams: false };
    } else if (!s.highBeams) {
      simRef.current = { ...s, headlights: true, highBeams: true };
    } else {
      simRef.current = { ...s, headlights: false, highBeams: false };
    }
    syncHudNow();
  }, [syncHudNow]);

  const handleToggleWipers = useCallback(() => {
    simRef.current = { ...simRef.current, wipers: !simRef.current.wipers };
    syncHudNow();
  }, [syncHudNow]);

  const handleToggleBlinker = useCallback(
    (side: 'left' | 'right') => {
      const s = simRef.current;
      if (side === 'left') {
        simRef.current = {
          ...s,
          blinkerLeft: !s.blinkerLeft,
          blinkerRight: false,
        };
      } else {
        simRef.current = {
          ...s,
          blinkerRight: !s.blinkerRight,
          blinkerLeft: false,
        };
      }
      syncHudNow();
    },
    [syncHudNow],
  );

  const handleHorn = useCallback(() => {
    audioRef.current?.unlock();
    audioRef.current?.playHorn();
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      audioRef.current?.setMuted(next);
      return next;
    });
  }, []);

  // Initialize audio & keyboard listeners
  useEffect(() => {
    const engine = new TruckAudioEngine();
    engine.setProfile(getTruckById(garageRef.current.selectedTruckId).sound);
    audioRef.current = engine;

    const clearHeld = () => {
      keysHeld.current.clear();
      pointerPedals.current = { throttle: 0, brake: 0, clutch: 0 };
      wheelTargetRef.current = null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isPortraitRef.current) return;
      const key = e.key.toLowerCase();

      if (phaseRef.current === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startNewDrive();
        }
        return;
      }

      if (e.key === 'Escape' || key === 'p') {
        e.preventDefault();
        if (phaseRef.current === 'playing') {
          clearHeld();
          setPhase('paused');
        } else if (phaseRef.current === 'paused') {
          setPhase('playing');
        }
        return;
      }

      if (phaseRef.current !== 'playing') return;

      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        e.preventDefault();
      }

      const isRepeat = keysHeld.current.has(key);
      keysHeld.current.add(key);

      if (isRepeat) return;

      if (key === ' ') {
        handleToggleHandbrake();
      } else if (key === 'b') {
        handleToggleRetarder();
      } else if (key === 'k') {
        handleToggleIgnition();
      } else if (key === 'l') {
        handleToggleHeadlights();
      } else if (key === 'x') {
        handleToggleWipers();
      } else if (key === 'q') {
        handleToggleBlinker('left');
      } else if (key === 'e') {
        handleToggleBlinker('right');
      } else if (key === 'h') {
        handleHorn();
      } else if (key === 'm') {
        handleToggleMute();
      } else if (key === '[' || key === '4') {
        setHeadGlance(headLookTargetRef.current.yawDeg + 35, 0);
      } else if (key === ']' || key === '6') {
        setHeadGlance(headLookTargetRef.current.yawDeg - 35, 0);
      } else if (key === 'v' || key === '5') {
        setHeadGlance(0, 0);
      } else if (key === 'r') {
        handleShiftGear('R');
      } else if (key === 'n') {
        handleShiftGear('N');
      } else if (['1', '2', '3', '4', '5', '6'].includes(key)) {
        handleShiftGear(Number(key) as Gear);
      } else if (e.key === 'PageUp' || key === '=') {
        handleShiftGear(getNextGearUp(simRef.current.gear));
      } else if (e.key === 'PageDown' || key === '-') {
        handleShiftGear(getNextGearDown(simRef.current.gear));
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeld.current.delete(e.key.toLowerCase());
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', clearHeld);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeld);
      document.removeEventListener('visibilitychange', clearHeld);
      audioRef.current?.dispose();
    };
  }, [
    handleHorn,
    handleShiftGear,
    handleToggleBlinker,
    handleToggleHandbrake,
    handleToggleHeadlights,
    handleToggleIgnition,
    handleToggleMute,
    handleToggleRetarder,
    handleToggleWipers,
    setHeadGlance,
    startNewDrive,
  ]);

  // Three.js WebGL 3D Scene Mount (Always Interior Cab Perspective)
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const scene3d = new HighwayScene3D(host);
    sceneRef.current = scene3d;

    const handleResize = () => {
      scene3d.resize(host.clientWidth, host.clientHeight);
    };
    handleResize();
    const observer = new ResizeObserver(handleResize);
    observer.observe(host);

    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let running = false;
    let lastTime = performance.now();
    let lastHudSync = 0;

    const afterDraw = (cb: () => void) => {
      const gl = scene3d.getGlContext();
      if (!gl || !('fenceSync' in gl)) {
        timerId = window.setTimeout(cb, 120);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        if (sync && gl.clientWaitSync(sync, 0, 0) !== gl.TIMEOUT_EXPIRED) {
          gl.deleteSync(sync);
          timerId = window.setTimeout(cb, 75);
        } else {
          timerId = window.setTimeout(poll, 32);
        }
      };
      timerId = window.setTimeout(poll, 32);
    };

    const isLoopActive = () =>
      !isPortraitRef.current &&
      (phaseRef.current === 'title' || phaseRef.current === 'playing');

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      timeSecRef.current += dt;

      // Smooth head-turn interpolation + subtle inertia tilt when braking/steering
      const targetHead = headLookTargetRef.current;
      const curHead = headLookCurRef.current;
      curHead.yawDeg += (targetHead.yawDeg - curHead.yawDeg) * Math.min(1, 10 * dt);
      curHead.pitchDeg += (targetHead.pitchDeg - curHead.pitchDeg) * Math.min(1, 10 * dt);

      if (phaseRef.current === 'title') {
        const previewState = stepTruckPhysics(
          {
            ...simRef.current,
            engineRunning: true,
            rpm: 1450,
            handbrake: false,
            gear: 4,
            speedMs: Math.max(16, simRef.current.speedMs),
            speedKmh: 58,
          },
          { throttle: 0.4, brake: 0, clutch: 0, steerInput: 0, wheelTargetDeg: 0 },
          dt,
        );
        simRef.current = { ...previewState, outcome: 'none', finesTotalEur: 0 };
      } else if (phaseRef.current === 'playing' && !isPortraitRef.current) {
        const inputs = getActiveInputs();
        const prevDmg = simRef.current.damagePct;
        const prevFines = simRef.current.finesTotalEur;
        const nextState = stepTruckPhysics(simRef.current, inputs, dt);
        simRef.current = nextState;

        if (nextState.damagePct > prevDmg) {
          shakeRef.current = 1.0;
        }
        if (nextState.finesTotalEur > prevFines) {
          audioRef.current?.playFineAlert();
        }
        shakeRef.current = Math.max(0, shakeRef.current - dt * 2.5);

        if (nextState.wipers) {
          wiperPhaseRef.current += dt * 4.4;
        }

        const blinkerOn =
          nextState.blinkerLeft || nextState.blinkerRight || nextState.hazardLights;
        audioRef.current?.update(
          nextState.rpm,
          nextState.turboBar,
          nextState.engineRunning,
          blinkerOn,
          inputs.throttle,
          nextState.speedKmh,
          inputs.brake,
          nextState.gear !== 'N',
        );

        if (nextState.outcome !== 'none') {
          if (nextState.outcome === 'delivered' && !payoutSettledRef.current) {
            payoutSettledRef.current = true;
            const gross = Math.max(
              500,
              Math.round(nextState.route.rewardEur * (1 - nextState.damagePct * 0.006)),
            );
            const netEarned = Math.max(250, gross - nextState.finesTotalEur);
            const updated: PlayerGarageSave = {
              ...garageRef.current,
              balanceEur: garageRef.current.balanceEur + netEarned,
            };
            saveGarageSave(updated);
            garageRef.current = updated;
            setGarageSave(updated);
          }
          setPhase('gameover');
          syncHudNow();
        } else if (now - lastHudSync > 100) {
          lastHudSync = now;
          const rk = hudKeyRef.current;
          const sp = Math.round(nextState.speedKmh);
          const rp = Math.round(nextState.rpm / 5) * 5;
          const st = Math.round(nextState.steerDeg);
          const bn = nextState.statusBanner ?? '';
          if (
            rk.speed !== sp ||
            rk.rpm !== rp ||
            rk.steer !== st ||
            rk.gear !== nextState.gear ||
            rk.banner !== bn ||
            rk.stalled !== nextState.engineStalled ||
            rk.fines !== nextState.finesTotalEur ||
            rk.retarder !== nextState.retarderActive ||
            rk.limit !== nextState.speedLimitKmh
          ) {
            hudKeyRef.current = {
              speed: sp,
              rpm: rp,
              steer: st,
              gear: nextState.gear,
              banner: bn,
              stalled: nextState.engineStalled,
              fines: nextState.finesTotalEur,
              retarder: nextState.retarderActive,
              limit: nextState.speedLimitKmh,
            };
            syncHudNow();
          }
        }
      } else {
        audioRef.current?.update(0, 0, false, false, 0, 0, 0, false);
      }

      scene3d.renderFrame(simRef.current, {
        wiperPhase: wiperPhaseRef.current,
        shakeIntensity: shakeRef.current,
        timeSec: timeSecRef.current,
        headYawDeg: curHead.yawDeg,
        headPitchDeg: curHead.pitchDeg,
      });

      if (!isLoopActive()) {
        running = false;
        return;
      }

      if (scene3d.isSoftwareGl) {
        afterDraw(tick);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const ensureLoop = () => {
      if (disposed || running) return;
      if (isLoopActive()) {
        running = true;
        lastTime = performance.now();
        tick();
      } else {
        audioRef.current?.update(0, 0, false, false, 0, 0, 0, false);
      }
    };

    scheduleRenderRef.current = ensureLoop;
    ensureLoop();

    return () => {
      disposed = true;
      scheduleRenderRef.current = null;
      window.clearTimeout(timerId);
      cancelAnimationFrame(rafId);
      observer.disconnect();
      scene3d.dispose();
      sceneRef.current = null;
    };
  }, [getActiveInputs, syncHudNow]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'playing') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    headDragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!headDragRef.current.active || phase !== 'playing') return;
    const dx = e.clientX - headDragRef.current.lastX;
    const dy = e.clientY - headDragRef.current.lastY;
    headDragRef.current.lastX = e.clientX;
    headDragRef.current.lastY = e.clientY;
    // Dragging pointer right pulls the view left (+dx -> look right is -yaw, look left is +yaw)
    setHeadGlance(
      headLookTargetRef.current.yawDeg + dx * 0.28,
      headLookTargetRef.current.pitchDeg - dy * 0.16,
    );
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!headDragRef.current.active) return;
    headDragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleSelectRoute = (route: RouteJob) => {
    setSelectedRoute(route);
    setCargoTons(route.massTons);
    if (phase === 'title') {
      simRef.current = createInitialTruckState(
        route,
        transmission,
        route.massTons,
        garageSave.selectedTruckId,
      );
      setHudState({ ...simRef.current });
    }
  };

  const handleSelectTonnage = (tons: number) => {
    setCargoTons(tons);
    if (phase === 'title') {
      simRef.current = createInitialTruckState(
        selectedRoute,
        transmission,
        tons,
        garageSave.selectedTruckId,
      );
      setHudState({ ...simRef.current });
    }
  };

  const handleSelectTransmission = (mode: TransmissionMode) => {
    setTransmission(mode);
    if (phase === 'title') {
      simRef.current = createInitialTruckState(
        selectedRoute,
        mode,
        cargoTons,
        garageSave.selectedTruckId,
      );
      setHudState({ ...simRef.current });
    }
  };

  const nextSignal = hudState.signals.find((s) => s.zM > hudState.distanceM && s.zM - hudState.distanceM < 175);
  const slopePct = Math.round(hudState.roadSlope * 100);
  const activeTruck = getTruckById(hudState.truckId);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0b0f14]">
      {/* Dedicated Fullscreen 3D Interior Cab WebGL Host (Drag windshield to turn head!) */}
      <div
        ref={canvasHostRef}
        data-testid="windshield-look-surface"
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onDoubleClick={() => setHeadGlance(0, 0)}
        className="fixed inset-0 z-0 overflow-hidden touch-none cursor-grab active:cursor-grabbing"
      />

      {/* Landscape Playing Top HUD Overlay */}
      {phase === 'playing' && !isPortrait && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-2 lg:p-3">
          {/* Top-Left Route, Active Truck & Live Warnings */}
          <div className="flex min-w-0 max-w-[270px] sm:max-w-[350px] flex-col gap-1">
            <div
              className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-slate-700/80 px-2 py-1 text-[11px] font-medium text-slate-200 sm:px-2.5 sm:text-xs"
              style={{ backgroundColor: 'rgba(11, 15, 20, 0.88)' }}
            >
              <span className="truncate font-display text-xs sm:text-sm font-bold tracking-wide text-amber-400">
                {hudState.route.origin} → {hudState.route.destination}
              </span>
              <span aria-hidden="true">·</span>
              <span data-testid="hud-tonnage" className="shrink-0 font-mono-tabular text-slate-300">
                {hudState.cargoTons}T
              </span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden truncate sm:inline text-slate-400">
                {activeTruck.brand} {activeTruck.hp}
              </span>
            </div>

            {!hudState.engineRunning && !hudState.engineStalled && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleToggleIgnition();
                }}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-md border border-amber-500/70 px-2 py-1 text-left text-[11px] font-semibold text-amber-200 cursor-pointer sm:px-2.5 sm:text-xs"
                style={{ backgroundColor: 'rgba(20, 16, 10, 0.90)' }}
              >
                Kontak Kapalı — Çalıştırmak için tıklayın (K)
              </button>
            )}

            {hudState.statusBanner && hudState.engineRunning && (
              <div
                role="status"
                className={`rounded-md border px-2 py-1 text-[10px] font-semibold sm:px-2.5 sm:text-xs ${
                  hudState.statusBanner.includes('CEZA')
                    ? 'border-red-500/80 text-red-200'
                    : 'border-amber-500/40 text-amber-200'
                }`}
                style={{
                  backgroundColor: hudState.statusBanner.includes('CEZA')
                    ? 'rgba(127, 29, 29, 0.92)'
                    : 'rgba(15, 20, 28, 0.90)',
                }}
              >
                {hudState.statusBanner}
              </div>
            )}

            {hudState.engineStalled && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleToggleIgnition();
                }}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-md border border-red-500/70 px-2 py-1 text-left text-[11px] font-semibold text-red-200 cursor-pointer sm:px-2.5 sm:text-xs"
                style={{ backgroundColor: 'rgba(127, 29, 29, 0.90)' }}
              >
                Motor Stop Etti — Debriyaj + Kontak (K)
              </button>
            )}
          </div>

          {/* Top-Center: Speed Limit, Steep Grade Alert, Traffic Signal Distance & Head Glance Bar */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
            <div
              data-testid="speed-limit-badge"
              className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-red-500 bg-slate-100 font-mono-tabular text-xs font-extrabold text-slate-950"
              title={`Hız Sınırı: ${hudState.speedLimitKmh} km/s`}
            >
              {hudState.speedLimitKmh}
            </div>

            {Math.abs(slopePct) >= 3 && (
              <div
                className={`rounded-md border px-2 py-1 font-mono-tabular text-[11px] font-bold ${
                  slopePct < 0
                    ? 'border-sky-500/60 bg-[#0d1926]/90 text-sky-300'
                    : 'border-amber-500/60 bg-[#1a150b]/90 text-amber-300'
                }`}
              >
                {slopePct < 0 ? `İniş ${slopePct}%` : `Yokuş +${slopePct}%`}
              </div>
            )}

            {nextSignal && (
              <div
                data-testid="signal-warning"
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-bold ${
                  nextSignal.phase === 'red'
                    ? 'border-red-500 bg-red-950/90 text-red-200'
                    : nextSignal.phase === 'yellow'
                    ? 'border-amber-500 bg-amber-950/90 text-amber-200'
                    : 'border-emerald-500/70 bg-emerald-950/85 text-emerald-200'
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    nextSignal.phase === 'red'
                      ? 'bg-red-500'
                      : nextSignal.phase === 'yellow'
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                  }`}
                />
                <span>
                  {nextSignal.phase === 'red'
                    ? 'KIRMIZI IŞIK'
                    : nextSignal.phase === 'yellow'
                    ? 'SARI IŞIK'
                    : 'Yeşil Işık'}{' '}
                  ({Math.round(nextSignal.zM - hudState.distanceM)}m)
                </span>
              </div>
            )}

            <div className="inline-flex items-center rounded-md border border-slate-700/80 bg-[#0d1219]/90 p-0.5 text-[10px] font-semibold text-slate-200">
              <button
                type="button"
                tabIndex={-1}
                data-testid="look-left-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setHeadGlance(48, 0);
                }}
                className={`rounded px-1.5 py-0.5 cursor-pointer ${
                  headYawDisplay > 18 ? 'bg-amber-500 text-slate-950' : 'hover:text-amber-300'
                }`}
              >
                ◀ Sol
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="look-center-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setHeadGlance(0, 0);
                }}
                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 cursor-pointer ${
                  Math.abs(headYawDisplay) <= 18 ? 'bg-slate-700 text-white' : 'hover:text-amber-300'
                }`}
                title="Öne Bak (V)"
              >
                <Eye className="h-3 w-3" />
                Ön
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="look-right-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setHeadGlance(-48, 0);
                }}
                className={`rounded px-1.5 py-0.5 cursor-pointer ${
                  headYawDisplay < -18 ? 'bg-amber-500 text-slate-950' : 'hover:text-amber-300'
                }`}
              >
                Sağ ▶
              </button>
            </div>
          </div>

          {/* Top-Right Fine Pill + Clean Utility Controls (Sound, Reset, Pause) */}
          <div className="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
            {hudState.finesTotalEur > 0 && (
              <div
                data-testid="fines-badge"
                className="rounded-md border border-red-500/70 bg-red-950/90 px-2 py-1 font-mono-tabular text-[11px] font-bold text-red-200"
              >
                Ceza: -€{hudState.finesTotalEur}
              </div>
            )}

            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Sesi Aç (M)' : 'Sesi Kapat (M)'}
              title="Ses (M)"
              onClick={(e) => {
                e.currentTarget.blur();
                handleToggleMute();
              }}
              className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-md border border-slate-700 text-slate-200 transition-colors hover:border-slate-500 cursor-pointer"
              style={{ backgroundColor: 'rgba(13, 18, 25, 0.90)' }}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Sıfırla"
              title="Seferi Sıfırla"
              onClick={(e) => {
                e.currentTarget.blur();
                startNewDrive();
              }}
              className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-md border border-slate-700 text-slate-200 transition-colors hover:border-slate-500 cursor-pointer"
              style={{ backgroundColor: 'rgba(13, 18, 25, 0.90)' }}
            >
              <RotateCcw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Duraklat (P)"
              title="Duraklat (P / Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                setPhase('paused');
              }}
              className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-md border border-slate-700 text-slate-200 transition-colors hover:border-slate-500 cursor-pointer"
              style={{ backgroundColor: 'rgba(13, 18, 25, 0.90)' }}
            >
              <Pause className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Interactive Landscape Cockpit */}
      {phase !== 'title' && !isPortrait && (
        <CockpitDashboard
          state={hudState}
          throttle={pedalDisplay.throttle}
          brake={pedalDisplay.brake}
          clutch={pedalDisplay.clutch}
          touchSteerMode={touchSteerMode}
          onSetThrottle={(v) => {
            audioRef.current?.unlock();
            pointerPedals.current.throttle = v;
            setPedalDisplay((p) => ({ ...p, throttle: v }));
          }}
          onSetBrake={(v) => {
            audioRef.current?.unlock();
            pointerPedals.current.brake = v;
            setPedalDisplay((p) => ({ ...p, brake: v }));
          }}
          onSetClutch={(v) => {
            audioRef.current?.unlock();
            pointerPedals.current.clutch = v;
            setPedalDisplay((p) => ({ ...p, clutch: v }));
          }}
          onSetSteerButtons={(dir) => {
            pointerSteerDir.current = dir;
          }}
          onWheelTarget={(deg) => {
            wheelTargetRef.current = deg;
          }}
          onShiftGear={handleShiftGear}
          onToggleIgnition={handleToggleIgnition}
          onToggleHandbrake={handleToggleHandbrake}
          onToggleRetarder={handleToggleRetarder}
          onToggleHeadlights={handleToggleHeadlights}
          onToggleWipers={handleToggleWipers}
          onToggleBlinker={handleToggleBlinker}
          onLockLandscape={() => void lockLandscape()}
          onHorn={handleHorn}
        />
      )}

      {/* Title Screen Overlay */}
      {phase === 'title' && !isPortrait && (
        <TitleScreen
          garageSave={garageSave}
          onSelectOrBuyTruck={handleSelectOrBuyTruck}
          selectedRoute={selectedRoute}
          onSelectRoute={handleSelectRoute}
          cargoTons={cargoTons}
          onSelectTonnage={handleSelectTonnage}
          transmission={transmission}
          onSelectTransmission={handleSelectTransmission}
          touchSteerMode={touchSteerMode}
          onSelectTouchSteerMode={setTouchSteerMode}
          onStart={() => startNewDrive()}
        />
      )}

      {/* Pause & Outcome Modals */}
      {(phase === 'paused' || phase === 'gameover') && !isPortrait && (
        <StatusModal
          mode={phase}
          state={hudState}
          balanceEur={garageSave.balanceEur}
          onResume={() => setPhase('playing')}
          onRestart={() => startNewDrive()}
          onBackToTitle={() => {
            simRef.current = createInitialTruckState(
              selectedRoute,
              transmission,
              cargoTons,
              garageSave.selectedTruckId,
            );
            setPhase('title');
          }}
        />
      )}

      {/* Strict Landscape Orientation Guard Overlay */}
      {isPortrait && (
        <div
          data-testid="portrait-guard"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[#0b0f14] p-6 text-center"
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/60 bg-amber-500/15 text-amber-400">
            <Smartphone className="h-9 w-9 rotate-90" />
          </div>
          <div className="max-w-xs space-y-1.5">
            <h2 className="font-display text-2xl font-bold text-white">
              Yatay Ekran Modu Gerekli
            </h2>
            <p className="text-xs leading-relaxed text-slate-400">
              Bu tır simülatörü yalnızca yatay (landscape) kokpit düzeninde çalışır.
              Oynamak için cihazınızı yan çevirin.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void lockLandscape()}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
          >
            <Maximize2 className="h-4 w-4" />
            Tam Ekran Yatay Aç
          </button>
        </div>
      )}
    </main>
  );
}
