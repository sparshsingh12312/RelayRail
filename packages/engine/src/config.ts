/**
 * Every tunable constant of the RelayTrain risk engine lives here.
 * Units: minutes unless the name says otherwise. See README "Risk engine constants".
 */
export interface EngineConfig {
  /** Monte Carlo sample count. */
  samples: number;
  /** Default RNG seed: a fixed seed makes every evaluation reproducible. */
  seed: number;

  /** Base spread (sd, min) of the Leg 1 arrival when the data is fresh. */
  sigma0: number;
  /** Extra spread per minute of staleness (minutes since the last delay report). */
  sigmaPerStaleMin: number;
  /** Cap on the staleness contribution, so very old data does not explode the spread. */
  sigmaStaleCap: number;
  /** Extra spread per hour of journey still to run. */
  sigmaPerRemainingHour: number;
  /** Extra spread per unit of fog factor above 1. */
  sigmaFog: number;
  /** Log-normal shape: larger means a longer right tail (delays grow more than they shrink). */
  lognormalShape: number;
  /** A late train rarely recovers more than this many minutes. */
  maxRecoveryMin: number;
  /** Staleness assumed when a leg has no delay report at all. */
  unknownStalenessMin: number;

  /** Delays tend to grow in fog: minutes per remaining hour, multiplied by the fog factor. */
  driftPerHour: number;

  /** Visibility bands (metres, lower bound inclusive) and their fog factors, checked top-down. */
  fogBands: ReadonlyArray<{ minVisibilityM: number; factor: number }>;

  /** Transfer time multiplier when travelling with luggage or elders. */
  assistedTransferFactor: number;
  /** Transfer time multiplier for the simulated "slow transfer" (crowded footbridge). */
  slowTransferFactor: number;
  /** Profile used when both trains share a platform. */
  samePlatformProfile: { min: number; mode: number; max: number };

  /** Spread (sd, min) of the Leg 2 departure around its scheduled + reported delay. */
  leg2Sigma: number;
  /** Share of Leg 2's reported delay that we trust to still hold at departure. */
  leg2DelayTrust: number;

  thresholds: AlertThresholds;
  /** Plan B: minimum chance of making the onward train. */
  planBMinMake: number;
}

export interface AlertThresholds {
  /** Enter WATCH at or above this chance of missing (in-app only). */
  watch: number;
  /** Leave WATCH below this (small hysteresis so the in-app state does not flicker). */
  watchExit: number;
  /** Enter AT_RISK at or above this (email + in-app). */
  atRisk: number;
  /** Leave AT_RISK only below this (hysteresis). */
  atRiskExit: number;
  /** Escalate once at or above this. */
  escalate: number;
  /** At most one email per trip in this window, except ESCALATE, MISSED and SAFE_AGAIN. */
  emailRateLimitMin: number;
  /** Data older than this is "patchy". */
  patchyStaleMin: number;
  /** "Near a threshold" for the patchy-data guard. */
  patchyBand: number;
}

export const defaultConfig: EngineConfig = {
  samples: 2000,
  seed: 20261217,
  sigma0: 2,
  sigmaPerStaleMin: 0.25,
  sigmaStaleCap: 15,
  sigmaPerRemainingHour: 1.5,
  sigmaFog: 4,
  lognormalShape: 0.6,
  maxRecoveryMin: 5,
  unknownStalenessMin: 15,
  driftPerHour: 2,
  fogBands: [
    { minVisibilityM: 1000, factor: 1.0 },
    { minVisibilityM: 500, factor: 1.3 },
    { minVisibilityM: 200, factor: 1.7 },
    { minVisibilityM: 0, factor: 2.2 },
  ],
  assistedTransferFactor: 1.3,
  slowTransferFactor: 1.5,
  samePlatformProfile: { min: 1, mode: 2, max: 3 },
  leg2Sigma: 1,
  leg2DelayTrust: 0.7,
  thresholds: {
    watch: 0.35,
    watchExit: 0.3,
    atRisk: 0.6,
    atRiskExit: 0.4,
    escalate: 0.85,
    emailRateLimitMin: 10,
    patchyStaleMin: 20,
    patchyBand: 0.05,
  },
  planBMinMake: 0.8,
};
