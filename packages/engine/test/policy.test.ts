import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  decideAlert,
  defaultConfig,
  initialAlertState,
  isNearThreshold,
  rawLevel,
  type AlertState,
  type PolicyInput,
} from '../src';
import { T0, min } from './helpers';

const t = defaultConfig.thresholds;

/** Runs a series of P values one minute apart and collects every notification. */
function run(ps: number[], opts: Partial<PolicyInput> = {}, stepMin = 1) {
  let state: AlertState | null = null;
  const log: { i: number; kind: string; channels: string[] }[] = [];
  const levels: string[] = [];
  ps.forEach((p, i) => {
    const d = decideAlert(state, {
      now: T0 + min(i * stepMin),
      pMiss: p,
      certainlyMissed: false,
      stalenessMin: 2,
      hasEmail: true,
      ...opts,
    });
    state = d.state;
    levels.push(d.state.level);
    for (const n of d.notifications) log.push({ i, kind: n.kind, channels: n.channels });
  });
  return { log, levels, state: state as AlertState | null };
}

describe('alert levels', () => {
  it('SAFE → WATCH is in-app only', () => {
    const { log, levels } = run([0.1, 0.4]);
    expect(levels).toEqual(['SAFE', 'WATCH']);
    expect(log).toEqual([{ i: 1, kind: 'WATCH', channels: ['inapp'] }]);
  });

  it('AT_RISK sends email + in-app', () => {
    const { log } = run([0.1, 0.65]);
    expect(log).toEqual([{ i: 1, kind: 'AT_RISK', channels: ['email', 'inapp'] }]);
  });

  it('without an email subscription, alerts are in-app only', () => {
    const { log } = run([0.65], { hasEmail: false });
    expect(log[0]?.channels).toEqual(['inapp']);
  });

  it('AT_RISK holds until P drops below the exit threshold (hysteresis)', () => {
    const { levels } = run([0.65, 0.5, 0.42, 0.41, 0.39]);
    expect(levels).toEqual(['AT_RISK', 'AT_RISK', 'AT_RISK', 'AT_RISK', 'WATCH']);
  });

  it('rawLevel covers every branch', () => {
    expect(rawLevel(0.2, 'AT_RISK', t)).toBe('SAFE');
    expect(rawLevel(0.32, 'AT_RISK', t)).toBe('WATCH');
    expect(rawLevel(0.32, 'WATCH', t)).toBe('WATCH');
    expect(rawLevel(0.2, 'WATCH', t)).toBe('SAFE');
    expect(rawLevel(0.32, 'SAFE', t)).toBe('SAFE');
    expect(rawLevel(0.7, 'WATCH', t)).toBe('AT_RISK');
  });

  it('ESCALATE fires once per at-risk episode and bypasses the rate limit', () => {
    const { log } = run([0.65, 0.9, 0.95, 0.88, 0.99]);
    expect(log.map((l) => l.kind)).toEqual(['AT_RISK', 'ESCALATE']);
    expect(log[1]?.channels).toContain('email');
  });

  it('jumping straight to 0.9 sends AT_RISK and ESCALATE', () => {
    const { log } = run([0.1, 0.9]);
    expect(log.map((l) => l.kind)).toEqual(['AT_RISK', 'ESCALATE']);
  });

  it('MISSED sends plan B at once and is terminal', () => {
    let s: AlertState | null = null;
    const d1 = decideAlert(s, {
      now: T0,
      pMiss: 0.7,
      certainlyMissed: false,
      stalenessMin: 1,
      hasEmail: true,
    });
    s = d1.state;
    const d2 = decideAlert(s, {
      now: T0 + min(1),
      pMiss: 1,
      certainlyMissed: true,
      stalenessMin: 1,
      hasEmail: true,
    });
    expect(d2.state.level).toBe('MISSED');
    expect(d2.notifications).toEqual([{ kind: 'MISSED', channels: ['email', 'inapp'] }]);
    const d3 = decideAlert(d2.state, {
      now: T0 + min(2),
      pMiss: 0.1,
      certainlyMissed: false,
      stalenessMin: 1,
      hasEmail: true,
    });
    expect(d3.state.level).toBe('MISSED');
    expect(d3.notifications).toEqual([]);
  });
});

describe('rate limit and recovery', () => {
  it('at most one non-urgent email per 10 minutes', () => {
    // AT_RISK at 0, back to WATCH at 1 (no email), AT_RISK again at 2 → in-app only.
    const { log } = run([0.65, 0.35, 0.65]);
    const emails = log.filter((l) => l.channels.includes('email'));
    expect(emails.map((e) => e.kind)).toEqual(['AT_RISK']);
    expect(log.filter((l) => l.kind === 'AT_RISK')).toHaveLength(2);
  });

  it('flags when an email was rate-limited', () => {
    const s0 = initialAlertState(T0);
    const d = decideAlert(
      { ...s0, level: 'WATCH', lastEmailAt: T0 - min(3) },
      { now: T0, pMiss: 0.7, certainlyMissed: false, stalenessMin: 1, hasEmail: true },
    );
    expect(d.rateLimited).toBe(true);
    expect(d.notifications[0]?.channels).toEqual(['inapp']);
  });

  it('an email is allowed again after the window', () => {
    const { log } = run([0.65, 0.35, 0.65], {}, 6);
    expect(log.filter((l) => l.channels.includes('email')).map((e) => e.kind)).toEqual([
      'AT_RISK',
      'AT_RISK',
    ]);
  });

  it('"safe again" fires exactly once when AT_RISK drops to SAFE', () => {
    const { log } = run([0.65, 0.2, 0.1, 0.05, 0.2, 0.1]);
    const safe = log.filter((l) => l.kind === 'SAFE_AGAIN');
    expect(safe).toHaveLength(1);
    expect(safe[0]?.channels).toEqual(['email', 'inapp']);
  });

  it('"safe again" also fires via WATCH (AT_RISK → WATCH → SAFE)', () => {
    const { log } = run([0.65, 0.35, 0.1]);
    expect(log.map((l) => l.kind)).toEqual(['AT_RISK', 'SAFE_AGAIN']);
  });

  it('no "safe again" if the trip was never at risk', () => {
    const { log } = run([0.4, 0.1]);
    expect(log.map((l) => l.kind)).toEqual(['WATCH']);
  });
});

describe('patchy-data guard', () => {
  it('stale data near the AT_RISK threshold holds at WATCH', () => {
    const d = decideAlert(null, {
      now: T0,
      pMiss: 0.62,
      certainlyMissed: false,
      stalenessMin: 25,
      hasEmail: true,
    });
    expect(d.patchy).toBe(true);
    expect(d.state.level).toBe('WATCH');
    expect(d.notifications.map((n) => n.kind)).toEqual(['WATCH']);
  });

  it('stale but clearly high P still alerts', () => {
    const d = decideAlert(null, {
      now: T0,
      pMiss: 0.75,
      certainlyMissed: false,
      stalenessMin: 25,
      hasEmail: true,
    });
    expect(d.patchy).toBe(false);
    expect(d.state.level).toBe('AT_RISK');
  });

  it('fresh data near the threshold alerts normally', () => {
    const d = decideAlert(null, {
      now: T0,
      pMiss: 0.62,
      certainlyMissed: false,
      stalenessMin: 5,
      hasEmail: true,
    });
    expect(d.state.level).toBe('AT_RISK');
  });

  it('stale data near the escalate threshold does not escalate', () => {
    const s = { ...initialAlertState(T0), level: 'AT_RISK' as const, armedSafeAgain: true };
    const d = decideAlert(s, {
      now: T0,
      pMiss: 0.86,
      certainlyMissed: false,
      stalenessMin: 30,
      hasEmail: true,
    });
    expect(d.patchy).toBe(true);
    expect(d.state.escalated).toBe(false);
    expect(d.notifications).toEqual([]);
  });

  it('isNearThreshold', () => {
    expect(isNearThreshold(0.33, t)).toBe(true);
    expect(isNearThreshold(0.5, t)).toBe(false);
  });
});

describe('no flapping (property)', () => {
  it('noise around a threshold never sends more than one AT_RISK email per episode window', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: -0.04, max: 0.04, noNaN: true }), {
          minLength: 20,
          maxLength: 60,
        }),
        (noise) => {
          // P hovers around 0.60 ± 0.04: above the exit threshold, so AT_RISK must never toggle.
          const { log, levels } = run(noise.map((n) => 0.6 + n));
          const firstAtRisk = levels.indexOf('AT_RISK');
          if (firstAtRisk >= 0) {
            expect(levels.slice(firstAtRisk).every((l) => l === 'AT_RISK')).toBe(true);
          }
          expect(log.filter((l) => l.kind === 'AT_RISK').length).toBeLessThanOrEqual(1);
          expect(log.filter((l) => l.kind === 'SAFE_AGAIN')).toHaveLength(0);
        },
      ),
    );
  });

  it('emails never come closer than the rate limit, except urgent kinds', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 5, maxLength: 80 }),
        (ps) => {
          const { log } = run(ps);
          const routine = log.filter((l) => l.channels.includes('email') && l.kind === 'AT_RISK');
          for (let k = 1; k < routine.length; k++) {
            expect((routine[k]!.i - routine[k - 1]!.i) * 1).toBeGreaterThanOrEqual(
              defaultConfig.thresholds.emailRateLimitMin,
            );
          }
        },
      ),
    );
  });
});
