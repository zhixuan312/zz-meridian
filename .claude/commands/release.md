---
description: Release the zz-meridian npm package — version, changelog, cheap local checks, then dispatch the GitHub Actions release, whose jobs are the proof: it checks, packs, runs the consumer path from the tarball, publishes with provenance through trusted publishing, and tags last; then move the public demo to that tag and confirm it answers the released version.
argument-hint: [version, e.g. 0.3.0]
---

# /release — release the `zz-meridian` package and the public demo

Repository: GitHub `zhixuan312/zz-meridian`, released from `master`. The package is
`cli/`; what it ships is the template at the release commit (decision 0009, `docs/distribution.md`). Your part is the
judgement: the version, the changelog, the docs, the cheap local checks. `.github/workflows/release.yml` does the rest on
GitHub's runners: nothing is published from a laptop, and the tag is created last. The public demo at
https://meridian.zz.place then moves to that tag (step 5).

**$ARGUMENTS** is the version. Without it, read `npm view zz-meridian version` and choose by the rule at the top of
`CHANGELOG.md`: a fix is a patch; a feature, or several released together, is a minor; a change of the framework or
infrastructure underneath, or a very large feature release, is a major.

## 1. Where things stand

```bash
git status --short && git log --oneline -3
node -p "require('./cli/package.json').version + ' / ' + require('./package.json').version"
npm view zz-meridian version          # what consumers get today
git tag -l 'v*' | tail -3
gh run list --workflow=release.yml -L 3
gh run list --workflow=after-release.yml -L 1   # sweeps, deep tests, created rest sweep, Postgres and the same-runner Tier 2 comparison after the last release
curl -s https://meridian.zz.place/health # what the public demo answers today
```

- Versions equal npm's, no tag for the next one: a new release (steps 2 to 4, then the demo in step 5).
- `cli/package.json` ahead of npm, no tag: merged, not released (step 4, then the demo in step 5).
- A run for this version failed: read the failed step. If the registry already has the version
  (`npm view zz-meridian@<v> version`), the release is fine but unfinished: fix the step and dispatch the same version
  again; the publish step skips a version already there. Otherwise fix forward and dispatch again.
- Tag and Release exist, and the demo answers the same version: released.
- Tag and Release exist, and the demo is unreachable or answers an older version: released, the demo still
  behind; the published package stays, and the demo moves to the tag in step 5.
- The latest after-release run is red: read which check failed and why before releasing. It does not block a release
  (decision 0010); a check that failed after the previous release is fixed in the next patch.

## 2. The changelog and the docs

- `CHANGELOG.md`: turn `[Unreleased]` into `## [<v>] · <date>`, written for the people who adopt Meridian: what is new,
  what changed, and under **Breaking**, what breaks and what to do instead. CI lifts this section into the GitHub
  Release.
- If the release changes what `adopt` copies, how a project is branded, or the route an agent follows, check
  `skills/zz-meridian/` (SKILL.md and `references/existing-project.md`), `cli/README.md` (the npm page) and
  `docs/distribution.md` say the same.
- `node cli/scripts/set-version.ts <v>`: writes `cli/package.json` and `package.json`, and refuses without the
  changelog section.

## 3. Check it locally, cheaply

Nothing is run twice, and no local `pnpm test:release` or consumer smoke is asked for: the release workflow's jobs are
the proof, each check once on its own runner. What stays local is cheap and catches a failure before a dispatch spends
a run: `node scripts/check.ts`, and the smallest tests that prove a change, named by file. Lint is Tier 3 and reports
without stopping anything, so read it before dispatching: run `pnpm exec eslint` over the files changed since the last
tag (`git diff --diff-filter=ACMR --name-only "$(git describe --tags --abbrev=0)"..HEAD -- '*.ts' '*.tsx' '*.js' '*.jsx' '*.mjs' '*.cjs'`),
and split a shipped file over 700 lines before the release, because a project cannot. This is a reading step and stops
nothing. Commit (`release: <v>`, after the change commits), push to `master`.

## 4. Dispatch

```bash
gh workflow run release.yml -f version=<v>
gh run watch "$(gh run list --workflow=release.yml -L1 --json databaseId -q '.[0].databaseId')"
```

One run: a failed check job stops `publish`, so a dry run first would only repeat it. `-f dry_run=true` stays for changing
the workflow itself.

The gate jobs install and run the template's code and never hold a credential. `publish` needs exactly `build`,
`static`, `consumer` and `recovery`. `static` runs the static checks, the type check, lint, every Tier 1 test file but
the deep tests, `next build` and the route policy. `consumer` runs the consumer smoke from the tarball: adopt, create
(the new dashboard runs `test:t1` and a build) and update a project from each of the last three releases. `recovery`
runs the update's recovery and failure cases (`--update-all`). The four browser sweeps, the deep tests a change since
the previous tag reaches, the created dashboard's rest sweep, the Postgres fixture and the Tier 2 measurements run
after the release, in `after-release.yml`, which the release job dispatches with the tag as its ref; its summary names
every check that failed or did not run, and it never touches the tag or npm. `tier2` builds the baseline and ref on the
same runner and measures three alternating passes of each, taking the median; `baseline` defaults to the release before
ref (or the newest release tag for a commit with no release), and an explicit `baseline` runs a comparison that attaches
nothing to the Release. There is no `perf-history.json`; for a tagged release `tier2-attach` adds only `perf-record.json`
and the table. The summary opens `v<version> is released.` for a tag or `Commit <sha7> is not a release.` for another
ref. The full testing rules are in `docs/testing.md`.
`publish` installs nothing, checks that tarball's hash, publishes it with `npm` (pnpm does not do the OIDC exchange) and
`--provenance`, and waits for the registry. `release` runs `npx zz-meridian@<v> --version`, checks the registry serves
the tested tarball (equal sha256) with provenance, creates a project from the registry (it must have a `.gitignore`) and
updates a project created with the release before to `<v>` (exit 0 or 2, no refusal): the two paths that behave
differently once the version is published. Then it creates the tag and the Release, and dispatches `after-release.yml`;
its `tier2-attach` adds the Tier 2 record and table to the Release.

## 5. Move the public demo

The demo at https://meridian.zz.place runs a released version only: `.github/workflows/demo.yml` refuses to build a
commit that the tag `v<version>` does not point to. Once the release workflow has published, tagged and written the
GitHub Release, move the demo's branch to the commit the tag points to, as a plain fast-forward push:

```bash
git fetch --tags origin
TAG_SHA="$(git rev-parse "v<v>^{commit}")"
git push origin "${TAG_SHA}:refs/heads/release-meridian"
```

The same push creates the branch the first time, so it works when the remote has no `release-meridian` yet. It is never
forced: if the remote branch cannot fast-forward to the tag, stop and find out what it holds.

Then wait at most 20 minutes until the demo answers the released version:

```bash
for i in $(seq 1 120); do
  [ "$(curl -s https://meridian.zz.place/health)" = '{"ok":true,"release":"<v>"}' ] && break
  sleep 10
done
curl -s https://meridian.zz.place/health   # must be {"ok":true,"release":"<v>"}
```

Signed out, open the released pages on the demo: the Home page (`/`), Members (`/members`) and try one save, which must
be refused as a read-only demo, the sign-in page (`/sign-in`), and the Atlas front page (`/system`).

If the demo fails, the npm version stays published: fix the cause and release it as the next patch of the whole. A
version and its tag are never reused.

## 6. Report

```bash
npm view zz-meridian@<v> version dist.attestations.provenance
gh release view v<v>
curl -s https://meridian.zz.place/health
```

Say: the version, the run URL, the Tier 2 table on the Release, the after-release summary (its opening line and any check that failed or did not run), whether provenance is attached
(https://www.npmjs.com/package/zz-meridian/v/<v>), and what the demo's `/health` answered.

## Rules

- Stop on any failure. Never `--force`, never re-run around a red job, never publish from a laptop: npm accepts
  only the workflow, and that is the point.
- npm versions are immutable: never reuse one. A tag is never moved or deleted; supersede it with the next version.
- Do not rename `.github/workflows/release.yml`: npm's trusted-publisher setting names that file.
- Every action in the workflow is pinned to a commit. To update one, resolve the new release tag to its commit with
  `gh api repos/<owner>/<action>/git/ref/tags/<tag>` (dereferencing an annotated tag) and pin that.

## One-time setup (done for 0.2.0)

The package was created with a `0.0.0-stage` placeholder, since npm sets a trusted publisher only on a package that
exists. npmjs.com → `zz-meridian` → Settings → Trusted publisher → GitHub Actions: owner `zhixuan312`, repository
`zz-meridian`, workflow `release.yml`, environment `npm`, "Allow npm publish" on. Publishing access: require 2FA and
disallow bypass tokens. In this repository, Settings → Environments → `npm` allows only `master`.
