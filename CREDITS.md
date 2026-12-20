# Credits

RelayTrain was written from scratch during Winter Hacks (17–20 Dec 2026). Everything below is someone
else's work that we use under its license. Thank you.

## Data

- **Weather / visibility:** [Open-Meteo.com](https://open-meteo.com/) Forecast API, hourly `visibility`.
  Licensed **CC BY 4.0**. Credited in the app footer.
- **Timetable:** real Indian Railways trains (numbers, names, stops and times) from the
  [DataMeet railways dataset](https://github.com/datameet/railways), released under **CC0**. It is a
  2016 snapshot, so some times may have changed. `packages/data/scripts/build-timetable.mjs` builds
  `src/generated/india.ts` from its `stations.json` and `schedules.json`: every regular train (4,601) and
  every station with coordinates that a train stops at (7,480).
- **Map tiles:** © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL), shown
  with **Leaflet** (BSD-2-Clause). Credited on the map.
- **Train running status:** simulated by our own `SimulatedProvider`. No NTES/IRCTC data, no scraping.

## Fonts and icons

- **Inter** by Rasmus Andersson, via `@fontsource-variable/inter` — SIL Open Font License 1.1.
- **Lucide** icons via `lucide-react` — ISC.

## Libraries (direct dependencies)

| Library                                          | Use                                    | License    |
| ------------------------------------------------ | -------------------------------------- | ---------- |
| React, React DOM                                 | UI                                     | MIT        |
| React Router                                     | routing                                | MIT        |
| TanStack Query                                   | data fetching / polling                | MIT        |
| Recharts                                         | "How it decides" chart                 | MIT        |
| Leaflet                                          | route map                              | BSD-2      |
| Motion                                           | intro and scroll animation             | MIT        |
| Tailwind CSS (+ `@tailwindcss/vite`)             | styling                                | MIT        |
| Vite, `@vitejs/plugin-react`                     | build                                  | MIT        |
| zod                                              | request validation                     | MIT        |
| AWS SDK for JavaScript v3 (DynamoDB, SNS)        | Lambda handlers                        | Apache-2.0 |
| AWS CDK (`aws-cdk-lib`, `constructs`, `aws-cdk`) | infrastructure as code                 | Apache-2.0 |
| esbuild, tsx                                     | bundling Lambdas, running CDK          | MIT        |
| TypeScript                                       | language                               | Apache-2.0 |
| Vitest, `@vitest/coverage-v8`                    | unit tests                             | MIT        |
| fast-check                                       | property-based tests                   | MIT        |
| aws-sdk-client-mock                              | mocking AWS SDK in tests               | MIT        |
| Playwright                                       | E2E tests, screenshots, demo recording | Apache-2.0 |
| ESLint, typescript-eslint, Prettier              | lint / format                          | MIT        |

Transitive dependencies (≈180 packages) are MIT, Apache-2.0, ISC, BSD-2/3-Clause, BlueOak-1.0.0,
MPL-2.0 (`lightningcss`, build-time only) and CC-BY-4.0 (`caniuse-lite`, build-time data). Run
`pnpm licenses list` for the full list.

## Platform

Amazon Web Services: API Gateway, Lambda, EventBridge Scheduler, DynamoDB, SNS, Amplify Hosting,
CloudWatch.

## AI tools

See [WRITEUP.md](WRITEUP.md#ai-tools-used).
