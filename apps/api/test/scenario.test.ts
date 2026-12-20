import { istToEpoch } from '@fogmode/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SimulatedProvider } from '../src/provider';
import * as svc from '../src/service';
import { fakeAws } from './fakes';

vi.spyOn(console, 'log').mockImplementation(() => {});
const aws = fakeAws();

/** A controllable real clock. */
function clock(start: number) {
  let t = start;
  return { now: () => t, tick: (ms: number) => (t += ms) };
}
const MIN = 60_000;

describe('demo scenario end to end (in-memory AWS)', () => {
  beforeEach(() => aws.reset());

  it('delay → silence (no false alarm) → fog → AT RISK email with plan B → clear → one safe-again', async () => {
    const c = clock(istToEpoch('2026-12-18', '11:00'));
    const deps = { provider: new SimulatedProvider(), realNow: c.now };
    const trip = await svc.createTrip(
      {
        leg1: { train: '12815', from: 'GZB', change: 'NDLS' },
        leg2: { train: '12005', to: 'PNP' },
        email: 'asha@example.com',
        modifiers: {},
        demo: true,
      },
      deps,
    );
    expect(trip.email).toBe('a***@example.com');
    const id = trip.id;
    let v = await svc.evaluateTrip(id, deps, { force: true });
    expect(v.level).toBe('SAFE');
    const steps: string[] = [`start ${v.level} ${v.percent}%`];

    v = await svc.applySim(id, { action: 'delay', value: 5 }, deps);
    steps.push(`+5 ${v.level} ${v.percent}% slack=${v.slackMedianMin.toFixed(1)} ${v.sentence}`);
    expect(v.percent).toBeGreaterThan(10);

    v = await svc.applySim(id, { action: 'silent', value: 30 }, deps);
    for (let i = 0; i < 5; i++) {
      c.tick(4 * MIN);
      v = await svc.evaluateTrip(id, deps, { force: true });
    }
    steps.push(
      `silent ${v.level} ${v.percent}% stale=${Math.round(v.stalenessMin)} patchy=${v.patchy}`,
    );
    expect(v.stalenessMin).toBeGreaterThanOrEqual(20);
    expect(aws.published.filter((p) => /AT RISK/.test(p.subject))).toHaveLength(0);

    await svc.applySim(id, { action: 'silent', value: 0 }, deps);
    v = await svc.applySim(id, { action: 'fog', value: true }, deps);
    for (let i = 0; i < 3 && v.level !== 'AT_RISK'; i++) {
      c.tick(5 * MIN);
      v = await svc.evaluateTrip(id, deps, { force: true });
    }
    steps.push(
      `fog ${v.level} ${v.percent}% stale=${Math.round(v.stalenessMin)} delay=${v.lastDelayMin} slack=${v.slackMedianMin.toFixed(1)}`,
    );
    expect(v.level).toBe('AT_RISK');
    const atRisk = aws.published.find((p) => /AT RISK/.test(p.subject));
    expect(atRisk?.message).toMatch(/Plan B: .* \(12425\)/);
    expect(atRisk?.tripId).toBe(id);
    expect(v.planB.recommended?.train).toBe('12425');

    await svc.applySim(id, { action: 'clear' }, deps);
    c.tick(1 * MIN);
    v = await svc.evaluateTrip(id, deps, { force: true });
    steps.push(`clear ${v.level} ${v.percent}%`);
    expect(v.level).toBe('SAFE');
    expect(aws.published.filter((p) => /safe again/.test(p.subject))).toHaveLength(1);

    const tl = await svc.getTimeline(id);
    expect(tl.evaluations.length).toBeGreaterThan(5);
    expect(tl.evaluations.some((e) => e.notifications.includes('AT_RISK'))).toBe(true);
  });

  it('a 40-minute delay is a certain miss: MISSED email with plan B at once', async () => {
    const c = clock(istToEpoch('2026-12-18', '11:00'));
    const deps = { provider: new SimulatedProvider(), realNow: c.now };
    const trip = await svc.createTrip(
      {
        leg1: { train: '12815', from: 'GZB', change: 'NDLS' },
        leg2: { train: '12005', to: 'PNP' },
        email: 'a@b.co',
        modifiers: {},
        demo: true,
      },
      deps,
    );
    const v = await svc.applySim(trip.id, { action: 'delay', value: 40 }, deps);
    expect(v.level).toBe('MISSED');
    expect(v.percent).toBe(100);
    expect(aws.published.map((p) => p.subject)).toEqual([
      'RelayTrain: Connection missed: here is your plan B',
    ]);
  });

  it('reset restores a clean SAFE trip; speed ×10 runs the clock faster', async () => {
    const c = clock(istToEpoch('2026-12-18', '11:00'));
    const deps = { provider: new SimulatedProvider(), realNow: c.now };
    const trip = await svc.createTrip(
      {
        leg1: { train: '12815', from: 'GZB', change: 'NDLS' },
        leg2: { train: '12005', to: 'PNP' },
        modifiers: {},
        demo: true,
      },
      deps,
    );
    await svc.applySim(trip.id, { action: 'delay', value: 15 }, deps);
    let v = await svc.applySim(trip.id, { action: 'reset' }, deps);
    expect(v.level).toBe('SAFE');
    expect(v.lastDelayMin).toBe(0);
    const before = v.now;
    await svc.applySim(trip.id, { action: 'speed', value: 10 }, deps);
    c.tick(MIN);
    v = await svc.evaluateTrip(trip.id, deps, { force: true });
    expect(v.now - before).toBeCloseTo(10 * MIN, -3);
    v = await svc.applySim(trip.id, { action: 'advance', value: 5 }, deps);
    expect(v.now - before).toBeGreaterThanOrEqual(15 * MIN);
  });
});

describe('weather for any station in India', () => {
  beforeEach(() => aws.reset());

  it('fetches live visibility on demand for a change station outside the scheduled hubs', async () => {
    const c = clock(istToEpoch('2026-12-18', '11:00'));
    const fetchFog = vi.fn(async () => 350);
    const deps = { provider: new SimulatedProvider(), realNow: c.now, fetchFog };
    const trip = await svc.createTrip(
      {
        leg1: { train: '12815', from: 'GZB', change: 'NDLS' },
        leg2: { train: '12005', to: 'PNP' },
        modifiers: {},
        demo: true,
      },
      deps,
    );
    const v = await svc.getTripView(trip.id, deps);
    expect(v.fog).toMatchObject({ station: 'NDLS', visibilityM: 350, source: 'open-meteo' });
    const calls = fetchFog.mock.calls.length;
    await svc.getTripView(trip.id, deps); // a fresh reading is not fetched again
    expect(fetchFog.mock.calls.length).toBe(calls);
  });

  it('falls back to "unavailable" when the on-demand fetch fails', async () => {
    const c = clock(istToEpoch('2026-12-18', '11:00'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchFog = vi.fn(async () => {
      throw new Error('timeout');
    });
    const deps = { provider: new SimulatedProvider(), realNow: c.now, fetchFog };
    const trip = await svc.createTrip(
      {
        leg1: { train: '12815', from: 'GZB', change: 'NDLS' },
        leg2: { train: '12005', to: 'PNP' },
        modifiers: {},
        demo: true,
      },
      deps,
    );
    const v = await svc.getTripView(trip.id, deps);
    expect(v.fog.source).toBe('unavailable');
  });
});
