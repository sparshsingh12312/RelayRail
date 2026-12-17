import { MINUTE, type RiskInput } from '../src';

/** 18:00 IST on 18 Dec 2026 (12:30 UTC). */
export const T0 = Date.UTC(2026, 11, 18, 12, 30);
export const min = (m: number): number => m * MINUTE;

/** Leg 1 arrives at T0+60, Leg 2 leaves at T0+72: a 12-minute connection. */
export function baseInput(over: Partial<RiskInput> = {}): RiskInput {
  return {
    now: T0,
    leg1ScheduledArrival: T0 + min(60),
    leg1Reports: [{ at: T0, delayMin: 0 }],
    visibilityM: 5000,
    transfer: { min: 4, mode: 7, max: 12 },
    modifiers: {},
    leg2ScheduledDeparture: T0 + min(72),
    ...over,
  };
}
