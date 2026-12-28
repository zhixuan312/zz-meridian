# zz-meridian

Bring [ZZ Meridian](https://github.com/zhixuan312/zz-meridian), a dashboard design system for Next.js, into your
project, or start a new dashboard on it. The package copies the files in and installs the agent skill; nothing in your
dashboard depends on it afterwards.

See what it builds at [meridian.zz.place](https://meridian.zz.place), and open the template and its Design Atlas in the
read-only demo at [demo.meridian.zz.place](https://demo.meridian.zz.place).

## The one sentence

Give your coding agent (Codex, Claude Code, or any agent that can run a shell) this, with what you want in your own
words at the end:

> Run `npx zz-meridian@latest skill --global`, then follow the zz-meridian skill it installs to: [what you want, in your own words]. Done when its hand-over says the Meridian standard is met, or names what only I can decide or provide.

In Claude Code or Codex, send it as a goal (`/goal Run npx zz-meridian@latest skill --global, then …`): the agent keeps
working until the condition holds, and a separate model checks it after every turn against the hand-over, which quotes
its evidence. The sentence says what you want; the skill carries how good it has to be. It builds, renders every view at
phone and desktop width in both themes, scores each one on a scoreboard of floors (measured by the browser
diagnostics) and craft (judged on the renders), and improves it round by round until nothing is weak,
deciding what it can find out and recording each decision it made for you. You get the finished product, the renders,
and the few questions only you can answer.

The skill picks the command from what you said and what is in the folder, and names it before running anything:
`adopt` to change this Next.js App Router project in place ("make this admin panel look professional"), `create` for a
new dashboard in a new folder ("build an ops dashboard", "a new one based on this folder, in another folder"), and
`update` or `brand` for a project that already has Meridian.

The journey from that command to the standard — the order of the steps and what "met" means — is the skill's `SKILL.md`.

## Commands

```sh
npx zz-meridian@latest adopt [brand flags]        # bring Meridian into this Next.js App Router project
npx zz-meridian@latest create <dir> [brand flags] # start a new dashboard
npx zz-meridian@latest update [--dry-run] [--verbose] # update this project (the dry-run writes nothing)
npx zz-meridian@<version> brand [brand flags]     # show the brand, or change it, with the version in .meridian/manifest.json
npx zz-meridian@latest skill [--global]           # install only the agent skill
```

Brand flags: `--name "Acme Ops"`, `--hex '#2E6BE4'` (or `--hue 250 --chroma 0.14`, or `--accent meridian|azurite|verdigris|cobalt-violet|ink`), `--theme dark|light`,
`--logo <path to an SVG>`, `--icon <path to a square SVG>`, `--icon-ground <CSS colour>`,
`--workspace`, `--timezone`, `--currency`, `--user`, `--role`. `--logo` copies the SVG to `public/logo.svg` and sets
`logo: '/logo.svg'` in `app`; `--icon` copies a square SVG to `public/app-icon.svg` and sets `icon: '/app-icon.svg'`.
`--icon-ground` is the CSS colour the icon is drawn on; `--icon` without it is refused unless the project already has an
`iconGround`. A new project starts with Meridian's own logo and icon (`logo: '/logo.svg'`, `icon: '/app-icon.svg'`,
`iconGround: '#666197'`, both files in `public/`); giving `--logo` without `--icon` while the icon is still Meridian's
drawing removes `public/app-icon.svg` and the `icon` and `iconGround` fields in the same step, so the installed icon is
drawn from the project's logo, while an icon of the project's own stays. A logo or icon path is read from the folder the command runs in; a missing file, a file that is not an SVG
or an icon that is not square is refused in one sentence before anything is written. `--workspace` sets `app.workspace`, the environment
the product runs as ("Production"): the line under the name in a rail with one navigation. It does not touch the
navigation workspaces.
`--timezone` must be accepted by `Intl.DateTimeFormat`, for example `UTC` or `Europe/London`; an unsupported zone is refused rather than saved.
Quoted brand strings remain literal values across repeated rebranding; changing a role does not rewrite the person's existing name.
Every valued flag needs its own value, including with the standalone `pnpm brand`: missing values and a following flag used as a value are refused before any configuration changes.
Commands reject extra positional arguments before changing files: only `create` takes a folder argument.

**adopt** copies Meridian's tokens, styles (with the look's one face, Sora), components, gates and scripts into `src/`, `tokens/` and `scripts/`;
merges the dependencies and scripts it needs into your `package.json`; adds the `@meridian/*` alias to your
`tsconfig.json` (yours is kept as `tsconfig.before.json` when it carries comments or trailing commas, which JSON
cannot hold); replaces your global stylesheet (yours is kept
beside it as `*.before.css`); preserves string keys and values in your TypeScript configuration, including punctuation;
brands it; adds Meridian's managed block to your `AGENTS.md` between two markers, keeping your own text there byte
for byte; writes an empty `docs/brief.md` (your product, users, data, decisions and glossary) if you have none; installs the skill into
`.agents/skills/` (Codex) and `.claude/skills/` (Claude Code); records every Meridian file it copied in `.meridian/manifest.json`;
installs and reports route-generation and TypeScript diagnostics. An installation failure exits nonzero, and so does a
failed type check (`types: fails`); the files stay adopted, so fix those diagnostics, which may be repairs your existing
routes need, and run the gate. If the project has its own `public/logo.svg` and no `public/app-icon.svg`, `app.logo`
points at that drawing and no `public/app-icon.svg` or `icon`/`iconGround` fields are written, so the installed icon is
drawn from the logo; a favicon of the project's own (`app/favicon.*`) is left alone and adopt adds no install routes.
Every card's `README.md` is copied next to its component, managed, so an agent reads the
specification of the version the project has. Your routes, your data layer
and your own components are not touched. Meridian's files import each other by relative path, so a
`components/ui/button` of your own is never confused with Meridian's; your code imports Meridian as `@meridian/…`.
Supported dependency specifications below Meridian's required floor are raised, including within the same major;
newer versions are kept. Custom specifications are kept with a note to confirm compatibility.

It refuses, and writes nothing, when the git tree has uncommitted changes (so its change is one reviewable diff), when
the project is not Next.js with the App Router, or when a file it would copy already exists with other content.
Both agent skill destinations are checked before adoption writes anything; skill files and folders that are symbolic
links, including dangling links, are refused even when their targets hold identical packaged content.

**create** copies the template into a new folder, branded as your product, with the Design Atlas and the design
system's own documents left out. Of `tests/`, only `tests/setup.ts` (Meridian's) and `tests/examples/` (the team's starting point) come with it.

**update** moves a project adopted or created with 0.3.0 or later to this release. `update --dry-run` shows the plan and
writes nothing; run it first.
- It fetches the release the project was copied from, checks it against the registry's integrity record, and replays
  that release and this one in a scratch folder. If a file the manifest recorded does not match the replay, it stops.
- It replaces every Meridian file you have not touched, adds the new ones and removes the retired ones. A file you edited,
  deleted or kept (`.meridian/keep.json`) is never overwritten: an edited or deleted one is staged as base/ours/new copies
  for you to merge.
- Import-only equivalence is checked conservatively on leading static imports and re-exports. Text, comments, dynamic
  imports and declarations after other code remain exact; uncertain differences are staged for review rather than erased.
  Alias mappings are read from live JSONC configuration with `baseUrl`, ignoring commented-out mappings.
- It adds the dependencies and scripts this release needs to `package.json` and updates Meridian's managed block in
  `AGENTS.md`; an older version of the same major is raised, and a newer version, an older major or a script you
  chose yourself becomes a migration to resolve, never a silent change.
- A completed update remembers the project and release values of each `package.json` migration you resolved, and a
  later update does not raise that item again while both values stay the same; it says `Kept as you answered before:`
  with the items. A changed value, a broken item (a dependency whose major is too old, a script calling a file the
  release removes) or an unfinished update asks again.
- It reports a migration for each interface the release changed where one of your own files still has the old shape,
  such as `cache-components-config` or `nav-needs`. `cli/src/migrations.ts` holds every one; resolve them as the skill's
  `references/update.md` says.
- 1.0.0 is a breaking release: updating to it takes the new look. A project that wants to keep the look it has stays on
  0.44.1. The update reports up to seven migrations, each only for the files of yours it holds for, with what to write
  in `MERGE.md`: `button-danger-removed`, `records-skeleton-filters-removed`, `key-value-columns-two-removed`,
  `layout-face-and-ground`, `shell-alerts-in-rail` (no test shows a missing bell: look at a page on a desktop),
  `page-lead-removed` and `record-beside-removed`. Your pages are yours: they take the new parts and colours, and keep their own arrangement.
- 1.0.1 adds two, for what 1.0.0 stopped drawing: `tiles-band-draws-no-finding` (nothing fails: look at the page) and `shimmer-class-removed`.
- 1.10.0 adds three, for what the look says itself since: `layout-face-module`, `corners-computed` and `main-button-from-pigment`. A project that wears no brand draws the same before they are resolved.
- A created project receives no test of Meridian's but `tests/setup.ts`, which is managed; `tests/examples/` is the team's starting point and stays the team's. A test an earlier release shipped is deleted when you left it untouched and staged when you edited it.
- Everything it did and everything left to do is in `.meridian/update/<version>/MERGE.md`. Resolve the items, then run
  the pinned `npx zz-meridian@<version> update --finalize`; `--resume` continues an interrupted run and `--abort` restores
  what it changed. Only finalize records the new version: it runs `test:t1` (the Tier 1 tests affected by the change,
  the static checks and the type check), one production build, the route policy and the size checks. `test:release`
  remains the project's own gate before it ships.
- Failure and coverage metadata is recorded literally in the report, including `$` sequences; it is not interpreted as report-template syntax.
- It refuses, writing nothing, on a dirty git tree (unless `--allow-dirty`) or while another update is open. `--verbose`
  lists every file.

**brand** changes the brand of a project built on Meridian with no hand edits: it rebuilds the brand outputs (tokens and
styles) and `src/app.config.ts` for the new flags, copies `--logo` to `public/logo.svg` and `--icon` to
`public/app-icon.svg`, and records the new brand and baseline hashes in the manifest together, or changes nothing. The
manifest records the project's own `/logo.svg` and `/app-icon.svg`, never a path on your computer, and `src/app.config.ts`
and `public/` are the project's own: an `update` keeps the logo and the icon without needing the original files. With no
brand flag, `brand` changes nothing and prints the brand as it is now (name, colour, logo, icon, icon ground, theme),
with the flag that changes each part and what an unset one uses instead; a logo or icon nobody has changed prints
`Meridian's own (the default)`. That needs no clean git tree. Giving `--logo` without `--icon`, while `public/app-icon.svg`
is still Meridian's drawing, removes that file and the `icon` and `iconGround` fields in the same step, so the installed
icon is drawn from the project's logo; an icon of the project's own stays. It refuses a
change when a brand output was edited, while an update is open, or on a dirty tree (unless `--allow-dirty`). Run it with
the version the manifest records. The project's own `pnpm brand` still works, but its changes count as your edits.
If a write fails, rollback attempts every changed file, the copied logo and icon included. A failed restore names each
affected path and its error; recover those files before retrying rather than assuming the original tree was restored.
Update and brand write replacements through private temporary directories beside their destinations, so an existing
temporary-path symbolic link cannot redirect a write. A failed replacement cleans up its own temporary output.

**skill** checks both `.agents/skills/zz-meridian` and `.claude/skills/zz-meridian` before writing either. Identical files are retained; different content or symlinks are refused. Move a customized copy aside, install the shipped skill, then reconcile the customization manually rather than losing it to an overwrite.
An incomplete package without its `SKILL.md` is refused before either destination is written.

The standard a project on Meridian is built to is
[data-layers.md](https://github.com/zhixuan312/zz-meridian/blob/master/docs/data-layers.md): the four layers between a
database and the screen, the contract a backend answers, and the six rules a project switches on in its own
`scripts/check.local.ts`.

Requires Node 22.18 or newer. The three test commands run without Google Chrome; the browser diagnostics under `scripts/` need it.

## What this package does not do

It has no dependencies and no install scripts: running it executes only its own code, and only when you call it. It
sends nothing anywhere; the only network access is your package manager's install, which you can skip with
`--no-install`, and `update` reading releases from npm. Every release is built and published by GitHub Actions with npm provenance, so the registry shows the
commit and workflow each version came from.

## Privacy and feedback

The package collects nothing: no telemetry, no analytics, no account, and the template turns off Next.js's anonymous
telemetry. It talks to npm only, when `npx` fetches it and when `update` reads releases. Feedback reaches us only as a
[GitHub issue](https://github.com/zhixuan312/zz-meridian/issues/new/choose), a Bug or a Feature request; issues are
public, so leave out anything that identifies you, your organisation or your product, and describe the problem with
Meridian's own template or sample data.

## Maintaining this package

From the repository root, run `node cli/scripts/build-payload.ts` before `pnpm exec tsc -p cli/tsconfig.json` and packing. The producer reads committed `HEAD` by default; use `--worktree` to try uncommitted tracked changes. It also generates `cli/src/update-session.ts` from the canonical standalone `scripts/lib/update-session.ts`, using the same source provenance as the payload. Edit only the canonical module, never its generated CLI companion.
The payload leaves out Meridian's own documentation (`docs/`, `decisions/`, `CONTRIBUTING.md`), the Atlas and every card's
`preview.tsx`. A created and an adopted project both receive each card's `README.md`; the changelog stays in the package,
where `update` reads it for the release notes in `MERGE.md`.
The payload excludes `.env` and its variants at every directory depth, even when tracked; deliberate `.env.example`
files remain available as public configuration templates. Never put credentials in an example file.

The template's copied-command regression runs real cURL on loopback and needs a POSIX shell and `curl`, with no external endpoint or credentials.

## License

MIT: the text is `payload/LICENSE` in the package and `LICENSE` in a project `create` makes.
