import { describe, expect, it } from 'vitest';
import { defaultConfig, fogFactor, fogLevel } from '../src';

describe('fog factor', () => {
  it.each([
    [5000, 1.0],
    [1000, 1.0],
    [999, 1.3],
    [500, 1.3],
    [499, 1.7],
    [200, 1.7],
    [199, 2.2],
    [0, 2.2],
  ])('visibility %i m → %f', (v, f) => {
    expect(fogFactor(v)).toBe(f);
  });

  it('unknown visibility counts as clear', () => {
    expect(fogFactor(null)).toBe(1);
    expect(fogFactor(undefined)).toBe(1);
    expect(fogFactor(Number.NaN)).toBe(1);
  });

  it('negative visibility falls through to the densest band', () => {
    expect(fogFactor(-5)).toBe(2.2);
    expect(fogFactor(-5, { ...defaultConfig, fogBands: [] })).toBe(1);
  });

  it('names fog levels', () => {
    expect(fogLevel(null)).toBe('CLEAR');
    expect(fogLevel(1200)).toBe('CLEAR');
    expect(fogLevel(700)).toBe('MIST');
    expect(fogLevel(300)).toBe('FOG');
    expect(fogLevel(80)).toBe('DENSE_FOG');
  });
});
