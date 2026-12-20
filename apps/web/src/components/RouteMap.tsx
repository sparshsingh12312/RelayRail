import type { StationDto } from '@fogmode/shared';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { conditionText, useWeather, visibilityLabel, type StationWeather } from '../lib/weather';

export interface MapStop {
  station: StationDto;
  /** Shown under the name, e.g. "Change". */
  role?: string;
}

function pinColor(w: StationWeather | undefined): string {
  if (!w) return '#94a3b8';
  if (w.visibilityM < 200) return '#ef4444';
  if (w.visibilityM < 500) return '#f59e0b';
  if (w.visibilityM < 1000) return '#fcd34d';
  return '#e2e8f0';
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function label(stop: MapStop, w: StationWeather | undefined): string {
  const name = `<strong>${escapeHtml(stop.station.name)}</strong>`;
  const role = stop.role ? `<span class="fm-pin-role">${escapeHtml(stop.role)}</span>` : '';
  const wx = w
    ? `<span class="fm-pin-wx">${conditionText(w.weatherCode, w.visibilityM)}, ${Math.round(
        w.tempC,
      )}°, ${visibilityLabel(w.visibilityM)}</span>`
    : '<span class="fm-pin-wx">Loading weather…</span>';
  return `${name}${role}${wx}`;
}

/**
 * OpenStreetMap with a pin at each station, coloured by live visibility, and the trip drawn as a
 * line when `route` is set. Tiles are darkened to sit in the page; labels show live weather.
 */
export function RouteMap({
  stops,
  route = false,
  highlight,
  className = 'h-72',
}: {
  stops: MapStop[];
  route?: boolean;
  highlight?: string;
  className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const weather = useWeather(stops.map((s) => s.station));

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, {
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: true,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
    m.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  const key = stops.map((s) => s.station.code).join(',');
  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g || stops.length === 0) return;
    g.clearLayers();
    const byCode = new Map((weather.data ?? []).map((w) => [w.code, w]));
    const pts = stops.map((s) => L.latLng(s.station.lat, s.station.lon));
    if (route && pts.length > 1) {
      L.polyline(pts, { color: '#0f172a', weight: 7, opacity: 0.55 }).addTo(g);
      L.polyline(pts, { color: '#fbbf24', weight: 3, dashArray: '8 8' }).addTo(g);
    }
    const byLon = [...stops].sort((a, b) => a.station.lon - b.station.lon);
    const side = (code: string): L.Direction => {
      if (code === byLon[0]!.station.code) return 'left';
      if (code === byLon[byLon.length - 1]!.station.code) return 'right';
      return 'bottom';
    };
    stops.forEach((s, i) => {
      const w = byCode.get(s.station.code);
      const dir = side(s.station.code);
      const strong = s.station.code === highlight;
      L.circleMarker(pts[i]!, {
        radius: strong ? 10 : 7,
        color: '#0f172a',
        weight: 2,
        fillColor: pinColor(w),
        fillOpacity: 1,
      })
        .bindTooltip(label(s, w), {
          permanent: route,
          direction: dir,
          className: 'fm-pin',
          offset: dir === 'left' ? [-10, 0] : dir === 'right' ? [10, 0] : [0, 10],
        })
        .addTo(g);
    });
    // Pixel padding leaves room for the labels without zooming far out on long routes.
    m.fitBounds(L.latLngBounds(pts).pad(0.05), {
      animate: false,
      padding: route ? [90, 50] : [20, 20],
      maxZoom: 11,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, route, highlight, weather.data]);

  return (
    <div
      ref={el}
      className={`fm-map relative z-0 overflow-hidden rounded-2xl ring-1 ring-white/10 ${className}`}
      role="img"
      aria-label={`Map of ${stops.map((s) => s.station.name).join(', ')} with live weather`}
    />
  );
}
