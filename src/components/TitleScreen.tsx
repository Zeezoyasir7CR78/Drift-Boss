import type { UpgradeLevels } from '../game/types';

interface TitleScreenProps {
  bestScore: number;
  credits: number;
  upgrades: UpgradeLevels;
  muted: boolean;
  onStart: () => void;
  onOpenGarage: () => void;
  onToggleMute: () => void;
}

export function TitleScreen({
  bestScore,
  credits,
  upgrades,
  muted,
  onStart,
  onOpenGarage,
  onToggleMute,
}: TitleScreenProps) {
  const totalUpgradeLevel =
    upgrades.driftControl + upgrades.topSpeed + upgrades.acceleration;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-14 pointer-events-none">
      {/* Directional edge scrim over live city backdrop for crisp text legibility */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(100deg, rgba(14, 17, 22, 0.88) 0%, rgba(14, 17, 22, 0.56) 44%, rgba(14, 17, 22, 0.12) 100%)',
        }}
      />

      {/* Top row: subtle mute control only */}
      <div className="relative z-10 flex items-center justify-end">
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-md hud-panel text-xs font-semibold text-[#e2dfd7] hover:text-white hover:border-white/30 transition-colors cursor-pointer"
        >
          {muted ? (
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth={2}>
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M23 9l-6 6M17 9l6 6" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth={2}>
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          )}
          <span className="whitespace-nowrap">{muted ? 'Sound Off' : 'Sound On'}</span>
        </button>
      </div>

      {/* Main focal lockup in calm left negative space */}
      <div className="relative z-10 max-w-xl my-auto">
        <svg
          viewBox="0 0 460 132"
          className="w-full max-w-[440px] h-auto mb-4 drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
          role="img"
          aria-label="Apex Courier Drift and Delivery Arena"
        >
          {/* Checkered courier emblem */}
          <g transform="translate(4, 16)">
            <rect x="0" y="0" width="84" height="84" rx="10" fill="#ff4d1c" stroke="#11141a" strokeWidth="4" />
            <path d="M14 58 L38 22 L68 22 L52 44 L72 44 L28 70 Z" fill="#f8fafc" />
            <rect x="12" y="10" width="10" height="6" fill="#11141a" />
            <rect x="26" y="10" width="10" height="6" fill="#11141a" />
            <rect x="40" y="10" width="10" height="6" fill="#11141a" />
          </g>
          <text
            x="108"
            y="64"
            fill="#f4f1ea"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="800"
            fontSize="62"
            letterSpacing="1.5"
          >
            APEX COURIER
          </text>
          <text
            x="110"
            y="96"
            fill="#f59e0b"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="700"
            fontSize="24"
            letterSpacing="3.5"
          >
            DRIFT &amp; DELIVERY ARENA
          </text>
        </svg>

        <p className="text-[15px] leading-relaxed text-[#d6d2c9] max-w-md mb-6">
          Slide around tight city blocks, chain corner drifts for score multipliers, and deliver packages through shifting rain and street hazards before the clock runs out.
        </p>

        {/* Quiet inline stats summary (zero pills) */}
        <div className="flex items-center gap-3 text-sm text-[#b9b4aa] mb-7 font-mono-tabular">
          <span>Best {bestScore.toLocaleString()}</span>
          <span aria-hidden="true">·</span>
          <span>Credits {credits.toLocaleString()} CR</span>
          <span aria-hidden="true">·</span>
          <span>Spec Lv.{totalUpgradeLevel}/15</span>
        </div>

        <div className="flex flex-wrap items-center gap-4 pointer-events-auto">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="px-7 py-3.5 rounded-md bg-[#ff4d1c] hover:bg-[#ff6238] active:translate-y-px text-[#0f1115] font-display text-2xl font-extrabold tracking-wide uppercase shadow-[0_6px_20px_rgba(255,77,28,0.35)] transition-all cursor-pointer whitespace-nowrap"
          >
            Start Shift
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenGarage();
            }}
            className="px-5 py-3.5 rounded-md hud-panel hover:border-white/35 text-[#f4f1ea] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            Garage Upgrades ({credits} CR)
          </button>
        </div>
      </div>

      {/* Flat borderless control hint line */}
      <div className="relative z-10 text-xs md:text-sm text-[#c7c2b8] tracking-wide">
        WASD / Arrows Drive · Space Handbrake Drift · G Garage · M Mute · Esc Pause
      </div>
    </div>
  );
}
