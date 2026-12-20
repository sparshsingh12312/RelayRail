import { Radio } from 'lucide-react';
import { minutesLabel } from '../lib/format';

interface Props {
  stalenessMin: number;
  patchy: boolean;
}

/** "Last update 14 min ago". The chip fades as the data ages, because stale data is the whole point. */
export function Freshness({ stalenessMin, patchy }: Props) {
  const fade = Math.max(0.45, 1 - stalenessMin / 45);
  const stale = stalenessMin > 20;
  return (
    <div className="flex flex-col items-center gap-2" aria-live="polite">
      <span
        className="tnum inline-flex min-h-9 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3.5 text-sm text-ink transition-opacity duration-700"
        style={{ opacity: fade }}
        data-testid="freshness"
      >
        <Radio size={15} aria-hidden="true" className={stale ? 'text-watch' : 'text-safe'} />
        Last train update {minutesLabel(stalenessMin)}
      </span>
      {patchy && (
        <p className="rounded-xl bg-watch/10 px-3 py-2 text-sm text-amber-200" data-testid="patchy">
          Updates are patchy — we're keeping watch rather than raising a false alarm.
        </p>
      )}
    </div>
  );
}
