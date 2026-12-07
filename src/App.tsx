import { useCallback, useEffect, useRef, useState } from 'react';
import { GarageModal } from './components/GarageModal';
import { GameHud } from './components/GameHud';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { gameAudio } from './game/audio';
import { createCityMap, createInitialTraffic } from './game/cityMap';
import {
  createInitialCar,
  resolveObstacleCollisions,
  stepCarPhysics,
  stepTrafficAndCollisions,
  type CarControlInput,
} from './game/physics';
import { ParticlePool, SkidPool, renderArenaFrame } from './game/renderer';
import {
  INITIAL_SHIFT_SECONDS,
  MAX_SHIFT_SECONDS,
  breakDriftChain,
  buildRunSnapshot,
  calculateDeliveryPayout,
  checkShiftExpired,
  createDeliveryContract,
  createInitialDriftChain,
  stepDriftChain,
} from './game/scoring';
import type {
  CarState,
  CityMap,
  DeliveryContract,
  DriftChainState,
  FloatingPopup,
  GamePhase,
  HudState,
  RunSnapshot,
  TrafficCar,
  UpgradeLevels,
  UpgradeStatKey,
  WeatherCondition,
  WeatherState,
} from './game/types';
import { DEFAULT_UPGRADES, getComputedCarStats, purchaseUpgrade } from './game/upgrades';
import { computeEffectiveSurfaceGrip, createInitialWeather, findSlipPatchAt, stepWeather } from './game/weather';

const STORAGE_KEYS = {
  bestScore: 'apex_courier_best_score_v1',
  credits: 'apex_courier_credits_v1',
  upgrades: 'apex_courier_upgrades_v1',
};

function loadStoredNumber(key: string, fallback: number): number {
  try {
    const raw = window.localStorage.getItem(key);
    const val = raw ? Number(raw) : NaN;
    return Number.isFinite(val) && val >= 0 ? val : fallback;
  } catch {
    return fallback;
  }
}

function loadStoredUpgrades(): UpgradeLevels {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.upgrades);
    if (!raw) return { ...DEFAULT_UPGRADES };
    const parsed = JSON.parse(raw) as Partial<UpgradeLevels>;
    return {
      driftControl: Math.max(1, Math.min(5, Number(parsed.driftControl) || 1)),
      topSpeed: Math.max(1, Math.min(5, Number(parsed.topSpeed) || 1)),
      acceleration: Math.max(1, Math.min(5, Number(parsed.acceleration) || 1)),
    };
  } catch {
    return { ...DEFAULT_UPGRADES };
  }
}

interface MutableEngineState {
  phase: GamePhase;
  garageOpen: boolean;
  map: CityMap;
  car: CarState;
  traffic: TrafficCar[];
  contract: DeliveryContract;
  chain: DriftChainState;
  weather: WeatherState;
  weatherPeak: WeatherCondition;
  score: number;
  bestScore: number;
  credits: number;
  creditsEarnedThisRun: number;
  timeRemaining: number;
  packagesDelivered: number;
  collisions: number;
  elapsedRunSec: number;
  hitstopTimer: number;
  trauma: number;
  camX: number;
  camY: number;
  timeSec: number;
  contractCounter: number;
  popupCounter: number;
  popups: FloatingPopup[];
  particles: ParticlePool;
  skids: SkidPool;
  prevRearLeft: { x: number; y: number } | null;
  prevRearRight: { x: number; y: number } | null;
  upgrades: UpgradeLevels;
  snapshot: RunSnapshot | null;
  crashCooldown: number;
}

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const keysHeldRef = useRef<Set<string>>(new Set());
  const touchInputRef = useRef<CarControlInput>({
    throttle: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
  });

  const initialUpgrades = loadStoredUpgrades();
  const initialCredits = loadStoredNumber(STORAGE_KEYS.credits, 0);
  const initialBest = loadStoredNumber(STORAGE_KEYS.bestScore, 0);
  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const initialPhase: GamePhase = autostart ? 'playing' : 'title';

  const createInitialEngine = (): MutableEngineState => {
    const map = createCityMap(1337);
    const car = createInitialCar(map.spawn.x, map.spawn.y, map.spawn.angle);
    const traffic = createInitialTraffic(map, 14, 99);
    const contract = createDeliveryContract(1, map.deliveryNodes, car.x, car.y);
    return {
      phase: initialPhase,
      garageOpen: false,
      map,
      car,
      traffic,
      contract,
      chain: createInitialDriftChain(),
      weather: createInitialWeather('clear'),
      weatherPeak: 'clear',
      score: 0,
      bestScore: initialBest,
      credits: initialCredits,
      creditsEarnedThisRun: 0,
      timeRemaining: INITIAL_SHIFT_SECONDS,
      packagesDelivered: 0,
      collisions: 0,
      elapsedRunSec: 0,
      hitstopTimer: 0,
      trauma: 0,
      camX: car.x,
      camY: car.y,
      timeSec: 0,
      contractCounter: 1,
      popupCounter: 1,
      popups: [],
      particles: new ParticlePool(),
      skids: new SkidPool(),
      prevRearLeft: null,
      prevRearRight: null,
      upgrades: initialUpgrades,
      snapshot: null,
      crashCooldown: 0,
    };
  };

  const engineRef = useRef<MutableEngineState>(createInitialEngine());

  const [hud, setHud] = useState<HudState>(() => {
    const e = engineRef.current;
    return {
      phase: e.phase,
      score: e.score,
      bestScore: e.bestScore,
      credits: e.credits,
      creditsEarnedThisRun: e.creditsEarnedThisRun,
      timeRemaining: e.timeRemaining,
      packagesDelivered: e.packagesDelivered,
      multiplier: e.chain.multiplier,
      activeDriftPoints: e.chain.activeDriftPoints,
      comboGraceRatio: 0,
      isDrifting: false,
      speedKmh: 0,
      cargoState: e.contract.state,
      targetDistrict: e.contract.pickup.districtName,
      packageLabel: e.contract.packageLabel,
      weather: e.weather.condition,
      onSlipPatch: null,
      muted: gameAudio.isMuted(),
      upgrades: e.upgrades,
      snapshot: null,
    };
  });
  const [garageOpen, setGarageOpen] = useState(false);

  const syncHudFromEngine = useCallback(() => {
    const e = engineRef.current;
    document.body.dataset.state = e.phase;
    setHud({
      phase: e.phase,
      score: e.score,
      bestScore: e.bestScore,
      credits: e.credits,
      creditsEarnedThisRun: e.creditsEarnedThisRun,
      timeRemaining: e.timeRemaining,
      packagesDelivered: e.packagesDelivered,
      multiplier: e.chain.multiplier,
      activeDriftPoints: e.chain.activeDriftPoints,
      comboGraceRatio:
        e.chain.maxGraceTime > 0 ? e.chain.comboGraceTimer / e.chain.maxGraceTime : 0,
      isDrifting: e.car.isDrifting,
      speedKmh: e.car.speed * 0.25,
      cargoState: e.contract.state,
      targetDistrict:
        e.contract.state === 'seeking_pickup'
          ? e.contract.pickup.districtName
          : e.contract.dropoff.districtName,
      packageLabel: e.contract.packageLabel,
      weather: e.weather.condition,
      onSlipPatch: e.car.onSlipPatch,
      muted: gameAudio.isMuted(),
      upgrades: e.upgrades,
      snapshot: e.snapshot,
    });
  }, []);

  const startNewShift = useCallback(() => {
    gameAudio.unlock();
    const e = engineRef.current;
    const seed = Math.floor(Date.now() % 100000) + 7;
    const map = createCityMap(seed);
    const car = createInitialCar(map.spawn.x, map.spawn.y, map.spawn.angle);
    const traffic = createInitialTraffic(map, 14, seed + 17);
    const contract = createDeliveryContract(1, map.deliveryNodes, car.x, car.y);

    e.phase = 'playing';
    e.garageOpen = false;
    e.map = map;
    e.car = car;
    e.traffic = traffic;
    e.contract = contract;
    e.chain = createInitialDriftChain();
    e.weather = createInitialWeather('clear');
    e.weatherPeak = 'clear';
    e.score = 0;
    e.creditsEarnedThisRun = 0;
    e.timeRemaining = INITIAL_SHIFT_SECONDS;
    e.packagesDelivered = 0;
    e.collisions = 0;
    e.elapsedRunSec = 0;
    e.hitstopTimer = 0;
    e.trauma = 0;
    e.camX = car.x;
    e.camY = car.y;
    e.contractCounter = 1;
    e.popups = [];
    e.particles.clear();
    e.skids.clear();
    e.prevRearLeft = null;
    e.prevRearRight = null;
    e.snapshot = null;
    e.crashCooldown = 0;

    keysHeldRef.current.clear();
    touchInputRef.current = {
      throttle: false,
      brake: false,
      left: false,
      right: false,
      handbrake: false,
    };
    setGarageOpen(false);
    syncHudFromEngine();
  }, [syncHudFromEngine]);

  const handlePause = useCallback(() => {
    const e = engineRef.current;
    if (e.phase === 'playing') {
      e.phase = 'paused';
      keysHeldRef.current.clear();
      gameAudio.silenceLoops();
      syncHudFromEngine();
    } else if (e.phase === 'paused' && !e.garageOpen) {
      e.phase = 'playing';
      keysHeldRef.current.clear();
      syncHudFromEngine();
    }
  }, [syncHudFromEngine]);

  const handleBackToTitle = useCallback(() => {
    const e = engineRef.current;
    e.phase = 'title';
    e.garageOpen = false;
    e.snapshot = null;
    keysHeldRef.current.clear();
    gameAudio.silenceLoops();
    setGarageOpen(false);
    syncHudFromEngine();
  }, [syncHudFromEngine]);

  const handleToggleMute = useCallback(() => {
    gameAudio.unlock();
    gameAudio.toggleMute();
    syncHudFromEngine();
  }, [syncHudFromEngine]);

  const handleOpenGarage = useCallback(() => {
    const e = engineRef.current;
    if (e.phase === 'playing') {
      e.phase = 'paused';
      gameAudio.silenceLoops();
    }
    e.garageOpen = true;
    keysHeldRef.current.clear();
    setGarageOpen(true);
    syncHudFromEngine();
  }, [syncHudFromEngine]);

  const handleCloseGarage = useCallback(() => {
    const e = engineRef.current;
    e.garageOpen = false;
    setGarageOpen(false);
    syncHudFromEngine();
  }, [syncHudFromEngine]);

  const handlePurchaseUpgrade = useCallback(
    (key: UpgradeStatKey) => {
      gameAudio.unlock();
      const e = engineRef.current;
      const result = purchaseUpgrade(e.credits, e.upgrades, key);
      if (!result.purchased) return;
      e.credits = result.credits;
      e.upgrades = result.upgrades;
      try {
        window.localStorage.setItem(STORAGE_KEYS.credits, String(e.credits));
        window.localStorage.setItem(STORAGE_KEYS.upgrades, JSON.stringify(e.upgrades));
      } catch {
        // Ignore storage errors
      }
      gameAudio.playUpgrade();
      syncHudFromEngine();
    },
    [syncHudFromEngine],
  );

  const handleTouchInput = useCallback(
    (key: keyof CarControlInput, pressed: boolean) => {
      touchInputRef.current[key] = pressed;
    },
    [],
  );

  // Sync body state attribute on mount
  useEffect(() => {
    document.body.dataset.state = engineRef.current.phase;
  }, []);

  // Unified keyboard listener (edge-triggered hotkeys + continuous driving state)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const code = ev.code;
      const e = engineRef.current;

      if (!ev.repeat) {
        if (code === 'Escape' || code === 'KeyP') {
          if (e.garageOpen) {
            handleCloseGarage();
            return;
          }
          if (e.phase === 'playing' || e.phase === 'paused') {
            handlePause();
            return;
          }
        }

        if ((code === 'Enter' || code === 'Space') && e.phase === 'title' && !e.garageOpen) {
          ev.preventDefault();
          startNewShift();
          return;
        }

        if (code === 'KeyM') {
          handleToggleMute();
          return;
        }

        if (code === 'KeyG' && !e.garageOpen) {
          handleOpenGarage();
          return;
        }

        if (code === 'KeyR' && e.phase === 'playing' && !e.garageOpen) {
          startNewShift();
          return;
        }
      }

      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        ev.preventDefault();
      }

      keysHeldRef.current.add(code);
    };

    const onKeyUp = (ev: KeyboardEvent) => {
      keysHeldRef.current.delete(ev.code);
    };

    const clearHeld = () => {
      keysHeldRef.current.clear();
      touchInputRef.current = {
        throttle: false,
        brake: false,
        left: false,
        right: false,
        handbrake: false,
      };
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', clearHeld);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeld);
      document.removeEventListener('visibilitychange', clearHeld);
    };
  }, [handleCloseGarage, handleOpenGarage, handlePause, handleToggleMute, startNewShift]);

  // Isolated 60fps Canvas mount + simulation loop
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const canvas = document.createElement('canvas');
    canvas.setAttribute('data-testid', 'arena-canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let viewW = host.clientWidth || window.innerWidth;
    let viewH = host.clientHeight || window.innerHeight;

    let pausedFrameRendered = false;

    const resize = () => {
      viewW = host.clientWidth || window.innerWidth;
      viewH = host.clientHeight || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pausedFrameRendered = false;
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTickAccum = 0;

    const addPopup = (x: number, y: number, text: string, color: string, subtext?: string) => {
      const e = engineRef.current;
      e.popups.push({
        id: e.popupCounter++,
        x,
        y,
        text,
        subtext,
        color,
        life: 0,
        maxLife: 1.15,
      });
    };

    const spawnBurst = (x: number, y: number, count: number, color: string, speedScale = 1) => {
      const e = engineRef.current;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = (70 + Math.random() * 190) * speedScale;
        e.particles.spawn(
          x,
          y,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd,
          3 + Math.random() * 4,
          -2,
          0.35 + Math.random() * 0.35,
          color,
          0.95,
        );
      }
    };

    const frame = (now: number) => {
      rafId = window.requestAnimationFrame(frame);
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      const e = engineRef.current;
      e.timeSec += dt;

      // Update camera trauma & hitstop in real dt even when physics pause briefly
      if (e.trauma > 0) {
        e.trauma = Math.max(0, e.trauma - dt * 1.9);
      }

      if (e.phase === 'title') {
        pausedFrameRendered = false;
        // Live animated city demo pilot carving drifts around the district
        const demoAngle = e.timeSec * 0.55;
        const demoCenter = { x: e.map.width * 0.5, y: e.map.height * 0.5 };
        const demoInput: CarControlInput = {
          throttle: true,
          brake: false,
          left: Math.sin(demoAngle) > 0.15,
          right: Math.sin(demoAngle) <= 0.15,
          handbrake: Math.sin(e.timeSec * 1.4) > 0.55,
        };
        const stats = getComputedCarStats(e.upgrades);
        const stepRes = stepCarPhysics(
          e.car,
          demoInput,
          stats,
          0.92,
          e.map.buildings,
          e.map.width,
          e.map.height,
          dt,
        );
        e.car = stepRes.car;
        // If demo car hits a wall/corner, nudge it back toward open center avenue
        if (stepRes.wallCollision && e.car.speed < 90) {
          e.car.angle += 1.4;
        }
        stepTrafficAndCollisions(e.car, e.traffic, dt, 0.2);

        // Emit tire smoke during demo drifts
        if (e.car.isDrifting) {
          const rearX = e.car.x - Math.cos(e.car.angle) * 16;
          const rearY = e.car.y - Math.sin(e.car.angle) * 16;
          e.particles.spawn(
            rearX + (Math.random() - 0.5) * 8,
            rearY + (Math.random() - 0.5) * 8,
            (Math.random() - 0.5) * 40,
            (Math.random() - 0.5) * 40,
            5,
            14,
            0.45,
            '#d1d5db',
            0.45,
          );
        }
        e.particles.update(dt);
        e.skids.fade(dt);

        // Smooth wide camera orbit around player/plaza
        const targetCamX = e.car.x * 0.65 + demoCenter.x * 0.35 + 140;
        const targetCamY = e.car.y * 0.65 + demoCenter.y * 0.35;
        e.camX += (targetCamX - e.camX) * Math.min(1, dt * 3.5);
        e.camY += (targetCamY - e.camY) * Math.min(1, dt * 3.5);

        renderArenaFrame(ctx, viewW, viewH, {
          map: e.map,
          car: e.car,
          traffic: e.traffic,
          contract: null,
          weather: e.weather,
          particles: e.particles,
          skids: e.skids,
          popups: [],
          camX: e.camX,
          camY: e.camY,
          shakeX: 0,
          shakeY: 0,
          timeSec: e.timeSec,
          showMinimap: false,
          isBraking: false,
        });
        return;
      }

      if (e.phase === 'playing') {
        pausedFrameRendered = false;
        if (e.hitstopTimer > 0) {
          e.hitstopTimer = Math.max(0, e.hitstopTimer - dt);
        } else {
          e.elapsedRunSec += dt;
          e.crashCooldown = Math.max(0, e.crashCooldown - dt);

          // Countdown shift timer
          e.timeRemaining = Math.max(0, e.timeRemaining - dt);
          if (checkShiftExpired(e.timeRemaining)) {
            e.phase = 'gameover';
            e.snapshot = buildRunSnapshot({
              score: e.score,
              prevBest: e.bestScore,
              creditsEarned: e.creditsEarnedThisRun,
              packagesDelivered: e.packagesDelivered,
              chain: e.chain,
              collisions: e.collisions,
              weatherPeak: e.weatherPeak,
            });
            e.bestScore = e.snapshot.bestScore;
            try {
              window.localStorage.setItem(STORAGE_KEYS.bestScore, String(e.bestScore));
            } catch {
              // Ignore storage error
            }
            gameAudio.silenceLoops();
            gameAudio.playShiftEnd();
            syncHudFromEngine();
            return;
          }

          // Dynamic weather & localized slippery surface check
          e.weather = stepWeather(e.weather, dt);
          if (e.weather.condition === 'downpour') e.weatherPeak = 'downpour';
          else if (e.weather.condition === 'drizzle' && e.weatherPeak === 'clear') {
            e.weatherPeak = 'drizzle';
          }

          const activePatch = findSlipPatchAt(e.car.x, e.car.y, e.map.slipPatches);
          e.car.onSlipPatch = activePatch ? activePatch.kind : null;
          const surfaceGrip = computeEffectiveSurfaceGrip(e.weather, activePatch);

          // Gather controls
          const held = keysHeldRef.current;
          const touch = touchInputRef.current;
          const control: CarControlInput = {
            throttle: held.has('KeyW') || held.has('ArrowUp') || touch.throttle,
            brake: held.has('KeyS') || held.has('ArrowDown') || touch.brake,
            left: held.has('KeyA') || held.has('ArrowLeft') || touch.left,
            right: held.has('KeyD') || held.has('ArrowRight') || touch.right,
            handbrake: held.has('Space') || touch.handbrake,
          };

          const stats = getComputedCarStats(e.upgrades);
          const physRes = stepCarPhysics(
            e.car,
            control,
            stats,
            surfaceGrip,
            e.map.buildings,
            e.map.width,
            e.map.height,
            dt,
          );
          e.car = physRes.car;

          // Street obstacles (knockable cones + solid barriers)
          const obsRes = resolveObstacleCollisions(e.car, e.map.obstacles, dt);
          if (obsRes.conesKnocked > 0) {
            gameAudio.playConeTap();
            spawnBurst(e.car.x, e.car.y, 6, '#fb923c', 0.7);
          }

          // Traffic AI & collisions with smooth difficulty ramp
          const diffRamp = Math.min(1, e.elapsedRunSec / 75);
          const trafficRes = stepTrafficAndCollisions(e.car, e.traffic, dt, diffRamp);

          const heavyCrash =
            (physRes.wallCollision && physRes.wallImpactSpeed > 180) ||
            obsRes.heavyHit ||
            (trafficRes.trafficCrash && trafficRes.impactSpeed > 135);

          if (heavyCrash && e.crashCooldown <= 0) {
            e.crashCooldown = 0.35;
            e.collisions += 1;
            e.hitstopTimer = 0.045;
            e.trauma = Math.min(1, e.trauma + 0.52);
            e.chain = breakDriftChain(e.chain);
            gameAudio.playCollision(1);
            spawnBurst(e.car.x, e.car.y, 16, '#fde047', 1.2);
            addPopup(e.car.x, e.car.y - 26, 'CRASH! CHAIN LOST', '#ef4444');
          }

          // Drift combo accumulation & banking
          const chainRes = stepDriftChain(
            e.chain,
            e.car.isDrifting,
            physRes.driftDistance,
            physRes.driftSlipStrength,
            stats.driftChargeRate,
            surfaceGrip,
            dt,
          );
          e.chain = chainRes.chain;
          if (chainRes.bankedScore > 0) {
            e.score += chainRes.bankedScore;
            addPopup(
              e.car.x,
              e.car.y - 28,
              `+${chainRes.bankedScore} DRIFT`,
              '#fbbf24',
            );
          }

          // Skid marks & tire smoke / water spray
          const cos = Math.cos(e.car.angle);
          const sin = Math.sin(e.car.angle);
          const rearCenterX = e.car.x - cos * 16;
          const rearCenterY = e.car.y - sin * 16;
          const rl = { x: rearCenterX - sin * 8, y: rearCenterY + cos * 8 };
          const rr = { x: rearCenterX + sin * 8, y: rearCenterY - cos * 8 };

          if (e.car.isDrifting || activePatch) {
            const skidColor =
              activePatch?.kind === 'oil'
                ? '#181424'
                : e.weather.intensity > 0.35 || activePatch
                  ? '#1e293b'
                  : '#0f1115';
            if (e.prevRearLeft && e.prevRearRight) {
              const alpha = e.car.isDrifting ? 0.55 : 0.25;
              e.skids.add(e.prevRearLeft.x, e.prevRearLeft.y, rl.x, rl.y, alpha, 3.5, skidColor);
              e.skids.add(e.prevRearRight.x, e.prevRearRight.y, rr.x, rr.y, alpha, 3.5, skidColor);
            }
            e.prevRearLeft = rl;
            e.prevRearRight = rr;

            const smokeColor = e.weather.intensity > 0.35 || activePatch?.kind === 'puddle' ? '#93c5fd' : '#e5e7eb';
            if (Math.random() < 0.75) {
              e.particles.spawn(
                rl.x + (Math.random() - 0.5) * 6,
                rl.y + (Math.random() - 0.5) * 6,
                -e.car.vx * 0.12 + (Math.random() - 0.5) * 45,
                -e.car.vy * 0.12 + (Math.random() - 0.5) * 45,
                4,
                14,
                0.42,
                smokeColor,
                0.45,
              );
              e.particles.spawn(
                rr.x + (Math.random() - 0.5) * 6,
                rr.y + (Math.random() - 0.5) * 6,
                -e.car.vx * 0.12 + (Math.random() - 0.5) * 45,
                -e.car.vy * 0.12 + (Math.random() - 0.5) * 45,
                4,
                14,
                0.42,
                smokeColor,
                0.45,
              );
            }
          } else {
            e.prevRearLeft = null;
            e.prevRearRight = null;
          }

          gameAudio.updateDriftScreech(
            e.car.isDrifting ? Math.max(0.3, e.car.driftIntensity) : 0,
            e.weather.intensity > 0.35 || activePatch !== null,
          );

          // Package Pickup & Drop-off checks
          const zoneRadius = 64;
          if (e.contract.state === 'seeking_pickup') {
            const dist = Math.hypot(e.car.x - e.contract.pickup.x, e.car.y - e.contract.pickup.y);
            if (dist <= zoneRadius) {
              e.contract.state = 'carrying_cargo';
              gameAudio.playPickup();
              spawnBurst(e.contract.pickup.x, e.contract.pickup.y, 16, '#f59e0b', 1.1);
              addPopup(
                e.car.x,
                e.car.y - 30,
                'CARGO LOADED!',
                '#f59e0b',
                `Head to ${e.contract.dropoff.districtName}`,
              );
            }
          } else {
            const dist = Math.hypot(e.car.x - e.contract.dropoff.x, e.car.y - e.contract.dropoff.y);
            if (dist <= zoneRadius) {
              const payout = calculateDeliveryPayout(
                e.contract.baseReward,
                e.chain.multiplier,
                e.weather.condition,
              );
              e.score += payout.scoreAwarded;
              e.credits += payout.creditsAwarded;
              e.creditsEarnedThisRun += payout.creditsAwarded;
              e.packagesDelivered += 1;
              e.timeRemaining = Math.min(MAX_SHIFT_SECONDS, e.timeRemaining + payout.timeBonus);
              e.bestScore = Math.max(e.bestScore, e.score);

              try {
                window.localStorage.setItem(STORAGE_KEYS.credits, String(e.credits));
                window.localStorage.setItem(STORAGE_KEYS.bestScore, String(e.bestScore));
              } catch {
                // Ignore storage errors
              }

              e.hitstopTimer = 0.04;
              e.trauma = Math.min(1, e.trauma + 0.25);
              gameAudio.playDelivery();
              spawnBurst(e.contract.dropoff.x, e.contract.dropoff.y, 24, '#10b981', 1.35);
              addPopup(
                e.car.x,
                e.car.y - 34,
                `+${payout.scoreAwarded} DELIVERED!`,
                '#10b981',
                `+${payout.creditsAwarded} CR · +${payout.timeBonus}s`,
              );

              e.contractCounter += 1;
              e.contract = createDeliveryContract(
                e.contractCounter,
                e.map.deliveryNodes,
                e.car.x,
                e.car.y,
              );
            }
          }

          e.particles.update(dt);
          e.skids.fade(dt);

          // Update floating popups
          for (let i = e.popups.length - 1; i >= 0; i--) {
            e.popups[i].life += dt;
            e.popups[i].y -= 28 * dt;
            if (e.popups[i].life >= e.popups[i].maxLife) {
              e.popups.splice(i, 1);
            }
          }

          // Smooth look-ahead camera following car velocity
          const lookAheadX = e.car.x + e.car.vx * 0.24;
          const lookAheadY = e.car.y + e.car.vy * 0.24;
          e.camX += (lookAheadX - e.camX) * Math.min(1, dt * 7.5);
          e.camY += (lookAheadY - e.camY) * Math.min(1, dt * 7.5);
        }

        // Throttle React HUD updates cleanly so React never stalls 60fps Canvas
        hudTickAccum += dt;
        if (hudTickAccum >= 0.12) {
          hudTickAccum = 0;
          syncHudFromEngine();
        }
      }

      if ((e.phase === 'paused' || e.phase === 'gameover') && pausedFrameRendered) {
        return;
      }

      const shakeMag = e.trauma * e.trauma * 18;
      const shakeX = shakeMag > 0.2 ? (Math.random() * 2 - 1) * shakeMag : 0;
      const shakeY = shakeMag > 0.2 ? (Math.random() * 2 - 1) * shakeMag : 0;

      const held = keysHeldRef.current;
      const isBraking =
        e.phase === 'playing' &&
        (held.has('KeyS') || held.has('ArrowDown') || held.has('Space') || touchInputRef.current.brake);

      renderArenaFrame(ctx, viewW, viewH, {
        map: e.map,
        car: e.car,
        traffic: e.traffic,
        contract: e.phase === 'playing' || e.phase === 'paused' ? e.contract : null,
        weather: e.weather,
        particles: e.particles,
        skids: e.skids,
        popups: e.popups,
        camX: e.camX,
        camY: e.camY,
        shakeX,
        shakeY,
        timeSec: e.timeSec,
        showMinimap: e.phase === 'playing' || e.phase === 'paused',
        isBraking,
      });

      if (e.phase === 'paused' || e.phase === 'gameover') {
        pausedFrameRendered = true;
      }
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      gameAudio.silenceLoops();
      if (canvas.parentElement === host) {
        host.removeChild(canvas);
      }
    };
  }, [syncHudFromEngine]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#16191e]">
      {/* Isolated Canvas Container */}
      <div ref={canvasHostRef} className="fixed inset-0" />

      {hud.phase === 'title' && (
        <TitleScreen
          bestScore={hud.bestScore}
          credits={hud.credits}
          upgrades={hud.upgrades}
          muted={hud.muted}
          onStart={startNewShift}
          onOpenGarage={handleOpenGarage}
          onToggleMute={handleToggleMute}
        />
      )}

      {(hud.phase === 'playing' || hud.phase === 'paused') && (
        <GameHud
          hud={hud}
          onPause={handlePause}
          onToggleMute={handleToggleMute}
          onOpenGarage={handleOpenGarage}
          onRestart={startNewShift}
          onTouchInput={handleTouchInput}
        />
      )}

      {(hud.phase === 'paused' || hud.phase === 'gameover') && !garageOpen && (
        <StatusModal
          phase={hud.phase}
          snapshot={hud.snapshot}
          credits={hud.credits}
          onResume={handlePause}
          onRestart={startNewShift}
          onOpenGarage={handleOpenGarage}
          onBackToTitle={handleBackToTitle}
        />
      )}

      {garageOpen && (
        <GarageModal
          credits={hud.credits}
          upgrades={hud.upgrades}
          onUpgrade={handlePurchaseUpgrade}
          onClose={handleCloseGarage}
        />
      )}
    </main>
  );
}
