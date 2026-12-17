import { istHHMM, istToEpoch } from '@fogmode/shared';
import { describe, expect, it } from 'vitest';
import {
  DEMO_TRIP,
  laterServices,
  nextLeg2,
  planTrip,
  resolveLeg,
  stationByCode,
  stations,
  TimetableError,
  trains,
  trainsBetween,
} from '../src';

describe('sample data integrity', () => {
  it('has ~12 stations and ~20 trains with unique ids', () => {
    expect(stations.length).toBe(12);
    expect(trains.length).toBeGreaterThanOrEqual(20);
    expect(new Set(trains.map((t) => t.number)).size).toBe(trains.length);
  });

  it('every stop is a known station and times run forward', () => {
    for (const t of trains) {
      let last = -Infinity;
      for (const s of t.stops) {
        expect(stationByCode.has(s.station)).toBe(true);
        for (const hhmm of [s.arr, s.dep]) {
          if (!hhmm) continue;
          const e = istToEpoch('2026-12-18', hhmm, s.day);
          expect(e).toBeGreaterThanOrEqual(last);
          last = e;
        }
      }
    }
  });

  it('every transfer profile is ordered min ≤ mode ≤ max', () => {
    for (const s of stations) {
      expect(s.transfer.min).toBeLessThanOrEqual(s.transfer.mode);
      expect(s.transfer.mode).toBeLessThanOrEqual(s.transfer.max);
    }
  });
});

describe('timetable', () => {
  it('finds trains between stations', () => {
    expect(trainsBetween('GZB', 'NDLS').map((t) => t.number)).toContain('90101');
    expect(trainsBetween('NDLS', 'GZB')).toHaveLength(0);
    expect(trainsBetween('NDLS', 'PNP').length).toBeGreaterThanOrEqual(5);
  });

  it('resolves a leg to absolute IST times', () => {
    const l = resolveLeg('90101', 'GZB', 'NDLS', '2026-12-18');
    expect(istHHMM(l.scheduledDeparture)).toBe('17:40');
    expect(istHHMM(l.scheduledArrival)).toBe('18:25');
  });

  it('rejects unknown trains, stations and wrong directions', () => {
    expect(() => resolveLeg('11111', 'GZB', 'NDLS', '2026-12-18')).toThrow(TimetableError);
    expect(() => resolveLeg('90101', 'XXX', 'NDLS', '2026-12-18')).toThrow(/Unknown station/);
    expect(() => resolveLeg('90101', 'NDLS', 'GZB', '2026-12-18')).toThrow(/does not run/);
  });

  it('plans the demo trip with a 15-minute change', () => {
    const now = istToEpoch('2026-12-18', '17:00');
    const { leg1, leg2 } = planTrip(DEMO_TRIP.leg1, DEMO_TRIP.leg2, now);
    expect((leg2.scheduledDeparture - leg1.scheduledArrival) / 60000).toBe(15);
  });

  it('rolls Leg 1 to tomorrow when today’s train has gone', () => {
    const now = istToEpoch('2026-12-18', '20:00');
    const { leg1 } = planTrip(DEMO_TRIP.leg1, DEMO_TRIP.leg2, now);
    expect(leg1.scheduledDeparture).toBe(istToEpoch('2026-12-19', '17:40'));
  });

  it('handles a midnight rollover between legs', () => {
    const now = istToEpoch('2026-12-18', '12:00');
    const { leg1, leg2 } = planTrip(
      { train: '90107', from: 'GZB', change: 'NDLS' },
      { train: '90209', to: 'PNP' },
      now,
    );
    expect(istHHMM(leg1.scheduledArrival)).toBe('23:40');
    expect(leg2.scheduledDeparture).toBe(istToEpoch('2026-12-19', '00:10'));
  });

  it('a next-day arrival keeps its day offset', () => {
    const l = resolveLeg('90405', 'LKO', 'GKP', '2026-12-18');
    expect(l.scheduledArrival).toBe(istToEpoch('2026-12-19', '01:05'));
  });

  it('lists later services for plan B, sorted, excluding the booked train', () => {
    const after = istToEpoch('2026-12-18', '18:25');
    const l = laterServices('NDLS', 'PNP', after, '90201');
    expect(l[0]?.train).toBe('90203');
    expect(l.map((x) => x.train)).not.toContain('90201');
    for (let i = 1; i < l.length; i++)
      expect(l[i]!.scheduledDeparture).toBeGreaterThanOrEqual(l[i - 1]!.scheduledDeparture);
    expect(nextLeg2('90203', 'NDLS', 'PNP', after).train).toBe('90203');
  });
});
