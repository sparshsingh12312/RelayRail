# FOG MODE — Know before you run.

**One line:** FOG MODE tells a fog-season rail commuter, honestly and early, whether they'll make their
change between two trains, and what to take if they won't.

**The problem, in three lines**

1. Every December–January, fog over North India makes trains run hours late.
2. Commuters with a two-train journey (a tight change at New Delhi or Lucknow) have to guess: run, or wait?
3. Delay updates arrive late, in jumps, or stop altogether, so even the guess is built on stale data.

## Who it's for, and why this winter

A daily or weekend rail commuter in the fog belt with a tight connection: a student going home for the
winter break (Ghaziabad → New Delhi → Panipat), an office worker heading home at night (Kanpur → Lucknow
→ Gorakhpur). They'd use it this season because fog season _is_ this season: it's when the first train
is late, the updates go quiet, and a missed change means a cold platform at midnight.

## Links

- Demo video (under 3 min): _added Sunday_
- Live app: https://main.d2wrkiyyy4mi4c.amplifyapp.com (tap **Try a demo trip**)
- Code: https://github.com/sparshsingh12312/fog-mode (MIT)

## What it does

- **Trip setup in under 30 seconds.** Pick your first train and change station, then your onward
  train, with searchable pickers. Or tap **Try a demo trip**. Optional email, and a "luggage or
  travelling with elders" toggle.
- **Trip dashboard.** A connection-risk gauge (Safe / Watch / At risk / Missed) with the chance of
  missing in plain words — "65% chance you miss it" — and one sentence: "You need ~7 min to change
  trains; you'll likely have 5." A two-leg rail-line timeline (scheduled vs expected), a **freshness
  chip** that fades as the data ages, a **fog card** with live visibility at the change station, and a
  **plan B** card ("Next option: Haryana Link 90203 at 19:15, 100% chance you make it").
- **Smart alerts.** Email through Amazon SNS, plus in-app toasts and browser notifications.
- **Demo mode** (clearly labelled "simulated train feed"): add delay, cut the updates, roll in fog,
  slow the change, skip ahead, run the clock ×10, evaluate now, clear, reset. It makes the demo
  deterministic and shows how the engine handles patchy data.
- **How it decides.** A chart of the chance of missing over time, with the alert, stand-down and
  escalate thresholds drawn in, and a marker wherever an alert fired.

| Home                              | Updates gone quiet                            | At risk                                        |
| --------------------------------- | --------------------------------------------- | ---------------------------------------------- |
| ![](docs/screenshots/01-home.png) | ![](docs/screenshots/03-dashboard-silent.png) | ![](docs/screenshots/04-dashboard-at-risk.png) |

## How we decide when to alert, with patchy data

This is the hard part of the brief, and the core of FOG MODE (`packages/engine`, pure TypeScript).

- **Staleness-aware uncertainty.** Leg 1's arrival is a right-skewed (shifted log-normal)
  distribution. Its mean is the schedule plus the last reported delay plus fog drift (delays grow in
  fog). Its spread grows with _minutes since the last report_, with journey left to run, and with fog.
  So when updates stop, we don't pretend nothing changed: the uncertainty widens on screen.
- **Fog factor** from live visibility at the change station: ≥ 1 km 1.0, 500 m–1 km 1.3, 200–500 m
  1.7, < 200 m 2.2.
- **Transfer time** is triangular(fastest, usual, slowest) per station, ×1.3 with luggage or elders.
- **Leg 2** leaves at its schedule plus 70% of any reported delay, never early (partial relief).
- **Monte Carlo.** 2,000 seeded samples → P(miss), median slack, 10–90% band. A fixed seed makes it
  reproducible and provably monotone: more delay never lowers the risk (tested with fast-check).
- **Alert policy.** Watch at 35% (in-app); At risk at 60% (email + in-app) and only stand down below 40%
  (**hysteresis**, so it doesn't flap); escalate once at 85%; Missed → plan B immediately. **Rate
  limit**: at most one routine email per trip per 10 min. **Exactly one** "you're safe again".
- **Patchy-data guard.** If the data is more than 20 minutes old and the risk sits within ±5% of a
  threshold, we hold at Watch and say "Updates are patchy — we're keeping watch" instead of raising a
  false alarm.
- **Plan B.** Scan later onward trains from the change station; recommend the earliest with ≥ 80%
  chance of making it, plus a backup.

## Built on AWS

![Architecture](docs/architecture.png)

Everything runs in one Region, ap-southeast-2 (our AWS project is Region-locked).

- **Amazon EventBridge Scheduler** runs the evaluator every 2 minutes and the fog fetcher every 30.
- **AWS Lambda** (Node.js 22, arm64): `api` (trips, simulation, subscribe), `evaluator` (risk engine
  and alert policy for every active trip), `fogFetcher` (Open-Meteo visibility for all stations).
- **Amazon DynamoDB**: one on-demand single table with TTL — trips, delay reports, evaluations, alert
  state (with an optimistic lock so two evaluations never double-send), and the fog cache. A GSI lists
  active trips, which switch off 30 min after the onward train leaves.
- **Amazon SNS**: one alerts topic; each email subscription has a `tripId` filter policy, so people
  only get their own trip's alerts.
- **Amazon API Gateway** (HTTP API): CORS limited to the web origin, throttling on.
- **AWS Amplify Hosting** serves the web app.
- **Amazon CloudWatch**: structured logs, Embedded Metric Format metrics (evaluations, alerts by kind,
  P(miss) per trip), a dashboard and an alarm on Lambda errors.
  All of it is defined in AWS CDK v2 (`infra/`).

## Design and usability

- Mobile first at 375 px, tap targets ≥ 44 px, every main action within thumb reach.
- "Foggy night" palette (slate, mist overlays, amber for risk, green for safe, red for missed); text
  meets WCAG AA. Inter with tabular numbers for times. The status word is the largest thing on screen.
- Fog drifts across the screen, thicker as visibility drops; the freshness chip fades as data ages.
  Both respect `prefers-reduced-motion`.
- Plain language: "72% chance you miss it", never "P(miss)" outside the How it decides chart.
- Loading skeletons, error states with retry, a clear "trip no longer exists" page, an offline banner.
- **Lighthouse (mobile):** home 100 / 100 / 100 / 100 (performance, accessibility, best practices,
  SEO); dashboard 98 performance, 100 accessibility, 100 best practices.
- **First-time-user test:** _result added Saturday_.

## Testing

- **Engine:** 71 unit and property-based tests (fast-check), 100% line coverage, 98.7% branch.
- **API:** handler tests with a mocked AWS SDK, and the whole demo story against in-memory
  DynamoDB/SNS.
- **End to end:** Playwright against the live URL at phone size — the full MVP flow, a missed
  connection, setting up your own trip, an unknown trip, an API failure, and going offline.
- CI on GitHub Actions: lint, typecheck, tests, build.

## AI tools used

- **Claude Code** (Anthropic Claude model) wrote most of the code, tests, infrastructure and docs with
  us, driven by our spec.
- **MCP servers:** **AWS MCP Server** (AWS docs and inspecting deployed resources and logs),
  **Playwright MCP** / Playwright (UI checks, screenshots, demo recording), **Context7** (current
  library docs, e.g. CDK Scheduler constructs).

## Data and credits

- Visibility: **Open-Meteo.com** (CC BY 4.0), credited in the app.
- Timetable: our own **sample timetable**: real station names, invented trains and times.
- Libraries, fonts and icons with licenses: [CREDITS.md](CREDITS.md).

## Honest limits, and what's next

- India has no official public real-time train-status API, and we don't scrape NTES/IRCTC. The train
  feed is simulated; `HttpProvider` shows exactly where a licensed live feed plugs in.
- The timetable is illustrative.
- Next: a licensed live feed; SMS alerts through SNS (needs DLT registration in India); trips with
  more than two legs; Hindi throughout.

## Privacy

Emails are used only for that trip's SNS alerts. One-tap unsubscribe in every email and in the app;
deleting the trip deletes the email and all trip data; everything expires automatically.

## Team

**CommitClub**
