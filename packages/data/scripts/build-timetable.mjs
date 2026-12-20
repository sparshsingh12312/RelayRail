// Builds RelayTrain's all-India timetable from the DataMeet Indian Railways dataset (CC0):
// https://github.com/datameet/railways (stations.json and schedules.json, a 2016 snapshot).
//
// Usage, from packages/data:
//   node scripts/build-timetable.mjs <stations.json> <schedules.json>
// Writes:
//   src/generated/india.ts   compact text tables the API parses at start-up
// Then run scripts/web-stations.ts (see its header) to refresh the web app's station list.
//
// Keeps every regular train (five-digit numbers, no specials) and every stop at a station with
// coordinates. Station codes renamed since 2016 are mapped to today's codes.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [stationsPath, schedulesPath] = process.argv.slice(2);
if (!stationsPath || !schedulesPath) {
  console.error('usage: build-timetable.mjs <stations.json> <schedules.json>');
  process.exit(1);
}

/** Codes and names that changed after the 2016 snapshot. */
const RENAMED = {
  ALD: { code: 'PRYJ', name: 'Prayagraj Junction' },
  CSTM: { code: 'CSMT', name: 'Mumbai CSMT' },
  MGS: { code: 'DDU', name: 'Pt. Deen Dayal Upadhyaya Junction' },
  BCT: { code: 'MMCT', name: 'Mumbai Central' },
};
/** City names as they are used today (search on the web also matches the old ones). */
const MODERN = {
  Bangalore: 'Bengaluru',
  Trivandrum: 'Thiruvananthapuram',
  Vishakapatnam: 'Visakhapatnam',
  Visakapatnam: 'Visakhapatnam',
  Gurgaon: 'Gurugram',
  Mysore: 'Mysuru',
  Calicut: 'Kozhikode',
  Allahabad: 'Prayagraj',
};
const codeOf = (c) => RENAMED[c]?.code ?? c;

const titleCase = (s) =>
  s
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b([A-Za-z])([A-Za-z]*)/g, (_, a, b) => a.toUpperCase() + b.toLowerCase())
    .replace(/\b(Sf|Exp)\b/g, (m) => (m === 'Sf' ? 'SF' : 'Express'))
    .replace(/\bJn\b/g, 'Junction')
    .replace(/\bNewdelhi\b/g, 'New Delhi')
    .replace(/\b(Memu|Demu|Emu|Mmts|Ltt|Ac|Csmt|Cstm)\b/g, (m) => m.toUpperCase())
    .replace(
      /\b(Bangalore|Trivandrum|Vishakapatnam|Visakapatnam|Gurgaon|Mysore|Calicut|Allahabad)\b/g,
      (m) => MODERN[m],
    );

// ---------- stations
const features = JSON.parse(readFileSync(stationsPath, 'utf8')).features;
const stationMap = new Map();
for (const f of features) {
  const p = f.properties;
  if (!f.geometry || !p.code || p.code.startsWith('XX')) continue;
  const code = codeOf(p.code);
  if (stationMap.has(code)) continue;
  const [lon, lat] = f.geometry.coordinates;
  if (!(lat > 5 && lat < 38 && lon > 66 && lon < 99)) continue; // outside India: bad point
  stationMap.set(code, {
    code,
    name: RENAMED[p.code]?.name ?? titleCase(p.name ?? code),
    lat: Math.round(lat * 1e4) / 1e4,
    lon: Math.round(lon * 1e4) / 1e4,
    state: p.state ?? '',
    trains: 0,
  });
}

// ---------- trains
const rows = JSON.parse(readFileSync(schedulesPath, 'utf8'));
const byTrain = new Map();
for (const r of rows) {
  const code = codeOf(r.station_code);
  if (!stationMap.has(code)) continue;
  if (!/^[1-9]\d{4}$/.test(r.train_number)) continue; // skip specials and slip coaches
  if (!byTrain.has(r.train_number)) byTrain.set(r.train_number, []);
  byTrain.get(r.train_number).push({ ...r, code });
}
const hhmm = (t) => (t && /^\d\d:\d\d/.test(t) ? t.slice(0, 5) : null);
const mins = (t, day) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) + day * 1440;

const out = [];
let dropped = 0;
const why = { ends: 0, day: 0, gap: 0, mid: 0 };
for (const [num, list] of byTrain) {
  list.sort((a, b) => a.id - b.id);
  const seen = new Set();
  const timed = (s) => hhmm(s.arrival) || hhmm(s.departure);
  // Stations a train runs through without stopping are listed with no times: leave them out.
  const stops = list.filter(
    (s, i) =>
      (i === 0 || i === list.length - 1 || timed(s)) && !seen.has(s.code) && seen.add(s.code),
  );
  if (stops.length < 2) continue;
  const firstDay = stops[0].day;
  const built = stops.map((s, i) => ({
    station: s.code,
    arr: i === 0 ? null : hhmm(s.arrival),
    dep: i === stops.length - 1 ? null : hhmm(s.departure),
    day: Math.max(0, s.day - firstDay),
  }));
  for (const s of built.slice(1, -1)) {
    s.arr ??= s.dep;
    s.dep ??= s.arr;
  }
  if (built.some((s, i) => (i > 0 && !s.arr) || (i < built.length - 1 && !s.dep))) {
    why.ends++;
    dropped++;
    continue;
  }
  // Times must run forward. The dataset's day numbers are unreliable, so work the day out from the
  // clock alone: a stop whose time is earlier than the last one is on a later day.
  let last = -1;
  let day = 0;
  let ok = true;
  for (const s of built) {
    const first = s.arr ?? s.dep;
    while (mins(first, day) < last) day++;
    let bad = null;
    if (day > 6) bad = 'day';
    else if (last >= 0 && mins(first, day) - last > 20 * 60) bad = 'gap';
    s.day = day;
    if (s.arr && s.dep && mins(s.dep, day) < mins(s.arr, day)) bad = 'mid'; // leaves after midnight
    if (bad) {
      ok = false;
      why[bad]++;
    }
    last = mins(s.dep ?? s.arr, day);
  }
  if (!ok) {
    dropped++;
    continue;
  }
  for (const s of built) stationMap.get(s.station).trains++;
  out.push({ number: num, name: titleCase(list[0].train_name), stops: built });
}
out.sort((a, b) => a.number.localeCompare(b.number));

// Only stations some train stops at.
const stations = [...stationMap.values()]
  .filter((s) => s.trains > 0)
  .sort((a, b) => a.code.localeCompare(b.code));

// ---------- write
const clean = (s) => s.replace(/[|;,\n]/g, ' ');
const stationsTxt = stations
  .map((s) => [s.code, clean(s.name), s.lat, s.lon, clean(s.state), s.trains].join('|'))
  .join('\n');
const t4 = (t) => (t ? t.replace(':', '') : '');
const trainsTxt = out
  .map(
    (t) =>
      `${t.number}|${clean(t.name)}|` +
      t.stops.map((s) => [s.station, t4(s.arr), t4(s.dep), s.day || ''].join(',')).join(';'),
  )
  .join('\n');

const genDir = join(here, '../src/generated');
mkdirSync(genDir, { recursive: true });
writeFileSync(
  join(genDir, 'india.ts'),
  `// Generated by scripts/build-timetable.mjs from the DataMeet railways dataset (CC0,
// https://github.com/datameet/railways, 2016 snapshot). Do not edit by hand.
//
// STATIONS: code|name|lat|lon|state|trains stopping
// TRAINS:   number|name|stops, each stop "code,arr HHMM,dep HHMM,day" (day = days after origin)
export const STATIONS_TXT = ${JSON.stringify(stationsTxt)};
export const TRAINS_TXT = ${JSON.stringify(trainsTxt)};
`,
);
console.error(JSON.stringify(why));
console.error(
  `${out.length} trains (${dropped} dropped for bad times), ${stations.length} stations, ` +
    `${(trainsTxt.length / 1e6).toFixed(1)} MB of train text`,
);
