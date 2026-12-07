import type {
  BuildingBlock,
  CarState,
  ComputedCarStats,
  StreetObstacle,
  TrafficCar,
} from './types';

export interface CarControlInput {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
}

export interface StepCarResult {
  car: CarState;
  wallCollision: boolean;
  wallImpactSpeed: number;
  driftDistance: number;
  driftSlipStrength: number;
}

function normalizeAngle(a: number): number {
  let res = a;
  while (res > Math.PI) res -= Math.PI * 2;
  while (res < -Math.PI) res += Math.PI * 2;
  return res;
}

export function createInitialCar(x: number, y: number, angle = 0): CarState {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle,
    angularVel: 0,
    width: 44,
    height: 22,
    isDrifting: false,
    driftAngle: 0,
    driftIntensity: 0,
    speed: 0,
    hitFlash: 0,
    squashX: 1,
    squashY: 1,
    onSlipPatch: null,
  };
}

export function stepCarPhysics(
  car: CarState,
  input: CarControlInput,
  stats: ComputedCarStats,
  surfaceGripFactor: number, // 1.0 dry, <1.0 wet/oil
  buildings: BuildingBlock[],
  mapWidth: number,
  mapHeight: number,
  dt: number,
): StepCarResult {
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);

  // Project velocity into car's local forward/lateral frame
  let forwardVel = car.vx * cos + car.vy * sin;
  let lateralVel = -car.vx * sin + car.vy * cos;

  // Engine drive / braking
  const accelFactor = 0.72 + 0.28 * surfaceGripFactor;
  if (input.throttle) {
    forwardVel += stats.accelerationForce * accelFactor * dt;
  }
  if (input.brake) {
    if (forwardVel > 35) {
      forwardVel -= stats.reverseForce * 1.65 * surfaceGripFactor * dt;
    } else {
      forwardVel -= stats.reverseForce * dt;
    }
  }

  // Aerodynamic drag & rolling resistance
  const rollingDrag = input.throttle || input.brake ? 0.45 : 1.65;
  forwardVel *= Math.exp(-rollingDrag * dt);

  // Clamp speed
  const maxReverse = -stats.maxSpeed * 0.42;
  if (forwardVel > stats.maxSpeed) forwardVel = stats.maxSpeed;
  if (forwardVel < maxReverse) forwardVel = maxReverse;

  const currentSpeed = Math.hypot(forwardVel, lateralVel);
  const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  // Determine whether car is actively drifting (handbrake OR high lateral slip on slick surface)
  const slipRatio = currentSpeed > 90 ? Math.abs(lateralVel) / currentSpeed : 0;
  const initiatingSlide = input.handbrake && currentSpeed > 130 && Math.abs(steerInput) > 0;
  const slickAutoSlide = surfaceGripFactor < 0.72 && Math.abs(steerInput) > 0 && currentSpeed > 220;
  const isDrifting =
    currentSpeed > 115 && (initiatingSlide || slipRatio > 0.22 || (input.handbrake && slipRatio > 0.12) || slickAutoSlide);

  // Steering authority scales smoothly with speed & reverses when backing up
  const speedRatio = Math.min(1, Math.abs(forwardVel) / 170);
  const reverseSign = forwardVel >= -10 ? 1 : -1;
  const driftTurnMult = isDrifting || input.handbrake ? stats.driftTurnBoost : 1.0;
  const targetAngVel = steerInput * stats.steerRate * speedRatio * driftTurnMult * reverseSign;

  // Smooth angular response (slightly looser on slick surfaces)
  const angularBlend = Math.min(1, dt * (isDrifting ? 9.5 : 14) * (0.75 + 0.25 * surfaceGripFactor));
  const angularVel = car.angularVel + (targetAngVel - car.angularVel) * angularBlend;
  const nextAngle = normalizeAngle(car.angle + angularVel * dt);

  // Lateral tire friction: low when drifting or on wet/oil patches, firm when gripping
  const baseLateralGrip = input.handbrake ? stats.driftLateralGrip : stats.normalLateralGrip;
  const effectiveLateralGrip = baseLateralGrip * surfaceGripFactor;

  // Re-project world velocity into new car orientation so turning converts forward momentum into slide!
  const worldVxBefore = cos * forwardVel - sin * lateralVel;
  const worldVyBefore = sin * forwardVel + cos * lateralVel;

  const nCos = Math.cos(nextAngle);
  const nSin = Math.sin(nextAngle);
  let nextForward = worldVxBefore * nCos + worldVyBefore * nSin;
  let nextLateral = -worldVxBefore * nSin + worldVyBefore * nCos;

  // Damp lateral velocity according to effective tire grip
  nextLateral *= Math.exp(-effectiveLateralGrip * dt);

  // Slight forward bleed when handbraking hard
  if (input.handbrake && Math.abs(nextForward) > 80) {
    nextForward *= Math.exp(-0.55 * dt);
  }

  let vx = nCos * nextForward - nSin * nextLateral;
  let vy = nSin * nextForward + nCos * nextLateral;

  let nextX = car.x + vx * dt;
  let nextY = car.y + vy * dt;

  // Resolve collisions against city block buildings & arena perimeter
  const radius = 17;
  let wallCollision = false;
  let wallImpactSpeed = 0;

  // Perimeter clamping
  const margin = 24;
  if (nextX < margin) {
    wallCollision = Math.abs(vx) > 90;
    wallImpactSpeed = Math.max(wallImpactSpeed, Math.abs(vx));
    nextX = margin;
    vx = Math.abs(vx) * 0.35;
  } else if (nextX > mapWidth - margin) {
    wallCollision = Math.abs(vx) > 90;
    wallImpactSpeed = Math.max(wallImpactSpeed, Math.abs(vx));
    nextX = mapWidth - margin;
    vx = -Math.abs(vx) * 0.35;
  }
  if (nextY < margin) {
    wallCollision = Math.abs(vy) > 90;
    wallImpactSpeed = Math.max(wallImpactSpeed, Math.abs(vy));
    nextY = margin;
    vy = Math.abs(vy) * 0.35;
  } else if (nextY > mapHeight - margin) {
    wallCollision = Math.abs(vy) > 90;
    wallImpactSpeed = Math.max(wallImpactSpeed, Math.abs(vy));
    nextY = mapHeight - margin;
    vy = -Math.abs(vy) * 0.35;
  }

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const closestX = Math.max(b.x, Math.min(nextX, b.x + b.width));
    const closestY = Math.max(b.y, Math.min(nextY, b.y + b.height));
    const dx = nextX - closestX;
    const dy = nextY - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      let nx = 0;
      let ny = -1;
      if (dist > 0.0001) {
        nx = dx / dist;
        ny = dy / dist;
      } else {
        // Inside AABB fallback: push toward nearest edge
        const leftPen = nextX - b.x;
        const rightPen = b.x + b.width - nextX;
        const topPen = nextY - b.y;
        const botPen = b.y + b.height - nextY;
        const minPen = Math.min(leftPen, rightPen, topPen, botPen);
        if (minPen === leftPen) { nx = -1; ny = 0; }
        else if (minPen === rightPen) { nx = 1; ny = 0; }
        else if (minPen === topPen) { nx = 0; ny = -1; }
        else { nx = 0; ny = 1; }
      }

      const overlap = radius - dist;
      nextX += nx * overlap;
      nextY += ny * overlap;

      const vn = vx * nx + vy * ny;
      if (vn < 0) {
        const impact = -vn;
        if (impact > 95) {
          wallCollision = true;
          wallImpactSpeed = Math.max(wallImpactSpeed, impact);
        }
        // Slide along wall while bouncing back softly
        vx -= (1.35 * vn) * nx;
        vy -= (1.35 * vn) * ny;
        vx *= 0.86;
        vy *= 0.86;
      }
    }
  }

  const finalSpeed = Math.hypot(vx, vy);
  const velAngle = finalSpeed > 20 ? Math.atan2(vy, vx) : nextAngle;
  const driftAngle = finalSpeed > 90 ? normalizeAngle(nextAngle - velAngle) : 0;
  const absDriftAngle = Math.abs(driftAngle);
  const activeSlide =
    finalSpeed > 125 && absDriftAngle > 0.22 && absDriftAngle < 2.2;
  const driftIntensity = activeSlide
    ? Math.min(1, ((absDriftAngle - 0.2) / 0.85) * Math.min(1, finalSpeed / 360))
    : 0;

  // Recover squash & stretch and hitFlash smoothly
  const squashDecay = Math.min(1, dt * 12);
  let squashX = car.squashX + (1 - car.squashX) * squashDecay;
  let squashY = car.squashY + (1 - car.squashY) * squashDecay;
  let hitFlash = Math.max(0, car.hitFlash - dt);

  if (wallCollision && wallImpactSpeed > 150) {
    squashX = 0.84;
    squashY = 1.18;
    hitFlash = 0.09;
  }

  return {
    car: {
      ...car,
      x: nextX,
      y: nextY,
      vx,
      vy,
      angle: nextAngle,
      angularVel,
      isDrifting: activeSlide || (isDrifting && finalSpeed > 125),
      driftAngle,
      driftIntensity,
      speed: finalSpeed,
      hitFlash,
      squashX,
      squashY,
    },
    wallCollision,
    wallImpactSpeed,
    driftDistance: activeSlide ? finalSpeed * dt : 0,
    driftSlipStrength: driftIntensity,
  };
}

export function resolveObstacleCollisions(
  car: CarState,
  obstacles: StreetObstacle[],
  dt: number,
): { heavyHit: boolean; conesKnocked: number } {
  let heavyHit = false;
  let conesKnocked = 0;
  const carRadius = 18;

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];

    // Step knocked cones smoothly
    if (obs.knocked) {
      obs.x += obs.vx * dt;
      obs.y += obs.vy * dt;
      obs.angle += obs.vAngle * dt;
      obs.vx *= Math.exp(-3.4 * dt);
      obs.vy *= Math.exp(-3.4 * dt);
      obs.vAngle *= Math.exp(-3.4 * dt);
      continue;
    }

    const obsRadius = Math.max(obs.width, obs.height) * 0.45;
    const dx = car.x - obs.x;
    const dy = car.y - obs.y;
    const dist = Math.hypot(dx, dy);
    const minDist = carRadius + obsRadius;

    if (dist < minDist) {
      if (obs.kind === 'cone') {
        // Knockable cone flies out of the way cleanly!
        obs.knocked = true;
        const nx = dist > 0.1 ? -dx / dist : Math.cos(car.angle);
        const ny = dist > 0.1 ? -dy / dist : Math.sin(car.angle);
        const launch = Math.max(180, car.speed * 1.15);
        obs.vx = nx * launch + car.vx * 0.35;
        obs.vy = ny * launch + car.vy * 0.35;
        obs.vAngle = (nx > 0 ? 1 : -1) * 11;
        conesKnocked++;
      } else {
        // Solid barrier or dumpster pushes car back
        const nx = dist > 0.001 ? dx / dist : 0;
        const ny = dist > 0.001 ? dy / dist : -1;
        const overlap = minDist - dist;
        car.x += nx * overlap;
        car.y += ny * overlap;

        const vn = car.vx * nx + car.vy * ny;
        if (vn < 0) {
          if (-vn > 140) {
            heavyHit = true;
            car.hitFlash = 0.1;
            car.squashX = 0.85;
            car.squashY = 1.16;
          }
          car.vx -= 1.45 * vn * nx;
          car.vy -= 1.45 * vn * ny;
          car.vx *= 0.72;
          car.vy *= 0.72;
        }
      }
    }
  }

  return { heavyHit, conesKnocked };
}

export function stepTrafficAndCollisions(
  car: CarState,
  traffic: TrafficCar[],
  dt: number,
  difficultyFactor: number, // 0..1 ramp over run
): { trafficCrash: boolean; impactSpeed: number } {
  let trafficCrash = false;
  let impactSpeed = 0;

  for (let i = 0; i < traffic.length; i++) {
    const t = traffic[i];
    t.hitFlash = Math.max(0, t.hitFlash - dt);

    // Distinct AI policy for Interceptor: telegraphs siren before surging forward
    if (t.kind === 'interceptor') {
      const distToPlayer = Math.hypot(car.x - t.x, car.y - t.y);
      if (t.telegraphTimer > 0) {
        t.telegraphTimer -= dt;
        t.speed = t.baseSpeed * 0.85;
        if (t.telegraphTimer <= 0) {
          t.boostTimer = 1.6;
        }
      } else if (t.boostTimer > 0) {
        t.boostTimer -= dt;
        t.speed = t.baseSpeed * (1.75 + difficultyFactor * 0.25);
      } else {
        t.speed = t.baseSpeed * (1 + difficultyFactor * 0.2);
        if (distToPlayer < 380 && distToPlayer > 110) {
          // Check roughly aligned along lane direction
          const dx = car.x - t.x;
          const dy = car.y - t.y;
          const dot = dx * Math.cos(t.angle) + dy * Math.sin(t.angle);
          if (dot > 40) {
            t.telegraphTimer = 0.55; // Visible siren windup telegraph!
          }
        }
      }
    } else {
      t.speed = t.baseSpeed * (1 + difficultyFactor * 0.15);
    }

    // Move along lane
    if (t.lane.axis === 'h') {
      t.x += t.lane.dir * t.speed * dt;
      if (t.lane.dir === 1 && t.x > t.lane.max) t.x = t.lane.min;
      if (t.lane.dir === -1 && t.x < t.lane.min) t.x = t.lane.max;
    } else {
      t.y += t.lane.dir * t.speed * dt;
      if (t.lane.dir === 1 && t.y > t.lane.max) t.y = t.lane.min;
      if (t.lane.dir === -1 && t.y < t.lane.min) t.y = t.lane.max;
    }

    // Car vs traffic circle-capsule collision
    const tRadius = t.kind === 'truck' ? 24 : 18;
    const carRadius = 17;
    const dx = car.x - t.x;
    const dy = car.y - t.y;
    const dist = Math.hypot(dx, dy);
    const minDist = carRadius + tRadius;

    if (dist < minDist) {
      const nx = dist > 0.001 ? dx / dist : 0;
      const ny = dist > 0.001 ? dy / dist : -1;
      const overlap = minDist - dist;
      car.x += nx * overlap;
      car.y += ny * overlap;

      const relVx = car.vx - Math.cos(t.angle) * t.speed;
      const relVy = car.vy - Math.sin(t.angle) * t.speed;
      const vn = relVx * nx + relVy * ny;

      if (vn < 0) {
        const impact = -vn;
        if (impact > 95) {
          trafficCrash = true;
          impactSpeed = Math.max(impactSpeed, impact);
          t.hitFlash = 0.12;
          car.hitFlash = 0.12;
          car.squashX = 0.82;
          car.squashY = 1.2;
        }
        car.vx -= 1.45 * vn * nx;
        car.vy -= 1.45 * vn * ny;
        car.vx *= 0.72;
        car.vy *= 0.72;
      }
    }
  }

  return { trafficCrash, impactSpeed };
}
