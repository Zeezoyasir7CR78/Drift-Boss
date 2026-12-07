import type { GamePhase, RunSnapshot } from '../game/types';

interface StatusModalProps {
  phase: Extract<GamePhase, 'paused' | 'gameover'>;
  snapshot: RunSnapshot | null;
  credits: number;
  onResume: () => void;
  onRestart: () => void;
  onOpenGarage: () => void;
  onBackToTitle: () => void;
}

export function StatusModal({
  phase,
  snapshot,
  credits,
  onResume,
  onRestart,
  onOpenGarage,
  onBackToTitle,
}: StatusModalProps) {
  const isGameOver = phase === 'gameover';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/68"
      role="dialog"
      aria-modal="true"
      aria-label={isGameOver ? 'Shift Complete' : 'Shift Paused'}
    >
      <div className="w-full max-w-md rounded-xl hud-panel p-6 md:p-7 text-[#f4f1ea]">
        <h2 className="font-display text-4xl font-extrabold tracking-wide uppercase">
          {isGameOver ? 'Shift Complete' : 'Shift Paused'}
        </h2>
        <p className="text-sm text-[#b9b4aa] mt-1 mb-5">
          {isGameOver
            ? 'Clock expired. Bank your delivery credits and tune your courier rig for the next run.'
            : 'Take a breather, tune upgrades in the garage, or jump back onto the tarmac.'}
        </p>

        {isGameOver && snapshot && (
          <div className="grid grid-cols-2 gap-3 mb-6">
            <div className="bg-white/6 rounded-lg p-3 border border-white/10">
              <div className="text-[11px] uppercase tracking-wider text-[#9ca3af]">
                Final Score
              </div>
              <div className="font-display text-3xl font-extrabold text-[#f4f1ea] font-mono-tabular">
                {snapshot.score.toLocaleString()}
              </div>
            </div>

            <div className="bg-white/6 rounded-lg p-3 border border-white/10">
              <div className="text-[11px] uppercase tracking-wider text-[#9ca3af]">
                Best Score
              </div>
              <div className="font-display text-3xl font-extrabold text-[#f59e0b] font-mono-tabular">
                {snapshot.bestScore.toLocaleString()}
              </div>
            </div>

            <div className="bg-white/6 rounded-lg p-3 border border-white/10">
              <div className="text-[11px] uppercase tracking-wider text-[#9ca3af]">
                Packages Delivered
              </div>
              <div className="font-display text-2xl font-extrabold text-[#10b981] font-mono-tabular">
                {snapshot.packagesDelivered}
              </div>
            </div>

            <div className="bg-white/6 rounded-lg p-3 border border-white/10">
              <div className="text-[11px] uppercase tracking-wider text-[#9ca3af]">
                Credits Earned
              </div>
              <div className="font-display text-2xl font-extrabold text-[#f59e0b] font-mono-tabular">
                +{snapshot.creditsEarned} CR
              </div>
            </div>

            <div className="bg-white/6 rounded-lg p-3 border border-white/10 col-span-2 flex items-center justify-between text-xs text-[#d6d2c9] font-mono-tabular">
              <span>Best Chain: {snapshot.bestChainScore.toLocaleString()}</span>
              <span>Peak Mult: {snapshot.peakMultiplier.toFixed(1)}x</span>
              <span>Crashes: {snapshot.collisions}</span>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          {!isGameOver ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 rounded-md bg-[#ff4d1c] hover:bg-[#ff6238] text-[#11141a] font-display text-xl font-extrabold uppercase tracking-wide cursor-pointer transition-colors"
            >
              Resume Shift
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full py-3 rounded-md bg-[#ff4d1c] hover:bg-[#ff6238] text-[#11141a] font-display text-xl font-extrabold uppercase tracking-wide cursor-pointer transition-colors"
            >
              Play Again
            </button>
          )}

          <button
            type="button"
            onClick={onOpenGarage}
            className="w-full py-2.5 rounded-md bg-[#f59e0b]/15 hover:bg-[#f59e0b]/25 border border-[#f59e0b]/40 text-[#fbbf24] text-sm font-semibold cursor-pointer transition-colors"
          >
            Garage Upgrades ({credits.toLocaleString()} CR)
          </button>

          {!isGameOver && (
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 rounded-md bg-white/10 hover:bg-white/18 text-sm font-semibold text-[#f4f1ea] cursor-pointer transition-colors"
            >
              Restart Shift
            </button>
          )}

          <button
            type="button"
            onClick={onBackToTitle}
            className="w-full py-2.5 rounded-md bg-transparent hover:bg-white/8 text-sm font-medium text-[#b9b4aa] cursor-pointer transition-colors"
          >
            Back to Title
          </button>
        </div>
      </div>
    </div>
  );
}
