# Progress

Live status of the plan (PROMPT 2 §8). Deadline: **Sun 20 Dec 2026, 18:00 IST** (form closes midnight).

## Now

- [x] §0 start-up (Fri 00:26 IST, ~65.5 h left). gh OK (sparshsingh12312), AWS profile `fogmode` OK in ap-southeast-2, MCP servers OK. Folder was empty: no prior history.
- [x] Monorepo scaffold, ESLint/Prettier, CI workflow
- [x] `packages/engine` (risk model, alert policy, plan B) — 71 tests, 100% line coverage
- [x] `packages/shared` (zod schemas, DTOs, IST time helpers), `packages/data` (12 stations, 21 sample trains)
- [ ] CDK stack + API + evaluator + fog fetcher deployed to ap-southeast-2
- [ ] Web app
- [ ] Amplify deploy + exit check

## Final checklist (§11)

- [ ] Public repo, MIT license, CREDITS.md complete, all commits after 17 Dec 08:00 IST, gitleaks clean, tag v1.0.0
- [ ] CI green on main; engine coverage ≥ 90%; Playwright E2E green on the live URL
- [ ] Live URL works on a phone; Lighthouse accessibility ≥ 95; first-time-user test passed
- [ ] EventBridge Scheduler, Lambda, DynamoDB, SNS, API Gateway, Amplify and CloudWatch all deployed and visible in the video
- [ ] Video < 3:00, on YouTube as public or unlisted, plays signed out, follows the order what / who / AWS
- [ ] WRITEUP.md complete, AI tools listed, linked from README
- [ ] SUBMISSION.md ready to paste
- [ ] AWS budget alarm active; resources left running; `make destroy` documented and not run
