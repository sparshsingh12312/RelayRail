import type { AlertLevel, TripViewDto } from '@fogmode/shared';
import { Route } from 'lucide-react';
import { hhmm } from '../lib/format';

export function PlanBCard({ planB, level }: { planB: TripViewDto['planB']; level: AlertLevel }) {
  const r = planB.recommended;
  const urgent = level === 'AT_RISK' || level === 'MISSED';
  return (
    <section
      aria-labelledby="planb-h"
      className={`rounded-2xl p-4 ${urgent ? 'bg-watch/[0.12] ring-1 ring-watch/40' : 'bg-white/[0.04]'}`}
      data-testid="planb"
    >
      <h2 id="planb-h" className="flex items-center gap-2 text-[15px] font-semibold text-ink">
        <Route size={18} aria-hidden="true" /> Plan B
      </h2>
      {r ? (
        <p className="mt-2 text-[15px] leading-relaxed text-ink">
          Next option: <strong className="font-semibold">{r.trainName}</strong>{' '}
          <span className="tnum">{r.train}</span> at{' '}
          <strong className="tnum font-semibold">{hhmm(r.departure)}</strong>,{' '}
          <span className="tnum">{Math.round(r.pMake * 100)}%</span> chance you make it.
        </p>
      ) : (
        <p className="mt-2 text-[15px] text-haze">
          No later train today looks safe yet. We'll keep checking.
        </p>
      )}
      {planB.backup && (
        <p className="mt-1 text-sm text-haze">
          Backup: {planB.backup.trainName} <span className="tnum">{planB.backup.train}</span> at{' '}
          <span className="tnum">{hhmm(planB.backup.departure)}</span>
        </p>
      )}
    </section>
  );
}
