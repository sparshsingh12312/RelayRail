import { defaultConfig, type EngineConfig } from './config';
import { fogFactor } from './fog';
import { mulberry32, normal, quantile, triangularInv, triangularMedian } from './random';
import {
  MINUTE,
  type DelayReport,
  type RiskInput,
  type RiskResult,
  type TransferProfile,
} from './types';

export function latestReport(reports: readonly DelayReport[]): DelayReport | undefined {
  let best: DelayReport | undefined;
  for (const r of reports) if (!best || r.at >= best.at) best = r;
  return best;
}

/** Transfer profile after same-platform, luggage/elders and slow-transfer modifiers. */
export function effectiveTransfer(
  input: Pick<RiskInput, 'transfer' | 'modifiers'>,
  cfg: EngineConfig = defaultConfig,
): TransferProfile {
  const m = input.modifiers ?? {};
  const base = m.samePlatform ? cfg.samePlatformProfile : input.transfer;
  let f = 1;
  if (m.luggage || m.elders) f *= cfg.assistedTransferFactor;
  if (m.slowTransfer) f *= cfg.slowTransferFactor;
  return { min: base.min * f, mode: base.mode * f, max: base.max * f };
}

interface Leg1Model {
  lastDelayMin: number;
  stalenessMin: number;
  remainingHours: number;
  fog: number;
  meanDelayMin: number;
  sigmaMin: number;
}

export function leg1Model(input: RiskInput, cfg: EngineConfig = defaultConfig): Leg1Model {
  const last = latestReport(input.leg1Reports);
  const lastDelayMin = last?.delayMin ?? 0;
  const stalenessMin = last ? Math.max(0, (input.now - last.at) / MINUTE) : cfg.unknownStalenessMin;
  const remainingMin =
    input.leg1RemainingMinutes ?? Math.max(0, (input.leg1ScheduledArrival - input.now) / MINUTE);
  const remainingHours = Math.max(0, remainingMin) / 60;
  const fog = fogFactor(input.visibilityM, cfg);
  const drift = cfg.driftPerHour * fog * remainingHours;
  const meanDelayMin = lastDelayMin + drift;
  // Uncertainty grows with stale data, with journey still to run, and with fog.
  const sigmaMin =
    cfg.sigma0 +
    Math.min(cfg.sigmaStaleCap, cfg.sigmaPerStaleMin * stalenessMin) +
    cfg.sigmaPerRemainingHour * remainingHours +
    cfg.sigmaFog * (fog - 1);
  return { lastDelayMin, stalenessMin, remainingHours, fog, meanDelayMin, sigmaMin };
}

/**
 * Probability of missing the Leg 2 train, by Monte Carlo over:
 *  - Leg 1 delay: shifted log-normal (right-skewed) with the model's mean and spread,
 *    floored at lastDelay - maxRecovery (trains rarely recover much time);
 *  - transfer time: triangular(min, mode, max);
 *  - Leg 2 departure: scheduled + trusted share of its delay + small noise, never early.
 * Common random numbers (fixed seed) make results monotone in the inputs.
 */
export function assessRisk(input: RiskInput, cfg: EngineConfig = defaultConfig): RiskResult {
  const m = leg1Model(input, cfg);
  const transfer = effectiveTransfer(input, cfg);
  const leg2Delay = Math.max(0, input.leg2DelayMin ?? 0) * cfg.leg2DelayTrust;
  const expectedArrival = input.leg1ScheduledArrival + m.meanDelayMin * MINUTE;
  const expectedDeparture = input.leg2ScheduledDeparture + leg2Delay * MINUTE;
  const transferNeedMin = triangularMedian(transfer.min, transfer.mode, transfer.max);

  const base = {
    stalenessMin: m.stalenessMin,
    lastDelayMin: m.lastDelayMin,
    fogFactor: m.fog,
    expectedDelayMin: m.meanDelayMin,
    sigmaMin: m.sigmaMin,
    transferNeedMin,
    expectedArrival,
    expectedDeparture,
  };
  const gapMed = (expectedDeparture - expectedArrival) / MINUTE;

  const certain = (reason: RiskResult['certaintyReason']): RiskResult => ({
    ...base,
    pMiss: 1,
    certainty: 'MISSED',
    certaintyReason: reason,
    gapMedianMin: gapMed,
    slackMedianMin: gapMed - transferNeedMin,
    slackP10Min: gapMed - transferNeedMin,
    slackP90Min: gapMed - transferNeedMin,
  });

  if (input.leg1Cancelled) return certain('LEG1_CANCELLED');
  if (input.leg2Cancelled) return certain('LEG2_CANCELLED');
  if (input.leg2ScheduledDeparture <= input.leg1ScheduledArrival)
    return certain('LEG2_BEFORE_LEG1');
  const earliestArrival =
    input.leg1ScheduledArrival + (m.lastDelayMin - cfg.maxRecoveryMin) * MINUTE;
  // Leg 2 has gone and Leg 1 was still out when it left.
  if (input.now >= expectedDeparture && input.now < earliestArrival + transfer.min * MINUTE) {
    return certain('DEPARTED');
  }
  // Even with the fastest possible run-in and the quickest transfer, there is no time.
  if (earliestArrival + transfer.min * MINUTE > expectedDeparture + 3 * cfg.leg2Sigma * MINUTE) {
    return certain('TOO_LATE');
  }

  const rand = mulberry32(input.seed ?? cfg.seed);
  const s = cfg.lognormalShape;
  const ln = Math.exp((s * s) / 2);
  const scale = m.sigmaMin / (ln * Math.sqrt(Math.exp(s * s) - 1));
  const floor = m.lastDelayMin - cfg.maxRecoveryMin;
  const slacks: number[] = new Array(cfg.samples);
  const gaps: number[] = new Array(cfg.samples);
  let misses = 0;
  for (let i = 0; i < cfg.samples; i++) {
    const z1 = normal(rand);
    const u = rand();
    const z2 = normal(rand);
    const delay = Math.max(floor, m.meanDelayMin + scale * (Math.exp(s * z1) - ln));
    const t = triangularInv(u, transfer.min, transfer.mode, transfer.max);
    const dep2 = leg2Delay + Math.max(0, cfg.leg2Sigma * z2);
    const gap = (input.leg2ScheduledDeparture - input.leg1ScheduledArrival) / MINUTE + dep2 - delay;
    const slack = gap - t;
    gaps[i] = gap;
    slacks[i] = slack;
    if (slack < 0) misses++;
  }
  slacks.sort((a, b) => a - b);
  gaps.sort((a, b) => a - b);
  return {
    ...base,
    pMiss: misses / cfg.samples,
    certainty: null,
    gapMedianMin: quantile(gaps, 0.5),
    slackMedianMin: quantile(slacks, 0.5),
    slackP10Min: quantile(slacks, 0.1),
    slackP90Min: quantile(slacks, 0.9),
  };
}
