# RelayTrain (formerly FOG MODE) — notes for Claude sessions

**Know before you run.** Connection-risk alerts for two-train journeys in North India's fog season.
Hackathon: Winter Hacks (WeMakeDevs × AWS Builder Center). Deadline Sun 20 Dec 2026 18:00 IST.
To resume: read PROGRESS.md (status), DECISIONS.md (why), then continue from the first unchecked item.

## Commands

- `pnpm install` · `pnpm lint` · `pnpm typecheck` · `pnpm test` · `pnpm build`
- `make dev` (web against the deployed API) · `make deploy` (CDK) · `make deploy-web` (Amplify) · `make destroy` (do NOT run)
- PATH needs `~/.local/bin` (pnpm via corepack) and `/opt/homebrew/opt/node@22/bin`.

## Layout

- `packages/engine` pure TS risk engine: `risk.ts` (Monte Carlo P(miss)), `policy.ts` (alert state machine), `planb.ts`, constants in `config.ts`.
- `packages/shared` zod schemas, DTOs, IST time helpers. `packages/data` sample stations/trains + timetable resolver.
- `apps/api` Lambda handlers (`api`, `evaluator`, `fogFetcher`) + DynamoDB repo + SimulatedProvider.
- `infra` CDK v2 app. `apps/web` Vite + React. `e2e` Playwright.

## AWS

- Profile `fogmode`, Region **ap-southeast-2 only** (project is Region-locked; never create regional resources elsewhere).
- Signed in via `aws login --profile fogmode --region ap-southeast-2` (12 h credentials). Sign-in links expire in minutes: only start one when krishna is ready.
- Budget alert $5/month exists. CDK is bootstrapped. Prefer the AWS MCP server for docs and inspection.

## Conventions

- Conventional Commits, small and frequent, push hourly. Never force-push, amend pushed commits, or commit `.env`, `cdk.out`, account IDs, emails or keys. `npx -y gitleaks detect` before merging to main.
- Branch per milestone, PR, CI green, merge commit.
- Bugs: reproduce → logs → root cause → fix → regression test. Never skip a failing test.
