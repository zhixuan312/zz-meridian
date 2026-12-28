# 0015 · The gate holds what a patch cannot take back

Date: 2026-12-16 · Status: accepted

## Context

The 0.41.0 release moved the browser sweeps, the deep tests, the created dashboard's rest sweep, the Postgres fixture and
the Tier 2 measurements out of the release gates into `.github/workflows/after-release.yml`, which runs after the
package is published and tagged. That left two questions open: which checks belong before publish, and how a Tier 2
number can be compared at all when the stored history came from other runners and other releases.

A published npm version and its git tag cannot be taken back. A package that does not compile, a route policy that
fails, a project that cannot be created or updated, or an update that cannot recover is already broken for every
adopter the moment it is published. A page that is slow, a target that is small, a contrast pair that is low, or a
browser control that misbehaves can be fixed in the next patch without unpublishing anything. Comparing a timing
measured on one runner against a record written by another runner, or against a release weeks old, measures the
machine and the history as much as the code.

## Decision

- **`publish` waits for exactly `build`, `static`, `consumer` and `recovery`.** `static` includes the static checks, the
  type check and lint reporting, every Tier 1 test except the deep tests, `next build` and the route policy; `consumer`
  adopts, creates and updates from the last three releases; `recovery` runs the update recovery and failure cases.
  *Why:* these prove the package can be installed, built and moved forward, failures a patch cannot undo because the
  version and tag are already public.
- **Everything else is outside the release.** Since 2026-12-28 no release starts it: it takes about an hour, blocks
  nothing, and the owner asks for it when it is worth that. `.github/workflows/after-release.yml` runs the four browser sweeps, the
  deep tests a change reaches, the created dashboard's rest sweep, the Postgres fixture and the Tier 2 measurements,
  never touching the tag or npm. Its summary names every check that failed or did not run and opens with
  `v<version> is released.` for a tag or `Commit <sha7> is not a release.` for another ref. *Why:* these find work that
  belongs in the next patch; a red one is recorded and fixed forward, not used to block a publish that is already safe.
- **Tier 2 compares baseline and ref on the same runner in the same run.** The `tier2` job builds baseline and ref, runs
  three alternating passes of each and takes the median; the table compares the two medians. The baseline defaults to
  the release before ref, or to the newest release tag merged into ref when ref has no release of its own; an explicit
  `baseline` input overrides it. *Why:* the same runner, same conditions and repeated samples are the only comparison
  whose differences can be attributed to the code.
- **There is no cross-release history.** `perf-history.json` is not kept, downloaded, merged or uploaded, and the
  measured spread across old releases is gone. A comparison run with an explicit `baseline` attaches nothing to the
  Release; a normal tagged run attaches the record and table, and nothing else. Locally `pnpm test:t2` still compares
  with the last run. *Why:* stored history mixed machines and releases, and a comparison run must not overwrite or
  append to a Release that is already published.
- **Navigation is not in the after-release Tier 2 table.** The v0.41.0 self-comparison — the same code on both sides —
  flagged 4 navigation values against the agreed limit of 3; two were bimodal: `/usage` phone `nav.interactive` at 511
  or 1394 ms, and `/business` desktop `nav.data` at 106-131 or 329-381 ms. Navigation left the table on 2026-12-17;
  the size, live-data and other values stay, compared the same way. *Why:* measured on identical code, navigation moved
  by more than the table's threshold, so a difference in it cannot be attributed to the code.

**Rejected.** Keeping the browser sweeps or Tier 2 in the publish gate: they block a publish on findings a patch can fix,
and the sweeps need a build and Chrome that make the gate slow and brittle. Comparing with stored history across
runners and releases: it measured the noise it was meant to remove. Making Tier 2 a failing gate: a red Tier 2 check
would be a red for a quality, not a broken result.

## Consequences

- A failed after-release check is a known issue for the next patch, not a reason to withhold the tag; the release
  summary says which checks passed, failed or did not run.
- The Tier 2 table on a Release compares sizes, live data and the other non-navigation values with the release before
  it from one run on one runner; navigation timings are not in it.
- The release workflow gets shorter before the tag; the after-release workflow carries the long browser work and the
  Tier 2 record and table attach only on a tagged release.
- `perf-history.json` disappears from the workflow and the repository; nothing in an adopter's project depended on it.
