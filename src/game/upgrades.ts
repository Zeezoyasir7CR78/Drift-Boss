import type { ComputedCarStats, UpgradeLevels, UpgradeStatKey } from './types';

export const MAX_UPGRADE_LEVEL = 5;

export interface UpgradeDefinition {
  key: UpgradeStatKey;
  label: string;
  shortDesc: string;
  unitLabel: string;
  costs: number[]; // cost to advance from level i (1-based) to i+1
}

export const UPGRADE_CATALOG: UpgradeDefinition[] = [
  {
    key: 'driftControl',
    label: 'Drift Control',
    shortDesc: 'Sharper counter-steer response, wider slide angle stability, and faster combo build.',
    unitLabel: 'Handling',
    costs: [150, 320, 560, 900],
  },
  {
    key: 'topSpeed',
    label: 'Top Speed',
    shortDesc: 'Higher terminal straightaway velocity and exit speed out of long corners.',
    unitLabel: 'Max km/h',
    costs: [140, 300, 520, 850],
  },
  {
    key: 'acceleration',
    label: 'Acceleration',
    shortDesc: 'Stronger launch torque off the line and faster recovery after traffic bumps.',
    unitLabel: 'Torque',
    costs: [130, 280, 490, 800],
  },
];

export const DEFAULT_UPGRADES: UpgradeLevels = {
  driftControl: 1,
  topSpeed: 1,
  acceleration: 1,
};

export function getUpgradeCost(key: UpgradeStatKey, currentLevel: number): number | null {
  if (currentLevel >= MAX_UPGRADE_LEVEL) return null;
  const def = UPGRADE_CATALOG.find((d) => d.key === key);
  if (!def) return null;
  const idx = Math.max(0, currentLevel - 1);
  return def.costs[idx] ?? null;
}

export function canAffordUpgrade(
  credits: number,
  upgrades: UpgradeLevels,
  key: UpgradeStatKey,
): boolean {
  const cost = getUpgradeCost(key, upgrades[key]);
  return cost !== null && credits >= cost;
}

export function purchaseUpgrade(
  credits: number,
  upgrades: UpgradeLevels,
  key: UpgradeStatKey,
): { credits: number; upgrades: UpgradeLevels; purchased: boolean } {
  const cost = getUpgradeCost(key, upgrades[key]);
  if (cost === null || credits < cost) {
    return { credits, upgrades, purchased: false };
  }
  return {
    credits: credits - cost,
    upgrades: {
      ...upgrades,
      [key]: Math.min(MAX_UPGRADE_LEVEL, upgrades[key] + 1),
    },
    purchased: true,
  };
}

export function getComputedCarStats(upgrades: UpgradeLevels): ComputedCarStats {
  const driftLvl = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, upgrades.driftControl)) - 1;
  const speedLvl = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, upgrades.topSpeed)) - 1;
  const accelLvl = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, upgrades.acceleration)) - 1;

  return {
    maxSpeed: 540 + speedLvl * 46, // 540 -> 724 px/s
    accelerationForce: 680 + accelLvl * 85, // 680 -> 1020 px/s^2
    reverseForce: 400 + accelLvl * 35,
    steerRate: 3.15 + driftLvl * 0.24,
    normalLateralGrip: 7.4 + driftLvl * 0.45,
    driftLateralGrip: 1.85 + driftLvl * 0.22,
    driftTurnBoost: 1.38 + driftLvl * 0.08,
    driftChargeRate: 1.0 + driftLvl * 0.16,
  };
}
