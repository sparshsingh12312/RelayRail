import { addDays, DAY_MS, istDate, istToEpoch, type LegDto, type TrainDto } from '@fogmode/shared';
import { stationByCode } from './stations';
import { callsAt, trainByNumber, trains } from './trains';

export class TimetableError extends Error {
  constructor(
    public readonly code: 'UNKNOWN_TRAIN' | 'UNKNOWN_STATION' | 'NOT_ON_ROUTE' | 'BAD_CONNECTION',
    message: string,
  ) {
    super(message);
  }
}

function stopIndex(train: TrainDto, station: string): number {
  return train.stops.findIndex((s) => s.station === station);
}

/** Does the train run from `from` to `to` (in that order)? */
export function serves(train: TrainDto, from?: string, to?: string): boolean {
  const i = from ? stopIndex(train, from) : 0;
  const j = to ? stopIndex(train, to) : train.stops.length - 1;
  if (i < 0 || j < 0 || i >= j) return false;
  return (!from || train.stops[i]?.dep != null) && (!to || train.stops[j]?.arr != null);
}

export function trainsBetween(from?: string, to?: string): TrainDto[] {
  const pool = from
    ? (callsAt.get(from) ?? []).map((c) => c.train)
    : to
      ? (callsAt.get(to) ?? []).map((c) => c.train)
      : trains;
  return pool.filter((t) => serves(t, from, to));
}

/** Absolute times for one leg, given the train's origin service date (IST). */
export function resolveLeg(trainNo: string, from: string, to: string, originDate: string): LegDto {
  const train = trainByNumber.get(trainNo);
  if (!train) throw new TimetableError('UNKNOWN_TRAIN', `Unknown train ${trainNo}`);
  for (const code of [from, to]) {
    if (!stationByCode.has(code))
      throw new TimetableError('UNKNOWN_STATION', `Unknown station ${code}`);
  }
  if (!serves(train, from, to)) {
    throw new TimetableError('NOT_ON_ROUTE', `Train ${trainNo} does not run ${from} → ${to}`);
  }
  const a = train.stops[stopIndex(train, from)]!;
  const b = train.stops[stopIndex(train, to)]!;
  return {
    train: train.number,
    trainName: train.name,
    from,
    to,
    scheduledDeparture: istToEpoch(originDate, a.dep!, a.day),
    scheduledArrival: istToEpoch(originDate, b.arr!, b.day),
  };
}

/**
 * Plan a two-leg trip. Leg 1 runs on the first service whose departure is after `now`; Leg 2 runs
 * on the first service that leaves the change station after Leg 1 is due in, which handles the
 * midnight rollover (e.g. arrive 23:40, leave 00:10 the next day).
 */
export function planTrip(
  leg1: { train: string; from: string; change: string },
  leg2: { train: string; to: string },
  now: number,
): { leg1: LegDto; leg2: LegDto } {
  let date = istDate(now - DAY_MS);
  let l1 = resolveLeg(leg1.train, leg1.from, leg1.change, date);
  for (let i = 0; i < 3 && l1.scheduledDeparture <= now; i++) {
    date = addDays(date, 1);
    l1 = resolveLeg(leg1.train, leg1.from, leg1.change, date);
  }
  return { leg1: l1, leg2: nextLeg2(leg2.train, leg1.change, leg2.to, l1.scheduledArrival) };
}

/** The first run of a Leg 2 train that departs after `after`. */
export function nextLeg2(trainNo: string, from: string, to: string, after: number): LegDto {
  let date = istDate(after - DAY_MS);
  let l2 = resolveLeg(trainNo, from, to, date);
  for (let i = 0; i < 3 && l2.scheduledDeparture <= after; i++) {
    date = addDays(date, 1);
    l2 = resolveLeg(trainNo, from, to, date);
  }
  if (l2.scheduledDeparture - after > DAY_MS) {
    throw new TimetableError('BAD_CONNECTION', 'No onward run within a day');
  }
  return l2;
}

/** Later services from the change station to the destination, for plan B (next 12 hours). */
export function laterServices(from: string, to: string, after: number, exclude: string): LegDto[] {
  return trainsBetween(from, to)
    .filter((t) => t.number !== exclude)
    .map((t) => nextLeg2(t.number, from, to, after))
    .filter((l) => l.scheduledDeparture - after <= 12 * 3_600_000)
    .sort((a, b) => a.scheduledDeparture - b.scheduledDeparture);
}

/** The "Try a demo trip" journey: Ghaziabad → New Delhi → Panipat with a 15-minute change. */
export const DEMO_TRIP = {
  leg1: { train: '12815', from: 'GZB', change: 'NDLS' },
  leg2: { train: '12005', to: 'PNP' },
  /** Simulated clock starts 45 minutes before Leg 1 is due into New Delhi. */
  minutesBeforeArrival: 45,
} as const;
