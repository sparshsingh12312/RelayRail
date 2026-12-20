import type { AlertLevel } from '@fogmode/shared';

const IST = 330 * 60_000;

/** "18:25" in IST, whatever the device timezone. */
export function hhmm(epoch: number): string {
  return new Date(epoch + IST).toISOString().slice(11, 16);
}

export function minutesLabel(min: number): string {
  const m = Math.round(min);
  if (m <= 0) return 'just now';
  if (m === 1) return '1 min ago';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min ago`;
}

/** A wait: "45 min" under two hours, "9 h 44 min" beyond. */
export function waitLabel(min: number): string {
  const m = Math.round(min);
  if (m < 120) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}

export function signedMin(min: number): string {
  const m = Math.round(min);
  if (m === 0) return 'on time';
  return m > 0 ? `${m} min late` : `${-m} min early`;
}

export const levelWord: Record<AlertLevel, string> = {
  SAFE: 'Safe',
  WATCH: 'Watch',
  AT_RISK: 'At risk',
  MISSED: 'Missed',
};

export const levelColor: Record<AlertLevel, string> = {
  SAFE: '#22C55E',
  WATCH: '#F59E0B',
  AT_RISK: '#F59E0B',
  MISSED: '#EF4444',
};

export const levelAdvice: Record<AlertLevel, string> = {
  SAFE: 'Relax. You should make your connection.',
  WATCH: "Keep an eye on it. We'll tell you if it gets worse.",
  AT_RISK: 'Be ready to move fast, or take plan B.',
  MISSED: 'Take plan B.',
};
