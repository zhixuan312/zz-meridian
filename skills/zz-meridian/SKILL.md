---
name: zz-meridian
description: >
  Two functions. LEARN a brand: turn a company's website, screenshots, PowerPoint, Word, PDF or brand guide into its own
  dashboard design system, once, for every dashboard after ("learn our brand", "here is our site, make it look like us",
  "add our design system"). MAKE a dashboard: build a production-quality dashboard frontend on Meridian, a dashboard design system and Next.js template (dark-first,
  DTCG tokens, React components, charts, tables, MCP App views for AI hosts), then validate it against Meridian's
  standard. Use this whenever someone wants to build, scaffold, start, redesign or restyle a dashboard, admin console,
  analytics page, internal tool, ops or monitoring UI, back office, or an MCP App view, whether they give a one-line
  idea, a spec, a data schema, screenshots, or an existing frontend to improve. Use it even when they don't say
  "Meridian" or "design system": "I need an admin panel for our orders", "make our dashboard look professional",
  "turn this CSV into a dashboard", "add a console to this repo".
---

# ZZ Meridian: learn a brand, make a dashboard

This skill has two functions. Do the one that was asked for; do both, in this order, when both were.

| They ask for | The function | Follow |
|---|---|---|
| Their brand to be learned, or dashboards to look like them from now on: "learn our brand", "this is our website", "use our template" | **Learn** | `references/learn.md`, and nothing below it |
| A dashboard, a page of one, a change to one, an update or a judgement of one | **Make** | everything below |
| A dashboard in a brand that is not kept yet: "a console for our orders, in our style, here is our site" | **Learn**, then **Make** | `references/learn.md` whole, then everything below |

Make never asks which brand to use. `create` wears the one kept on this computer and says which; with none kept it is
Meridian's own look. `npx zz-meridian@latest learn list` shows what is kept.

# Make a dashboard

Meridian turns a description of a product into a running, branded dashboard that meets Meridian's standard. The person
you are helping should not need to learn Meridian, or say how good it has to be: they give you one sentence, and you do
the homework, build it, judge it from every side and keep improving it until it meets the standard, then hand over a
finished product and a short, honest account of it.

You work unattended from the sentence to the hand-over. `references/standard.md` is the bar and the way to reach it: the
register (the look it answers to: `optional:docs/register.md` when present, else the `BRAND.md` of the brand the project
wears, in `optional:.meridian/brand/`, else `references/register.md`, Meridian's own; it never changes a floor, a required
state, accessibility or the loop), the scoreboard of floors and craft you keep for every view, the loop you run until it holds, and which
decisions are yours and which wait for the person. Read it before you build, whatever the request: a new dashboard, a
redesign, one new page or a restyle all end at the same standard.

The template lives at `https://github.com/zhixuan312/zz-meridian`. Its own `example:README.md`, `example:CONTRIBUTING.md`
and `optional:docs/` are the full specification; this skill is the route through them. If you are reading this file inside a
clone of the template (for example `/tmp/meridian/skills/zz-meridian/SKILL.md`), that clone is the template: use it
wherever a step fetches the template, and read the references next to this file. Once a project has its own copy of
the skill (`optional:.agents/skills/zz-meridian/` or `optional:.claude/skills/zz-meridian/`, which `create`, `adopt` and `update`
keep at the project's Meridian version), follow that copy in it.

A path written `optional:<path>` may not exist in every project (a page the product deleted, a file only some projects
have); `example:<path>` is in the template or in some projects only — the guide a `--product` brand deletes, a file only
some projects keep — and where it is the shape of something you write, the sentence says so. Every other path the skill
names exists.

## The rules that always hold

These hold in every project, however it started, and nothing below overrides them.

- **Build up, never sideways.** A page arranges patterns, a pattern composes components, a component is built from
  tokens. A value you need is a token, never a literal.
- **Never a literal colour, and never a Tailwind utility outside Meridian's scales.** `node scripts/check.ts` reports
  a literal colour without failing and fails on a Tailwind utility outside Meridian's scales or a palette class; the
  utilities render nothing (see "Things that render nothing" in `references/customize.md`).
- **Tokens are generated.** After a change in `tokens/`, run `pnpm tokens`. Never edit `src/styles/tokens.css`,
  `theme.css`, `forms.css` or `look.ts`.
- **Agents read freely and write only through a Proposal.** Mark agent work with the Agent mark and "via"
  (`references/agents.md`).
- **Data has four layers, and one place a backend is touched.** The database, `optional:src/data/` (the seam: the only place your
  backend is touched), `optional:src/logic/` (the business logic) and what draws. `references/data-layers.md` is the standard:
  the contract a backend answers, the seven direct reads, and the ordered path an existing product follows to the four
  layers. It is advice; `node scripts/check.ts` holds the six rules that a machine can decide, once the project sets its
  own switch in `optional:scripts/check.local.ts`: the data-import, logic-import and renderer rules report
  (`reported, not failed`), and direct reads, direct queries and a client module importing a reading logic module fail.
- **Done is when the scoreboard says so.** While editing, run the smallest tests that prove the change, named by file,
  and look at the page when something visible changed; a check that passed is not run again on the same content. Run
  `pnpm test:t1` once when a piece of work is complete, `pnpm test:t2` only when its figures are wanted, and
  `pnpm test:release` once before the project ships. The work is finished only when `pnpm test:release` passes with nothing
  failed and nothing unrun the project can run, and every view is rendered, scored and none is Weak
  (`references/standard.md`). Never against a live backend: the browser sweeps press every control, Delete
  included, so a project whose pages call a live API or read a database names a `fakeApi` (or says `noLiveApi`) in
  `scripts/verify.config.ts` first (`references/existing-project.md`, the step that gives them a fake API).
- **Commit locally, never publish.** Commit each verified change on its own with the paths named. Pushing, a release, a
  deploy, production data and the feedback issue wait for the person's yes.

## Choose the route before anything else

Whatever the words, the person wants one thing: a dashboard on Meridian. What you decide is **where its code lives**
and **which folder you may write to**, and that picks one of four commands. People rarely name the command, so read
the intent, not the verb: "change this product into our new dashboard", "redo this with Meridian", "make a new one
based on this folder in another folder" and "build me an orders console" are all requests for a dashboard; they
differ only in which folder ends up holding it.

| What is true | The route | The command |
|---|---|---|
| `optional:.meridian/manifest.json` exists in the folder they want changed | Already on Meridian: update, rebrand or keep building | `update` or `brand` (the next section), or straight to step 5 |
| They want **this** project changed in place ("restyle this", "change this product into our dashboard", "make our admin look professional"), and it is Next.js with the App Router | Adopt, here | `npx zz-meridian@latest adopt` (`references/existing-project.md`, Route A) |
| They want this project changed, and it is another stack (Vite, CRA, Remix, Vue, a static page) | A new project next to it, ported from it | `create <sibling folder>` (`references/existing-project.md`, Routes A2, B, C) |
| They want a **new** dashboard: in another folder, "based on" or "from" this folder, a schema, a CSV, a spec or nothing | Create, elsewhere; what they pointed at is input you read, never a folder you write | `npx zz-meridian@latest create <new folder>` |
| They ask whether it meets the standard, or what is wrong with it, and to change nothing yet | Evaluate: the loop's steps 1, 3 and 4 only (`references/standard.md`), and a hand-over that is the scoreboard and what keeps it from the standard | none; nothing is written outside `out/` |

Rules that settle the hard cases:

- **The folder they name to read from is not the folder you write to unless they said "this", "here" or "in place".**
  "Based on this folder", "use this as the source", "copy what this does" mean: read it, create next to it, leave it
  untouched.
- **`create` writes only into a folder that does not exist or is empty**, and **`adopt` changes the project it runs in**.
  Never run `adopt` in a folder they asked you to leave alone, and never `create` inside an existing project.
- **Two routes fit and nothing decides between them** (an existing Next.js app here and "build me a dashboard for
  this"): ask once, with in place (`adopt`) as the recommended option when they said "this" or "our", and a new folder
  (`create`) when they said "new" or "another". With no way to ask, take that recommendation and say so in the
  hand-over.
- **A run that stopped part-way is resumed, not restarted.** When `out/standard/` exists, an earlier run left its
  scoreboard, log and questions there: read them, treat its uncommitted work as yours to verify (build it, check it, keep
  what holds), and carry on from where the log stops. A folder on Meridian named only as a source ("based on this") is
  still read, never written: `create` next to it, and port its data seam, fake API and tests along with its pages.
- **Say the route in one sentence before the first command**: "This is a Next.js App Router project you want changed
  in place, so I am running `adopt` here." A wrong route is cheap to stop before the command and costly after it.

## Updating or rebranding a project that already has Meridian

When `optional:.meridian/manifest.json` exists and the person asks to update Meridian, or to change the brand, do not
follow steps 1 to 8: the project is already built.

- **Update.** Read `references/update.md` and follow it: `npx zz-meridian@latest update --dry-run` first, then the real
  update, the resolutions it asks for, and the pinned `--finalize` command it prints (with `--resume` and `--abort` for
  an interruption or a change of mind). Read `references/ownership.md` for which files are Meridian's and which are the
  team's; an update changes only the first, and a team keeps one of its own on purpose through `optional:.meridian/keep.json`.
  An update across a release that changed an interface reports a migration for each; `references/update.md` says how
  to resolve every one, and `references/cache.md` and `references/live.md` say what the starters they name must do.
  1.0.0 is a breaking release: a project that updates to it takes the new look, and one that wants to keep the look it
  has stays on 0.44.1. Say so before the real update; `references/existing-project.md` ("What a later update asks")
  names its seven migrations.
  When the project is already on the running version, `update` prints `already at <version>; nothing to update`:
  say so in a one-line hand-over and stop. After an update that changed files, it is finished when the project meets
  the standard again (`references/standard.md`): run the loop on what it changed.
- **Wear a brand.** `npx zz-meridian@<the manifest's version> brand --look <a kept name or a folder>` dresses the project in
  a learned brand and keeps a copy in it; `--look ours` returns it to Meridian's own look. A brand that is not learned yet
  is learned first (`references/learn.md`). It is finished when the project meets the standard again, scored above all on
  Colour, Typography and the comparison with the brand's own page.
- **Rebrand.** `npx zz-meridian@<the manifest's version> brand [brand flags]`, from a clean git tree; with no flag it
  changes nothing and prints the brand as it is now and the flag that changes each part (that needs no clean tree). It
  prints `Meridian's own (the default)` for a logo or icon nobody has changed, with the flag that changes it. Use
  the same list as step 2: `--name`, `--hex` (or `--hue`/`--chroma`, or `--accent`), `--logo`, `--icon` with
  `--icon-ground`, and `--theme`. `--logo` and `--icon` copy the SVGs to `public/logo.svg` and `public/app-icon.svg`.
  `--logo` without `--icon` removes `public/app-icon.svg` and the `icon` and `iconGround` fields while that icon is
  still Meridian's own drawing, so the installed icon is drawn from the new logo; an icon of the project's own stays.
  Never hand-edit the brand outputs or set `logo`, `icon` or `iconGround` by hand; an edited brand output makes it
  refuse. Step 4's check applies to the new colour. The exact brand colour lives in the product's own logo (an SVG in
  `public/`, named by `logo` in `src/app.config.ts`), never in a token. The rebrand is finished when the project meets
  the standard again, scored above all on Colour.
- **The hand-over** for an update or a rebrand follows step 7, with what changed in place of "Pages".

## 1. Do the homework first

Before deciding anything, look at what you already have:

- **The working directory.** Is there a frontend? Read `package.json` (framework, React version, Tailwind), the routes,
  and how data is fetched. Note what exists, so the route and the pages build on it.
- **What the person gave you.** A spec, a schema, a CSV, an API description, screenshots, a brand guide. Extract the
  entities, the metrics that matter, the lists people browse, the actions they take, and any brand colour.
- **What you can infer.** A product that tracks orders needs an orders list and an order page; a monitoring tool needs
  health; anything with money needs period selection and deltas. Draft the page list yourself.

## 2. Decide from your drafts, and say what you decided

The sentence is the whole brief you will get, so turn the homework into decisions rather than questions:

1. **What it is and for whom.** The product name (from their app, repository or materials, else a plain name for what
   it does), who uses it, and the one question the home page must answer.
2. **Pages.** Your drafted list, each mapped to the closest Meridian preset (Home, list, detail, usage, services,
   settings, sign-in), each with the question it answers.
3. **Brand and surfaces.** The look is settled first: a brand they named or showed that is not kept is learned
   (`references/learn.md`); otherwise `create` wears the one kept on this computer, else Meridian's own. `--look ours`
   only when they ask for Meridian's. What follows is for a project that wears no learned brand, or for a flag that is to
   win over it. Brand is one list: name, colour, logo, installed icon and default theme. Take what the
   person gave: their colour, their logo SVG, a square icon SVG with the CSS colour it is drawn on, and their theme.
   A new project starts with Meridian's own logo and icon. When the person gave no logo, keep Meridian's own logo and
   icon and say so in the hand-over, with the command to change them. With a logo and no colour, take the colour from
   the logo for `--hex`. With neither a logo nor a colour, keep the default accent (`meridian`) and the system theme
   too, and say in the hand-over that the brand can be changed later, with the command. Never draw a logo. Under
   Meridian's register: dark first; MCP views only when they asked for the agent surface. A project register that names
   its own brand route or theme default is followed instead (`references/standard.md`, "The register").
4. **Place and units.** The timezone and currency from their materials, addresses or language, else this machine's
   zone and its currency: "today", "late" and every money figure depend on them. A currency is evidence of a place
   (a pound sign, a UK zone), stronger than the machine the run happens on. The person the rail shows signed in
   (`--user`, `--role`) is theirs when the product has one, else the team's name and a role; never the sample's. While
   the sample's records stand, the rail still draws the sample's person: it is the one `optional:src/data/access.ts` signs in, and
   becomes yours with your own records.
5. **What their words mean.** A term the request uses but does not define ("late", "best seller", "active") gets a
   definition you choose, written in the Glossary and as a question with your recommendation.

Write them into the brief (step 3), each decision in its Decisions section with its reason, and list them in the
hand-over, where the person can change any of them in one line. Before the first command that writes anything, tell them in two
or three sentences what you are building, by which route, and that you will come back with it finished.

The one question worth asking is the route, when "Choose the route" leaves two open and you have a way to ask: ask it
once, with your recommendation first. Anything else you are unsure of is a decision you make and record
(`references/standard.md`, "Deciding without stopping").

## 3. Get the template, branded

For an existing frontend, follow `references/existing-project.md` instead: "Before you change anything" first, then
`npx zz-meridian@latest adopt`.

For a new project (a folder that does not exist yet, or an empty one: `create .` works in an empty working directory),
with the step-2 decisions as flags:

```sh
npx zz-meridian@latest create <target> --name "<Product>" --workspace "<Workspace>" --timezone "<IANA zone>" \
  [--currency <ISO 4217>] [--user "<Name>" --role "<Role>"] [--look <kept name | folder | ours>] \
  [--accent meridian|azurite|verdigris|cobalt-violet|ink | --hex '#RRGGBB' | --hue <0-360> --chroma <0-0.24, typically 0.12-0.18>] \
  [--logo <path to an SVG>] [--icon <path to a square SVG> --icon-ground "<CSS colour>"] [--theme dark|light]
cd <target>
```

The whole brand goes in this one command. Left out, `--look` is the brand kept on this computer, and the command says which
it wore; a flag beside it wins for what it names, and a learned brand usually needs none. `--logo` copies the SVG to `public/logo.svg`, `--icon` copies a square SVG
to `public/app-icon.svg`, `--icon-ground` is the CSS colour the icon is drawn on (required with `--icon` unless the
project already has an `iconGround`), and `--theme` is the default theme. A logo or icon path is read from the folder the
command runs in; a missing file, a file that is not an SVG or an icon that is not square is refused in one sentence
before anything is written. The manifest records `/logo.svg` and `/app-icon.svg`, and an update keeps them. A new
project starts with Meridian's own logo and icon. Giving `--logo` without `--icon`, while the icon is still Meridian's
drawing, removes `public/app-icon.svg` and the `icon` and `iconGround` fields in the same step, so the installed icon is
drawn from the project's logo; an icon of the project's own stays. With no logo given, Meridian's logo and icon stay;
with neither a logo nor a colour, the default accent (`meridian`) and the system theme stay too.

`--workspace` sets `app.workspace`, the environment the product runs as ("Production"): the line under the name in a rail
with one navigation, and the name Settings starts the workspace with. It is not one of the navigation workspaces in `src/app.config.ts` (`references/customize.md`, "Navigation").

It copies the template, brands it, installs the dependencies, initialises git, installs this skill into the project
(`optional:.agents/skills/`, `optional:.claude/skills/`) and records every file in `optional:.meridian/manifest.json`. The person gets their
dashboard, not a copy of the design system: the Design Atlas, the card previews, the page specifications, `optional:docs/`,
`example:decisions/` and the changelog are left out, and the README and AGENTS.md are written for their product. Every card keeps
its own README next to its component. To look a component up while building, read
`src/components/<layer>/<card>/README.md` in the project, the specification of the version it has, not the one on GitHub.

Every product name, sample address and MCP tool name follows `--name`, so nothing of the template's own name is left
behind. A brand colour goes in as `--hex` and stays your colour: only lightness moves, and only as far as reading needs
(it solves contrast before writing), with no gradients. In the light theme the main button wears the colour exactly,
with white or dark words whichever reads; only a colour too pale to stand off the card takes the marks' colour. A
near-neutral colour (chroma under 0.06) that does not read as given takes Ink's lightness, and `--hue`/`--chroma` alone starts at lightness 0.52 in
light and 0.565 in dark, or at Ink's lightness when the chroma is under 0.06. The accent is registered everywhere and
checked by the contrast gate in every theme. Its output names the hue; when it warns that the hue is near a status hue,
the warning never blocks and step 4 says what to run next. To change the brand later, run `npx zz-meridian@<the manifest's version> brand` with the new flags; never `node scripts/brand.ts` by hand: the script is Meridian's and an update re-syncs it, but the edit it makes is in the team's own files, which nothing records.

Requirements: Node 22.18 or newer. A new project uses pnpm when it is installed or corepack can run it, npm otherwise;
an existing one keeps the package manager its lockfile names, and one with no lockfile gets npm, as `adopt` chooses. The
commands here say `pnpm`: in an npm project `pnpm test:t1` is `npm run test:t1`. The browser checks use Google Chrome (`CHROME=/path/to/chrome` if it is not where
the platform keeps it; a Chromium build works too). When one is missing, install it or point at what is there; in a
sandbox without network or a browser, ask for the access these steps need (the package install, starting Chrome and a
local server for the diagnostics). What still cannot run here does not stop the build: the floors it measures are `not run` with
the reason, and the hand-over says the standard is not yet proven and what would prove it.

Now fill the brief, so the decisions survive the conversation.

`adopt` and `create` have already written `optional:docs/brief.md` as a template with five sections: Product, Users,
Data, Decisions and Glossary, each holding one guidance line. If the file is missing (an older project), write it
from this template:

```md
# Product name

## Product
What this dashboard is for, in two or three sentences: who opens it, what decision it helps them make.

## Users
Who uses it and how often; what they know already; what they must never be shown.

## Data
Where the numbers come from (systems, tables, APIs), how fresh they are, and what now means for this product.

## Decisions
Brand, layout and behaviour choices already made, one line each with its reason, so no session re-decides them.

## Glossary
The team's own words for things, one per line: term and what it means here.
```

Replace each guidance line with what the request, their materials and step 2 settled, in English. Never invent a product
fact: a section nothing settled keeps its guidance line, and `node scripts/check.ts` reports it (`reported, not failed`) until it is written.
No secrets go into the brief (no keys, tokens, passwords or connection strings): the assistant and every later session
read it. The template's assistant reads Product, Users and Glossary, so those three say what a stranger needs to
answer a question about this product.

## 4. Check the brand colour

This step is for a colour given as a flag. A learned brand has its states kept clear of its own hue already, so with one
worn go on to step 5; a project register that names its own brand route is followed instead (`references/standard.md`,
"The register").

Status colours own three hues: critical near 22°, warning near 68°, positive near 158°. A brand hue within 20° of one
(a red, amber or green brand) makes every button and selection read as an alert or as "healthy", and the script prints
a warning when it happens; the warning never blocks the colour. Ask whether to move the hue: if they agree, run
`brand` again with `--hue <the nearest hue 20° or more away> --chroma <the same chroma>` (or `--accent ink` when no
nearby hue suits the brand), and record it in the brief's Decisions and the hand-over: it is one `brand` command to
reverse. The exact colour stays in their logo when they have one; Meridian does not draw a logo for them. If the
person keeps the original, keep the accent off figures and statuses: no `emphasis` on Metric tiles, and accent only on
actions and selection.

## 5. Build the product

Read `references/customize.md` and follow it. In short:

- **Reads, writes and live data go through the access seam** in a created project (an adopted one keeps its own data
  layer). Pages read with `read()` and writes invalidate their tenant
  (`references/cache.md`); the console keeps its tables fresh over one stream per tab (`references/live.md`, which also
  says plainly why the sample is a single process and holds the Postgres and Redis adapters).
- **Data first.** Write `src/data/<product>.ts` for the person's domain: real types from their schema or materials, and
  deterministic sample data until they wire their API. Pages import data from `optional:src/data/` and nowhere else. Delete the
  sample pages you replace. A domain change rewrites the seam's own files together: `optional:src/data/collections.ts` (the
  collections), `optional:src/data/access.ts` (the policy, which names about twenty of the sample's collections and its
  `Member` type), `optional:src/data/roles.ts` and `optional:src/data/features.ts` (the sample's role and feature ids).
  `collections.ts`, `optional:src/data/sample.ts` and `optional:src/data/sign-in.ts` import `optional:src/system/fixtures/`
  (and the bell's alerts, `readAlerts` in `optional:src/logic/alerts.ts`, are worked out from the same collections), so the
  fixtures and `optional:src/system/sample-cells.tsx` stay until nothing imports them: replace each collection's `rows` with
  the person's data first, then delete them. Prove the numbers before building pages: a `example:tests/data.test.ts`
  asserting the counts your pages need (vitest resolves `@/`; plain `node` does not).
- **Navigation** in `src/app.config.ts`; one line per page. A created project starts with the sample's three workspaces:
  keep them (every new entry names a `workspace`) when the person asked for several places to look, and take them out
  when they did not say (`references/customize.md`, "Navigation" says how). An adopted project has none.
- **Pages from presets.** Start each page from the closest template page and change what it shows, not how it is laid
  out. Every page has one protagonist (the overview's Tile, a featured metric, a table, a form), its name with its controls,
  and one line. On a page that leads with figures that line is a sentence that states them, worked out by a function
  with a test, with nothing under it, and the sample's titles and facts are replaced with the product's own
  (`references/customize.md`, "A title that states the figures"). What a card or a figure means waits behind a press on
  its title (`description`, `hint`), never behind a control of its own. A loading state is still cards in the parts'
  places, and a link that changes the page names the transition (`references/customize.md`, "Pages").
- **Remove what they did not ask for**: sample pages, their nav lines, their embed views, their entries in
  `example:src/system/content.ts` (if the Atlas stays), and the links that point at them. Settings is a sample page too:
  delete it unless asked, but know what goes with it. From 744px it is the one place in the console that sets theme,
  accent and density (the command palette sets the theme alone, and a phone's More sheet all three), and the
  assistant's on/off switch ("Show the assistant") lives there: keep the page, or tell the person those controls go
  with it — the panel then has no off switch in the console, and is on wherever the layout's `assistantConfig(process.env)`
  says a model is configured.
  `references/customize.md` has the checklist and the grep that finds what is left.
- **The assistant** is built in and off until `ASSISTANT_PROVIDER`, `ASSISTANT_API_KEY` and `ASSISTANT_MODEL` are set
  (`ASSISTANT_BASE_URL` is required for `openai-compatible`). Point `optional:src/data/collections.ts` at the person's data, and
  put their sign-in check in `optional:app/(dashboard)/layout.tsx`, in `optional:app/api/assistant/route.ts` and in every server action; see `references/customize.md`.
- **MCP App views** under `optional:app/embed/` only if they asked for the agent surface; see `references/agents.md`.

Build up, never sideways: use Meridian's components and tokens. A new colour, size or shadow is a token, never a literal;
a missing component is specified as a card per `optional:CONTRIBUTING.md`, which Meridian's own repository has. Interface copy follows `references/voice.md`: sentence case,
verbs on buttons, units and periods on every number.

## 6. Score it, and improve it until it meets the standard

Run the loop in `references/standard.md`, scoring looks against the register in force (`references/standard.md`, "The register"), until its stop condition holds: list every view into the scoreboard, measure
the floors, render and score the craft, fix every Weak and every failure, commit, and go round again. The commands:

```sh
pnpm test:t1                   # the tests affected by the change since the last green run, static checks and types first
pnpm test:t2                   # Tier 2 measurements only, compared with the last run and never failing
pnpm test:release              # every Tier 1 test including the browser sweeps, then every Tier 2 measurement, lint and the type check
pnpm build                     # the renders read a built app: under `next dev` they are pictures of the loading state
node_modules/.bin/next start --port 3100 & # then, for the renders (stop it with kill $!; with a fake API, set its address first: API_URL=<fake> node_modules/.bin/next start …):
node scripts/shot.ts / <every other view> --width 1440,390 --theme dark,light --whole-page
```

A render is evidence only from a built app (`references/standard.md`, "The craft"): under `next dev` a page's
browser-side reads can fail to fire, and the picture is of a skeleton that passes every check because it has nothing to
clip and nothing to contrast. Stop the server before `pnpm test:release`, which builds in the same folder: stop the process you
started, by its id, never by a name or a pattern, since other servers on the machine may be someone else's. Start Next
itself, not through `pnpm dev`, whose id is the package manager's and leaves the server running when it is stopped. The default
`test:release` takes several minutes; the browser sweeps take about a quarter of an hour for a dozen routes, and the
timed ones several minutes more. The timed suites judge time, so run them alone: nothing else
building, testing or rendering beside it. A quiet machine gives truer figures; nobody waits for one, and a timed figure is
reported with the conditions it was taken in and never blocks. Each suite prints one line per case and a final line that
says what it reached; nothing it could not measure is reported as passed. A full run refuses, listing every gap, until
`scripts/verify.config.ts` describes the product you built (`references/standard.md`, "The floors"). When something
fails, `references/validation.md` names the diagnostic that isolates it and what its line means: fix the cause,
never the check, and run it again. Its "When a red is fixed, and when a limit may move" says when a red is fixed,
when it goes to the person, and when a limit may move. A passing run is half the evidence: the other half is the
renders, judged and scored, because the checks measure what can be measured and the eye judges the rest.

## 7. Hand over

The hand-over is what the person reads, and what an agent checking the work reads too, so it quotes evidence rather than
describing it. Draft step 8's feedback first, since the hand-over carries it. Write it in the person's language, in this shape:

```
Built <Product> on Meridian at <path>. <One sentence on what it lets them do.>
Open it: <the commands, the fake API's included when there is one, and the address>.
Standard: <"met", or "not yet proven: needs <what only the person can provide>">. test:release: <its last line, verbatim>.
Diagnostics: <each one's last line, verbatim>. Scoreboard: <n> views, <s> Strong, <g> Good, 0 Weak, after <r> rounds (out/standard/scoreboard.md).
Look: <the brand it wears and which of its values were worked out, or Meridian's own, with the command that changes it>.
Pages: <one line each: the page and the question it answers>.
Decided for you: <each decision from the brief's Decisions, one line each, with how to change it>.
Not run: <each floor that could not run here, why, and what would run it; or "nothing">.
Waiting for you: <each judgment question from out/standard/questions.md with your recommendation; or "nothing">.
Kept and removed: <for an existing product: what still works as before, and each file deleted because nothing used it>.
Commits: <the range, and one line per commit>.
Next: <wiring their API in src/data/, and anything that waits on them>.
Feedback: <the draft from step 8 and the question whether to open it, or "nothing about Meridian to report">.
```

When the person gave no logo, the hand-over keeps Meridian's own logo and icon and says so, with the command that
changes them: `npx zz-meridian@<the manifest's version> brand --logo <path to an SVG>` (or `--icon <square SVG>`
with `--icon-ground <CSS colour>`). With no colour given too, it also says the default accent and system theme can be
changed with the same command.

Show the renders of the main pages at 1440 and 390px in both themes, and for an existing product each page's "before"
beside its "after" (`references/existing-project.md`). Say plainly what is sample data and what is not.
A created or adopted project has no Design Atlas. In a clone of the template it is there: it is Meridian's documentation,
not a view to score; say that `/system` is the live specification and that `node scripts/brand.ts --no-atlas` removes it
before the product goes public.

## 8. Offer feedback to Meridian

Meridian collects nothing from the people who use it: no telemetry, no analytics, no account. A GitHub issue the person
chooses to open is the only way anything reaches Meridian, so this step is an offer, never a requirement, and it
happens only when the run found something about Meridian itself.

Collect, from the whole session (not only the last step), and sort each finding into one of two kinds:

- **Bug**: a component, pattern, script, check or doc that did the wrong thing: a gate that failed on correct code, a
  check that passed broken code, a component that clipped, overflowed or did nothing, a doc that sent you the wrong way.
- **Feature request**: anything that worked but cost a workaround, a second try or a guess, and the change that would
  have saved it; and what the product needed that Meridian has no answer for (a component, pattern, state, page kind,
  surface rule, or a question this skill and the docs never answered).

Each finding gets what someone needs to act on it without asking: what happened, where in Meridian (its `file:line`,
the Meridian command, the Meridian route), how to see it again in Meridian's own template or sample data, and what you
did instead.

**Nothing in it may identify the person, their organisation or their product.** Before showing a draft, remove:

- the product's, company's, team's and people's names, email addresses and accounts;
- their URLs, hostnames, IP addresses, API routes and environment variable values;
- their data, records, schemas, field names and screenshots of their pages;
- file paths outside Meridian's own files, and anything from `optional:docs/brief.md`.

Describe the shape of the problem with Meridian's sample instead ("a Data table with 40 columns", not their table). If
a finding cannot be told without one of these, leave it out.

Draft one issue per kind, in the shape of Meridian's two issue forms, Bug and Feature request:

```
Title: <one line on the most important finding>

Meridian <version from .meridian/manifest.json> · Next <version> · Route <adopt | create>

## What happened
- <finding: what, where in Meridian, how to see it again, what you did instead>

## What would fix it
- <the change you would make to Meridian>
```

Put the draft in `out/standard/feedback.md` and in the hand-over, and ask whether to open it: it is published under
their account, in public. Only on a yes, file it with `gh issue create --repo zhixuan312/zz-meridian --label bug|enhancement --title "<title>" --body-file
<draft>`, or, without `gh`, give them `https://github.com/zhixuan312/zz-meridian/issues/new/choose` and the draft to
paste. Put the issue's URL in the hand-over. When the run found nothing about Meridian, or they decline, say so in one
line and file nothing.
