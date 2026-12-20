import type { AlertLevel } from './policy';
import type { RiskResult } from './types';

/** One plain-language sentence for the dashboard (no jargon). */
export function explain(r: RiskResult, level: AlertLevel): string {
  const need = Math.max(1, Math.round(r.transferNeedMin));
  const have = Math.round(r.gapMedianMin);
  if (level === 'MISSED' || r.certainty === 'MISSED') {
    switch (r.certaintyReason) {
      case 'LEG1_CANCELLED':
        return 'Your first train is cancelled. Take the plan B below.';
      case 'LEG2_CANCELLED':
        return 'Your onward train is cancelled. Take the plan B below.';
      case 'LEG2_BEFORE_LEG1':
        return 'Your onward train leaves before your first train arrives.';
      default:
        return `You need ~${need} min to change trains but won't arrive in time. Take the plan B below.`;
    }
  }
  if (have <= 0)
    return `You need ~${need} min to change trains; your first train is likely to arrive after the onward one leaves.`;
  if (have >= 120) {
    const h = Math.floor(have / 60);
    const m = have % 60;
    const wait = m ? `${h} h ${m} min` : `${h} h`;
    return `You need ~${need} min to change trains; you'll likely have about ${wait}.`;
  }
  return `You need ~${need} min to change trains; you'll likely have ${have}.`;
}

/** "72% chance you miss it" style rounding: never show 0% or 100% unless certain. */
export function percent(p: number, certain = false): number {
  if (certain) return 100;
  return Math.min(99, Math.max(1, Math.round(p * 100)));
}
