import type { StationDto } from '@fogmode/shared';
import { CloudFog } from 'lucide-react';
import { useState } from 'react';
import { conditionText, useWeather, visibilityLabel } from '../lib/weather';
import { RouteMap } from './RouteMap';

/** A live board of visibility at major hubs across India, foggiest first. */
export function LineWeather({ stations }: { stations: StationDto[] }) {
  const weather = useWeather(stations);
  const [showAll, setShowAll] = useState(false);
  if (weather.isError || stations.length === 0) return null;
  const rows = [...(weather.data ?? [])].sort((a, b) => a.visibilityM - b.visibilityM);
  return (
    <section aria-labelledby="line-wx-h" className="mt-10 rounded-2xl bg-white/[0.03] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="line-wx-h" className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <CloudFog size={18} aria-hidden="true" /> Fog at major hubs right now
        </h3>
        <span className="text-xs text-haze">Live from Open-Meteo</span>
      </div>
      <RouteMap stops={stations.map((station) => ({ station }))} className="mt-3 h-80" />
      {weather.isPending ? (
        <div className="skeleton mt-3 h-40" aria-busy="true" aria-label="Loading weather" />
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
          {rows.slice(0, showAll ? rows.length : 12).map((w) => (
            <li key={w.code} className="flex items-baseline justify-between gap-2 text-sm">
              <span
                className="truncate text-haze"
                title={conditionText(w.weatherCode, w.visibilityM)}
              >
                {w.name}
              </span>
              <span
                className={`tnum shrink-0 font-medium ${
                  w.visibilityM < 500
                    ? 'text-watch'
                    : w.visibilityM < 1000
                      ? 'text-amber-200'
                      : 'text-ink'
                }`}
              >
                {visibilityLabel(w.visibilityM)} · {Math.round(w.tempC)}°
              </span>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 12 && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="mt-3 text-sm text-haze underline-offset-4 hover:text-ink hover:underline"
        >
          {showAll ? 'Show fewer' : `Show all ${rows.length} hubs`}
        </button>
      )}
    </section>
  );
}
