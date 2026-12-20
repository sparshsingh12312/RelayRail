import { describe, expect, it } from 'vitest';
import {
  addDays,
  createTripSchema,
  istDate,
  istHHMM,
  istToEpoch,
  maskEmail,
  simSchema,
} from '../src';

describe('IST time helpers', () => {
  it('converts IST wall-clock to epoch and back', () => {
    const e = istToEpoch('2026-12-18', '18:25');
    expect(new Date(e).toISOString()).toBe('2026-12-18T12:55:00.000Z');
    expect(istHHMM(e)).toBe('18:25');
    expect(istDate(e)).toBe('2026-12-18');
  });

  it('handles the next-day offset and month rollover', () => {
    expect(istDate(istToEpoch('2026-12-31', '00:10', 1))).toBe('2027-01-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('an IST time just after midnight is still the IST date, not the UTC one', () => {
    const e = istToEpoch('2026-12-19', '00:15');
    expect(istDate(e)).toBe('2026-12-19');
    expect(new Date(e).toISOString().slice(0, 10)).toBe('2026-12-18');
  });

  it('masks emails', () => {
    expect(maskEmail('asha@example.com')).toBe('a***@example.com');
    expect(maskEmail('bad')).toBe('***');
  });
});

describe('schemas', () => {
  it('accepts a valid trip and defaults modifiers', () => {
    const r = createTripSchema.parse({
      leg1: { train: '12815', from: 'GZB', change: 'NDLS' },
      leg2: { train: '12005', to: 'PNP' },
    });
    expect(r.modifiers).toEqual({});
    expect(r.demo).toBe(false);
  });

  it('rejects bad emails and unknown keys', () => {
    const base = {
      leg1: { train: '12815', from: 'GZB', change: 'NDLS' },
      leg2: { train: '12005', to: 'PNP' },
    };
    expect(createTripSchema.safeParse({ ...base, email: 'nope' }).success).toBe(false);
    expect(createTripSchema.safeParse({ ...base, extra: 1 }).success).toBe(false);
  });

  it('validates sim actions', () => {
    expect(simSchema.parse({ action: 'delay', value: 15 })).toEqual({ action: 'delay', value: 15 });
    expect(simSchema.safeParse({ action: 'delay', value: 999 }).success).toBe(false);
    expect(simSchema.safeParse({ action: 'speed', value: 3 }).success).toBe(false);
    expect(simSchema.parse({ action: 'reset' })).toEqual({ action: 'reset' });
  });
});
