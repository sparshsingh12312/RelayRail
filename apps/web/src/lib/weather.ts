import type { StationDto } from '@fogmode/shared';
import { useQuery } from '@tanstack/react-query';

/**
 * Live weather straight from Open-Meteo's free forecast API (no key, CORS open). One request
 * covers every station asked for. The risk engine already reads visibility at the change station
 * on the server; this adds the rest of the picture for people: conditions along the whole trip and
 * where visibility is heading in the next few hours.
 */
const URL_BASE = 'https://api.open-meteo.com/v1/forecast';
const HOURS = 7;

export interface StationWeather {
  code: string;
  name: string;
  tempC: number;
  humidity: number;
  windKmh: number;
  weatherCode: number;
  isDay: boolean;
  visibilityM: number;
  /** Visibility for the next few hours, starting with the current hour. */
  outlook: { time: string; visibilityM: number }[];
}

interface OpenMeteoPoint {
  current: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    wind_speed_10m: number;
    weather_code: number;
    is_day: number;
    visibility: number;
  };
  hourly: { time: string[]; visibility: number[] };
}

export async function fetchWeather(stations: StationDto[]): Promise<StationWeather[]> {
  if (stations.length === 0) return [];
  const params = new URLSearchParams({
    latitude: stations.map((s) => s.lat.toFixed(4)).join(','),
    longitude: stations.map((s) => s.lon.toFixed(4)).join(','),
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,is_day,visibility',
    hourly: 'visibility',
    forecast_hours: String(HOURS + 1),
    past_hours: '1',
    timezone: 'Asia/Kolkata',
  });
  const res = await fetch(`${URL_BASE}?${params}`);
  if (!res.ok) throw new Error(`Weather service answered ${res.status}`);
  const body = (await res.json()) as OpenMeteoPoint | OpenMeteoPoint[];
  const points = Array.isArray(body) ? body : [body];
  return points.map((p, i) => {
    const s = stations[i]!;
    const hourNow = p.current.time.slice(0, 13);
    const from = Math.max(
      0,
      p.hourly.time.findIndex((t) => t.slice(0, 13) === hourNow),
    );
    return {
      code: s.code,
      name: s.name,
      tempC: p.current.temperature_2m,
      humidity: p.current.relative_humidity_2m,
      windKmh: p.current.wind_speed_10m,
      weatherCode: p.current.weather_code,
      isDay: p.current.is_day === 1,
      visibilityM: p.current.visibility,
      outlook: p.hourly.time.slice(from, from + HOURS).map((time, k) => ({
        time: time.slice(11, 16),
        visibilityM: p.hourly.visibility[from + k] ?? p.current.visibility,
      })),
    };
  });
}

/** Weather for these stations, refreshed every 10 minutes (Open-Meteo updates every 15). */
export function useWeather(stations: StationDto[]) {
  const codes = stations.map((s) => s.code).join(',');
  return useQuery({
    queryKey: ['weather', codes],
    queryFn: () => fetchWeather(stations),
    enabled: stations.length > 0,
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
    retry: 1,
  });
}

/** WMO weather codes in plain words. */
export function conditionText(code: number, visibilityM: number): string {
  if (code === 45 || code === 48 || visibilityM < 1000) {
    return visibilityM < 200 ? 'Dense fog' : visibilityM < 500 ? 'Fog' : 'Mist';
  }
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Showers';
  return 'Thunderstorm';
}

export function visibilityLabel(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(m >= 10_000 ? 0 : 1)} km` : `${Math.round(m)} m`;
}

/** The lowest visibility coming up, if it gets into fog territory. */
export function worstAhead(w: StationWeather): { time: string; visibilityM: number } | null {
  const ahead = w.outlook.slice(1);
  if (ahead.length === 0) return null;
  const worst = ahead.reduce((a, b) => (b.visibilityM < a.visibilityM ? b : a));
  return worst.visibilityM < 1000 && worst.visibilityM < w.visibilityM ? worst : null;
}
