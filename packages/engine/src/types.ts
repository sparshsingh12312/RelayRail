export const MINUTE = 60_000;

export interface DelayReport {
  /** Epoch ms when the report was received. */
  at: number;
  /** Reported delay in minutes (negative = running early). */
  delayMin: number;
}

export interface TransferProfile {
  min: number;
  mode: number;
  max: number;
}

export interface Modifiers {
  luggage?: boolean;
  elders?: boolean;
  /** Simulation only: a crowded footbridge / slow platform change. */
  slowTransfer?: boolean;
  /** Both trains use the same platform. */
  samePlatform?: boolean;
}

export interface RiskInput {
  /** Epoch ms "now" (simulated clock in demo mode). */
  now: number;
  /** Leg 1 scheduled arrival at the change station, epoch ms. */
  leg1ScheduledArrival: number;
  /** Leg 1 delay report history, any order. */
  leg1Reports: readonly DelayReport[];
  leg1Cancelled?: boolean;
  /** Visibility at the change station in metres; null when unknown (treated as clear). */
  visibilityM: number | null;
  transfer: TransferProfile;
  modifiers?: Modifiers;
  /** Leg 2 scheduled departure from the change station, epoch ms. */
  leg2ScheduledDeparture: number;
  /** Latest reported Leg 2 delay in minutes, if any. */
  leg2DelayMin?: number;
  leg2Cancelled?: boolean;
  /** Minutes of running left for Leg 1; defaults to the time until its expected arrival. */
  leg1RemainingMinutes?: number;
  seed?: number;
}

export type Certainty = 'MISSED' | null;

export interface RiskResult {
  /** Probability of missing the connection, 0..1. */
  pMiss: number;
  certainty: Certainty;
  /** Why it is certain, when it is. */
  certaintyReason?:
    'LEG1_CANCELLED' | 'LEG2_CANCELLED' | 'LEG2_BEFORE_LEG1' | 'DEPARTED' | 'TOO_LATE';
  /** Minutes since the last Leg 1 report. */
  stalenessMin: number;
  lastDelayMin: number;
  fogFactor: number;
  /** Mean predicted Leg 1 delay at the change station, minutes. */
  expectedDelayMin: number;
  /** Spread (sd) of the Leg 1 arrival, minutes. */
  sigmaMin: number;
  /** Median minutes needed to change trains (after modifiers). */
  transferNeedMin: number;
  /** Median minutes between Leg 1 arrival and Leg 2 departure. */
  gapMedianMin: number;
  /** Slack = gap - transfer. Median and 10-90% band, minutes. */
  slackMedianMin: number;
  slackP10Min: number;
  slackP90Min: number;
  /** Expected Leg 1 arrival, epoch ms (scheduled + expected delay). */
  expectedArrival: number;
  /** Expected Leg 2 departure, epoch ms. */
  expectedDeparture: number;
}
