// Builds src/trains.ts from the DataMeet Indian Railways dataset (CC0):
// https://github.com/datameet/railways (schedules.json).
// Usage: node scripts/build-timetable.mjs /path/to/schedules.json > src/trains.ts
// Keeps real trains that run between the corridor pairs RelayTrain covers, with only the stops at
// RelayTrain's 12 stations. Prayagraj appears as its old code ALD in the dataset.
import { readFileSync } from 'node:fs';

const OURS = [
  'NDLS',
  'GZB',
  'PNP',
  'UMB',
  'ALJN',
  'AGC',
  'MTJ',
  'CNB',
  'LKO',
  'GKP',
  'PRYJ',
  'BSB',
];
const ALIAS = { ALD: 'PRYJ', PRYJ: 'PRYJ' };
const PAIRS = [
  ['GZB', 'NDLS'],
  ['ALJN', 'NDLS'],
  ['AGC', 'NDLS'],
  ['MTJ', 'NDLS'],
  ['NDLS', 'PNP'],
  ['NDLS', 'UMB'],
  ['CNB', 'LKO'],
  ['PRYJ', 'LKO'],
  ['BSB', 'LKO'],
  ['LKO', 'GKP'],
];

const rows = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const byTrain = new Map();
for (const r of rows) {
  const code = ALIAS[r.station_code] ?? r.station_code;
  if (!OURS.includes(code)) continue;
  if (!byTrain.has(r.train_number)) byTrain.set(r.train_number, []);
  byTrain.get(r.train_number).push({ ...r, code });
}
const hhmm = (t) => (t && /^\d\d:\d\d/.test(t) ? t.slice(0, 5) : null);
const mins = (t, day) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) + day * 1440;
const titleCase = (s) =>
  s
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b([A-Za-z])([A-Za-z]*)/g, (_, a, b) => a.toUpperCase() + b.toLowerCase())
    .replace(/\b(Sf|Exp)\b/g, (m) => (m === 'Sf' ? 'SF' : 'Express'))
    .replace(/\bNewdelhi\b/g, 'New Delhi')
    .replace(/\bMemu\b/g, 'MEMU')
    .replace(/\bAc\b/g, 'AC')
    .replace(/\bEmu\b/g, 'EMU')
    .replace(/\bLtt\b/g, 'LTT');

const out = [];
for (const [num, list] of byTrain) {
  list.sort((a, b) => a.id - b.id);
  // One stop per station, in running order.
  const seen = new Set();
  const stops = list.filter((s) => !seen.has(s.code) && seen.add(s.code));
  if (stops.length < 2 || !/^[1-9]\d{4}$/.test(num)) continue; // skip specials and slip coaches
  const firstDay = stops[0].day;
  const built = stops.map((s, i) => ({
    station: s.code,
    arr: i === 0 ? null : hhmm(s.arrival),
    dep: i === stops.length - 1 ? null : hhmm(s.departure),
    day: s.day - firstDay,
  }));
  // Fill a missing time at an intermediate stop from its other time.
  for (const s of built.slice(1, -1)) {
    s.arr ??= s.dep;
    s.dep ??= s.arr;
  }
  if (built.some((s, i) => (i > 0 && !s.arr) || (i < built.length - 1 && !s.dep))) continue;
  // Times must run forward; fix the day where the data only rolls past midnight.
  let last = -1;
  let ok = true;
  for (const s of built) {
    for (const k of ['arr', 'dep']) {
      if (!s[k]) continue;
      let m = mins(s[k], s.day);
      if (m < last && k === 'dep' && mins(s[k], s.day + 1) - last < 120) {
        ok = false;
      }
      if (m < last) ok = false;
      last = m;
    }
  }
  if (!ok) continue;
  const serves = PAIRS.some(([a, b]) => {
    const i = built.findIndex((s) => s.station === a);
    const j = built.findIndex((s) => s.station === b);
    return i >= 0 && j > i;
  });
  if (!serves) continue;
  out.push({ number: num, name: titleCase(list[0].train_name), stops: built });
}
out.sort((a, b) => a.number.localeCompare(b.number));

const lines = out.map((t) => {
  const rowsTxt = t.stops
    .map(
      (s) =>
        `    [${[`'${s.station}'`, s.arr ? `'${s.arr}'` : 'null', s.dep ? `'${s.dep}'` : 'null', ...(s.day ? [s.day] : [])].join(', ')}],`,
    )
    .join('\n');
  return `  t('${t.number}', ${JSON.stringify(t.name).replace(/^"|"$/g, "'").replace(/\\"/g, '"')}, [\n${rowsTxt}\n  ]),`;
});

process.stdout.write(`import type { StopDto, TrainDto } from '@fogmode/shared';

/**
 * Real Indian Railways trains, built by scripts/build-timetable.mjs from the DataMeet railways
 * dataset (CC0, https://github.com/datameet/railways). Only stops at RelayTrain's stations are kept.
 * The dataset is a 2016 snapshot, so some times may have changed since. Times are IST; \`day\`
 * counts days after the first stop listed here.
 */
type Row = [station: string, arr: string | null, dep: string | null, day?: number];
const t = (number: string, name: string, rows: Row[]): TrainDto => ({
  number,
  name,
  stops: rows.map(([station, arr, dep, day]): StopDto => ({ station, arr, dep, day: day ?? 0 })),
});

export const trains: TrainDto[] = [
${lines.join('\n')}
];

export const trainByNumber = new Map(trains.map((tr) => [tr.number, tr]));
`);
console.error(`${out.length} trains`);
