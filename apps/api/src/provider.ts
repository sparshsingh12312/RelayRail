import type { DelayReportDto, TripDto } from '@fogmode/shared';
import { MIN, SIM_REPORT_EVERY_MIN, trueDelay } from './sim';

/**
 * Where live train running status comes from. India has no official public real-time train-status
 * API and we do not scrape NTES/IRCTC, so the default is a simulated feed. A licensed feed plugs in
 * by implementing this interface (see HttpProvider).
 */
export interface TrainStatusProvider {
  readonly name: string;
  /** New Leg 1 delay reports since `last`, as of `now` (simulated time for demo trips). */
  poll(trip: TripDto, last: DelayReportDto | undefined, now: number): Promise<DelayReportDto[]>;
}

/**
 * Deterministic simulated feed. It reports the train's "true" delay (injected delays plus time lost
 * in fog) every few simulated minutes, unless the feed has been told to go silent: then nothing
 * arrives until the silence ends, which is exactly the patchy data the engine must cope with.
 */
export class SimulatedProvider implements TrainStatusProvider {
  readonly name = 'simulated';

  async poll(
    trip: TripDto,
    last: DelayReportDto | undefined,
    now: number,
  ): Promise<DelayReportDto[]> {
    const s = trip.sim;
    if (s.silentUntil != null && now < s.silentUntil) return [];
    // Once the train is in, the feed stops.
    if (last && last.at > trip.leg1.scheduledArrival + last.delayMin * MIN) return [];
    if (last && now - last.at < SIM_REPORT_EVERY_MIN * MIN) return [];
    return [{ at: now, delayMin: Math.round(trueDelay(trip, now)) }];
  }
}

/**
 * Stub for a licensed live feed (e.g. a commercial rail-data API). Not wired up: it shows the shape
 * an integration needs. Configure with LIVE_FEED_URL and LIVE_FEED_KEY.
 */
export class HttpProvider implements TrainStatusProvider {
  readonly name = 'http';

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async poll(
    trip: TripDto,
    last: DelayReportDto | undefined,
    now: number,
  ): Promise<DelayReportDto[]> {
    const url = `${this.baseUrl}/trains/${trip.leg1.train}/status?station=${trip.leg1.to}`;
    const res = await this.fetchImpl(url, { headers: { authorization: `Bearer ${this.apiKey}` } });
    if (!res.ok) return [];
    const body = (await res.json()) as { delayMinutes?: number; reportedAt?: string };
    if (typeof body.delayMinutes !== 'number') return [];
    const at = body.reportedAt ? Date.parse(body.reportedAt) : now;
    if (last && at <= last.at) return [];
    return [{ at, delayMin: body.delayMinutes }];
  }
}

export function providerFromEnv(env: NodeJS.ProcessEnv = process.env): TrainStatusProvider {
  if (env.LIVE_FEED_URL && env.LIVE_FEED_KEY)
    return new HttpProvider(env.LIVE_FEED_URL, env.LIVE_FEED_KEY);
  return new SimulatedProvider();
}
