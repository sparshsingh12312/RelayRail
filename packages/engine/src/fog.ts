import { defaultConfig, type EngineConfig } from './config';

/** Visibility (m) → fog factor. Unknown visibility counts as clear. */
export function fogFactor(
  visibilityM: number | null | undefined,
  cfg: EngineConfig = defaultConfig,
): number {
  if (visibilityM == null || !Number.isFinite(visibilityM)) return 1;
  for (const band of cfg.fogBands) {
    if (visibilityM >= band.minVisibilityM) return band.factor;
  }
  return cfg.fogBands[cfg.fogBands.length - 1]?.factor ?? 1;
}

export type FogLevel = 'CLEAR' | 'MIST' | 'FOG' | 'DENSE_FOG';

export function fogLevel(visibilityM: number | null | undefined): FogLevel {
  if (visibilityM == null || visibilityM >= 1000) return 'CLEAR';
  if (visibilityM >= 500) return 'MIST';
  if (visibilityM >= 200) return 'FOG';
  return 'DENSE_FOG';
}
