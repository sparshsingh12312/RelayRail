import { istHHMM, istToEpoch } from '@fogmode/shared';
import { describe, expect, it } from 'vitest';
import {
  DEMO_TRIP,
  HUB_CODES,
  hubs,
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

describe('all-India data integrity', () => {
  it('covers thousands of stations and trains with unique ids', () => {
    expect(stations.length).toBeGreaterThan(7000);
    expect(trains.length).toBeGreaterThan(4000);
    expect(new Set(trains.map((t) => t.number)).size).toBe(trains.length);
    expect(new Set(stations.map((s) => s.code)).size).toBe(stations.length);
  });

  it('uses today’s station codes and has every hub', () => {
    for (const c of ['PRYJ', 'CSMT', 'DDU', 'MMCT']) expect(stationByCode.has(c)).toBe(true);
    for (const c of ['ALD', 'CSTM', 'MGS', 'BCT']) expect(stationByCode.has(c)).toBe(false);
    expect(hubs).toHaveLength(HUB_CODES.length);
    for (const s of stations) {
      expect(s.lat).toBeGreaterThan(5);
      expect(s.lon).toBeGreaterThan(66);
    }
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
  it('finds trains between any two stations in India', () => {
    expect(trainsBetween('HWH', 'NDLS').map((t) => t.number)).toContain('12301');
    expect(trainsBetween('MAS', 'SBC').length).toBeGreaterThan(5);
    expect(trainsBetween('CSMT', 'PUNE').length).toBeGreaterThan(5);
    expect(trainsBetween('NDLS', 'HWH').map((t) => t.number)).not.toContain('12301');
  });

  it('finds trains between stations', () => {
    expect(trainsBetween('GZB', 'NDLS').map((t) => t.number)).toContain('12815');
    expect(trainsBetween('NDLS', 'NDLS')).toHaveLength(0);
    expect(trainsBetween('NDLS', 'PNP').length).toBeGreaterThanOrEqual(5);
  });

  it('resolves a leg to absolute IST times', () => {
    const l = resolveLeg('12815', 'GZB', 'NDLS', '2026-12-18');
    expect(istHHMM(l.scheduledDeparture)).toBe('16:30');
    expect(istHHMM(l.scheduledArrival)).toBe('17:00');
  });

  it('rejects unknown trains, stations and wrong directions', () => {
    expect(() => resolveLeg('11111', 'GZB', 'NDLS', '2026-12-18')).toThrow(TimetableError);
    expect(() => resolveLeg('12815', 'XXX', 'NDLS', '2026-12-18')).toThrow(/Unknown station/);
    expect(() => resolveLeg('12815', 'NDLS', 'GZB', '2026-12-18')).toThrow(/does not run/);
  });

  it('plans the demo trip with a 15-minute change', () => {
    const now = istToEpoch('2026-12-18', '17:00');
    const { leg1, leg2 } = planTrip(DEMO_TRIP.leg1, DEMO_TRIP.leg2, now);
    expect((leg2.scheduledDeparture - leg1.scheduledArrival) / 60000).toBe(15);
  });

  it('rolls Leg 1 to tomorrow when today’s train has gone', () => {
    const now = istToEpoch('2026-12-18', '20:00');
    const { leg1 } = planTrip(DEMO_TRIP.leg1, DEMO_TRIP.leg2, now);
    expect(leg1.scheduledDeparture).toBe(istToEpoch('2026-12-19', '16:30'));
  });

  it('handles a midnight rollover between legs', () => {
    const now = istToEpoch('2026-12-18', '12:00');
    const { leg1, leg2 } = planTrip(
      { train: '12018', from: 'GZB', change: 'NDLS' },
      { train: '11057', to: 'PNP' },
      now,
    );
    expect(istHHMM(leg1.scheduledArrival)).toBe('22:45');
    expect(leg2.scheduledDeparture).toBe(istToEpoch('2026-12-19', '04:30'));
  });

  it('a next-day arrival keeps its day offset', () => {
    const l = resolveLeg('12566', 'LKO', 'GKP', '2026-12-18');
    expect(l.scheduledArrival).toBe(istToEpoch('2026-12-19', '02:45'));
  });

  it('lists later services for plan B, sorted, excluding the booked train', () => {
    const after = istToEpoch('2026-12-18', '17:00');
    const l = laterServices('NDLS', 'PNP', after, '12005');
    expect(l[0]?.train).toBe('12425');
    expect(l.map((x) => x.train)).not.toContain('12005');
    for (let i = 1; i < l.length; i++)
      expect(l[i]!.scheduledDeparture).toBeGreaterThanOrEqual(l[i - 1]!.scheduledDeparture);
    expect(nextLeg2('12425', 'NDLS', 'PNP', after).train).toBe('12425');
  });
});
