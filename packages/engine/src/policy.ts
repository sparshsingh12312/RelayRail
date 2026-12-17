import { defaultConfig, type AlertThresholds, type EngineConfig } from './config';
import { MINUTE } from './types';

export type AlertLevel = 'SAFE' | 'WATCH' | 'AT_RISK' | 'MISSED';
export type NotificationKind = 'WATCH' | 'AT_RISK' | 'ESCALATE' | 'MISSED' | 'SAFE_AGAIN';
export type Channel = 'email' | 'inapp';

export interface AlertState {
  level: AlertLevel;
  /** Epoch ms of the last email sent for this trip. */
  lastEmailAt: number | null;
  /** ESCALATE has fired for the current at-risk episode. */
  escalated: boolean;
  /** The trip has been AT_RISK since it was last SAFE (arms the one "safe again" message). */
  armedSafeAgain: boolean;
  /** Epoch ms of the last level change. */
  changedAt: number;
}

export interface Notification {
  kind: NotificationKind;
  channels: Channel[];
}

export interface PolicyInput {
  now: number;
  pMiss: number;
  certainlyMissed: boolean;
  stalenessMin: number;
  /** Whether the trip has an email subscription. */
  hasEmail: boolean;
}

export interface PolicyDecision {
  state: AlertState;
  notifications: Notification[];
  /** Updates are patchy and P is near a threshold: we hold rather than raise a false alarm. */
  patchy: boolean;
  /** An email was due but skipped by the rate limit. */
  rateLimited: boolean;
}

export function initialAlertState(now: number): AlertState {
  return {
    level: 'SAFE',
    lastEmailAt: null,
    escalated: false,
    armedSafeAgain: false,
    changedAt: now,
  };
}

const rank: Record<AlertLevel, number> = { SAFE: 0, WATCH: 1, AT_RISK: 2, MISSED: 3 };

/** Level from P alone, with hysteresis relative to the previous level. */
export function rawLevel(
  p: number,
  prev: AlertLevel,
  t: AlertThresholds,
): Exclude<AlertLevel, 'MISSED'> {
  if (prev === 'AT_RISK') {
    if (p >= t.atRiskExit) return 'AT_RISK';
    return p >= t.watchExit ? 'WATCH' : 'SAFE';
  }
  if (p >= t.atRisk) return 'AT_RISK';
  if (prev === 'WATCH') return p >= t.watchExit ? 'WATCH' : 'SAFE';
  return p >= t.watch ? 'WATCH' : 'SAFE';
}

export function isNearThreshold(p: number, t: AlertThresholds): boolean {
  return [t.watch, t.atRisk, t.escalate].some((x) => Math.abs(p - x) <= t.patchyBand);
}

/**
 * The alert policy. Pure: takes the stored state and a fresh assessment, returns the next state and
 * which notifications to send. Rules (thresholds in config.ts):
 *  - WATCH at P ≥ watch (in-app only); AT_RISK at P ≥ atRisk (email + in-app), leaving only below
 *    atRiskExit; ESCALATE once at P ≥ escalate; MISSED when certainly missed (plan B at once).
 *  - At most one email per trip per emailRateLimitMin, except ESCALATE, MISSED and SAFE_AGAIN.
 *  - Exactly one SAFE_AGAIN when an at-risk trip comes back to SAFE.
 *  - Patchy-data guard: stale data + P within ±patchyBand of a threshold → never raise the level
 *    above WATCH (or escalate) on that evaluation; show "Updates are patchy" instead.
 */
export function decideAlert(
  prev: AlertState | null,
  input: PolicyInput,
  cfg: EngineConfig = defaultConfig,
): PolicyDecision {
  const t = cfg.thresholds;
  const state: AlertState = { ...(prev ?? initialAlertState(input.now)) };
  const notifications: Notification[] = [];
  let rateLimited = false;

  const emailAllowed = (bypassRateLimit: boolean): boolean => {
    if (!input.hasEmail) return false;
    if (bypassRateLimit) return true;
    if (
      state.lastEmailAt !== null &&
      input.now - state.lastEmailAt < t.emailRateLimitMin * MINUTE
    ) {
      rateLimited = true;
      return false;
    }
    return true;
  };
  const notify = (kind: NotificationKind, wantEmail: boolean, bypassRateLimit = false): void => {
    const channels: Channel[] = ['inapp'];
    if (wantEmail && emailAllowed(bypassRateLimit)) {
      channels.unshift('email');
      state.lastEmailAt = input.now;
    }
    notifications.push({ kind, channels });
  };

  // MISSED is terminal.
  if (state.level === 'MISSED') return { state, notifications, patchy: false, rateLimited };
  if (input.certainlyMissed) {
    state.level = 'MISSED';
    state.changedAt = input.now;
    notify('MISSED', true, true);
    return { state, notifications, patchy: false, rateLimited };
  }

  const stale = input.stalenessMin > t.patchyStaleMin;
  const patchy = stale && isNearThreshold(input.pMiss, t);
  let next: AlertLevel = rawLevel(input.pMiss, state.level, t);
  if (patchy && rank[next] > rank[state.level] && rank[next] > rank.WATCH) {
    next = state.level === 'SAFE' ? 'WATCH' : state.level;
  }

  const from = state.level;
  if (next !== from) {
    state.level = next;
    state.changedAt = input.now;
    if (next === 'WATCH' && from === 'SAFE') notify('WATCH', false);
    if (next === 'AT_RISK') {
      state.armedSafeAgain = true;
      notify('AT_RISK', true);
    }
    if (next === 'SAFE' && state.armedSafeAgain) {
      state.armedSafeAgain = false;
      state.escalated = false;
      notify('SAFE_AGAIN', true, true);
    }
  }
  if (state.level === 'AT_RISK' && !state.escalated && input.pMiss >= t.escalate && !patchy) {
    state.escalated = true;
    notify('ESCALATE', true, true);
  }
  return { state, notifications, patchy, rateLimited };
}
