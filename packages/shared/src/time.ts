/** India has no DST: IST is always UTC+05:30. */
export const IST_OFFSET_MIN = 330;
export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;

/** Epoch ms for an IST wall-clock time on an IST service date. */
export function istToEpoch(serviceDate: string, hhmm: string, dayOffset = 0): number {
  const [y, m, d] = serviceDate.split('-').map(Number) as [number, number, number];
  const [hh, mm] = hhmm.split(':').map(Number) as [number, number];
  return Date.UTC(y, m - 1, d + dayOffset, hh, mm) - IST_OFFSET_MIN * MINUTE_MS;
}

/** IST calendar date (YYYY-MM-DD) for an epoch ms. */
export function istDate(epoch: number): string {
  return new Date(epoch + IST_OFFSET_MIN * MINUTE_MS).toISOString().slice(0, 10);
}

/** "HH:MM" IST for an epoch ms. */
export function istHHMM(epoch: number): string {
  return new Date(epoch + IST_OFFSET_MIN * MINUTE_MS).toISOString().slice(11, 16);
}

export function addDays(serviceDate: string, days: number): string {
  return istDate(istToEpoch(serviceDate, '12:00') + days * DAY_MS);
}

export function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!user || !domain) return '***';
  return `${user[0]}***@${domain}`;
}
