import { describe, expect, it } from 'vitest';
import { explain, percent, planB, assessRisk } from '../src';
import { T0, baseInput, min } from './helpers';

describe('plan B', () => {
  const late = baseInput({ leg1Reports: [{ at: T0, delayMin: 15 }] });
  const { leg2ScheduledDeparture: _a, ...base } = late;

  it('recommends the earliest later service with ≥80% chance, plus a backup', () => {
    const r = planB(base, [
      { id: 'A', departure: T0 + min(72) },
      { id: 'B', departure: T0 + min(80) },
      { id: 'C', departure: T0 + min(100) },
      { id: 'D', departure: T0 + min(130) },
    ]);
    expect(r.recommended?.id).toBe('C');
    expect(r.recommended!.pMake).toBeGreaterThanOrEqual(0.8);
    expect(r.backup?.id).toBe('D');
    expect(r.considered.map((c) => c.id)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('skips cancelled and already-departed services', () => {
    const r = planB(base, [
      { id: 'gone', departure: T0 - min(5) },
      { id: 'X', departure: T0 + min(120), cancelled: true },
      { id: 'Y', departure: T0 + min(140) },
    ]);
    expect(r.considered.map((c) => c.id)).toEqual(['Y']);
    expect(r.recommended?.id).toBe('Y');
    expect(r.backup).toBeNull();
  });

  it('with no confident option, offers the best of the rest as a backup', () => {
    const r = planB(base, [
      { id: 'A', departure: T0 + min(74) },
      { id: 'B', departure: T0 + min(82) },
    ]);
    expect(r.recommended).toBeNull();
    expect(r.backup?.id).toBe('B');
  });

  it('considers a delayed later service', () => {
    const r = planB(base, [{ id: 'L', departure: T0 + min(76), delayMin: 30 }]);
    expect(r.recommended?.id).toBe('L');
  });
});

describe('explain', () => {
  it('writes one plain sentence with need vs have', () => {
    const r = assessRisk(baseInput({ leg1Reports: [{ at: T0, delayMin: 5 }] }));
    expect(explain(r, 'WATCH')).toMatch(
      /^You need ~\d+ min to change trains; you'll likely have \d+\.$/,
    );
  });

  it('writes a long wait in hours, not "1309" minutes (regression)', () => {
    const r = assessRisk(baseInput({ leg2ScheduledDeparture: T0 + min(22 * 60) }));
    expect(explain(r, 'SAFE')).toMatch(/you'll likely have about \d+ h( \d+ min)?\.$/);
  });

  it('explains certain misses', () => {
    expect(explain(assessRisk(baseInput({ leg1Cancelled: true })), 'MISSED')).toMatch(
      /first train is cancelled/,
    );
    expect(explain(assessRisk(baseInput({ leg2Cancelled: true })), 'MISSED')).toMatch(
      /onward train is cancelled/,
    );
    expect(
      explain(assessRisk(baseInput({ leg2ScheduledDeparture: T0 + min(10) })), 'MISSED'),
    ).toMatch(/leaves before/);
    expect(
      explain(assessRisk(baseInput({ leg1Reports: [{ at: T0, delayMin: 45 }] })), 'MISSED'),
    ).toMatch(/won't arrive in time/);
  });

  it('handles a negative gap', () => {
    const r = assessRisk(baseInput({ leg1Reports: [{ at: T0, delayMin: 14 }] }));
    expect(explain({ ...r, gapMedianMin: -2 }, 'AT_RISK')).toMatch(/after the onward one leaves/);
  });

  it('percent never shows 0 or 100 unless certain', () => {
    expect(percent(0)).toBe(1);
    expect(percent(1)).toBe(99);
    expect(percent(0.724)).toBe(72);
    expect(percent(1, true)).toBe(100);
  });
});
