import type {
  BuildingBlock,
  CarState,
  CityMap,
  DeliveryContract,
  FloatingPopup,
  Particle,
  SkidMark,
  SlipPatch,
  StreetObstacle,
  TrafficCar,
  WeatherState,
} from './types';

export const MAX_PARTICLES = 280;
export const MAX_SKIDS = 540;

export class ParticlePool {
  public readonly items: Particle[];
  private cursor = 0;

  constructor() {
    this.items = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      grow: 0,
      alpha: 1,
      life: 0,
      maxLife: 1,
      color: '#ffffff',
    }));
  }

  public spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    grow: number,
    maxLife: number,
    color: string,
    alpha = 0.85,
  ): void {
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.grow = grow;
    p.alpha = alpha;
    p.life = 0;
    p.maxLife = maxLife;
    p.color = color;
  }

  public update(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-3.2 * dt);
      p.vy *= Math.exp(-3.2 * dt);
      p.size += p.grow * dt;
    }
  }

  public clear(): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.items[i].active = false;
    }
  }
}

export class SkidPool {
  public readonly items: SkidMark[];
  private cursor = 0;

  constructor() {
    this.items = Array.from({ length: MAX_SKIDS }, () => ({
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
      alpha: 0,
      width: 4,
      color: '#111318',
    }));
  }

  public add(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    alpha: number,
    width: number,
    color: string,
  ): void {
    const s = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_SKIDS;
    s.x1 = x1;
    s.y1 = y1;
    s.x2 = x2;
    s.y2 = y2;
    s.alpha = alpha;
    s.width = width;
    s.color = color;
  }

  public fade(dt: number): void {
    for (let i = 0; i < MAX_SKIDS; i++) {
      if (this.items[i].alpha > 0) {
        this.items[i].alpha = Math.max(0, this.items[i].alpha - dt * 0.045);
      }
    }
  }

  public clear(): void {
    for (let i = 0; i < MAX_SKIDS; i++) {
      this.items[i].alpha = 0;
    }
  }
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
}

const RAIN_DROPS: RainDrop[] = Array.from({ length: 110 }, (_, i) => ({
  x: ((i * 193) % 1600) / 1600,
  y: ((i * 317) % 900) / 900,
  len: 14 + (i % 4) * 5,
  speed: 1.2 + (i % 5) * 0.25,
}));

export interface RenderContextState {
  map: CityMap;
  car: CarState;
  traffic: TrafficCar[];
  contract: DeliveryContract | null;
  weather: WeatherState;
  particles: ParticlePool;
  skids: SkidPool;
  popups: FloatingPopup[];
  camX: number;
  camY: number;
  shakeX: number;
  shakeY: number;
  timeSec: number;
  showMinimap: boolean;
  isBraking: boolean;
}

export function renderArenaFrame(
  ctx: CanvasRenderingContext2D,
  viewWidth: number,
  viewHeight: number,
  state: RenderContextState,
): void {
  const { map, car, traffic, contract, weather, particles, skids, popups, timeSec } = state;

  // 1. Base asphalt fill (wet weather slightly darkens & cools tarmac)
  const wetTint = weather.intensity;
  ctx.fillStyle = wetTint > 0.35 ? '#1b2028' : '#23272e';
  ctx.fillRect(0, 0, viewWidth, viewHeight);

  ctx.save();
  const offsetX = viewWidth / 2 - state.camX + state.shakeX;
  const offsetY = viewHeight / 2 - state.camY + state.shakeY;
  ctx.translate(offsetX, offsetY);

  const halfW = viewWidth * 0.5 + 180;
  const halfH = viewHeight * 0.5 + 180;
  const minVisX = state.camX - halfW;
  const maxVisX = state.camX + halfW;
  const minVisY = state.camY - halfH;
  const maxVisY = state.camY + halfH;

  // Subtle asphalt grain / street grid lines
  drawRoadGrid(ctx, map, wetTint, minVisX, maxVisX, minVisY, maxVisY);

  // 2. Slippery puddles & oil slick patches on the street surface (culled)
  for (let i = 0; i < map.slipPatches.length; i++) {
    const p = map.slipPatches[i];
    if (p.x + p.radiusX < minVisX || p.x - p.radiusX > maxVisX || p.y + p.radiusX < minVisY || p.y - p.radiusX > maxVisY) {
      continue;
    }
    drawSlipPatch(ctx, p, timeSec, weather.intensity);
  }

  // 3. Persistent tire skid marks (culled)
  ctx.lineCap = 'round';
  for (let i = 0; i < MAX_SKIDS; i++) {
    const s = skids.items[i];
    if (s.alpha <= 0.01) continue;
    if (s.x1 < minVisX && s.x2 < minVisX) continue;
    if (s.x1 > maxVisX && s.x2 > maxVisX) continue;
    if (s.y1 < minVisY && s.y2 < minVisY) continue;
    if (s.y1 > maxVisY && s.y2 > maxVisY) continue;
    ctx.strokeStyle = s.color;
    ctx.globalAlpha = s.alpha;
    ctx.lineWidth = s.width;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 4. Active Pickup or Drop-off ground zone
  if (contract) {
    const isPickup = contract.state === 'seeking_pickup';
    const target = isPickup ? contract.pickup : contract.dropoff;
    drawDeliveryZone(ctx, target.x, target.y, isPickup, timeSec);
  }

  // 5. Street obstacles (culled)
  for (let i = 0; i < map.obstacles.length; i++) {
    const obs = map.obstacles[i];
    if (obs.x + 60 < minVisX || obs.x - 60 > maxVisX || obs.y + 60 < minVisY || obs.y - 60 > maxVisY) {
      continue;
    }
    drawStreetObstacle(ctx, obs);
  }

  // 6. Traffic vehicles (culled)
  for (let i = 0; i < traffic.length; i++) {
    const t = traffic[i];
    if (t.x + 140 < minVisX || t.x - 140 > maxVisX || t.y + 140 < minVisY || t.y - 140 > maxVisY) {
      continue;
    }
    drawTrafficCar(ctx, t, timeSec, weather.intensity);
  }

  // 7. Player Courier Car
  const carryingCargo = contract?.state === 'carrying_cargo';
  drawPlayerCar(ctx, car, carryingCargo, state.isBraking, weather.intensity);

  // 8. Pooled particles (smoke, water spray, sparks, confetti)
  for (let i = 0; i < MAX_PARTICLES; i++) {
    const p = particles.items[i];
    if (!p.active) continue;
    if (p.x < minVisX || p.x > maxVisX || p.y < minVisY || p.y > maxVisY) continue;
    const t = p.life / p.maxLife;
    ctx.globalAlpha = p.alpha * (1 - t);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1, p.size), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 9. Extruded 2.5D City Blocks & Rooftops (culled)
  for (let i = 0; i < map.buildings.length; i++) {
    const b = map.buildings[i];
    if (b.x + b.width + 30 < minVisX || b.x - 30 > maxVisX || b.y + b.height + 30 < minVisY || b.y - 30 > maxVisY) {
      continue;
    }
    drawBuildingBlock(ctx, b);
  }

  // 10. Arena perimeter guardrail wall
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 6;
  ctx.setLineDash([28, 20]);
  ctx.strokeRect(12, 12, map.width - 24, map.height - 24);
  ctx.setLineDash([]);

  // 11. Directional GPS chevron near player car pointing to target zone
  if (contract && state.showMinimap) {
    const target = contract.state === 'seeking_pickup' ? contract.pickup : contract.dropoff;
    const dx = target.x - car.x;
    const dy = target.y - car.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 110) {
      const ang = Math.atan2(dy, dx);
      const orbitDist = 56;
      const ax = car.x + Math.cos(ang) * orbitDist;
      const ay = car.y + Math.sin(ang) * orbitDist;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = contract.state === 'seeking_pickup' ? '#f59e0b' : '#10b981';
      ctx.strokeStyle = '#0f1217';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-7, -8);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-7, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // 12. Floating world-space score/pickup popups
  for (let i = 0; i < popups.length; i++) {
    const pop = popups[i];
    const t = pop.life / pop.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t * t);
    ctx.font = '800 22px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(12, 14, 18, 0.92)';
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    if (pop.subtext) {
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.strokeText(pop.subtext, pop.x, pop.y + 18);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(pop.subtext, pop.x, pop.y + 18);
    }
    ctx.restore();
  }

  ctx.restore();

  // 13. Screen-space weather rain streaks & subtle storm vignette
  if (weather.intensity > 0.08) {
    drawRainOverlay(ctx, viewWidth, viewHeight, weather.intensity, timeSec);
  }

  // 14. Compact corner minimap during gameplay on tablet/desktop (keeps mobile touch controls clear)
  if (state.showMinimap && viewWidth >= 640) {
    drawMinimap(ctx, viewWidth, viewHeight, map, car, traffic, contract);
  }
}

function drawRoadGrid(
  ctx: CanvasRenderingContext2D,
  map: CityMap,
  wetTint: number,
  minVisX: number,
  maxVisX: number,
  minVisY: number,
  maxVisY: number,
): void {
  // Subtle sidewalk halos around visible buildings
  ctx.fillStyle = wetTint > 0.4 ? '#2c313b' : '#353a44';
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  for (let i = 0; i < map.buildings.length; i++) {
    const b = map.buildings[i];
    if (b.x + b.width + 24 < minVisX || b.x - 24 > maxVisX || b.y + b.height + 24 < minVisY || b.y - 24 > maxVisY) {
      continue;
    }
    ctx.fillRect(b.x - 16, b.y - 16, b.width + 32, b.height + 32);
    ctx.strokeRect(b.x - 16, b.y - 16, b.width + 32, b.height + 32);
  }

  // Road dashed lane centerlines along traffic lanes
  ctx.strokeStyle = wetTint > 0.4 ? 'rgba(214, 211, 205, 0.22)' : 'rgba(214, 211, 205, 0.3)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([22, 24]);
  for (let i = 0; i < map.trafficLanes.length; i += 2) {
    const l = map.trafficLanes[i];
    ctx.beginPath();
    if (l.axis === 'h') {
      const center = l.fixedCoord - 42;
      if (center < minVisY || center > maxVisY) continue;
      ctx.moveTo(Math.max(60, minVisX), center);
      ctx.lineTo(Math.min(map.width - 60, maxVisX), center);
    } else {
      const center = l.fixedCoord + 42;
      if (center < minVisX || center > maxVisX) continue;
      ctx.moveTo(center, Math.max(60, minVisY));
      ctx.lineTo(center, Math.min(map.height - 60, maxVisY));
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawSlipPatch(
  ctx: CanvasRenderingContext2D,
  patch: SlipPatch,
  timeSec: number,
  rainIntensity: number,
): void {
  ctx.save();
  ctx.translate(patch.x, patch.y);
  ctx.rotate(patch.angle);

  if (patch.kind === 'oil') {
    ctx.fillStyle = 'rgba(28, 22, 38, 0.78)';
    ctx.beginPath();
    ctx.ellipse(0, 0, patch.radiusX, patch.radiusY, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(56, 38, 68, 0.65)';
    ctx.beginPath();
    ctx.ellipse(-4, -2, patch.radiusX * 0.68, patch.radiusY * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle sheen highlight
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(-6, -4, patch.radiusX * 0.55, patch.radiusY * 0.45, 0, 0.2, 2.2);
    ctx.stroke();
  } else {
    const alphaBoost = 0.22 + rainIntensity * 0.2;
    ctx.fillStyle = `rgba(56, 130, 185, ${alphaBoost})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, patch.radiusX, patch.radiusY, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(147, 197, 253, ${0.28 + Math.sin(timeSec * 3 + patch.x) * 0.08})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, patch.radiusX * 0.72, patch.radiusY * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawDeliveryZone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  isPickup: boolean,
  timeSec: number,
): void {
  const color = isPickup ? '#f59e0b' : '#10b981';
  const fillRgba = isPickup ? 'rgba(245, 158, 11, 0.16)' : 'rgba(16, 185, 129, 0.16)';
  const pulse = 1 + Math.sin(timeSec * 5.2) * 0.08;
  const radius = 58 * pulse;

  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = fillRgba;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = color;
  ctx.lineWidth = 3.5;
  ctx.setLineDash([14, 10]);
  ctx.lineDashOffset = -timeSec * 28;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Center emblem
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#11141a';
  ctx.font = '800 13px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isPickup ? 'PICK' : 'DROP', 0, 1);

  ctx.restore();
}

function drawStreetObstacle(ctx: CanvasRenderingContext2D, obs: StreetObstacle): void {
  ctx.save();
  ctx.translate(obs.x, obs.y);
  ctx.rotate(obs.angle);

  if (obs.kind === 'cone') {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(2, 3, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (obs.kind === 'barrier') {
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(-obs.width / 2 + 3, -obs.height / 2 + 4, obs.width, obs.height);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-obs.width / 2, -obs.height / 2, obs.width, obs.height);

    // Hazard orange stripes
    ctx.fillStyle = '#ea580c';
    const stripeW = 11;
    for (let sx = -obs.width / 2; sx < obs.width / 2; sx += stripeW * 2) {
      ctx.fillRect(sx, -obs.height / 2, Math.min(stripeW, obs.width / 2 - sx), obs.height);
    }

    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2;
    ctx.strokeRect(-obs.width / 2, -obs.height / 2, obs.width, obs.height);
  } else {
    // Dumpster
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(-obs.width / 2 + 3, -obs.height / 2 + 4, obs.width, obs.height);

    ctx.fillStyle = '#365314';
    ctx.fillRect(-obs.width / 2, -obs.height / 2, obs.width, obs.height);
    ctx.strokeStyle = '#1a2e05';
    ctx.lineWidth = 2;
    ctx.strokeRect(-obs.width / 2, -obs.height / 2, obs.width, obs.height);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(-obs.width / 2 + 4, -obs.height / 2 + 4, obs.width - 8, obs.height - 8);
  }

  ctx.restore();
}

function drawTrafficCar(
  ctx: CanvasRenderingContext2D,
  t: TrafficCar,
  timeSec: number,
  rainIntensity: number,
): void {
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate(t.angle);

  const w = t.width;
  const h = t.height;

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(-w / 2 + 3, -h / 2 + 4, w, h);

  // Interceptor windup telegraph cone ahead of cruiser
  if (t.kind === 'interceptor' && (t.telegraphTimer > 0 || t.boostTimer > 0)) {
    const grad = ctx.createLinearGradient(w / 2, 0, w / 2 + 120, 0);
    grad.addColorStop(0, t.telegraphTimer > 0 ? 'rgba(239, 68, 68, 0.38)' : 'rgba(59, 130, 246, 0.28)');
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(w / 2, -h * 0.4);
    ctx.lineTo(w / 2 + 120, -h * 1.35);
    ctx.lineTo(w / 2 + 120, h * 1.35);
    ctx.lineTo(w / 2, h * 0.4);
    ctx.closePath();
    ctx.fill();
  }

  // Body
  ctx.fillStyle = t.hitFlash > 0 ? '#ffffff' : t.color;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 5);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  if (t.kind === 'truck') {
    // Cab + cargo box seam
    ctx.fillStyle = '#334155';
    ctx.fillRect(w * 0.16, -h / 2 + 2, w * 0.24, h - 4);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-w * 0.44, -h / 2 + 3, w * 0.56, h - 6);
  } else {
    // Windshield & rear window
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(w * 0.05, -h / 2 + 3, w * 0.22, h - 6);
    ctx.fillRect(-w * 0.34, -h / 2 + 3, w * 0.16, h - 6);

    if (t.kind === 'interceptor') {
      // White cruiser doors + alternating siren bar
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-w * 0.14, -h / 2 + 2, w * 0.22, h - 4);
      const flashRed = Math.floor(timeSec * 10) % 2 === 0;
      ctx.fillStyle = flashRed ? '#ef4444' : '#3b82f6';
      ctx.fillRect(-3, -h * 0.35, 6, h * 0.32);
      ctx.fillStyle = flashRed ? '#3b82f6' : '#ef4444';
      ctx.fillRect(-3, h * 0.03, 6, h * 0.32);
    }
  }

  // Headlights in rain
  if (rainIntensity > 0.2) {
    ctx.fillStyle = 'rgba(254, 240, 138, 0.16)';
    ctx.beginPath();
    ctx.moveTo(w / 2, -h * 0.35);
    ctx.lineTo(w / 2 + 65, -h * 0.85);
    ctx.lineTo(w / 2 + 65, h * 0.85);
    ctx.lineTo(w / 2, h * 0.35);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawPlayerCar(
  ctx: CanvasRenderingContext2D,
  car: CarState,
  carryingCargo: boolean,
  isBraking: boolean,
  rainIntensity: number,
): void {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.scale(car.squashX, car.squashY);

  const w = car.width;
  const h = car.height;

  // Headlight beams (always slightly visible, bright in rain)
  const beamAlpha = 0.14 + rainIntensity * 0.2;
  const beamGrad = ctx.createLinearGradient(w / 2, 0, w / 2 + 135, 0);
  beamGrad.addColorStop(0, `rgba(254, 243, 199, ${beamAlpha})`);
  beamGrad.addColorStop(1, 'rgba(254, 243, 199, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(w / 2, -h * 0.36);
  ctx.lineTo(w / 2 + 135, -h * 1.4);
  ctx.lineTo(w / 2 + 135, h * 1.4);
  ctx.lineTo(w / 2, h * 0.36);
  ctx.closePath();
  ctx.fill();

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.beginPath();
  ctx.roundRect(-w / 2 + 3, -h / 2 + 4, w, h, 5);
  ctx.fill();

  // Four wheels (front pair angled slightly with angularVel)
  ctx.fillStyle = '#090b0e';
  ctx.fillRect(-w * 0.36, -h / 2 - 2, 11, 4);
  ctx.fillRect(-w * 0.36, h / 2 - 2, 11, 4);
  ctx.fillRect(w * 0.18, -h / 2 - 2, 11, 4);
  ctx.fillRect(w * 0.18, h / 2 - 2, 11, 4);

  // Chassis
  ctx.fillStyle = car.hitFlash > 0 ? '#ffffff' : '#ff4d1c';
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 5);
  ctx.fill();
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Twin rally stripe
  if (car.hitFlash <= 0) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-w / 2 + 2, -3.5, w - 4, 2.5);
    ctx.fillRect(-w / 2 + 2, 1, w - 4, 2.5);
  }

  // Windshield & cabin
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.roundRect(-w * 0.22, -h / 2 + 3, w * 0.45, h - 6, 3);
  ctx.fill();

  // Roof panel or mounted courier cargo box
  if (carryingCargo) {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-w * 0.16, -h * 0.3, w * 0.28, h * 0.6);
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-w * 0.16, -h * 0.3, w * 0.28, h * 0.6);
  } else {
    ctx.fillStyle = car.hitFlash > 0 ? '#ffffff' : '#e03e12';
    ctx.fillRect(-w * 0.14, -h * 0.28, w * 0.22, h * 0.56);
  }

  // Tail / brake lights
  ctx.fillStyle = isBraking || car.isDrifting ? '#ff1f1f' : '#991b1b';
  ctx.fillRect(-w / 2, -h / 2 + 2, 3, 5);
  ctx.fillRect(-w / 2, h / 2 - 7, 3, 5);

  ctx.restore();
}

function drawBuildingBlock(ctx: CanvasRenderingContext2D, b: BuildingBlock): void {
  const shadowOffset = Math.min(18, b.elevation * 0.45);
  ctx.fillStyle = 'rgba(8, 10, 14, 0.45)';
  ctx.fillRect(b.x + shadowOffset, b.y + shadowOffset, b.width, b.height);

  if (b.style === 'park') {
    ctx.fillStyle = '#2d4f3e';
    ctx.fillRect(b.x, b.y, b.width, b.height);
    ctx.strokeStyle = '#476b57';
    ctx.lineWidth = 4;
    ctx.strokeRect(b.x + 2, b.y + 2, b.width - 4, b.height - 4);

    // Park walkway cross + fountain centerpiece
    ctx.fillStyle = '#4b5563';
    ctx.fillRect(b.x + b.width / 2 - 10, b.y + 8, 20, b.height - 16);
    ctx.fillRect(b.x + 8, b.y + b.height / 2 - 10, b.width - 16, 20);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(b.x + b.width / 2, b.y + b.height / 2, 16, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const roofFill =
    b.style === 'terracotta'
      ? '#6e3d35'
      : b.style === 'slate'
        ? '#334155'
        : '#474c56';

  // Extruded wall rim
  ctx.fillStyle = '#2b2f38';
  ctx.fillRect(b.x, b.y, b.width, b.height);

  // Roof deck inset
  ctx.fillStyle = roofFill;
  ctx.fillRect(b.x + 6, b.y + 6, b.width - 12, b.height - 12);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(b.x + 6, b.y + 6, b.width - 12, b.height - 12);

  // Architectural roof detail
  if (b.roofDetail === 'hvac') {
    ctx.fillStyle = '#262a33';
    ctx.fillRect(b.x + 24, b.y + 24, 42, 28);
    ctx.fillRect(b.x + b.width - 74, b.y + b.height - 58, 44, 30);
    ctx.strokeStyle = '#64748b';
    ctx.strokeRect(b.x + 24, b.y + 24, 42, 28);
  } else if (b.roofDetail === 'skylight') {
    ctx.fillStyle = 'rgba(148, 197, 232, 0.22)';
    ctx.fillRect(b.x + 36, b.y + 36, b.width - 72, b.height - 72);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.strokeRect(b.x + 36, b.y + 36, b.width - 72, b.height - 72);
  } else if (b.roofDetail === 'helipad') {
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
    ctx.font = '800 30px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('H', cx, cy + 2);
  }
}

function drawRainOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  intensity: number,
  timeSec: number,
): void {
  ctx.save();
  ctx.strokeStyle = `rgba(191, 219, 254, ${0.22 * intensity})`;
  ctx.lineWidth = 1.3;
  const count = Math.floor(RAIN_DROPS.length * intensity);
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const d = RAIN_DROPS[i];
    const rx = ((d.x * w + timeSec * 140 * d.speed) % (w + 60)) - 30;
    const ry = ((d.y * h + timeSec * 720 * d.speed) % (h + 60)) - 30;
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 6, ry + d.len);
  }
  ctx.stroke();

  // Subtle edge vignette during storms
  const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
  vig.addColorStop(0, 'rgba(10, 14, 22, 0)');
  vig.addColorStop(1, `rgba(10, 14, 22, ${0.32 * intensity})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawMinimap(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  map: CityMap,
  car: CarState,
  traffic: TrafficCar[],
  contract: DeliveryContract | null,
): void {
  const mmW = viewW < 640 ? 112 : 148;
  const scale = mmW / map.width;
  const mmH = Math.round(map.height * scale);
  const pad = 16;
  const x0 = viewW - mmW - pad;
  const y0 = viewH - mmH - pad;

  ctx.save();
  ctx.fillStyle = 'rgba(16, 19, 24, 0.88)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x0 - 4, y0 - 4, mmW + 8, mmH + 8, 8);
  ctx.fill();
  ctx.stroke();

  // Buildings
  for (let i = 0; i < map.buildings.length; i++) {
    const b = map.buildings[i];
    ctx.fillStyle = b.style === 'park' ? '#2e5341' : '#3d434e';
    ctx.fillRect(x0 + b.x * scale, y0 + b.y * scale, b.width * scale, b.height * scale);
  }

  // Traffic dots
  ctx.fillStyle = 'rgba(203, 213, 225, 0.65)';
  for (let i = 0; i < traffic.length; i++) {
    const t = traffic[i];
    ctx.fillRect(x0 + t.x * scale - 1.5, y0 + t.y * scale - 1.5, 3, 3);
  }

  // Target beacon
  if (contract) {
    const target = contract.state === 'seeking_pickup' ? contract.pickup : contract.dropoff;
    const isPickup = contract.state === 'seeking_pickup';
    ctx.fillStyle = isPickup ? '#f59e0b' : '#10b981';
    ctx.beginPath();
    ctx.arc(x0 + target.x * scale, y0 + target.y * scale, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player dot
  ctx.fillStyle = '#ff4d1c';
  ctx.beginPath();
  ctx.arc(x0 + car.x * scale, y0 + car.y * scale, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
