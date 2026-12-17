import type { LegDto, SimStateDto } from '@fogmode/shared';

export const MIN = 60_000;
/** Visibility used when the simulation turns fog on (dense fog). */
export const SIM_FOG_VISIBILITY_M = 150;
/** How often the simulated feed reports, in simulated minutes. */
export const SIM_REPORT_EVERY_MIN = 5;
/** Extra delay the simulated train loses per hour while fog is on. */
export const SIM_FOG_LOSS_PER_HOUR = 24;

/** Simulated "now" for a trip. Non-demo trips run on real time (speed 1, anchors equal). */
export function simNow(sim: SimStateDto, realNow: number): number {
  return sim.simAnchor + (realNow - sim.realAnchor) * sim.speed;
}

export function initialSim(simStart: number, realNow: number): SimStateDto {
  return {
    simAnchor: simStart,
    realAnchor: realNow,
    speed: 1,
    trueDelayMin: 0,
    silentUntil: null,
    fogOverride: false,
    fogOnAt: null,
    slowTransfer: false,
  };
}

/** Re-anchor so speed changes or jumps keep the current simulated time continuous. */
export function reanchor(sim: SimStateDto, realNow: number, jumpMin = 0): SimStateDto {
  return { ...sim, simAnchor: simNow(sim, realNow) + jumpMin * MIN, realAnchor: realNow };
}

/** True delay of the simulated Leg 1 train: injected delays plus time lost in fog. */
export function trueDelay(trip: { leg1: LegDto; sim: SimStateDto }, now: number): number {
  const s = trip.sim;
  if (!s.fogOverride || s.fogOnAt == null) return s.trueDelayMin;
  const running = Math.max(
    0,
    Math.min(now, trip.leg1.scheduledArrival + s.trueDelayMin * MIN) - s.fogOnAt,
  );
  return s.trueDelayMin + (SIM_FOG_LOSS_PER_HOUR * running) / (60 * MIN);
}
