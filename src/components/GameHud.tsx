import type { HudState } from '../game/types';
import { getWeatherLabel } from '../game/weather';

interface GameHudProps {
  hud: HudState;
  onPause: () => void;
  onToggleMute: () => void;
  onOpenGarage: () => void;
  onRestart: () => void;
  onTouchInput: (key: 'throttle' | 'brake' | 'left' | 'right' | 'handbrake', pressed: boolean) => void;
}

export function GameHud({
  hud,
  onPause,
  onToggleMute,
  onOpenGarage,
  onRestart,
  onTouchInput,
}: GameHudProps) {
  const isUrgentTime = hud.timeRemaining <= 15;
  const isPickup = hud.cargoState === 'seeking_pickup';
  const weatherLabel = getWeatherLabel(hud.weather);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-5">
      {/* Top Perimeter Row */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Timer & Score Cluster */}
        <div className="hud-panel rounded-lg px-3 py-2 sm:px-4 sm:py-2.5 flex items-center gap-3 sm:gap-5">
          <div>
            <div className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-[#9ca3af] uppercase">
              Time
            </div>
            <div
              data-testid="hud-timer"
              className={`font-display text-3xl sm:text-4xl font-extrabold leading-none font-mono-tabular ${
                isUrgentTime ? 'text-[#ef4444]' : 'text-[#f4f1ea]'
              }`}
            >
              {Math.max(0, Math.ceil(hud.timeRemaining))}s
            </div>
          </div>

          <div className="h-8 sm:h-9 w-px bg-white/15" />

          <div>
            <div className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-[#9ca3af] uppercase">
              Score
            </div>
            <div
              data-testid="hud-score"
              className="font-display text-2xl sm:text-3xl font-extrabold leading-none text-[#f4f1ea] font-mono-tabular"
            >
              {Math.round(hud.score).toLocaleString()}
            </div>
          </div>

          <div className="h-9 w-px bg-white/15 hidden sm:block" />

          <div className="hidden sm:block">
            <div className="text-[11px] font-semibold tracking-wider text-[#9ca3af] uppercase">
              Delivered
            </div>
            <div
              data-testid="hud-packages"
              className="font-display text-3xl font-extrabold leading-none text-[#10b981] font-mono-tabular"
            >
              {hud.packagesDelivered}
            </div>
          </div>
        </div>

        {/* Top-Center: Active Contract & Weather Condition */}
        <div className="hidden md:flex items-center gap-4 hud-panel rounded-lg px-4 py-2">
          <div className="flex items-center gap-3">
            {/* Custom world-matched parcel icon */}
            <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0">
              <rect
                x="3"
                y="5"
                width="18"
                height="14"
                rx="2"
                fill={isPickup ? '#f59e0b' : '#10b981'}
                stroke="#0f1217"
                strokeWidth="2"
              />
              <path d="M3 10h18M12 5v14" stroke="#0f1217" strokeWidth="1.8" />
            </svg>
            <div className="text-left">
              <div className="text-[11px] font-bold tracking-wider uppercase text-[#cbd5e1] whitespace-nowrap">
                {isPickup ? 'Pick Up' : 'Deliver'} · {hud.packageLabel}
              </div>
              <div
                className={`text-sm font-bold leading-tight whitespace-nowrap ${
                  isPickup ? 'text-[#fbbf24]' : 'text-[#34d399]'
                }`}
              >
                {hud.targetDistrict}
              </div>
            </div>
          </div>

          <div className="h-8 w-px bg-white/15" />

          {/* Weather + surface slip indicator (icon + text, never hue-only) */}
          <div className="flex items-center gap-2 text-xs font-semibold text-[#e2e8f0] whitespace-nowrap">
            {hud.weather === 'clear' ? (
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#fbbf24] fill-current shrink-0">
                <circle cx="12" cy="12" r="5" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#60a5fa] fill-none stroke-current shrink-0" strokeWidth={2.5}>
                <path d="M8 15l-2 4M13 15l-2 4M18 15l-2 4M6 12a4 4 0 0 1 1-7.8A5 5 0 0 1 17 6a3.5 3.5 0 0 1 .5 7H6z" />
              </svg>
            )}
            <div className="text-left">
              <div className="text-[10px] font-semibold tracking-wider uppercase text-[#9ca3af]">
                Road Surface
              </div>
              <div className="text-xs font-bold leading-tight">
                {hud.onSlipPatch
                  ? hud.onSlipPatch === 'oil'
                    ? 'OIL SLICK'
                    : 'HYDROPLANE'
                  : weatherLabel}
              </div>
            </div>
          </div>
        </div>

        {/* Top-Right: Utility Icon Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenGarage();
            }}
            aria-label="Open Garage Upgrades"
            title="Garage Upgrades (G)"
            className="hud-panel h-9 sm:h-10 px-2.5 sm:px-3 rounded-md flex items-center gap-1.5 text-xs font-semibold text-[#f4f1ea] hover:border-white/35 transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-[#f59e0b]" strokeWidth={2.2}>
              <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
            </svg>
            <span className="font-mono-tabular hidden sm:inline">{hud.credits} CR</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            title="Toggle Sound (M)"
            className="hud-panel w-9 h-9 sm:w-10 sm:h-10 rounded-md flex items-center justify-center text-[#f4f1ea] hover:border-white/35 transition-colors cursor-pointer"
          >
            {hud.muted ? (
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth={2.2}>
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M23 9l-6 6M17 9l6 6" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth={2.2}>
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            aria-label="Restart shift"
            title="Restart Shift (R)"
            className="hud-panel hidden sm:flex w-10 h-10 rounded-md items-center justify-center text-[#f4f1ea] hover:border-white/35 transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth={2.2}>
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause game"
            title="Pause (Esc / P)"
            className="hud-panel w-9 h-9 sm:w-10 sm:h-10 rounded-md flex items-center justify-center text-[#f4f1ea] hover:border-white/35 transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom Perimeter Row: Drift Combo & Speedometer (Left); Minimap sits on Canvas Bottom-Right */}
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          {/* Active Drift Chain Readout */}
          {(hud.activeDriftPoints > 0 || hud.multiplier > 1.0) && (
            <div className="hud-panel rounded-lg px-4 py-2.5 min-w-[200px]">
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-display text-2xl font-extrabold text-[#f59e0b] font-mono-tabular">
                  {hud.multiplier.toFixed(1)}x DRIFT
                </span>
                <span className="font-mono-tabular text-sm font-bold text-[#f4f1ea]">
                  +{Math.round(hud.activeDriftPoints)}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#f59e0b] origin-left"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, hud.comboGraceRatio))})` }}
                />
              </div>
            </div>
          )}

          {/* Speedometer */}
          <div className="hud-panel rounded-lg px-4 py-2 flex items-baseline gap-2.5 w-fit">
            <span
              data-testid="hud-speed"
              className="font-display text-3xl font-extrabold leading-none text-[#f4f1ea] font-mono-tabular"
            >
              {Math.round(hud.speedKmh)}
            </span>
            <span className="text-[11px] font-bold tracking-wider text-[#9ca3af] uppercase">
              KM/H
            </span>
            {hud.isDrifting && (
              <span className="text-xs font-extrabold tracking-wider text-[#ff4d1c] uppercase ml-1">
                SLIDE
              </span>
            )}
          </div>
        </div>

        {/* Mobile Touch Controls (shown only on small screens, keeping desktop unobstructed) */}
        <div className="flex sm:hidden items-center gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            aria-label="Steer Left"
            onPointerDown={() => onTouchInput('left', true)}
            onPointerUp={() => onTouchInput('left', false)}
            onPointerLeave={() => onTouchInput('left', false)}
            className="hud-panel w-11 h-11 rounded-md flex items-center justify-center text-white font-bold"
          >
            ◀
          </button>
          <button
            type="button"
            aria-label="Steer Right"
            onPointerDown={() => onTouchInput('right', true)}
            onPointerUp={() => onTouchInput('right', false)}
            onPointerLeave={() => onTouchInput('right', false)}
            className="hud-panel w-11 h-11 rounded-md flex items-center justify-center text-white font-bold"
          >
            ▶
          </button>
          <button
            type="button"
            aria-label="Drift"
            onPointerDown={() => onTouchInput('handbrake', true)}
            onPointerUp={() => onTouchInput('handbrake', false)}
            onPointerLeave={() => onTouchInput('handbrake', false)}
            className="hud-panel px-2.5 h-11 rounded-md flex items-center justify-center text-xs font-bold text-[#f59e0b]"
          >
            DRIFT
          </button>
          <button
            type="button"
            aria-label="Accelerate"
            onPointerDown={() => onTouchInput('throttle', true)}
            onPointerUp={() => onTouchInput('throttle', false)}
            onPointerLeave={() => onTouchInput('throttle', false)}
            className="bg-[#ff4d1c] px-3 h-11 rounded-md flex items-center justify-center text-xs font-bold text-[#11141a]"
          >
            GAS
          </button>
        </div>
      </div>
    </div>
  );
}
