import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { assessRisk, defaultConfig, effectiveTransfer, latestReport, leg1Model } from '../src';
import { T0, baseInput, min } from './helpers';

describe('assessRisk basics', () => {
  it('an on-time train with a 12-min connection is low risk', () => {
    const r = assessRisk(baseInput());
    expect(r.pMiss).toBeLessThan(0.2);
    expect(r.certainty).toBeNull();
    expect(r.slackP10Min).toBeLessThanOrEqual(r.slackMedianMin);
    expect(r.slackMedianMin).toBeLessThanOrEqual(r.slackP90Min);
  });

  it('a 15-min delay on a 12-min connection is very likely a miss', () => {
    const r = assessRisk(baseInput({ leg1Reports: [{ at: T0, delayMin: 15 }] }));
    expect(r.pMiss).toBeGreaterThan(0.85);
  });

  it('is deterministic for the same input', () => {
    const a = assessRisk(baseInput({ leg1Reports: [{ at: T0, delayMin: 6 }] }));
    const b = assessRisk(baseInput({ leg1Reports: [{ at: T0, delayMin: 6 }] }));
    expect(a).toEqual(b);
  });

  it('uses the latest report, whatever the order', () => {
    const reports = [
      { at: T0 - min(5), delayMin: 20 },
      { at: T0, delayMin: 2 },
      { at: T0 - min(30), delayMin: 0 },
    ];
    expect(latestReport(reports)?.delayMin).toBe(2);
    expect(latestReport([])).toBeUndefined();
    expect(assessRisk(baseInput({ leg1Reports: reports })).lastDelayMin).toBe(2);
  });

  it('with no reports, assumes on time but treats the data as stale', () => {
    const r = assessRisk(baseInput({ leg1Reports: [] }));
    expect(r.lastDelayMin).toBe(0);
    expect(r.stalenessMin).toBe(defaultConfig.unknownStalenessMin);
  });

  it('honours an explicit remaining-minutes input', () => {
    const a = leg1Model(baseInput({ leg1RemainingMinutes: 0 }));
    const b = leg1Model(baseInput({ leg1RemainingMinutes: 180 }));
    expect(b.meanDelayMin).toBeGreaterThan(a.meanDelayMin);
    expect(b.sigmaMin).toBeGreaterThan(a.sigmaMin);
  });

  it('a late Leg 2 gives partial relief', () => {
    const late = baseInput({ leg1Reports: [{ at: T0, delayMin: 10 }] });
    const relieved = assessRisk({ ...late, leg2DelayMin: 10 });
    const plain = assessRisk(late);
    expect(relieved.pMiss).toBeLessThan(plain.pMiss);
    expect(relieved.expectedDeparture - late.leg2ScheduledDeparture).toBeLessThan(min(10));
  });

  it('a negative Leg 2 delay is ignored (trains do not leave early)', () => {
    const a = assessRisk(baseInput({ leg2DelayMin: -5 }));
    const b = assessRisk(baseInput());
    expect(a.pMiss).toBe(b.pMiss);
  });
});

describe('modifiers and transfers', () => {
  it('luggage or elders stretch the transfer by 1.3×, once', () => {
    const t = { min: 4, mode: 7, max: 12 };
    expect(effectiveTransfer({ transfer: t, modifiers: { luggage: true } }).mode).toBeCloseTo(9.1);
    expect(
      effectiveTransfer({ transfer: t, modifiers: { luggage: true, elders: true } }).mode,
    ).toBeCloseTo(9.1);
    expect(effectiveTransfer({ transfer: t }).mode).toBe(7);
  });

  it('same-platform uses the tight profile; slow transfer stretches it', () => {
    const t = { min: 4, mode: 7, max: 12 };
    expect(effectiveTransfer({ transfer: t, modifiers: { samePlatform: true } })).toEqual(
      defaultConfig.samePlatformProfile,
    );
    expect(effectiveTransfer({ transfer: t, modifiers: { slowTransfer: true } }).max).toBeCloseTo(
      18,
    );
  });

  it('luggage raises the risk', () => {
    const tight = baseInput({ leg1Reports: [{ at: T0, delayMin: 3 }] });
    const a = assessRisk(tight);
    const b = assessRisk({ ...tight, modifiers: { luggage: true } });
    expect(b.pMiss).toBeGreaterThan(a.pMiss);
  });

  it('a same-platform change lowers the risk', () => {
    const tight = baseInput({ leg1Reports: [{ at: T0, delayMin: 5 }] });
    expect(assessRisk({ ...tight, modifiers: { samePlatform: true } }).pMiss).toBeLessThan(
      assessRisk(tight).pMiss,
    );
  });
});

describe('staleness and fog', () => {
  it('staleness widens the spread and the 10–90% band', () => {
    const fresh = assessRisk(baseInput({ leg1Reports: [{ at: T0, delayMin: 4 }] }));
    const stale = assessRisk(baseInput({ leg1Reports: [{ at: T0 - min(30), delayMin: 4 }] }));
    expect(stale.sigmaMin).toBeGreaterThan(fresh.sigmaMin);
    expect(stale.slackP90Min - stale.slackP10Min).toBeGreaterThan(
      fresh.slackP90Min - fresh.slackP10Min,
    );
    expect(stale.stalenessMin).toBe(30);
  });

  it('the staleness contribution is capped', () => {
    const a = leg1Model(baseInput({ leg1Reports: [{ at: T0 - min(500), delayMin: 0 }] }));
    const b = leg1Model(baseInput({ leg1Reports: [{ at: T0 - min(5000), delayMin: 0 }] }));
    expect(a.sigmaMin).toBe(b.sigmaMin);
  });

  it('fog raises the risk', () => {
    const clear = assessRisk(baseInput({ leg1Reports: [{ at: T0, delayMin: 2 }] }));
    const fog = assessRisk(baseInput({ leg1Reports: [{ at: T0, delayMin: 2 }], visibilityM: 150 }));
    expect(fog.fogFactor).toBe(2.2);
    expect(fog.pMiss).toBeGreaterThan(clear.pMiss);
    expect(fog.expectedDelayMin).toBeGreaterThan(clear.expectedDelayMin);
  });
});

describe('edge cases', () => {
  it('a cancelled first train is a certain miss', () => {
    const r = assessRisk(baseInput({ leg1Cancelled: true }));
    expect(r).toMatchObject({ pMiss: 1, certainty: 'MISSED', certaintyReason: 'LEG1_CANCELLED' });
  });

  it('a cancelled onward train is a certain miss', () => {
    expect(assessRisk(baseInput({ leg2Cancelled: true })).certaintyReason).toBe('LEG2_CANCELLED');
  });

  it('Leg 2 scheduled before Leg 1 arrives is a certain miss', () => {
    const r = assessRisk(baseInput({ leg2ScheduledDeparture: T0 + min(50) }));
    expect(r.certaintyReason).toBe('LEG2_BEFORE_LEG1');
  });

  it('once Leg 2 has left with Leg 1 still out, it is missed', () => {
    const r = assessRisk(
      baseInput({ now: T0 + min(73), leg1Reports: [{ at: T0 + min(70), delayMin: 20 }] }),
    );
    expect(r.certaintyReason).toBe('DEPARTED');
  });

  it('a delay no recovery can fix is a certain miss before Leg 2 leaves', () => {
    const r = assessRisk(baseInput({ leg1Reports: [{ at: T0, delayMin: 45 }] }));
    expect(r.certaintyReason).toBe('TOO_LATE');
  });

  it('handles a midnight rollover (Leg 1 23:50 IST, Leg 2 00:15 IST next day)', () => {
    const arr = Date.UTC(2026, 11, 18, 18, 20); // 23:50 IST
    const dep = Date.UTC(2026, 11, 18, 18, 45); // 00:15 IST on the 19th
    const r = assessRisk(
      baseInput({
        now: arr - min(60),
        leg1Reports: [{ at: arr - min(60), delayMin: 0 }],
        leg1ScheduledArrival: arr,
        leg2ScheduledDeparture: dep,
      }),
    );
    expect(r.certainty).toBeNull();
    expect(r.gapMedianMin).toBeGreaterThan(20);
    expect(r.pMiss).toBeLessThan(0.1);
  });

  it('times are absolute: the same trip gives the same answer in any timezone', () => {
    const tz = process.env.TZ;
    process.env.TZ = 'Asia/Kolkata';
    const a = assessRisk(baseInput({ leg1Reports: [{ at: T0, delayMin: 7 }] }));
    process.env.TZ = 'UTC';
    const b = assessRisk(baseInput({ leg1Reports: [{ at: T0, delayMin: 7 }] }));
    process.env.TZ = tz;
    expect(a.pMiss).toBe(b.pMiss);
  });
});

describe('properties (fast-check)', () => {
  const fast = { ...defaultConfig, samples: 400 };

  it('more delay never lowers P(miss)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -3, max: 40 }),
        fc.integer({ min: 0, max: 20 }),
        fc.integer({ min: 0, max: 40 }),
        fc.integer({ min: 50, max: 5000 }),
        (d, extra, staleMin, vis) => {
          const mk = (delay: number) =>
            assessRisk(
              baseInput({
                leg1Reports: [{ at: T0 - min(staleMin), delayMin: delay }],
                visibilityM: vis,
              }),
              fast,
            );
          expect(mk(d + extra).pMiss).toBeGreaterThanOrEqual(mk(d).pMiss);
        },
      ),
      { numRuns: 60 },
    );
  });

  it('P(miss) is always a probability and the band is ordered', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -5, max: 60 }),
        fc.integer({ min: 0, max: 120 }),
        (d, stale) => {
          const r = assessRisk(
            baseInput({ leg1Reports: [{ at: T0 - min(stale), delayMin: d }] }),
            fast,
          );
          expect(r.pMiss).toBeGreaterThanOrEqual(0);
          expect(r.pMiss).toBeLessThanOrEqual(1);
          expect(r.slackP10Min).toBeLessThanOrEqual(r.slackP90Min);
        },
      ),
      { numRuns: 60 },
    );
  });

  it('a longer connection never raises P(miss)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 30 }),
        fc.integer({ min: 0, max: 30 }),
        (d, extraGap) => {
          const r1 = assessRisk(baseInput({ leg1Reports: [{ at: T0, delayMin: d }] }), fast);
          const r2 = assessRisk(
            baseInput({
              leg1Reports: [{ at: T0, delayMin: d }],
              leg2ScheduledDeparture: T0 + min(72 + extraGap),
            }),
            fast,
          );
          expect(r2.pMiss).toBeLessThanOrEqual(r1.pMiss);
        },
      ),
      { numRuns: 60 },
    );
  });

  it('staleness never narrows the spread', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 200 }), fc.integer({ min: 0, max: 200 }), (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const s1 = leg1Model(
          baseInput({ leg1Reports: [{ at: T0 - min(lo), delayMin: 3 }] }),
        ).sigmaMin;
        const s2 = leg1Model(
          baseInput({ leg1Reports: [{ at: T0 - min(hi), delayMin: 3 }] }),
        ).sigmaMin;
        expect(s2).toBeGreaterThanOrEqual(s1);
      }),
    );
  });
});
