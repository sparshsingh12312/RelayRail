import { hubs, stationByCode } from '@fogmode/data';
import type { StationDto } from '@fogmode/shared';
import { putFog } from '../db';

const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast';

interface OpenMeteoLocation {
  hourly?: { time?: string[]; visibility?: (number | null)[] };
}

/** Visibility for the current hour (IST) from an Open-Meteo hourly series. */
export function currentVisibility(loc: OpenMeteoLocation, now: number): number | null {
  const times = loc.hourly?.time ?? [];
  const vis = loc.hourly?.visibility ?? [];
  // Times come back in Asia/Kolkata local time: "2026-12-18T06:00".
  const hourIst = new Date(now + 330 * 60_000).toISOString().slice(0, 13) + ':00';
  const i = times.indexOf(hourIst);
  const v = i >= 0 ? vis[i] : undefined;
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null;
}

/** Current visibility (metres) at each station, from one Open-Meteo request. */
export async function fetchVisibility(
  list: Pick<StationDto, 'lat' | 'lon'>[],
  fetchImpl: typeof fetch = fetch,
  now: number = Date.now(),
  timeoutMs = 8000,
): Promise<(number | null)[]> {
  const url = new URL(OPEN_METEO);
  url.searchParams.set('latitude', list.map((s) => s.lat).join(','));
  url.searchParams.set('longitude', list.map((s) => s.lon).join(','));
  url.searchParams.set('hourly', 'visibility');
  url.searchParams.set('timezone', 'Asia/Kolkata');
  url.searchParams.set('forecast_days', '2');
  const res = await fetchImpl(url.toString(), { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const body = (await res.json()) as OpenMeteoLocation | OpenMeteoLocation[];
  const arr = Array.isArray(body) ? body : [body];
  return list.map((_, i) => (arr[i] ? currentVisibility(arr[i]!, now) : null));
}

/** Visibility at one station, fetched on demand (any station in India). */
export async function fetchStationFog(
  code: string,
  fetchImpl: typeof fetch = fetch,
  now: number = Date.now(),
): Promise<number | null> {
  const s = stationByCode.get(code);
  if (!s) return null;
  const [v] = await fetchVisibility([s], fetchImpl, now, 4000);
  return v ?? null;
}

/** Runs every 30 minutes (EventBridge Scheduler). Lambda passes (event, context): ignore both. */
export const handler = async (): Promise<{ stations: number; withData: number }> => fetchFog();

/**
 * Keeps fog fresh at the major hubs across India with one Open-Meteo call; other stations are
 * fetched when a trip needs them. Cached in DynamoDB for 2 h.
 */
export async function fetchFog(
  fetchImpl: typeof fetch = fetch,
  now: number = Date.now(),
): Promise<{ stations: number; withData: number }> {
  const vis = await fetchVisibility(hubs, fetchImpl, now);
  let withData = 0;
  for (const [i, s] of hubs.entries()) {
    const v = vis[i] ?? null;
    if (v != null) withData++;
    await putFog({ station: s.code, visibilityM: v, fetchedAt: now });
  }
  console.log(JSON.stringify({ msg: 'fog fetched', stations: hubs.length, withData }));
  return { stations: hubs.length, withData };
}
