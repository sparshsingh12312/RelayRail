# RelayTrain — Know before you run.

**Honest connection-risk alerts for two-train journeys anywhere in India, built for the fog season.** Enter both trains;
RelayTrain turns late, patchy delay reports into a plain chance of missing your change, alerts you once at
the right moment, and hands you a concrete plan B.

- **Live app:** https://main.d2wrkiyyy4mi4c.amplifyapp.com (tap _Try a demo trip_)
- **Demo video:** _coming Sunday_
- **Writeup for judges:** [WRITEUP.md](WRITEUP.md)

<p align="center"><img src="docs/screenshots/04b-at-risk-top.png" width="300" alt="RelayTrain dashboard showing At risk"></p>

## Why

Every December and January, fog across the Indo-Gangetic plain makes trains run hours late. Delay
updates arrive late, in jumps, or stop altogether. If you have a tight change at New Delhi or Lucknow,
the question is simple: _should I run, or should I wait?_ RelayTrain answers it honestly, and says how sure
it is.

## How it decides

For every trip, every 2 minutes (and whenever you open it):

1. **Leg 1 arrival** is a right-skewed (shifted log-normal) distribution: mean = scheduled + last
   reported delay + fog drift; spread grows with **how stale** the last report is, with journey left to
   run, and with **fog** (visibility → factor 1.0 / 1.3 / 1.7 / 2.2).
2. **Transfer time** is triangular(min, usual, max) for the station, ×1.3 with luggage or elders.
3. **Leg 2 departure** = scheduled + 70% of any reported delay, never early.
4. **Monte Carlo**, 2,000 seeded samples: P(miss) = P(arrival + transfer > departure), plus the median
   slack and its 10–90% band.
5. **Alert policy** with hysteresis: WATCH ≥ 35% (in-app), AT RISK ≥ 60% (email + in-app, stand down
   only below 40%), ESCALATE once ≥ 85%, MISSED → plan B at once; max one routine email per 10 min;
   exactly one "safe again"; and a **patchy-data guard** that holds at WATCH when data is > 20 min old
   and P sits within ±5% of a threshold.
6. **Plan B**: the earliest later service with ≥ 80% chance, plus a backup.

All constants live in [`packages/engine/src/config.ts`](packages/engine/src/config.ts).

## Architecture (all in ap-southeast-2)

![Architecture](docs/architecture.png)

| Service                            | Role                                                                                                |
| ---------------------------------- | --------------------------------------------------------------------------------------------------- |
| **AWS Amplify Hosting**            | Serves the React web app (manual zip deploys).                                                      |
| **Amazon API Gateway (HTTP API)**  | Public API; CORS limited to the web origin; throttled.                                              |
| **AWS Lambda** ×3 (Node 22, arm64) | `api` (trips, sim, subscribe), `evaluator` (risk engine + alert policy), `fogFetcher` (Open-Meteo). |
| **Amazon EventBridge Scheduler**   | Runs `evaluator` every 2 min and `fogFetcher` every 30 min.                                         |
| **Amazon DynamoDB**                | One on-demand table: trips, delay reports, evaluations, alert state, fog cache (TTL).               |
| **Amazon SNS**                     | One alerts topic; each email subscription has a `tripId` filter policy.                             |
| **Amazon CloudWatch**              | Logs, a dashboard (evaluations, alerts sent, P(miss) per trip) and an alarm on Lambda errors.       |

Why Sydney and not Mumbai: our AWS project is locked to one Region (see [DECISIONS.md](DECISIONS.md)).

## Run it locally

Needs Node 22, pnpm (via corepack), and for deploys the AWS CLI v2 + CDK.

```bash
pnpm install
make test          # engine, api, data, shared unit + property tests
make dev           # web app on http://localhost:5173 against the deployed API
```

## Deploy

```bash
make deploy        # CDK: DynamoDB, Lambdas, HTTP API, Scheduler, SNS, CloudWatch, Amplify app
make deploy-web    # build the web app and publish it to Amplify Hosting
make destroy       # tear everything down (after judging only)
```

Set `AWS_PROFILE` / `PROFILE` if yours isn't `fogmode`.

## Tests

- `packages/engine`: 71 unit + property-based (fast-check) tests, 100% line coverage — monotonic in
  delay, staleness widens the spread, fog raises risk, no flapping, rate limit, one safe-again, midnight
  rollover, cancellations.
- `apps/api`: handler tests with a mocked AWS SDK, plus a full demo scenario against in-memory DynamoDB/SNS.
- `e2e`: Playwright against the live URL at phone size: MVP flow, missed connection, own trip, 404, API
  error, offline.

## Honest limits

- India has **no official public real-time train-status API**, and we do not scrape NTES/IRCTC. Train
  status comes from a `SimulatedProvider`; a documented `HttpProvider` stub shows where a licensed feed
  plugs in (`apps/api/src/provider.ts`).
- The **timetable is real** Indian Railways data from DataMeet (CC0, a 2016 snapshot, so some times may have changed); train running status is simulated because there is no public live feed.
- Fog is **real** (Open-Meteo visibility), except when the demo turns on simulated fog.

## Privacy

Emails are used only to send that trip's alerts through Amazon SNS. Every email has a one-tap
unsubscribe; deleting a trip removes the email and all its data. Trip data expires automatically.

## Credits and license

MIT — see [LICENSE](LICENSE). Third-party data, fonts and libraries: [CREDITS.md](CREDITS.md).
