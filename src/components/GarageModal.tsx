import type { UpgradeLevels, UpgradeStatKey } from '../game/types';
import {
  MAX_UPGRADE_LEVEL,
  UPGRADE_CATALOG,
  getComputedCarStats,
  getUpgradeCost,
} from '../game/upgrades';

interface GarageModalProps {
  credits: number;
  upgrades: UpgradeLevels;
  onUpgrade: (key: UpgradeStatKey) => void;
  onClose: () => void;
}

export function GarageModal({ credits, upgrades, onUpgrade, onClose }: GarageModalProps) {
  const stats = getComputedCarStats(upgrades);

  const getLiveMetricText = (key: UpgradeStatKey) => {
    if (key === 'driftControl') {
      return `${stats.steerRate.toFixed(2)} rad/s · ${stats.driftChargeRate.toFixed(2)}x charge`;
    }
    if (key === 'topSpeed') {
      return `${Math.round(stats.maxSpeed * 0.25)} km/h peak`;
    }
    return `${Math.round(stats.accelerationForce)} N/kg launch`;
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-label="Garage Upgrades"
    >
      <div className="w-full max-w-2xl rounded-xl hud-panel p-6 md:p-7 text-[#f4f1ea]">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-white/12">
          <div>
            <h2 className="font-display text-3xl font-extrabold tracking-wide uppercase">
              Courier Garage Upgrades
            </h2>
            <p className="text-sm text-[#b9b4aa] mt-1">
              Spend points earned from deliveries to tune handling, velocity, and launch torque.
            </p>
          </div>

          <div className="text-right shrink-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af]">
              Available Credits
            </div>
            <div
              data-testid="garage-credits"
              className="font-display text-3xl font-extrabold text-[#f59e0b] font-mono-tabular"
            >
              {credits.toLocaleString()} CR
            </div>
          </div>
        </div>

        <div className="divide-y divide-white/10 my-2">
          {UPGRADE_CATALOG.map((item) => {
            const level = upgrades[item.key];
            const cost = getUpgradeCost(item.key, level);
            const isMax = cost === null;
            const affordable = cost !== null && credits >= cost;

            return (
              <div
                key={item.key}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3">
                    <h3 className="font-display text-xl font-bold tracking-wide uppercase text-[#f4f1ea]">
                      {item.label}
                    </h3>
                    <span className="text-xs font-mono-tabular text-[#9ca3af]">
                      Lv.{level}/{MAX_UPGRADE_LEVEL} · {getLiveMetricText(item.key)}
                    </span>
                  </div>
                  <p className="text-xs md:text-sm text-[#b9b4aa] mt-1">{item.shortDesc}</p>

                  {/* 5-segment upgrade level meter */}
                  <div className="flex items-center gap-1.5 mt-2.5">
                    {Array.from({ length: MAX_UPGRADE_LEVEL }, (_, idx) => {
                      const filled = idx < level;
                      return (
                        <div
                          key={idx}
                          className={`h-2 flex-1 max-w-[44px] rounded-xs ${
                            filled ? 'bg-[#ff4d1c]' : 'bg-white/12'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                <div className="shrink-0">
                  <button
                    type="button"
                    disabled={isMax || !affordable}
                    onClick={() => onUpgrade(item.key)}
                    data-testid={`upgrade-${item.key}`}
                    className={`px-4 py-2.5 rounded-md text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-colors ${
                      isMax
                        ? 'bg-white/10 text-[#9ca3af] cursor-default'
                        : affordable
                          ? 'bg-[#f59e0b] hover:bg-[#fbbf24] text-[#11141a] cursor-pointer'
                          : 'bg-white/8 text-[#6b7280] cursor-not-allowed'
                    }`}
                  >
                    {isMax ? 'Maxed' : `Upgrade · ${cost} CR`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-4 border-t border-white/12 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-md bg-white/12 hover:bg-white/20 text-sm font-semibold text-[#f4f1ea] transition-colors cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
