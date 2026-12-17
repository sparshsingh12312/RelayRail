import type { FogDto } from '@fogmode/shared';
import { CloudFog } from 'lucide-react';

export function fogText(v: number | null): string {
  if (v == null) return 'No reading';
  if (v >= 1000) return 'Clear';
  if (v >= 500) return 'Mist';
  if (v >= 200) return 'Fog';
  return 'Dense fog';
}

export function FogCard({ fog, stationName }: { fog: FogDto; stationName: string }) {
  const v = fog.visibilityM;
  const label =
    v == null ? 'Visibility unavailable' : v >= 1000 ? `${(v / 1000).toFixed(1)} km` : `${v} m`;
  return (
    <section
      aria-labelledby="fog-h"
      className="flex items-center gap-4 rounded-2xl bg-white/[0.04] p-4"
    >
      <CloudFog
        size={28}
        aria-hidden="true"
        className={v != null && v < 500 ? 'text-ink' : 'text-haze'}
      />
      <div className="min-w-0 flex-1">
        <h2 id="fog-h" className="text-[15px] font-semibold text-ink">
          {fogText(v)} at {stationName}
        </h2>
        <p className="text-sm text-haze">
          {fog.source === 'simulated'
            ? 'Simulated fog (demo)'
            : fog.source === 'open-meteo'
              ? 'Live visibility from Open-Meteo'
              : 'Live visibility unavailable right now'}
        </p>
      </div>
      <span className="tnum text-xl font-semibold text-ink" data-testid="visibility">
        {label}
      </span>
    </section>
  );
}
