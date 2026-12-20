import { stations } from '@fogmode/data';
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

/** Runs every 30 minutes (EventBridge Scheduler). Lambda passes (event, context): ignore both. */
export const handler = async (): Promise<{ stations: number; withData: number }> => fetchFog();

/** One Open-Meteo call for all stations, cached in DynamoDB for 2 h. */
export async function fetchFog(
  fetchImpl: typeof fetch = fetch,
  now: number = Date.now(),
): Promise<{ stations: number; withData: number }> {
  const url = new URL(OPEN_METEO);
  url.searchParams.set('latitude', stations.map((s) => s.lat).join(','));
  url.searchParams.set('longitude', stations.map((s) => s.lon).join(','));
  url.searchParams.set('hourly', 'visibility');
  url.searchParams.set('timezone', 'Asia/Kolkata');
  url.searchParams.set('forecast_days', '2');
  const res = await fetchImpl(url.toString(), { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const body = (await res.json()) as OpenMeteoLocation | OpenMeteoLocation[];
  const list = Array.isArray(body) ? body : [body];
  let withData = 0;
  for (const [i, s] of stations.entries()) {
    const v = list[i] ? currentVisibility(list[i]!, now) : null;
    if (v != null) withData++;
    await putFog({ station: s.code, visibilityM: v, fetchedAt: now });
  }
  console.log(JSON.stringify({ msg: 'fog fetched', stations: stations.length, withData }));
  return { stations: stations.length, withData };
}
