import type { SlipPatch, WeatherCondition, WeatherState } from './types';

const WEATHER_ORDER: WeatherCondition[] = ['clear', 'drizzle', 'downpour'];

const WEATHER_CONFIG: Record<
  WeatherCondition,
  { duration: number; intensity: number; roadGripFactor: number; label: string }
> = {
  clear: {
    duration: 24,
    intensity: 0,
    roadGripFactor: 1.0,
    label: 'DRY ASPHALT',
  },
  drizzle: {
    duration: 20,
    intensity: 0.48,
    roadGripFactor: 0.78,
    label: 'LIGHT RAIN · SLICK',
  },
  downpour: {
    duration: 18,
    intensity: 1.0,
    roadGripFactor: 0.58,
    label: 'STORM · LOW GRIP',
  },
};

export function createInitialWeather(startCondition: WeatherCondition = 'clear'): WeatherState {
  const cfg = WEATHER_CONFIG[startCondition];
  return {
    condition: startCondition,
    timer: 0,
    duration: cfg.duration,
    intensity: cfg.intensity,
    roadGripFactor: cfg.roadGripFactor,
  };
}

export function getWeatherLabel(condition: WeatherCondition): string {
  return WEATHER_CONFIG[condition].label;
}

export function stepWeather(weather: WeatherState, dt: number): WeatherState {
  const nextTimer = weather.timer + dt;
  let condition = weather.condition;
  let timer = nextTimer;

  if (nextTimer >= weather.duration) {
    const idx = WEATHER_ORDER.indexOf(weather.condition);
    condition = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
    timer = 0;
  }

  const target = WEATHER_CONFIG[condition];
  const blend = Math.min(1, dt * 1.4);

  return {
    condition,
    timer,
    duration: target.duration,
    intensity: weather.intensity + (target.intensity - weather.intensity) * blend,
    roadGripFactor: weather.roadGripFactor + (target.roadGripFactor - weather.roadGripFactor) * blend,
  };
}

export function findSlipPatchAt(
  x: number,
  y: number,
  patches: SlipPatch[],
): SlipPatch | null {
  for (let i = 0; i < patches.length; i++) {
    const p = patches[i];
    const dx = x - p.x;
    const dy = y - p.y;
    const cos = Math.cos(-p.angle);
    const sin = Math.sin(-p.angle);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    const norm = (lx * lx) / (p.radiusX * p.radiusX) + (ly * ly) / (p.radiusY * p.radiusY);
    if (norm <= 1.0) {
      return p;
    }
  }
  return null;
}

export function computeEffectiveSurfaceGrip(
  weather: WeatherState,
  patch: SlipPatch | null,
): number {
  const patchFactor = patch ? patch.gripMultiplier : 1.0;
  return Math.max(0.32, weather.roadGripFactor * patchFactor);
}
