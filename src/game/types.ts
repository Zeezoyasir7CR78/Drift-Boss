export interface Vec2 {
  x: number;
  y: number;
}

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type UpgradeStatKey = 'driftControl' | 'topSpeed' | 'acceleration';

export interface UpgradeLevels {
  driftControl: number;
  topSpeed: number;
  acceleration: number;
}

export interface ComputedCarStats {
  maxSpeed: number;
  accelerationForce: number;
  reverseForce: number;
  steerRate: number;
  normalLateralGrip: number;
  driftLateralGrip: number;
  driftTurnBoost: number;
  driftChargeRate: number;
}

export type WeatherCondition = 'clear' | 'drizzle' | 'downpour';

export interface WeatherState {
  condition: WeatherCondition;
  timer: number;
  duration: number;
  intensity: number; // 0 = dry, 0.5 = drizzle, 1.0 = downpour
  roadGripFactor: number; // 1.0 dry -> 0.58 downpour
}

export type ObstacleKind = 'barrier' | 'cone' | 'dumpster';

export interface StreetObstacle {
  id: string;
  kind: ObstacleKind;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  knocked: boolean;
  vx: number;
  vy: number;
  vAngle: number;
}

export type SlipPatchKind = 'puddle' | 'oil';

export interface SlipPatch {
  id: string;
  kind: SlipPatchKind;
  x: number;
  y: number;
  radiusX: number;
  radiusY: number;
  angle: number;
  gripMultiplier: number; // e.g., 0.62 for puddle, 0.42 for oil
}

export interface BuildingBlock {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  style: 'concrete' | 'terracotta' | 'slate' | 'park';
  roofDetail: 'hvac' | 'skylight' | 'helipad' | 'trees';
  elevation: number;
}

export interface WaypointNode {
  id: string;
  x: number;
  y: number;
  districtName: string;
}

export interface TrafficLane {
  id: string;
  axis: 'h' | 'v';
  fixedCoord: number; // y for horizontal, x for vertical
  dir: 1 | -1;
  min: number;
  max: number;
}

export type TrafficKind = 'sedan' | 'truck' | 'interceptor';

export interface TrafficCar {
  id: string;
  kind: TrafficKind;
  x: number;
  y: number;
  angle: number;
  speed: number;
  baseSpeed: number;
  width: number;
  height: number;
  color: string;
  lane: TrafficLane;
  telegraphTimer: number; // >0 when interceptor flashes siren before boost
  boostTimer: number;
  hitFlash: number;
}

export interface CarState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number; // radians
  angularVel: number;
  width: number;
  height: number;
  isDrifting: boolean;
  driftAngle: number; // radians of slip
  driftIntensity: number; // 0..1
  speed: number;
  hitFlash: number;
  squashX: number;
  squashY: number;
  onSlipPatch: SlipPatchKind | null;
}

export interface DeliveryContract {
  id: number;
  pickup: WaypointNode;
  dropoff: WaypointNode;
  state: 'seeking_pickup' | 'carrying_cargo';
  baseReward: number;
  timeBonus: number;
  packageLabel: string;
}

export interface DriftChainState {
  activeDriftPoints: number;
  multiplier: number;
  chainCount: number;
  comboGraceTimer: number;
  maxGraceTime: number;
  bestChainScore: number;
  peakMultiplier: number;
}

export interface FloatingPopup {
  id: number;
  x: number;
  y: number;
  text: string;
  subtext?: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface SkidMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
  width: number;
  color: string;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  grow: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface CityMap {
  width: number;
  height: number;
  buildings: BuildingBlock[];
  deliveryNodes: WaypointNode[];
  trafficLanes: TrafficLane[];
  obstacles: StreetObstacle[];
  slipPatches: SlipPatch[];
  spawn: { x: number; y: number; angle: number };
}

export interface RunSnapshot {
  score: number;
  bestScore: number;
  creditsEarned: number;
  packagesDelivered: number;
  bestChainScore: number;
  peakMultiplier: number;
  collisions: number;
  weatherPeak: WeatherCondition;
}

export interface HudState {
  phase: GamePhase;
  score: number;
  bestScore: number;
  credits: number;
  creditsEarnedThisRun: number;
  timeRemaining: number;
  packagesDelivered: number;
  multiplier: number;
  activeDriftPoints: number;
  comboGraceRatio: number;
  isDrifting: boolean;
  speedKmh: number;
  cargoState: 'seeking_pickup' | 'carrying_cargo';
  targetDistrict: string;
  packageLabel: string;
  weather: WeatherCondition;
  onSlipPatch: SlipPatchKind | null;
  muted: boolean;
  upgrades: UpgradeLevels;
  snapshot: RunSnapshot | null;
}
