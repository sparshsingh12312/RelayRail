import { defaultConfig, type EngineConfig } from './config';
import { assessRisk } from './risk';
import type { RiskInput } from './types';

export interface Leg2Candidate {
  id: string;
  /** Scheduled departure from the change station, epoch ms. */
  departure: number;
  delayMin?: number;
  cancelled?: boolean;
}

export interface PlanBOption {
  id: string;
  departure: number;
  pMake: number;
}

export interface PlanB {
  /** Earliest later service with P(make) ≥ planBMinMake. */
  recommended: PlanBOption | null;
  /** The next good option after the recommended one (or the best of the rest). */
  backup: PlanBOption | null;
  considered: PlanBOption[];
}

/**
 * Scan later Leg 2 services from the change station (same Leg 1 arrival model) and recommend the
 * earliest one we are confident of making, plus one backup.
 */
export function planB(
  base: Omit<RiskInput, 'leg2ScheduledDeparture' | 'leg2DelayMin' | 'leg2Cancelled'>,
  candidates: readonly Leg2Candidate[],
  cfg: EngineConfig = defaultConfig,
): PlanB {
  const considered = candidates
    .filter((c) => !c.cancelled && c.departure > base.now)
    .sort((a, b) => a.departure - b.departure)
    .map((c) => {
      const r = assessRisk(
        { ...base, leg2ScheduledDeparture: c.departure, leg2DelayMin: c.delayMin ?? 0 },
        cfg,
      );
      return { id: c.id, departure: c.departure, pMake: 1 - r.pMiss };
    });
  const good = considered.filter((o) => o.pMake >= cfg.planBMinMake);
  const recommended = good[0] ?? null;
  let backup: PlanBOption | null = good[1] ?? null;
  if (!backup) {
    const rest = considered.filter(
      (o) => o !== recommended && (!recommended || o.departure > recommended.departure),
    );
    backup = rest.sort((a, b) => b.pMake - a.pMake)[0] ?? null;
  }
  return { recommended, backup, considered };
}
