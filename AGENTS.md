<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Working in Meridian

Meridian is a dashboard design system and template: read `README.md` (what it is), `CONTRIBUTING.md` (the card contract) and `docs/surfaces.md` (three surfaces, two operators) before changing anything.

- **Build up, never sideways.** A page arranges patterns; a pattern composes components; a value is a token. Never write a colour, size or shadow that is not a token; `node scripts/check.ts` fails on Tailwind utilities outside Meridian's reset scales (they render nothing), and reports literal colours and the other rules about how code and documents are written (`docs/testing.md`).
- **Tokens** live in `tokens/*.tokens.json` (DTCG 2025.10). `tokens.css`, `theme.css`, `forms.css` and `look.ts` in `src/styles/` are generated: run `pnpm tokens`, never edit them.
- **A card** is a folder with `index.tsx`, `preview.tsx` (every state, static, labelled) and `README.md` (the anatomy in CONTRIBUTING). After adding one, run `pnpm registry`.
- **Before finishing**: while editing and after a change, run the smallest set of tests that proves the change, named by file (`pnpm exec vitest run <files>`), and look at the page (`node scripts/shot.ts <route> --width 1440,390 --theme dark,light`) when something visible changed. A check that passed is not run again on the same content. Nobody runs the full commands on their own computer for a change in Meridian itself; GitHub runs them for the release. `docs/testing.md` is the testing standard: its `## When each runs` says when each runs, and its `## Rules` hold the rules for reds, limits and releases.

## Test runs

There are exactly three test commands; none takes an argument, and the tool picks the tests. Full rules are in `docs/testing.md`.

| Command | Runs |
|---|---|
| `pnpm test:t1` | Tier 1 tests affected since the last green run, the static checks, eslint on changed source files, and the type check; lint and types report. No browser, deep tests or contrast |
| `pnpm test:t2` | Tier 2 only: sizes, contrast, timed browser suites and `*.perf.test.ts(x)`, compared with the last run and always exiting 0. No Tier 1 test or browser function sweep |
| `pnpm test:release` | Every Tier 1 test once, including browser sweeps and deep tests, then every Tier 2 measurement with lint and types reported |

- **Only Tier 1 fails a run.** Tier 2 values, Tier 3 lint and type findings, and the rules of `scripts/check.ts` about how code and documents are written are printed as `reported, not failed`; `record` in `scripts/lib/summary.ts` decides once, `scripts/lib/check-findings.ts` sorts the gate's findings by rule, and `scripts/lib/audit-findings.ts` sorts the audit's findings the same way. A build that does not compile still fails Tier 1 through `next build`.
- **Tier 2 is a convention.** `*.perf.test.ts(x)` and the timed browser suites (`--depth timed`), sizes and contrast are Tier 2; browser function sweeps (`--depth fn`) are Tier 1 and run only in `test:release` and after-release sweeps. Every other test under `tests/` is Tier 1, including `tests/deep-*`, which run in their own stage. `test:t1` never runs a Tier 2 check; `test:t2` never runs a Tier 1 check.
- **Markers.** A pass writes the proved commit to `out/last-green` (gitignored); a missing marker falls back to the diff against master. A red run leaves `out/last-run.json` so the next runs its failures, the tests its change reaches and its static, lint and type checks; an unchanged tree may be retried once and never advances the marker, and a flaky Tier 1 check is a red.
- **Plan phases** are labelled Tier 1, 2 or 3: in a project built on Meridian, a Tier 1 or Tier 3 phase ends with `pnpm test:t1` passing once the piece is complete, and a Tier 2 phase runs `pnpm test:t2` only when its figures are wanted; in Meridian itself GitHub runs the checks around the release, and no phase asks for a full command on a laptop.
- **A release in this repository is dispatching `.github/workflows/release.yml` from master**: `publish` needs exactly `build`, `static` (including `next build` and the route policy), `consumer` (adopt, create, and update from each of the last three releases) and `recovery` (update recovery and failure cases, `--update-all`), then publishes and tags last. `.github/workflows/after-release.yml` takes about an hour and runs only when the owner asks for it (`gh workflow run after-release.yml -f ref=v<version>`): the browser sweeps, deep tests a change reaches, the created rest sweep, the Postgres fixture and Tier 2 measurements (reported, never failing). Its optional `baseline` defaults to the release before ref (or the newest release tag for a commit with no release), and baseline and ref are built and measured on the same runner in the same run, three alternating passes each with the median taken; there is no `perf-history.json`. A comparison run with an explicit `baseline` attaches nothing to the Release. Navigation timings are no longer in the Release's Tier 2 table: measured on identical code they moved by more than the table's threshold. Its summary opens `v<version> is released.` for a tag or `Commit <sha7> is not a release.` for any other ref, then names every check that failed or did not run. No `pnpm test:release` is run locally before the dispatch. Pushing to master neither publishes nor deploys.
- **Agents in the product** read freely and write only through a Proposal; mark agent work with the Agent mark and "via". See `docs/agents.md`.
- Everything written to the repository is in English.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
