import type {
  DeliveryContract,
  DriftChainState,
  RunSnapshot,
  WeatherCondition,
} from './types';
import { pickPackageLabel } from './cityMap';
import type { WaypointNode } from './types';

export const INITIAL_SHIFT_SECONDS = 65;
export const MAX_SHIFT_SECONDS = 99;
export const DRIFT_GRACE_WINDOW = 2.4;

export function createInitialDriftChain(): DriftChainState {
  return {
    activeDriftPoints: 0,
    multiplier: 1.0,
    chainCount: 0,
    comboGraceTimer: 0,
    maxGraceTime: DRIFT_GRACE_WINDOW,
    bestChainScore: 0,
    peakMultiplier: 1.0,
  };
}

export function getMultiplierForChain(chainCount: number, activePoints: number): number {
  const tierFromPoints = Math.floor(activePoints / 95) * 0.5;
  const tierFromChains = Math.min(2.5, chainCount * 0.5);
  return Math.min(6.0, Number((1.0 + tierFromPoints + tierFromChains).toFixed(1)));
}

export function stepDriftChain(
  chain: DriftChainState,
  isDrifting: boolean,
  driftDistance: number,
  driftSlipStrength: number,
  driftChargeRate: number,
  surfaceGripFactor: number,
  dt: number,
): { chain: DriftChainState; bankedScore: number } {
  // Slick roads reward slightly higher drift point build (risk-reward)
  const wetBonus = surfaceGripFactor < 0.85 ? 1.25 : 1.0;

  if (isDrifting && driftDistance > 0) {
    const wasIdle = chain.activeDriftPoints === 0;
    const gained = driftDistance * 0.36 * (0.65 + driftSlipStrength * 0.8) * driftChargeRate * wetBonus;
    const activeDriftPoints = chain.activeDriftPoints + gained;
    const chainCount = wasIdle ? chain.chainCount + 1 : chain.chainCount;
    const multiplier = getMultiplierForChain(chainCount, activeDriftPoints);

    return {
      chain: {
        ...chain,
        activeDriftPoints,
        multiplier,
        chainCount,
        comboGraceTimer: chain.maxGraceTime,
        peakMultiplier: Math.max(chain.peakMultiplier, multiplier),
      },
      bankedScore: 0,
    };
  }

  if (chain.activeDriftPoints > 0) {
    const nextGrace = chain.comboGraceTimer - dt;
    if (nextGrace <= 0) {
      // Bank accumulated drift chain cleanly!
      const bankedScore = Math.round(chain.activeDriftPoints * chain.multiplier);
      return {
        chain: {
          ...chain,
          activeDriftPoints: 0,
          multiplier: 1.0,
          chainCount: 0,
          comboGraceTimer: 0,
          bestChainScore: Math.max(chain.bestChainScore, bankedScore),
        },
        bankedScore,
      };
    }

    return {
      chain: {
        ...chain,
        comboGraceTimer: nextGrace,
      },
      bankedScore: 0,
    };
  }

  return { chain, bankedScore: 0 };
}

export function breakDriftChain(chain: DriftChainState): DriftChainState {
  return {
    ...chain,
    activeDriftPoints: 0,
    multiplier: 1.0,
    chainCount: 0,
    comboGraceTimer: 0,
  };
}

export function calculateDeliveryPayout(
  baseReward: number,
  multiplier: number,
  weather: WeatherCondition,
): { scoreAwarded: number; creditsAwarded: number; timeBonus: number } {
  const weatherBonus = weather === 'downpour' ? 1.25 : weather === 'drizzle' ? 1.1 : 1.0;
  const scoreAwarded = Math.round(baseReward * multiplier * weatherBonus);
  const creditsAwarded = Math.round(65 + scoreAwarded * 0.16);
  const timeBonus = weather === 'downpour' ? 10 : 8;
  return { scoreAwarded, creditsAwarded, timeBonus };
}

export function createDeliveryContract(
  contractId: number,
  nodes: WaypointNode[],
  carX: number,
  carY: number,
  rng: () => number = Math.random,
): DeliveryContract {
  // Pick a pickup reasonably away from the car
  const sortedByCar = [...nodes].sort(
    (a, b) => Math.hypot(a.x - carX, a.y - carY) - Math.hypot(b.x - carX, b.y - carY),
  );
  const midStart = Math.min(sortedByCar.length - 1, 2);
  const pickupIdx = midStart + Math.floor(rng() * Math.max(1, sortedByCar.length - midStart));
  const pickup = sortedByCar[Math.min(sortedByCar.length - 1, pickupIdx)];

  // Pick a dropoff far from the pickup
  const sortedByPickup = nodes
    .filter((n) => n.id !== pickup.id)
    .sort(
      (a, b) =>
        Math.hypot(b.x - pickup.x, b.y - pickup.y) -
        Math.hypot(a.x - pickup.x, a.y - pickup.y),
    );
  const dropoffPool = sortedByPickup.slice(0, Math.min(4, sortedByPickup.length));
  const dropoff = dropoffPool[Math.floor(rng() * dropoffPool.length)] ?? sortedByPickup[0];

  const dist = Math.hypot(dropoff.x - pickup.x, dropoff.y - pickup.y);
  const baseReward = Math.round(240 + dist * 0.14);

  return {
    id: contractId,
    pickup,
    dropoff,
    state: 'seeking_pickup',
    baseReward,
    timeBonus: 8,
    packageLabel: pickPackageLabel(contractId),
  };
}

export function checkShiftExpired(timeRemaining: number): boolean {
  return timeRemaining <= 0;
}

export function buildRunSnapshot(params: {
  score: number;
  prevBest: number;
  creditsEarned: number;
  packagesDelivered: number;
  chain: DriftChainState;
  collisions: number;
  weatherPeak: WeatherCondition;
}): RunSnapshot {
  const unbanked = Math.round(params.chain.activeDriftPoints * params.chain.multiplier);
  const bestChainScore = Math.max(params.chain.bestChainScore, unbanked);
  return {
    score: params.score,
    bestScore: Math.max(params.prevBest, params.score),
    creditsEarned: params.creditsEarned,
    packagesDelivered: params.packagesDelivered,
    bestChainScore,
    peakMultiplier: params.chain.peakMultiplier,
    collisions: params.collisions,
    weatherPeak: params.weatherPeak,
  };
}
