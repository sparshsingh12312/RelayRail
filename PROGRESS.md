# Progress

Live status of the plan (PROMPT 2 §8). Deadline: **Sun 20 Dec 2026, 18:00 IST** (form closes midnight).

## Now

- [x] §0 start-up (Fri 00:26 IST, ~65.5 h left). gh OK (sparshsingh12312), AWS profile `fogmode` OK in ap-southeast-2, MCP servers OK. Folder was empty: no prior history.
- [x] Monorepo scaffold, ESLint/Prettier, CI workflow
- [x] `packages/engine` (risk model, alert policy, plan B) — 71 tests, 100% line coverage
- [x] `packages/shared` (zod schemas, DTOs, IST time helpers), `packages/data` (12 stations, 21 sample trains)
- [x] CDK stack + API + evaluator + fog fetcher deployed to ap-southeast-2 (Fri ~01:00 IST). All endpoints curl-tested: stations, trains, create/get/delete trip, timeline, sim, evaluate, subscribe; 404/400/BAD_JSON typed errors; CORS allows only the Amplify origin + localhost. Scheduler runs evaluator every 2 min and fog fetcher every 30 min; live Open-Meteo visibility stored.
- [x] Web app first pass, deployed to Amplify: https://main.d2wrkiyyy4mi4c.amplifyapp.com
- [ ] Waiting on krishna: SNS email confirmation click (exit check), `gh auth refresh -s workflow` (CI file kept in ~/.fogmode/pending/ci.yml)
- [ ] Exit check on live URL: demo trip → delay → AT RISK → email → clear → safe again → plan B
- [x] Playwright E2E on live URL: 7/7 pass (Fri 01:40)
- [x] Lighthouse mobile: home 100/100/100/100; dashboard perf 98, a11y 100, BP 100
- [x] README, CREDITS, architecture diagram, WRITEUP draft, video script
- [ ] First-time-user test (Sat), design changes from krishna's review, extras §2.2
- [x] Team name: CommitClub (in WRITEUP)

## Live endpoints
- Web: https://main.d2wrkiyyy4mi4c.amplifyapp.com
- API: https://np674tvir6.execute-api.ap-southeast-2.amazonaws.com

## Final checklist (§11)

- [ ] Public repo, MIT license, CREDITS.md complete, all commits after 17 Dec 08:00 IST, gitleaks clean, tag v1.0.0
- [ ] CI green on main; engine coverage ≥ 90%; Playwright E2E green on the live URL
- [ ] Live URL works on a phone; Lighthouse accessibility ≥ 95; first-time-user test passed
- [ ] EventBridge Scheduler, Lambda, DynamoDB, SNS, API Gateway, Amplify and CloudWatch all deployed and visible in the video
- [ ] Video < 3:00, on YouTube as public or unlisted, plays signed out, follows the order what / who / AWS
- [ ] WRITEUP.md complete, AI tools listed, linked from README
- [ ] SUBMISSION.md ready to paste
- [ ] AWS budget alarm active; resources left running; `make destroy` documented and not run
