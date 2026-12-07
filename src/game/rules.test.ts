import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityMap, createInitialTraffic } from './cityMap';
import { createInitialCar, stepCarPhysics, resolveObstacleCollisions } from './physics';
import {
  breakDriftChain,
  calculateDeliveryPayout,
  checkShiftExpired,
  createDeliveryContract,
  createInitialDriftChain,
  stepDriftChain,
} from './scoring';
import {
  DEFAULT_UPGRADES,
  MAX_UPGRADE_LEVEL,
  canAffordUpgrade,
  getComputedCarStats,
  getUpgradeCost,
  purchaseUpgrade,
} from './upgrades';
import {
  computeEffectiveSurfaceGrip,
  createInitialWeather,
  findSlipPatchAt,
  stepWeather,
} from './weather';

test('upgrade system scales stats and deducts credits accurately', () => {
  const baseStats = getComputedCarStats(DEFAULT_UPGRADES);
  const cost = getUpgradeCost('topSpeed', 1);
  assert.ok(cost !== null && cost > 0);
  assert.equal(canAffordUpgrade(cost - 1, DEFAULT_UPGRADES, 'topSpeed'), false);
  assert.equal(canAffordUpgrade(cost, DEFAULT_UPGRADES, 'topSpeed'), true);

  const res = purchaseUpgrade(cost + 50, DEFAULT_UPGRADES, 'topSpeed');
  assert.equal(res.purchased, true);
  assert.equal(res.credits, 50);
  assert.equal(res.upgrades.topSpeed, 2);

  const upgradedStats = getComputedCarStats(res.upgrades);
  assert.ok(upgradedStats.maxSpeed > baseStats.maxSpeed);

  const maxed = { driftControl: MAX_UPGRADE_LEVEL, topSpeed: MAX_UPGRADE_LEVEL, acceleration: MAX_UPGRADE_LEVEL };
  assert.equal(getUpgradeCost('driftControl', MAX_UPGRADE_LEVEL), null);
  const failMax = purchaseUpgrade(9999, maxed, 'driftControl');
  assert.equal(failMax.purchased, false);
});

test('dynamic weather transitions and lowers surface grip on rain and slip patches', () => {
  let weather = createInitialWeather('clear');
  assert.equal(weather.roadGripFactor, 1.0);

  // Advance past clear duration
  weather = stepWeather(weather, weather.duration + 0.1);
  assert.equal(weather.condition, 'drizzle');
  for (let i = 0; i < 20; i++) weather = stepWeather(weather, 0.2);
  assert.ok(weather.roadGripFactor < 0.85);

  const patch = {
    id: 'oil-1',
    kind: 'oil' as const,
    x: 100,
    y: 100,
    radiusX: 50,
    radiusY: 40,
    angle: 0,
    gripMultiplier: 0.42,
  };
  assert.ok(findSlipPatchAt(110, 105, [patch]) !== null);
  assert.equal(findSlipPatchAt(300, 300, [patch]), null);

  const dryGrip = computeEffectiveSurfaceGrip(createInitialWeather('clear'), null);
  const oilGrip = computeEffectiveSurfaceGrip(weather, patch);
  assert.ok(oilGrip < dryGrip * 0.6);
});

test('city map spawns player in clear open avenue with obstacles and traffic', () => {
  const map = createCityMap(42);
  assert.ok(map.buildings.length >= 16);
  assert.ok(map.deliveryNodes.length >= 6);
  assert.ok(map.obstacles.length > 0);
  assert.ok(map.slipPatches.length > 0);

  // Verify player spawn does not overlap any building or obstacle
  for (const b of map.buildings) {
    const inside =
      map.spawn.x >= b.x - 20 &&
      map.spawn.x <= b.x + b.width + 20 &&
      map.spawn.y >= b.y - 20 &&
      map.spawn.y <= b.y + b.height + 20;
    assert.equal(inside, false);
  }
  for (const obs of map.obstacles) {
    assert.ok(Math.hypot(obs.x - map.spawn.x, obs.y - map.spawn.y) >= 80);
  }

  const traffic = createInitialTraffic(map, 12, 77);
  assert.equal(traffic.length, 12);
});

test('handbrake drift creates lateral slip and builds chain multiplier', () => {
  const map = createCityMap(10);
  const stats = getComputedCarStats(DEFAULT_UPGRADES);
  let car = createInitialCar(map.spawn.x, map.spawn.y, 0);

  // Accelerate up to speed
  for (let i = 0; i < 45; i++) {
    car = stepCarPhysics(
      car,
      { throttle: true, brake: false, left: false, right: false, handbrake: false },
      stats,
      1.0,
      map.buildings,
      map.width,
      map.height,
      1 / 60,
    ).car;
  }
  assert.ok(car.speed > 300);

  // Initiate handbrake drift turning right
  let chain = createInitialDriftChain();
  let drifted = false;
  for (let i = 0; i < 30; i++) {
    const res = stepCarPhysics(
      car,
      { throttle: true, brake: false, left: false, right: true, handbrake: true },
      stats,
      0.75,
      map.buildings,
      map.width,
      map.height,
      1 / 60,
    );
    car = res.car;
    if (car.isDrifting) drifted = true;
    const chainRes = stepDriftChain(
      chain,
      car.isDrifting,
      res.driftDistance,
      res.driftSlipStrength,
      stats.driftChargeRate,
      0.75,
      1 / 60,
    );
    chain = chainRes.chain;
  }

  assert.equal(drifted, true);
  assert.ok(chain.activeDriftPoints > 0);
  assert.ok(chain.multiplier >= 1.5);

  // Letting grace window expire banks points
  const bankedRes = stepDriftChain(chain, false, 0, 0, stats.driftChargeRate, 1.0, 3.0);
  assert.ok(bankedRes.bankedScore > 0);
  assert.equal(bankedRes.chain.activeDriftPoints, 0);

  // Breaking drift chain clears unbanked points
  const broken = breakDriftChain(chain);
  assert.equal(broken.activeDriftPoints, 0);
  assert.equal(broken.multiplier, 1.0);
});

test('cone obstacles knock away cleanly and deliveries pay out credits and time', () => {
  const map = createCityMap(5);
  const cone = map.obstacles.find((o) => o.kind === 'cone');
  assert.ok(cone);
  const car = createInitialCar(cone.x, cone.y, 0);
  car.vx = 250;
  car.speed = 250;
  const hit = resolveObstacleCollisions(car, [cone], 1 / 60);
  assert.equal(hit.conesKnocked, 1);
  assert.equal(cone.knocked, true);

  const contract = createDeliveryContract(1, map.deliveryNodes, map.spawn.x, map.spawn.y);
  assert.notEqual(contract.pickup.id, contract.dropoff.id);

  const payout = calculateDeliveryPayout(contract.baseReward, 2.5, 'downpour');
  assert.ok(payout.scoreAwarded > contract.baseReward * 2.5);
  assert.ok(payout.creditsAwarded > 65);
  assert.ok(payout.timeBonus >= 8);

  assert.equal(checkShiftExpired(0), true);
  assert.equal(checkShiftExpired(0.2), false);
});
