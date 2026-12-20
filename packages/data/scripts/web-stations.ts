// Writes apps/web/public/stations.json, the station list the web app searches, from this package
// so names, coordinates and hubs match the API exactly. Run from packages/data:
//   npx -y esbuild scripts/web-stations.ts --bundle --platform=node --log-level=warning | node
import { writeFileSync } from 'node:fs';
import { HUB_CODES, stations } from '../src';

const hub = new Set<string>(HUB_CODES);
writeFileSync(
  '../../apps/web/public/stations.json',
  JSON.stringify(
    stations.map((s) => [s.code, s.name, s.lat, s.lon, s.state, s.trains, hub.has(s.code) ? 1 : 0]),
  ),
);
console.error(`wrote ${stations.length} stations`);
