import { describe, expect, it } from 'vitest';
import { mulberry32, normal, quantile, triangularInv, triangularMedian } from '../src';

describe('random helpers', () => {
  it('mulberry32 is deterministic for a seed and in [0,1)', () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('normal() has mean ~0 and sd ~1', () => {
    const r = mulberry32(1);
    const xs = Array.from({ length: 20000 }, () => normal(r));
    const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length);
    expect(Math.abs(mean)).toBeLessThan(0.03);
    expect(Math.abs(sd - 1)).toBeLessThan(0.03);
  });

  it('normal() skips a zero draw', () => {
    const seq = [0, 0.5, 0.25];
    let i = 0;
    const r = (): number => seq[i++] ?? 0.5;
    expect(Number.isFinite(normal(r))).toBe(true);
  });

  it('triangularInv spans min..max and hits the mode at its CDF', () => {
    expect(triangularInv(0, 2, 5, 10)).toBe(2);
    expect(triangularInv(0.999999, 2, 5, 10)).toBeCloseTo(10, 1);
    expect(triangularInv(3 / 8, 2, 5, 10)).toBeCloseTo(5, 6);
    expect(triangularInv(0.5, 3, 3, 3)).toBe(3);
    expect(triangularMedian(0, 5, 10)).toBeCloseTo(5, 6);
  });

  it('quantile interpolates and handles empty arrays', () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([5], 0.9)).toBe(5);
    expect(Number.isNaN(quantile([], 0.5))).toBe(true);
  });
});
