import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handler as api } from '../src/handlers/api';
import { handler as evaluator } from '../src/handlers/evaluator';
import { hubs } from '@fogmode/data';
import { currentVisibility, fetchFog, handler as fogFetcher } from '../src/handlers/fogFetcher';
import { HttpProvider, providerFromEnv, SimulatedProvider } from '../src/provider';
import { fakeAws } from './fakes';

vi.spyOn(console, 'log').mockImplementation(() => {});
vi.spyOn(console, 'error').mockImplementation(() => {});
vi.spyOn(console, 'warn').mockImplementation(() => {});
const aws = fakeAws();

function ev(
  routeKey: string,
  opts: { body?: unknown; id?: string; qs?: Record<string, string>; raw?: string } = {},
): APIGatewayProxyEventV2 {
  return {
    routeKey,
    pathParameters: opts.id ? { id: opts.id } : undefined,
    queryStringParameters: opts.qs,
    body: opts.raw ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
    isBase64Encoded: false,
  } as unknown as APIGatewayProxyEventV2;
}
const body = (r: { body?: string }) => JSON.parse(r.body ?? '{}');
const demo = {
  leg1: { train: '12815', from: 'GZB', change: 'NDLS' },
  leg2: { train: '12005', to: 'PNP' },
  demo: true,
};

describe('api handler', () => {
  beforeEach(() => aws.reset());

  it('GET /stations lists the major hubs', async () => {
    const r = await api(ev('GET /stations'));
    expect(r.statusCode).toBe(200);
    expect(body(r).stations.length).toBeGreaterThan(25);
    expect(body(r).stations.map((s: { code: string }) => s.code)).toContain('HWH');
  });

  it('GET /trains filters by from/to and validates codes', async () => {
    const r = await api(ev('GET /trains', { qs: { from: 'NDLS', to: 'PNP' } }));
    expect(body(r).trains.length).toBeGreaterThan(3);
    for (const t of body(r).trains) expect(t.stops).toHaveLength(2);
    const far = await api(ev('GET /trains', { qs: { from: 'HWH', to: 'NDLS' } }));
    expect(body(far).trains.map((t: { number: string }) => t.number)).toContain('12301');
    const one = await api(ev('GET /trains', { qs: { from: 'NDLS' } }));
    expect(one.statusCode).toBe(400);
    const bad = await api(ev('GET /trains', { qs: { from: 'nd' } }));
    expect(bad.statusCode).toBe(400);
    expect(body(bad).error.code).toBe('VALIDATION');
  });

  it('POST /trips creates a demo trip; GET returns the dashboard view', async () => {
    const c = await api(ev('POST /trips', { body: demo }));
    expect(c.statusCode).toBe(201);
    const id = body(c).trip.id;
    const g = await api(ev('GET /trips/{id}', { id }));
    expect(g.statusCode).toBe(200);
    expect(body(g)).toMatchObject({ level: 'SAFE', trip: { id, demo: true } });
    expect(body(g).sentence).toMatch(/You need/);
    const tl = await api(ev('GET /trips/{id}/timeline', { id }));
    expect(body(tl).evaluations.length).toBeGreaterThanOrEqual(1);
    expect(body(tl).thresholds.atRisk).toBe(0.6);
  });

  it('POST /trips rejects a wrong-direction leg and bad JSON', async () => {
    const r = await api(
      ev('POST /trips', {
        body: {
          leg1: { train: '12815', from: 'NDLS', change: 'GZB' },
          leg2: { train: '12005', to: 'PNP' },
        },
      }),
    );
    expect(r.statusCode).toBe(400);
    expect(body(r).error.code).toBe('NOT_ON_ROUTE');
    const j = await api(ev('POST /trips', { raw: '{nope' }));
    expect(body(j).error.code).toBe('BAD_JSON');
  });

  it('POST /trips rejects a leg 2 that does not start at the change station', async () => {
    const r = await api(
      ev('POST /trips', {
        body: {
          leg1: { train: '12815', from: 'GZB', change: 'NDLS' },
          leg2: { train: '11015', to: 'GKP' },
        },
      }),
    );
    expect(r.statusCode).toBe(400);
  });

  it('sim, evaluate, subscribe, unsubscribe and delete', async () => {
    const id = body(await api(ev('POST /trips', { body: demo }))).trip.id;
    const s = await api(ev('POST /trips/{id}/sim', { id, body: { action: 'delay', value: 15 } }));
    expect(body(s).level).toMatch(/AT_RISK|MISSED/);
    const e = await api(ev('POST /trips/{id}/evaluate', { id }));
    expect(e.statusCode).toBe(200);
    const sub = await api(
      ev('POST /trips/{id}/subscribe', { id, body: { email: 'ravi@example.com' } }),
    );
    expect(body(sub).trip).toMatchObject({ email: 'r***@example.com', emailStatus: 'pending' });
    const g = await api(ev('GET /trips/{id}', { id }));
    expect(body(g).trip.emailStatus).toBe('pending');
    const un = await api(ev('DELETE /trips/{id}/subscribe', { id }));
    expect(body(un).trip.email).toBeNull();
    const d = await api(ev('DELETE /trips/{id}', { id }));
    expect(d.statusCode).toBe(204);
    const gone = await api(ev('GET /trips/{id}', { id }));
    expect(gone.statusCode).toBe(404);
  });

  it('validates ids, sim actions and unknown routes', async () => {
    expect((await api(ev('GET /trips/{id}', { id: 'not-a-uuid' }))).statusCode).toBe(400);
    const id = body(await api(ev('POST /trips', { body: demo }))).trip.id;
    expect(
      (await api(ev('POST /trips/{id}/sim', { id, body: { action: 'teleport' } }))).statusCode,
    ).toBe(400);
    expect((await api(ev('GET /nope'))).statusCode).toBe(404);
  });

  it('hides internal errors behind a typed 500', async () => {
    const prev = process.env.TABLE_NAME;
    delete process.env.TABLE_NAME;
    const r = await api(ev('POST /trips', { body: demo }));
    process.env.TABLE_NAME = prev;
    expect(r.statusCode).toBe(500);
    expect(body(r)).toEqual({
      error: { code: 'INTERNAL', message: 'Something went wrong. Please retry.' },
    });
    expect(r.body).not.toMatch(/at .*\.ts/);
  });
});

describe('evaluator handler', () => {
  beforeEach(() => aws.reset());

  it('evaluates every active trip', async () => {
    await api(ev('POST /trips', { body: demo }));
    await api(ev('POST /trips', { body: demo }));
    const r = await evaluator();
    expect(r).toEqual({ evaluated: 2, failed: 0 });
  });
});

describe('fog fetcher', () => {
  beforeEach(() => aws.reset());
  const now = Date.UTC(2026, 11, 18, 0, 45); // 06:15 IST

  it('picks the current IST hour', () => {
    const loc = {
      hourly: { time: ['2026-12-18T05:00', '2026-12-18T06:00'], visibility: [900, 180.4] },
    };
    expect(currentVisibility(loc, now)).toBe(180);
    expect(currentVisibility({ hourly: { time: [], visibility: [] } }, now)).toBeNull();
    expect(currentVisibility({}, now)).toBeNull();
  });

  it('stores visibility for every station', async () => {
    const fake = vi.fn(async (url: string) => {
      const n = new URL(url).searchParams.get('latitude')!.split(',').length;
      return new Response(
        JSON.stringify(
          Array.from({ length: n }, () => ({
            hourly: { time: ['2026-12-18T06:00'], visibility: [150] },
          })),
        ),
      );
    });
    const r = await fetchFog(fake as unknown as typeof fetch, now);
    expect(r).toEqual({ stations: hubs.length, withData: hubs.length });
    expect(aws.table.get('FOG#NDLS|LATEST')?.visibilityM).toBe(150);
  });

  it('the Lambda entry point ignores the (event, context) arguments (regression)', async () => {
    const fake = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify([])));
    const call = fogFetcher as unknown as (e: unknown, c: unknown) => Promise<unknown>;
    await expect(call({}, { functionName: 'x' })).resolves.toEqual({
      stations: hubs.length,
      withData: 0,
    });
    fake.mockRestore();
  });

  it('fails loudly on an HTTP error', async () => {
    const fake = vi.fn(async () => new Response('x', { status: 503 }));
    await expect(fetchFog(fake as unknown as typeof fetch, now)).rejects.toThrow(/503/);
  });
});

describe('providers', () => {
  const trip = {
    leg1: { train: '12815', to: 'NDLS', scheduledArrival: 10_000_000 },
    sim: { silentUntil: null, trueDelayMin: 7, fogOverride: false, fogOnAt: null },
  } as never;

  it('SimulatedProvider reports every 5 min, not while silent, not after arrival', async () => {
    const p = new SimulatedProvider();
    expect(await p.poll(trip, undefined, 1000)).toEqual([{ at: 1000, delayMin: 7 }]);
    expect(await p.poll(trip, { at: 1000, delayMin: 7 }, 1000 + 60_000)).toEqual([]);
    const silent = { ...(trip as object), sim: { silentUntil: 9e9, trueDelayMin: 7 } } as never;
    expect(await p.poll(silent, undefined, 1000)).toEqual([]);
    expect(await p.poll(trip, { at: 99_000_000, delayMin: 0 }, 99_900_000)).toEqual([]);
  });

  it('HttpProvider maps a licensed feed response', async () => {
    const f = vi.fn(
      async () =>
        new Response(JSON.stringify({ delayMinutes: 12, reportedAt: '2026-12-18T12:00:00Z' })),
    );
    const p = new HttpProvider('https://feed.example', 'k', f as unknown as typeof fetch);
    const r = await p.poll(trip, undefined, 0);
    expect(r).toEqual([{ at: Date.parse('2026-12-18T12:00:00Z'), delayMin: 12 }]);
    expect(await p.poll(trip, { at: Date.parse('2026-12-18T12:00:00Z'), delayMin: 12 }, 0)).toEqual(
      [],
    );
    const bad = new HttpProvider(
      'https://feed.example',
      'k',
      (async () => new Response('', { status: 500 })) as unknown as typeof fetch,
    );
    expect(await bad.poll(trip, undefined, 0)).toEqual([]);
    const empty = new HttpProvider(
      'https://feed.example',
      'k',
      (async () => new Response('{}')) as unknown as typeof fetch,
    );
    expect(await empty.poll(trip, undefined, 0)).toEqual([]);
  });

  it('providerFromEnv defaults to the simulated feed', () => {
    expect(providerFromEnv({}).name).toBe('simulated');
    expect(providerFromEnv({ LIVE_FEED_URL: 'https://x', LIVE_FEED_KEY: 'k' }).name).toBe('http');
  });
});
