import type { StationDto } from '@fogmode/shared';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  Moon,
  Sun,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import {
  conditionText,
  useWeather,
  visibilityLabel,
  worstAhead,
  type StationWeather,
} from '../lib/weather';

function iconFor(w: StationWeather): LucideIcon {
  const c = w.weatherCode;
  if (c === 45 || c === 48 || w.visibilityM < 1000) return CloudFog;
  if (c === 0) return w.isDay ? Sun : Moon;
  if (c <= 2) return w.isDay ? CloudSun : CloudMoon;
  if (c === 3) return Cloud;
  if (c <= 57) return CloudDrizzle;
  if (c <= 67 || (c >= 80 && c <= 82)) return CloudRain;
  if (c <= 77) return CloudSnow;
  return CloudLightning;
}

/** Bar height for a visibility reading: 10 km or more is full height, fog sits near the floor. */
function barHeight(m: number): number {
  return Math.max(8, Math.min(100, (Math.log10(Math.max(m, 50)) - 1.7) * 43));
}

function barColor(m: number): string {
  if (m < 200) return 'bg-missed';
  if (m < 500) return 'bg-watch';
  if (m < 1000) return 'bg-amber-200/70';
  return 'bg-white/25';
}

function StationRow({ w, role, isChange }: { w: StationWeather; role: string; isChange: boolean }) {
  const Icon = iconFor(w);
  const worst = worstAhead(w);
  return (
    <li
      className={`rounded-xl p-3 ${isChange ? 'bg-white/[0.06] ring-1 ring-amber-300/30' : 'bg-white/[0.03]'}`}
    >
      <div className="flex items-center gap-3">
        <Icon
          size={26}
          aria-hidden="true"
          className={w.visibilityM < 1000 ? 'text-amber-200' : 'text-haze'}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-ink">{w.name}</p>
          <p className="text-xs text-haze">
            {role} · {conditionText(w.weatherCode, w.visibilityM)}
          </p>
        </div>
        <div className="text-right">
          <p className="tnum text-lg font-semibold text-ink">{Math.round(w.tempC)}°</p>
          <p className="tnum text-xs text-haze">{visibilityLabel(w.visibilityM)}</p>
        </div>
      </div>
      <div className="mt-3 flex items-end gap-3">
        <div
          className="flex h-9 flex-1 items-end gap-1"
          role="img"
          aria-label={`Visibility over the next hours: ${w.outlook
            .map((o) => `${o.time} ${visibilityLabel(o.visibilityM)}`)
            .join(', ')}`}
        >
          {w.outlook.map((o) => (
            <div key={o.time} className="flex flex-1 flex-col items-center gap-1">
              <div
                className={`w-full rounded-sm ${barColor(o.visibilityM)}`}
                style={{ height: `${barHeight(o.visibilityM) * 0.26}px` }}
                title={`${o.time}: ${visibilityLabel(o.visibilityM)}`}
              />
            </div>
          ))}
        </div>
        <div className="flex shrink-0 gap-3 text-xs text-haze">
          <span className="tnum flex items-center gap-1">
            <Droplets size={13} aria-hidden="true" /> {w.humidity}%
          </span>
          <span className="tnum flex items-center gap-1">
            <Wind size={13} aria-hidden="true" /> {Math.round(w.windKmh)} km/h
          </span>
        </div>
      </div>
      <div className="tnum mt-1 flex justify-between text-[10px] text-haze/80">
        <span>{w.outlook[0]?.time}</span>
        <span>{w.outlook[w.outlook.length - 1]?.time}</span>
      </div>
      {worst && (
        <p className="mt-2 rounded-lg bg-watch/10 px-2.5 py-1.5 text-xs text-amber-200">
          Fog likely: visibility may drop to {visibilityLabel(worst.visibilityM)} by {worst.time}.
        </p>
      )}
    </li>
  );
}

/**
 * Live weather at every station of the trip: conditions now, and where visibility is heading over
 * the next few hours (low visibility is what slows trains down in winter).
 */
export function WeatherCard({
  stations,
  changeCode,
}: {
  stations: { station: StationDto; role: string }[];
  changeCode: string;
}) {
  const weather = useWeather(stations.map((s) => s.station));
  return (
    <section aria-labelledby="wx-h" className="rounded-2xl bg-white/[0.04] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="wx-h" className="text-[15px] font-semibold text-ink">
          Weather on your route
        </h2>
        <span className="text-xs text-haze">Live, next 6 hours</span>
      </div>
      {weather.isPending && (
        <div className="mt-3 space-y-2" aria-busy="true" aria-label="Loading weather">
          {stations.map((s) => (
            <div key={s.station.code} className="skeleton h-24" />
          ))}
        </div>
      )}
      {weather.isError && (
        <p className="mt-3 text-sm text-haze">
          Live weather isn't reachable right now.{' '}
          <button
            type="button"
            className="underline underline-offset-4 hover:text-ink"
            onClick={() => weather.refetch()}
          >
            Try again
          </button>
        </p>
      )}
      {weather.data && (
        <ul className="mt-3 space-y-2">
          {weather.data.map((w, i) => (
            <StationRow
              key={w.code}
              w={w}
              role={stations[i]!.role}
              isChange={w.code === changeCode}
            />
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-haze">
        Weather data by{' '}
        <a
          className="underline underline-offset-2"
          href="https://open-meteo.com/"
          target="_blank"
          rel="noreferrer"
        >
          Open-Meteo.com
        </a>
        . Visibility at the change station also feeds your risk.
      </p>
    </section>
  );
}
