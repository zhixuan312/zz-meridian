# Testing

This page is the testing standard: tiers, commands, and the rules a red, a limit and a release follow. Projects and Meridian follow it; specs cite it. History is in `CHANGELOG.md` and `decisions/`.

## Tiers

A check's size (`static`, `small`, `medium`, `large`) sets cost and when it runs; its type is `functional`, `non-functional` or `performance`. Only performance checks need a quiet machine.

- **Tier 1: make it work.** Pages open, functions and data exist, controls are usable: functionality, data integrity, migrations, auth, contracts, compatibility, requirements. Unreachable content is missing; cut but visible content is Tier 2. Only Tier 1 fails a run.
- **Tier 2: make it work well.** Speed, smoothness and looks — layout, cut text, small targets, low contrast. Reported, never red: values past their line warn with numbers, runs exit 0 and write `out/perf-record.json`. Compilation fails Tier 1 through `next build`; a FAIL in a timed suite is reported, not failed.
- **Tier 3: build to last.** Standards, clear code, dead code removed, reuse. Lint and type check report (`reported, not failed`); a Tier 3 phase uses `pnpm test:t1`. Six `@ts-expect-error` contracts are Tier 1 (`tests/type-contracts.test.ts`).

`record` in `scripts/lib/summary.ts` decides which findings fail. The audit's awkward findings are Tier 2 (`scripts/lib/audit-findings.ts`): low contrast, targets under 44px, cut-but-visible text, sideways scroll, a skipped heading level, a self-scrolling card. An error page, unreachable content, a dead control or an unusable element is Tier 1. Runs never stop at the first failure.

Three commands exist; none takes an argument; the tool picks tests.

| Command | Runs |
|---|---|
| `pnpm test:t1` | Tier 1 tests affected since last green, static checks, eslint on changed source, type check; lint and types report. No browser, deep test or contrast. |
| `pnpm test:t2` | Tier 2 only: sizes, contrast, timed suites, `*.perf.test.ts(x)`; compared with last run, always exit 0. No Tier 1 test or function sweep. |
| `pnpm test:release` | Every Tier 1 test once, including browser sweeps and deep tests, then every Tier 2 measurement with lint and types reported. |

**Tier 2 is a convention.** `*.perf.test.ts(x)` is Tier 2 everywhere; here the timed suites (`scripts/browser.ts --depth timed`), sizes and contrast are too. Browser function sweeps (`--depth fn`) are Tier 1 and failing; needing a build and Chrome, they run only in `test:release` and after-release sweeps. `tests/deep-*` are Tier 1, outside the main run by size; other tests under `tests/` are Tier 1. `test:t1` runs no Tier 2 check; `test:t2` runs no Tier 1 check.

## When each runs

- **Editing and after a change:** `pnpm test:t1`, or `pnpm exec vitest run <file>`, and `node scripts/shot.ts <route> --width 1440,390 --theme dark,light`. Exercise visible behaviour; run `pnpm test:t2` when a page draws or a control behaves differently.
- **Phase:** Tier 2 uses `pnpm test:t2`; Tier 3 uses `pnpm test:t1`. A `cli/` or update-flow change also runs the consumer smoke's update half (`--adopt --update --verify`), other `scripts/` changes its verify half (`--adopt --verify`), with `CI=true`.
- **Before a release:** only the change's checks and, when it reaches `cli/`, the consumer smoke. The release workflow's jobs are the proof; later changes make evidence stale.
- **Meridian's release** (`.github/workflows/release.yml`, from master): `publish` needs exactly `build`, `static`, `consumer`, `recovery`. `static` runs static checks, type check, lint, Tier 1 tests except deep tests, `next build`, route policy; `consumer` adopts, creates and updates from the last three releases; `recovery` runs update recovery and failure cases (`--update-all`). Then publish, tag last, dispatch `after-release.yml` with the tag as `ref`.
- **After a release** (`.github/workflows/after-release.yml`, `workflow_dispatch` with required `ref`, optional `baseline`; Meridian only): browser sweeps, deep tests since the release before, created rest sweep, Postgres fixture and Tier 2 measurements (reported, never failing). The summary opens `v<version> is released.` for a tag or `Commit <sha7> is not a release.` for another ref, then names what passed, failed or did not run. Nothing runs on a schedule.
- **Update finalize** (`update --finalize`): `pnpm test:t1`, then a build and route-policy and size checks where the project supplies what they read, else `not run` with the reason. Never `test:release`. Finalize time is Tier 1 in the consumer smoke: 90 s adopted, 240 s created; raising a limit is the owner's decision.

## Rules

- **Selection and last green.** Vitest's `related` runs tests reaching a changed file; a changed test runs itself. A document selects tests naming it (`git grep` over `tests/`). A change reaching no test, or a deleted source file, runs the whole tier. A pass writes its proved commit to `out/last-green` (gitignored), read next time; a missing marker falls back to the diff against master; with neither, the whole tier runs. `test:t1` advances the marker; `test:t2` never holds it.
- **A red run hands over its failures.** A red leaves `out/last-run.json` (proved tree, failed tests); the next starts from that tree, running its failures, the tests its change reaches, and its static, lint and type checks. An unchanged tree may be retried once, reported as a retry and never advancing the marker: an unnamed pass is flaky. A repeat run of the same bytes is refused.
- **Not run is not passed.** A run needing Chrome, service URLs or Postgres reports `not run` with the reason, never `ok`, and does not advance the marker. Missing evidence includes a browser that stops answering mid-sweep (three timed-out pages plus an unanswered fresh tab) or drawing frames (relaunched once, then one `not run` line with the count); a page wedging only its main thread is still a failure. A case unrun by project configuration (`declaredNotRun` in `scripts/lib/coverage.ts`) is reported not run every time and does not hold the marker.
- **Behavior, not pins.** Assert user-visible meaning, transitions, boundaries and errors, not source snippets, prose, classes, defaults or byte copies; keep behaviour, accessibility, security and planted-validator cases.
- **Readiness, isolation, resources.** Wait for an interaction observer to attach before input, and for the asserted state. Preserve the Node-built-in-only dependency boundary. Reset state between tests and settle only that test's callback. Remove temporary fixture folders after each case; child-process waits read complete output across chunks, reject on early exit, and cleanup waits for shutdown.
- **Fixed means.** Every red is fixed in the product or check, never by skipping, narrowing or deleting it. A red is fixed when its cause is named and a test that failed on the old code passes, at the lowest layer that can show it. An unreproducible measurement is fixed after three quiet-machine passes. An unnamed cause goes to the owner before any limit moves.
- **Limits and the flag line.** Every Tier 2 value is judged against a baseline and reported; each run records values in `out/perf-record.json` and ends with one table sorted by change: check, page, baseline → now, change. Timing flags at +25% and at least +10 ms, LCP-scale at +25% and at least 0.1 s, CLS at +0.05, sizes at +5%; improvements are listed too. Locally `test:t2` compares with the previous `out/perf-record.json`; without one, or in a project, it uses the seed (today's budgets) and says so. In the after-release workflow, baseline and ref are built and measured on the same runner: three alternating passes each, median taken, table comparing medians. Baseline defaults to the release before ref, or the newest release tag merged into ref when ref has no release of its own; explicit `baseline` overrides it. A comparison run attaches nothing to the Release. There is no cross-release history; `scripts/perf-history.json` is not kept or uploaded. Navigation timings are no longer in the Release's Tier 2 table: measured on identical code they moved by more than the table's threshold. Functional bounds (a change that never arrives, a page that never readies, a control or link that never answers) are Tier 1 under fixed generous bounds (`PATIENCE`, `HANG_BOUND_MS`, `LINK_HANG_GUARD_MS`), never budgets.
- **Once per commit.** Evidence stands for its commit and later commits touching none of its inputs; re-run only on a missing, changed or doubtful record.
- **Flaky is red.** A Tier 1 check that fails sometimes is a red; a passing retry does not clear it. A Tier 2 jump without a code change is reported and investigated.
- **Releases.** A release is the release workflow's gates passing on the commit released; Tier 2 is reported after release and never holds it. A red left at release is the owner's decision, named in the changelog as a known issue with where it is fixed. Changing checks themselves (script, tier, budget) is recorded in the changelog under this rule. Command inputs are the scripts run, product code and configuration, manifest and lockfile, rendered documents, and test files read.
- **Check discipline.** A new or changed check fails on purpose first in a fixture with its corrected twin, is tried on shapes not built for, and says what it reached.

`CHROME` may name Chrome or `chrome-headless-shell`; downloads go into each profile's `Downloads`. The Postgres suite (`scripts/fixtures/postgres/`) needs `MERIDIAN_POSTGRES_URL`, `MERIDIAN_POOLER_URL` and `MERIDIAN_PG`, else it is `not run`, never passed.
