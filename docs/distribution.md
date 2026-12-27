# Distribution: the `zz-meridian` package

Status: v1 (`create`, `adopt`, `skill`) shipped in 0.2.0 (decision 0009). v2 (`update`, `brand`, the keep register) is complete for projects from 0.3.0 on; its zones are in `skills/zz-meridian/references/ownership.md` and its agent workflow in `references/update.md`. Releasing: the `/release` command (`.claude/commands/release.md`).

## The one sentence

A team gives its coding agent this, with what it wants in its own words at the end:

> Run `npx zz-meridian@latest skill --global`, then follow the zz-meridian skill it installs to: [what you want, in your own words]. Done when its hand-over says the Meridian standard is met, or names what only I can decide or provide.

The sentence names no command, because people do not: "change this product into our dashboard", "a new one based on
this folder, in another folder" and "build an orders console" all ask for a dashboard on Meridian and differ only in
which folder holds it. The skill's "Choose the route" table maps what was said, and what is in the folder, to `adopt`
(this Next.js App Router project, in place), `create` (a new folder; a folder named as the source is read, never
written) or `update` and `brand` (a project that already has Meridian), and says the route before the first command.
An earlier sentence named `adopt`, the wrong command for every request for a new dashboard.

The sentence is written to be sent as a goal (`/goal` in Claude Code and Codex), which keeps the agent working until a
separate model, reading the conversation after every turn, finds the condition met. That model sees the sentence, not
the skill, so the sentence ends with a condition the transcript can show: the hand-over the skill describes quotes
the release command's last line and the scoreboard's count, or names what only the person can decide or
provide. The degree lives in the skill, never in the sentence: `skills/zz-meridian/references/standard.md` holds the
register, the scoreboard of floors and craft kept for every view, the loop run until nothing is weak, and which
decisions the agent makes and records and which wait for the person. People do not say how good it has to be, so the skill does not ask.

The split follows what each part is good at. The package does the settled work, the same way every time, and proves it
built: what to copy, which dependencies to merge, the alias, the stylesheet, the brand. The agent does the judgement:
rebuilding each page on Meridian's components, the fake API, and reading what the tests and diagnostics find.

## The package

- **Name** `zz-meridian`, unscoped (free on npm, and the shortest sentence). The command is `zz-meridian`
  (`bin: { "zz-meridian": "dist/cli.js" }`); a different bin name breaks `npx zz-meridian`.
- **Where it lives**: `cli/` in this repository, its own `package.json`, built with `tsc` to `cli/dist/`; not a
  workspace member, and outside the root's type check (the root lint does cover `cli/**`). The repository root stays the template app, `private`,
  renamed `zz-meridian-template`.
- **Payload**: a snapshot of the template, built by `cli/scripts/build-payload.ts` into `cli/payload/` with `git archive
  HEAD`, never from a walk of the folder, so a build output, a local `.env` or an uncommitted edit cannot ship
  (`--worktree` exists for trying a change before committing). The package itself, CI, agent settings and `.env` files
  are left out, and so are `docs/`, `decisions/`, `CONTRIBUTING.md`, the Atlas (`app/system/` and the `src/system/` modules only it imports) and every card's `preview.tsx` (every card's `README.md` and the changelog ship), and so is every test but `tests/setup.ts` and `tests/examples/`: the other tests check the CLI's own
  source or hold the sample's own figures, which a product replaces. The package carries `dist/`, `payload/`, its README and nothing else: no dependencies, no install
  scripts.
- **No runtime dependency**: nothing in a dashboard imports `zz-meridian`. It needs Node 22.18 or newer.
- **Shared session source**: `scripts/lib/update-session.ts` is the one authored standalone, erasable-TypeScript implementation used by an adopted project's plain-Node checks. The payload producer also generates `cli/src/update-session.ts` from the same `HEAD` snapshot, or tracked working-tree source under `--worktree`. Run the producer before CLI compilation and packing; never edit the generated companion.

## Commands

### `create <dir>`

Copies the template (without `.git`, the Atlas, card previews and page specifications, `docs/`, `decisions/`,
`CONTRIBUTING.md`, the changelog, and Meridian's own tests: of `tests/`, only `setup.ts`, which is Meridian's, and `examples/`, the team's starting
point, ship), installs the skill into the new project (see below), writes the manifest, and prints the next step. Brand
arguments (`--name`, `--hex`, `--logo`, `--icon`, `--icon-ground`, `--theme`, …) pass through to `scripts/brand.ts --product`; a logo or icon path is read from the folder the command runs in, and the manifest records the project's own `/logo.svg` and `/app-icon.svg`, not the source path. A new project starts with Meridian's own logo and icon in `public/` (`logo: '/logo.svg'`, `icon: '/app-icon.svg'`, `iconGround: '#666197'`). Giving `--logo` without `--icon` while the icon is still Meridian's drawing removes `public/app-icon.svg` and the `icon` and `iconGround` fields in the same step, so the installed icon is drawn from the project's logo; an icon of the project's own stays. Replaces the skill's step that gets the
template and deletes what a product does not need.

### `adopt`

Brings Meridian into the project in the current folder. It refuses, and copies nothing, when:

- the project is already on Meridian (it has `.meridian/manifest.json`): it names the release the manifest holds and
  `update`, the command that moves it;
- the git tree is dirty (`--allow-dirty` overrides): every change it makes must be reviewable as one diff, and revertable;
- the project is not Next.js with the App Router: it exits with the Route B or C guidance from
  `references/existing-project.md` instead.

Then, in this order:

1. Copies the Route A set: `tokens/`, `src/styles/` (with the one face the look has, `src/styles/fonts/Sora-Variable.woff2`), `src/components/` (with each card's `README.md`, without `preview.tsx`),
   `src/app.config.ts` (written with the project's own pages as its navigation), `src/views/console-chrome.tsx`, the `src/lib` modules the components import, the three `src/logic/` helpers they import
   (`after-start.ts`, `derivations.ts`, `summarise.ts`), `src/lib/assistant/prompt.ts`,
   `public/sw.js`, `app/icon.ts`, `scripts/`, `tests/setup.ts` and the config files. The list is in `cli/src/ownership.ts` (`adoptSetOf`); the
   fixture test (below) is what keeps it complete. A file of the same name that differs is never overwritten: `adopt`
   lists the conflicts and stops before writing anything.
2. Merges dependencies and scripts into their `package.json`, keeping their versions where newer and compatible; adds
   the `@meridian/* → ./src/*` alias to `tsconfig.json` when theirs differs (their own `@/*` is left as it is), keeping
   theirs as `tsconfig.before.json` when it carries comments or trailing commas, which JSON cannot hold.
3. Replaces their global stylesheet with the template's `app/globals.css`, keeping theirs as `app/globals.before.css`
   for the agent to port from.
4. Runs `scripts/brand.ts --existing` with the brand arguments given (or the name from their `package.json`): the name,
   the accent, the logo, the icon, the icon ground, the theme and the contrast check; a logo or icon path is read from
   the project folder, and the manifest records the project's own `/logo.svg` and `/app-icon.svg`. The template's own
   logo and icon are copied into `public/` where the project has none. A project with its own `public/logo.svg` and no
   icon of its own points `app.logo` at that drawing, and no `public/app-icon.svg`, `icon` or `iconGround` is written, so
   the installed icon is drawn from the project's logo; `--logo` without `--icon` does the same while the icon is still
   Meridian's drawing, and an icon of the project's own stays. Adopt leaves a favicon of the project's own alone and adds
   no install routes (`app/manifest.ts`, `app/icons/`, `app/offline/`). Then it writes Meridian's managed block into their `AGENTS.md`, and `docs/brief.md`
   when they have none.
5. Installs the skill and writes the manifest.
6. Runs their package manager's install (pnpm with `--no-frozen-lockfile`, since adopt has just changed `package.json`), `next typegen` and `tsc --noEmit`, and prints the result and the next step:
   the skill's Route A from the step that reads the template, at the same version. A failed type check exits 1; the files stay adopted.

Three things make the copy safe in someone else's project. Meridian's own files import each other by relative path,
pinned to the exact module (`…/button/index`), so a team's `components/ui/button.tsx` can never be resolved in place
of Meridian's whatever their `@/` alias says; the team imports Meridian as `@meridian/…`, which `adopt` adds to
`tsconfig.json`. Meridian's scripts carry their own lint exceptions, so they pass the team's eslint config — and a
project that has none is given Meridian's `eslint.config.ts`, since `pnpm test:t1` and `pnpm test:release` lint the project's
files and one with no config would otherwise be handed findings it cannot act on; a project whose configuration is a
legacy `.eslintrc`, which ESLint 9 no longer loads, keeps it and is told. And
`scripts/package.json` declares the scripts ES modules when the project's own `package.json` does not, without
changing how the rest of the project is read.

### `skill [--global]`

Installs only the skill: into the project, or with `--global` into `~/.agents/skills/zz-meridian` (Codex) and
`~/.claude/skills/zz-meridian` (Claude Code). `create` and `adopt` install it into the project at
`.agents/skills/zz-meridian/` and `.claude/skills/zz-meridian/`, the folders each agent reads in a repository, so the
team's later sessions have it too. Codex may need a restart to see a new skill; the printed next step names the file to
read, so the current session does not depend on discovery.

### `update`

Moves a project from the release in its manifest to the running one. The rule for what it may touch is one list,
`cli/src/ownership.ts`: Meridian's managed files change; the team's files and the kept files never do, except the
three edits named below. It needs a project that adopted or created Meridian 0.3.0 or later.

1. **Dry-run.** `npx zz-meridian@latest update --dry-run [--verbose]` rebuilds the recorded release and the running one
   in a scratch folder (with the project's recorded brand and shape, so no file differs for a reason of the replay),
   compares every managed file in three places (what was recorded, what the running release has, what is on disk), and
   prints only what needs a decision, then `summary:`, `time:`, `outcome:` and `Next:` lines. It writes nothing, and the
   command proves it by comparing the project before and after.
2. **Update.** `npx zz-meridian@latest update` from a clean git tree (or with `--allow-dirty`). It writes the plan first
   (`.meridian/update/<version>/state.json`, the journal, `MERGE.md`, an empty `resolutions.json`, the `base/`, `ours/`
   and `new/` copies of every staged file, and a `backup/` preimage of every path it changes), then applies the safe
   changes, then runs the install (pnpm with `--no-frozen-lockfile`, which CI would otherwise refuse after the edit to
   `package.json`). Applied: untouched replacements, additions and untouched removals. Staged: every
   managed file the team changed or deleted, or collided with. On the `create` route an update also replaces a *started*
   shell file of `app/` — one that imports only packages, managed modules, `src/app.config.ts`, the other started files
   and the shipped fonts and styles, such as `app/layout.tsx`, `app/manifest.ts`, `app/icon.ts`, the icons, launch and
   offline routes — when it is still exactly what the recorded release wrote, adds one the new release ships where none
   stood, and leaves one the team changed or deleted byte for byte with no conflict to resolve; a keep entry for one is
   valid. When the team changed one, or has its own file where the release adds one, and the release changed or added
   its own copy, the report and `MERGE.md` name it for information only: `kept  <path>  yours; this release changed its
   own copy`. When the release did not change the file, nothing is said. A project that keeps its app under `src/app/`
   gets no started file under `app/`, replaced or added. They stay the project's and are never recorded in the
   manifest, so the next update compares them again with what its release wrote. An adopted project's `app/` is untouched. The only team files it edits are `package.json` (missing
   dependencies and scripts, older ones of the same major, and entries still exactly as the earlier release wrote them;
   the framework `next`, `react` and `react-dom` is always among them), the managed block in `AGENTS.md`, and the
   lockfile the install rewrites. Everything else in `MERGE.md` is advice.
3. **The report.** `MERGE.md` lists every staged item as `file:<path>` and every change beyond copying files as
   `migration:<id>` (a dependency the team pinned itself, a script, a release's own migration), with the paths of the
   copies and a resolution stub. A kept started file the release changed or added is named for information only, with
   the same line as the report, and is not an item to resolve. Exit codes: `0` finalized in the same command (nothing
   was pending), `2` applied with work pending, `1` a refusal, failure or interruption.
4. **Resolutions.** The team (or its agent) makes each decision in the project's own file, then records it in
   `resolutions.json`: one object per item, with the item id, `resolved` (or `not-applicable` for a migration), a
   reason, and the SHA-256 each named file has now. While the session is open, `node scripts/check.ts` (and so `pnpm test:t1` and `pnpm test:release`)
   fails and names it.
   A `package.json` migration records the two values it compared, the project's and the release's, in its journal. When
   the update completes, that entry and its resolution stay in `.meridian/history/`. A later update leaves the item out
   when the most recent completed session holding it answered it with those same two values, and prints one line for
   all such items: `Kept as you answered before: script test:t2, script test:release.` If either value changed, the
   item is raised again. Broken items are always raised: a dependency whose major is too old, and a script calling a
   file the release removes. An unfinished or aborted session answers nothing; a history entry written before 0.43.0
   without both values answers nothing, so the project is asked once more.
5. **Finalize.** `npx zz-meridian@<version> update --finalize` (the version named in `MERGE.md`) checks that every
   item has one current resolution, automatically written or removed managed files still match what the update applied,
   and the installed dependencies match the plan, then runs `test:t1` (the Tier 1 tests affected by the change, the
   static checks and the type check) and one `next build`, followed by `node scripts/route-policy.ts` and
   `node scripts/sizes.ts` when the project supplies what they read — the two cache flags in its Next config, and a size
   baseline the team recorded itself — each reported `not run` with the reason otherwise. A later
   edit to an automatic managed write must be restored from the session's `new/` copy; a removed file must remain absent.
   To have a deliberate edit reviewed in a new plan, save it separately, restore the planned bytes, abort, then reapply
   it and restart. Shared team-owned files and kept files remain the team's. It compares every protected input before
   and after each check, so a check that rewrites source fails it. Only when both pass and nothing changed does it
   write the target manifest, atomically, and archive the
   session under `.meridian/history/<version>/<id>/`. It prints the stage times. Finalize runs the bounded scope above — not `test:release`, whose browser sweeps and timed suites belong to the team's own release — and the consumer smoke holds each case to plain finalize and to a time limit.
6. **Resume.** `update --resume` continues an update that was interrupted, failed to apply or install, or was started
   with `--no-install`. It applies only what is still the recorded original, never overwrites a later edit, and ends as
   a plain update does.
7. **Abort.** `update --abort` restores only the preimages in `backup/`, deletes only what the update created, leaves
   the manifest as it was and archives the session as `aborted`. It refuses, and keeps every backup, when any path the
   update wrote has been edited since.

`.meridian/update.lock` exists while a run is in progress; a stale one is taken over only by `--resume`, after it has read
the journal. `--resume`, `--finalize` and `--abort` belong to the version and package that began the session and refuse
anything else; they read the session's own copies and never ask the registry. A published version is compared with the
registry's tarball before an update starts, so a modified copy of a release is refused.

Two environment variables exist for the updater's own tests and are used only when set, each printing a `note:` line:
`ZZ_MERIDIAN_LOCAL_RELEASES=<dir>` reads `zz-meridian-<version>.tgz` from a folder instead of the registry, and
`ZZ_MERIDIAN_TEST_INTERRUPT_AFTER=<n>` stops an update after `n` applied operations. Neither weakens a check.

### The migrations

`cli/src/migrations.ts` holds `RELEASE_MIGRATIONS`: the changes a release makes in the team's own files, which `update`
reports as `migration:<id>` because it cannot make them. Normally an entry applies when the project's recorded version
is older than its `since` and the target is not. `verify-modes` is recurring: a stale call to a command the release removed is reported on every forward upgrade
until the team rewrites it, wherever it sits.
`applies(root, source)` receives the project's recorded source version and returns the paths needing review, or null.
Route, page, layout and page-spec migrations recognize both `app/` and `src/app/`, and report the actual project paths.
The direct-query migration and layer-rule guard cover both app roots too: use the authorized reader, or state a required direct-query escape on the call's own line.
A migration only reads team-owned files (the ownership rule's managed paths are skipped); a file it cannot read is absent.
It is judged on the project as it will be after the update's planned writes and deletions, so a started file or managed
module the update replaces already reads as the new release's bytes, and an item is listed only when something is still
left for a person to do. A project already on the new shape gets no line. Every entry names the command that proves it — `test:release` where the change reaches the build, `test:t1` where a test run is enough — and its
instructions name the section of a reference (`cache.md`, `live.md`, `validation.md`, `agents.md`, `customize.md`), of the Start guide or of `docs/assistant.md` to follow.

Forty-six arrived after 0.5.0 and are resolved as the skill's `references/update.md` says: `share-view-context` and `agent-reads-section` (0.9.0), `assistant-view-tools` (0.10.0), `nav-needs` (0.13.0), `agent-reads-own-group` (0.15.0), `refusal-declared`, `managed-exports-removed`, `view-tool-page-explore`, `agent-does-here-section` and `sample-pages-renamed` (0.16.0), `marker-measured-on-observe` (0.16.2), `view-page-matched-as-next`, `journey-moved` and `today-in-timezone` (0.16.3), `no-data-mark` (0.19.0), `table-grid` (0.26.0), `four-layers` (0.28.0), which moves thirty-eight modules into `src/logic/`, `env-reset-before-each` (0.29.0), `direct-query-escape` and `app-description` (0.30.0), `live-stream-shutdown` (0.31.1), `missing-routes` and `computed-series-slot` (0.32.0), `use-size-callback-ref` (0.33.0), `self-hosted-fonts` (0.34.0), and `nav-item-fields` and `workspace-homes-moved` (0.36.0), and `proposal-approve-required` and `open-command-moved` (0.37.0), `kept-file-lacks-export` and `explore-filter-type` (0.39.2), `reported-not-blocking` (0.39.5), `test-t2-gate` and `stage-perf-removed` (0.41.0), `offline-install` (0.42.0), `launch-picture` and `tab-icon-logo` (0.43.0), and the seven of 1.0.0 and the two of 1.0.1 below. The ten of 0.5.0 are:

| Id | Reported when a team-owned file still has | Completion step |
|----|-------------------------------------------|-----------------|
| `verify-modes` | a `package.json` script, workflow, shell file, document or code comment that still runs `gate`, `verify` or one of the auxiliary scripts (`audit`, `interactions`, `live`, `keyboard`, `vitals`), or names a retired `scripts/` file | `validation.md`: replace each with the current test commands, `pnpm test:t1`, `pnpm test:t2` or `pnpm test:release`; none takes an argument |
| `shell-assistant-promise` | `<AppShell` with an `assistant=` prop and no promise (`.then(`, `Promise`, `use(`) | `cache.md`, "The shell's assistant promise": pass a promise and do not await it |
| `assistant-available-promise` | `useAssistantAvailable()` used as a boolean | same section: `use(useAssistantAvailable())` inside `Suspense` |
| `clock-now-required` | `<Freshness`, `<ShellTools` or `<AlertsPanel` without `now=`, or `formatRelative(` with one argument | `cache.md`, "The clock is the data's": pass the data's clock |
| `cache-components-config` | a `next.config.*` without `cacheComponents: true` and `partialPrefetching: true` | `cache.md`, "Turn Cache Components on": add both, then make every route static or partial |
| `connection-boundaries` | `await connection()` in a `page.tsx` or `layout.tsx` under `app/` | same section: remove it and read behind a boundary |
| `authorized-read` | a `page.tsx` calling `.query(` | `cache.md`, "Authorized, scoped reads": add `access.ts` and `read.ts` |
| `scoped-invalidation` | a `'use server'` file that writes a collection and calls neither `updateTag` nor `revalidateTag` | `cache.md`, "Writes authorize, then invalidate": `updateTag` after the commit |
| `live-provider` | `src/data/collections.ts` without `src/data/live-actions.ts`, or a dashboard layout with neither `LiveProvider` nor `ConsoleLive` | `live.md`, "The live starters" and "Refreshing": add the five files and the provider |
| `authorized-endpoints` | `app/api/assistant/route.ts`, or an `actions.ts` Server Action file, without a `resolveAccess` call | `cache.md`, "The assistant route": call `resolveAccess()` first and bring `tools.ts` and `respond.ts` over |

1.0.0 is a breaking release: a project that updates takes the new look, and a project that does not want it stays on
0.44.1. Its seven are reported, like every other, only for the files of the team's own that still have the old shape:

| Id | Reported when a team-owned file still has | What to write instead |
|----|-------------------------------------------|-----------------------|
| `button-danger-removed` | a `Button` in the removed destructive variant, an element that writes its class `btn-danger`, or a style that reads one of the two status fill names the look no longer lists | `variant="primary"`, with a dialog in front of an act that cannot be undone; `pigment` and `on-pigment` in the style |
| `records-skeleton-filters-removed` | `filters` on `RecordsSkeleton` | nothing: remove the attribute (`TableSkeleton` still takes it) |
| `key-value-columns-two-removed` | `columns={2}` on `KeyValue` | no `columns` for one, or `columns={3}` with the list taken out of its `CardBody`, since three columns pad themselves |
| `layout-face-and-ground` | a file that loads a font file the update removes, or a layout that writes the old grounds as `themeColor` | `face` from `src/styles/face.ts`, and `groundOf('light')` and `groundOf('dark')` from `src/lib/ground.ts` |
| `shell-alerts-in-rail` | an `AppShell`, in any file, handed `tools` and no `alerts` | `alerts={<ShellAlerts alerts={alerts} rail />}` beside `tools`, or the bell is drawn nowhere under a mouse; no check, test or build says so, so look at a page |
| `page-lead-removed` | a page that imports the page-loading card's lead room, or a loading state that passes `lead` | nothing: delete the `description` passed beside `name`, the function that worked it out, the import and `lead` |
| `record-beside-removed` | a call of `record` from `src/lib/facts.ts` that passes `beside` | nothing: delete the option; where the line is drawn beside its own figure, write the line in that file |

1.0.1 adds two, for what 1.0.0 stopped drawing:

| Id | Reported when a team-owned file still has | What to write instead |
|----|-------------------------------------------|-----------------------|
| `tiles-band-draws-no-finding` | a `MetricTile` with `finding` or `points` in a file that draws `<Row split="tiles">` | the words in the tile's `note`, or the tile in a `Row` with any other `split`; no check, test or build says so, so look at the page |
| `shimmer-class-removed` | the class `shimmer` | `NotYet` for a card on its way, `Skeleton` for a line |

1.10.0 adds three, for what the look says itself since. A project that wears no brand draws the same without them:

| Id | Reported when a team-owned file still has | What to write instead |
|----|-------------------------------------------|-----------------------|
| `layout-face-module` | a `next/font` call that sets `--font-face-sans`, or a path to the release's own font file | `face` from `src/styles/face.ts`, and `className={face.variable}` on `<html>` |
| `corners-computed` | a stylesheet that sets one of `--radius-xs` to `--radius-xl` | `--radius-control`, `--radius-card` or `--radius-tag`, from which the five are worked out |
| `main-button-from-pigment` | a stylesheet that sets `--accent-fill` and not `--pigment` | `--pigment`, which the fill and the colour under the pointer both follow |

The consumer smoke (`--update`) updates a project adopted and a project created with each of the newest releases before this one (`--origins`: three in the consumer gate). It resolves the migrations the update reports, as `references/update.md` tells an agent: a created origin, whose files are the template's,
takes the release's versions of the affected team-owned files (never a test) and the files that arrived with them; an adopted origin,
whose pages are the team's own, makes the minimal edit the instruction names. It then records the resolutions and
finalizes, so `test:t1`, the build and its route and size checks run on the result, and checks the team's own files kept their bytes.

### The keep register

`.meridian/keep.json` is a JSON array of exactly `{ "path", "reason" }` entries, for a managed file the team keeps
its own version of on purpose. An update leaves a kept file as it is; when the new release removes it, it stays and is
recorded as retired. The checks refuse an entry for a path Meridian never managed (or retired and left in place). A
managed file the team deleted is not a conflict: the update records it as kept deleted and leaves it out on every later
update, and removing its entry brings it back on the next one. A file `create` never delivered — it removes the Atlas
after copying, and ships no test of Meridian's but `tests/setup.ts` — is in neither the manifest nor the project, and no update adds it. An aborted update takes back
the kept-deletion entries it wrote, leaving the register as it found it.

### `brand`

`npx zz-meridian@<installed version> brand [brand flags] [--allow-dirty]` shows or changes the brand of a project with
no hand edits. With no brand flag it changes nothing and prints the brand as it is now, one line each for name, colour,
logo, icon, icon ground and theme, with the flag that changes each part under it and what an unset one uses instead;
a logo or icon nobody has changed prints `Meridian's own (the default)`. That needs no clean git tree.

With flags it rebuilds the old and the new brand from the running release (never from the working copy), refuses when
any brand output differs from what the release generated (so it cannot overwrite the team's work), and then writes the
copied logo (`public/logo.svg`) and icon (`public/app-icon.svg`), the brand outputs, `src/app.config.ts` and the manifest
together or changes nothing. `--logo` and `--icon` take paths from the folder the command runs in; a missing file, a
file that is not an SVG or an icon that is not square is refused in one sentence before anything is written. `--icon`
is refused without `--icon-ground`, the CSS colour the icon is drawn on, unless the project already has an `iconGround`.
Giving `--logo` without `--icon`, while `public/app-icon.svg` is still Meridian's drawing, removes that file and the
`icon` and `iconGround` fields in the same step, so the installed icon is drawn from the project's logo; an icon of the
project's own stays.
The manifest records `/logo.svg` and `/app-icon.svg`, the project's own paths, never a path on someone's computer, and
`src/app.config.ts` and `public/` are the project's own: `update` never touches them and later updates do not need the
original logo or icon file. If a write fails half way, every written file is put back, the copied logo and icon included.
It refuses a change during an update session, when the project's manifest version is not the running one (run `update`
first), or on a dirty tree (`--allow-dirty` overrides). It is distinct from `update`, which replays the recorded brand;
the product's own `pnpm brand` stays a local edit that the next update would stage.

## The manifest

`.meridian/manifest.json`, committed in the project, written by `create` and `adopt` so that every project can `update`
later. It records the release the project was copied from, its brand, and a hash of every file Meridian manages, and of
no other: not `src/app.config.ts`, `scripts/verify.config.ts`, `app/` (even a started file the `create` route lets
an update replace), `docs/` or `src/views/` (apart from `src/views/console-chrome.tsx`). Projects from 0.3.0 also recorded those; their first update removes them from the
manifest and leaves the files on disk. The manifest moves only when an update is finalized or a rebrand completes:

```json
{
  "version": "0.2.0",
  "route": "adopt",
  "brand": { "name": "Acme Ops", "hex": "#2E6BE4", "logo": "/logo.svg", "icon": "/app-icon.svg", "icon-ground": "#10131c" },
  "files": { "src/components/ui/button/index.tsx": "sha256-…" }
}
```

## Package managers

The gates run `node_modules/.bin/<tool>` directly (`scripts/lib/bin.ts`), which works under any package manager, and
`adopt` installs with whichever lockfile the project has. The requirement is Node 22.18, and Chrome for the browser
checks.

## Release pipeline

Modelled on the release pipeline of the owner's earlier packages, one package instead of two:

1. **Dispatch**: `gh workflow run release.yml -f version=<v> [-f dry_run=true]`, from `master`. The version must equal
   `cli/package.json`'s and the tag must be unused.
2. **Gates** (ubuntu-24.04, 4 CPUs, the reference profile): `publish` needs exactly `build`, `static`, `consumer`
   and `recovery`. `static` runs the static checks, the type check, lint, every Tier 1 test file except the deep
   tests (which includes the package's own `tests/cli-*`), `next build` and the route policy.
   `consumer` runs the consumer smoke from the built tarball: adopt, create, and update from each of the last three
   releases, without the created dashboard's rest sweep. `recovery` runs the update's recovery and failure cases
   (`--update-all`): an interrupted update, a failed install, a type error, abort, a dirty tree and a rebrand. The
   four browser sweeps, the deep tests, the created dashboard's rest sweep, the Postgres suite and the Tier 2
   measurements run after the release, in `after-release.yml` (below); none of them blocks the publish or the tag.
   When each command runs, in a project and in this repository, is `docs/testing.md`'s `## When each runs`.
3. **Pack and assert, before anything is irreversible**: `npm pack` in `cli/`, then on the tarball: the bin has its
   `#!/usr/bin/env node` line; `payload/skills/zz-meridian/SKILL.md` and its references are there; at least 60 component
   folders are there; no `node_modules/`, `tests/` of the CLI, `out/` or `.next/`.
4. **Consumer smoke, from the tarball** (`smoke.ts --adopt --create --update --origins 3` in `consumer`; `--update-all` in `recovery`; `--create --created-rest` in the after-release `created` job):
   - `adopt` into `cli/test/fixture-next-app` (a minimal App Router app with two pages, its own stylesheet, a button and a data module), then
     install, `tsc --noEmit` and `next build`, all green. This is the test that keeps the Route A list complete.
   - `create` into a clean folder, then its `test:t1` and `next build`; the after-release `created` job runs the rest sweep against that build (`--created-rest`).
   - `update` from each of the last three releases (adopted and created, read from the registry): a dry-run that writes nothing, the
     update, what it reports resolved, finalize with the Tier 1 checks, the build and its route and size checks, and the team's bytes unchanged.
     The updater's own stages and each migration have their tests (`--update-all`, `tests/cli-*`).
5. **Publish** the tarball with `npm` 11.5.1 or newer through trusted publishing (OIDC), with `--provenance`. `pnpm
   publish` does not perform the OIDC exchange.
6. **The registry's package**: `npx zz-meridian@<version> --version` answers the version, the registry's tarball has the
   tested tarball's sha256, and it carries a provenance attestation. The bytes passed step 4 already; two paths still
   change once the version is published, and run here, in about 10 seconds: `create` from the registry (npm renames a
   packed `.gitignore` on install, so the project must have one), and `update` to the version in a project created
   with the release before (it compares the running package with the registry's only once that one exists). A failure here is an unsuccessful release, not a rollback: the version stays published and untagged
   until a fix is released.
7. **Tag `v<version>` last**, then the GitHub Release with the version's `CHANGELOG.md` section as its body.
8. **The public demo** is then deployed from that tag at https://meridian.zz.place; `.claude/commands/release.md` says how the demo moves to the tag and is checked, and `.github/workflows/demo.yml` builds and deploys the image, refusing a commit the tag does not point to.

`dry_run` stops before publishing; it does not dispatch `after-release.yml`. After the tag, the release job dispatches `after-release.yml` with the tag as its `ref`; the workflow never touches the tag or npm.

**After the release** (`.github/workflows/after-release.yml`, `workflow_dispatch` with a required `ref` input and an optional `baseline` input, dispatched by the release job with the tag or run by hand with any tag or commit): the four browser sweeps (`sweep-audit`, `sweep-interactions`, `sweep-keyboard`, `sweep-rest`); `deep`, the browser-fixture tests a change since the release before reaches, in two parts; `created`, the created dashboard's rest sweep; `postgres`, the Postgres fixture against a Postgres and a PgBouncer; and `tier2`, the Tier 2 measurements with `continue-on-error`, reported and never failing. `tier2` builds baseline and ref on the same runner and measures three alternating passes of each, taking the median; baseline defaults to the release before ref, or the newest release tag merged into ref when ref has no release of its own. `tier2-attach` puts `perf-record.json` and the Tier 2 table on the Release when ref is a tagged release; a comparison run with an explicit `baseline` attaches nothing. There is no `perf-history.json`. The final `summary` job writes one line to the job summary: every check passed, the checks that failed with "Fix it in the next patch", or the checks that did not run and why, opening with `v<version> is released.` for a tag or `Commit <sha7> is not a release.` for another ref. Nothing runs on a schedule. The rules are in `docs/testing.md`.

A `/release` runbook (`.claude/commands/release.md`) holds the judgement before dispatch — the version, the changelog
section and the docs sweep — and moves the public demo to the tag afterwards. A `cli/scripts/set-version.ts`
writes the version into `cli/package.json` and the root `package.json`, and refuses a version with no section in
`CHANGELOG.md`.

## One-time setup (the maintainer, once)

npm configures a trusted publisher only on a package that exists. The maintainer created `zz-meridian` with a
`0.0.0-stage` placeholder, then on npmjs.com → `zz-meridian` → Settings set the trusted publisher (GitHub Actions,
`zhixuan312` / `zz-meridian` / `release.yml`, environment `npm`, "Allow npm publish" on) and Publishing access to
require 2FA and disallow tokens. 0.2.0 itself was published from the maintainer's laptop, with 2FA, before the
publisher was set: the exact tarball the dry run had tested (its sha512 matches), so it carries no provenance. The
release run then found it on the registry, skipped the publish, and finished the consumer check, the tag and the
Release. From 0.2.1 on, only the workflow, from `master` through the `npm` environment, can publish, and every
version carries provenance. The placeholder can be deprecated.

## Versioning

The design system and the package share one version, under the rule at the top of `CHANGELOG.md`: a fix is a patch; a
feature, or several released together, is a minor; a change of the framework or infrastructure underneath, or a very
large feature release, is a major. Between releases, changes are written under `[Unreleased]`, which becomes the next release's section.

## Phases

- **v1**: `create`, `adopt`, `skill`, the manifest, package-manager-agnostic scripts, the pipeline, the
  fixture test.
- **v2**: `update` (dry-run, update, report, resolutions, finalize, resume, abort), the keep register, `brand`, the session
  checks in `test:release`.
