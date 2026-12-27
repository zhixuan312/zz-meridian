# Bringing Meridian into an existing frontend

When the person already has a frontend and wants it to look and behave like Meridian, choose the route by what is there.
Tell them which route you chose and why, in one sentence, before starting.

## Before you change anything

An existing product has users who rely on what it does today, so learn it before changing it, and keep what it does.

**Learn it as a new teammate would.** Its README, `AGENTS.md` or `CLAUDE.md`, package scripts, routes, data layer and
tests. Their conventions govern their code; Meridian's govern Meridian's files.

**Find every place it reads or writes.** API base URLs and database URLs in the code and in every `.env` file. An
address that is not this machine, or a container you started, is production: never run their app against it, not
even `pnpm dev`. Write the fake API first (the Route A step that gives them a fake API), from the requests their code
actually sends, with sample records in their own shapes. In place (Route A) it goes in their `scripts/` and is
committed on its own, so `adopt`
finds a clean tree (`adopt` copies Meridian's `scripts/` beside it and leaves a file of another name alone, and an update never changes
a team file inside a managed folder: `ownership.md`); for a
new project beside theirs (Routes A2, B) it goes in the new project. Records whose meaning depends on the time
("late", "due soon") are placed relative to when the fake API starts, so the same cases exist on every run. Their
app reads the fake's address from the environment variable they already use: a variable set for the command
overrides the `.env` file Next loads, and `fakeApi.env` in `scripts/verify.config.ts` does the same for verify. An
API address is not a `dataUrls` entry; that list is for databases.

**Keep a "before".** Run their app against the fake API, from a copy outside the repository (install there, so their
folder stays clean), and render their main routes at 1440 and 390px with Chrome itself (`"<chrome>" --headless
--virtual-time-budget=5000 --screenshot=out/standard/before/<name>.png --window-size=1440,900 <url>`, and `390,844`;
the time budget lets an app that fetches in the browser draw its data before the shot), since Meridian's scripts are
not there yet. An app that fetches from the browser reaches the fake API from another origin, so the fake answers
with `Access-Control-Allow-Origin: *`. For a new project beside theirs (Routes A2, B) the order is: `create`, the
fake API in the new project, then the "before" against it. The hand-over shows each page before and after, and the
renders record how each page worked. An app that does not run as it stands gets no "before": say so in the
hand-over, and keep the list of what must survive from its code.

**List what must survive.** In the scoreboard's floors: every route at its URL, every action and the request it sends
(the fake API logs them), and their own tests and scripts. When the request itself changes one of these (a filter
that now needs every order), record the change under "Kept and removed" in the hand-over. A rebuilt page that drops one of these is a regression,
however good it looks.

When the last page is rebuilt, trace what nothing imports any more (their old UI components, `*.before.css` once
ported, helpers only the old pages used): check dynamic imports and config too, then delete them in a commit of their
own and list them in the hand-over, so the project keeps only what earns its place.

## Route A: Next.js (App Router) with React 18+ (the common case)

Migrate in place, page by page, keeping their data layer.

**Run `adopt`.** Run `npx zz-meridian@latest adopt` in their project, after "Before you change anything", with the
brand flags the skill's decisions step settles (`--name`, `--hex` or `--accent`, `--logo`, `--icon` with
`--icon-ground`, `--theme`, `--workspace`, `--timezone`, `--currency`), and commit what it changed as one commit before building on it: that is the diff a reviewer reads to see what Meridian brought. It copies Meridian's tokens, styles (with the look's one face, Sora), components,
gates and scripts in; merges the dependencies and scripts it needs into their `package.json`; adds `@meridian/*`
(`src/*`) to `tsconfig.json`, keeping theirs as `tsconfig.before.json` when it carries comments or trailing commas,
which JSON cannot hold; replaces their global stylesheet, keeping theirs beside it as `*.before.css` to port
from as tokens; writes an `eslint.config.ts` when they have no ESLint configuration at all, since the checks run
the lint, which without a configuration could only report that it has none, and keeps a legacy `.eslintrc` with a line
saying ESLint 9 no longer reads it; writes a first `nav` from their routes into `src/app.config.ts`; brands it; if they
bring their own `public/logo.svg` and no `public/app-icon.svg`, points `app.logo` at it and writes no icon file or
`icon`/`iconGround` fields, keeps a favicon of their own and adds no install routes; writes a managed block
into their `AGENTS.md`, between two marker comments, and keeps every byte outside it (a later run replaces only that
block; a duplicate or unterminated marker is refused, with the files already copied); writes the five-section brief
`optional:docs/brief.md` when they have none (the skill's brief step: fill it from their answers); installs this skill into
`optional:.agents/skills/` and `optional:.claude/skills/`; records every Meridian file it copied in `optional:.meridian/manifest.json`; installs and type
checks. It refuses, writing nothing, when the project is already on
Meridian (it names `update`, the command that moves it), when the git tree has uncommitted changes (commit first, so
its change is one diff to review), when the project is not Next.js with the App Router,
or when a file it would copy already exists with other content (it lists them: move theirs, then run it again).
Meridian's own files import each other by relative path, so their `components/ui/button` is never confused with
Meridian's.

**Read the template.** It is the version in `optional:.meridian/manifest.json`, at
`https://github.com/zhixuan312/zz-meridian/tree/v<version>`: the layouts, the presets in `src/views/` and the pages
in `optional:app/(dashboard)/`. Without network access to GitHub, `npx zz-meridian@<version> create /tmp/meridian-ref
--no-install` writes the same files to a scratch folder.

**Wrap the layout in the shell.** Wrap their root layout like the template's `app/layout.tsx` (the one face from `src/styles/face.ts` as `--font-face-sans`, the pre-paint script, `Providers`, and `themeColor` from `groundOf('light')` and `groundOf('dark')` in `src/lib/ground.ts`, never two hex values) and their
console routes in `AppShell` with the rail, the bell and the command palette (see `optional:app/(dashboard)/layout.tsx`).
The template's layout hands `AppShell` its tools as `<ShellAlerts alerts={…} />` (`optional:src/views/shell-alerts.tsx`),
given the promise of `readAlerts()` from `optional:src/logic/alerts.ts`, unawaited and settled on `null` when the read
fails; the answer carries the alerts and the clock they were read at. Neither file is copied: hand `ShellTools` (the
pattern `ShellAlerts` renders) their own alerts, an empty list until they have some, and their own clock. `AppShell` takes
it twice: `tools`, which the top bar draws under a finger, and `alerts`, the same with `rail`, which stands at the foot of
the rail under a mouse. Without `alerts` a desktop has no bell, and no check says so. `bar` is the phone's navigation
(`PhoneBar` from `src/components/patterns/phone-bar`, drawn as the template's `optional:src/views/workspace-chrome.tsx`
does): under 744px the rail is not drawn, so without it a phone has none. The template
draws `WorkspaceRail` and `WorkspacePalette`; a console with one navigation draws `ConsoleRail` and `ConsolePalette`
as below. Give each `nav`
entry in `src/app.config.ts` its icon and group. The Rail and the palette are rendered from a client module
(`src/views/console-chrome.tsx`), since each destination carries its icon component, and take what depends on the
request from the layout as props: `<ConsoleRail access={…} signOut={…} />` and `<ConsolePalette access={…} />`,
where `access` is a promise of `{ only, user, viewAs }` — the hrefs this person may see, the signed-in person from
their session, and a View as group if they have one; leave `viewAs` out and the menu has no such group
(`ChromeAccess` from `@/lib/collection`, built by your own `chromeAccess()`). Both take an optional `nav` as well,
for a product that draws other destinations than the `nav` in `src/app.config.ts`: it is drawn in its own groups and
order, filtered by `access` the same way, and an empty list stays empty. Both pieces of chrome wait for that promise
in their own `<Suspense>` boundary, so the frame is in the static shell and the person's own rail streams in the same
response; pass the promise without awaiting it, and never draw the sample person while it is pending. `workspace` and `scopes` still arrive as plain props. A console
with no sign-in passes no `access` at all, and the chrome then shows the full `nav` and the `app.user` it was given,
so the rail never shows a sample person or a Sign out that goes nowhere.
**Turn on Cache Components.** Meridian's pages prerender a shell and stream what each request reads, and the route
policy check fails a page that is neither static nor partial. Set `cacheComponents: true` and
`partialPrefetching: true` in their `next.config` (`cache.md`, "Turn Cache Components on"), and put each per-request read (their API, cookies, headers) behind a `<Suspense>` boundary, as the
template's pages do. A detail route whose ids come from their API at request time has no `generateStaticParams` to
list them, and the shell reads the address: wrap the shell in the layout in `<Suspense>` too, or the build stops
with "usePathname outside Suspense". A route that must stay fully per-request goes in `requestDependentRoutes` in
`scripts/verify.config.ts`, with its reason.
**Catch the shell's own data in the layout.** A page's error boundary only catches what the page throws: if the
layout awaits something the shell needs — the alert list, the signed-in person — one failed query takes the whole
layout down, and the framework's bare error page shows instead of the designed one inside the shell. Read those
defensively, as the template does (`const alerts = readAlerts().catch(() => null)`, handed to the shell unawaited, and
`null` leaves the bell quiet), so the shell stands and the page's own
`error.tsx` shows "This view did not load" with Retry.

**Rebuild each page.** Rebuild each page on `PageFrame`, `Stack` and `Row` with Meridian components (imported as
`@meridian/components/…`), keeping their data fetching and business logic untouched. Their old Tailwind utilities
render nothing under Meridian's scales, and the gate names each one. Do the busiest page first, and render and score it
(`standard.md`) before the rest: what it teaches you about their data carries to every other page.

**Give them a fake API.** Before the browser sweeps, `test:t1` reads and never presses; `test:t2` builds the app and
runs the timed suites; `test:release` and the after-release sweeps press every control, Approve, Revoke, Archive and Delete included. If their pages call a
live backend, those presses change it, so build and serve the app against a fake first. Write
`example:scripts/fake-api.ts`: a server on `--port 0` that answers every route the pages call with typed fixtures
(writes answer success and are forgotten), prints `listening on <url>`, and logs each request it answers (method,
path and body), which is how the scoreboard shows every action still sends what it sent. Name it and the environment
variable their app reads its API address from in `scripts/verify.config.ts` (`fakeApi: { script, env }`): the
browser stage starts it before the app, so the app is built and served against it. Point the build at it, not only the server: an address read
in `next.config` rewrites is baked in at build time. If their pages use web components, every browser suite (the
audit, the presses, the keyboard walk, the assistant walk-through, the live-data walk-through and
the vitals' taps) looks inside open shadow roots, and an element the audit cannot look inside is reported as
`unmeasured:`; `validation.md` says what to do about it.
**A direct database connection is the same hazard through another door.** If their pages read `DATABASE_URL` from
`.env` (or any other data URL: name it in `dataUrls`), a `next build` and `next start` in their folder carry it, so
Approve and Delete land on whatever it names. Point it at a local copy for the run. Restore the data afterwards — the walk-through
flags rows and a press can delete, even on a run where every check passes.
**Or say the pages touch nothing.** When they call no API and read no database — fixtures in the repository only — set
`noLiveApi: true` in `scripts/verify.config.ts`: the same statement the browser stage reads, and without it an adopted
project's sweeps are reported not run and the browser evidence is missing for every route.

**Describe the routes the checks walk.** List their detail pages worth seeing (a normal record, a failed one) in `detailRoutes` in
`scripts/verify.config.ts`, with ids from the fake API's fixtures, and a record that does not exist in
`missingRoutes`: a detail route must render its page and a missing one the not-found screen, so a mistyped id fails
instead of being measured as the not-found screen. A not-found screen of your own carries `data-missing-page` on its
root, as `MissingPage` does, since inside a streamed shell a missing record has already answered 200. Map their main
routes in `navigationChecks` (a ready selector and one harmless probe each) so the navigation suite covers data
and interaction, not only the shell. Run `pnpm test:release` until it passes; its timed suites give truer figures on a
quiet machine, but nobody waits for one, and a timed figure is reported with the conditions it was taken in and never blocks.

**The four layers, when the project already has a backend of its own.** Route A keeps their data layer, so the four
layers are a destination rather than a condition. `data-layers.md` holds the ordered path from where their project is —
their own client behind the reads in `optional:src/data/`, a projection for every record that reaches a client, every
computation moved into `optional:src/logic/`, and the rules switched on last — with what to run after each step and what none of
it touches: their schema, their migrations, their ORM and their API's shape. Until the project sets its own switch in
`optional:scripts/check.local.ts`, `node scripts/check.ts` says nothing about the four layers: no rule fires, and the
rest of the check runs as it always did.

Without the assistant, `node scripts/assistant.ts` skips its walk-through on its own (it runs only when `optional:app/api/assistant/route.ts`
exists).

## What a later update asks

An update never edits their files. For each interface a release changed where one of their files still has the old
shape, it reports a migration in `MERGE.md`, with the files it found and what to write (`update.md`, "Resolving a
migration"). 1.0.0 is a breaking release: updating to it takes the new look, and a project that does not want that look
stays on 0.44.1. Its seven, each listed only for the files it holds for:

| Migration | The edit |
|---|---|
| `button-danger-removed` | The button's destructive variant is gone, and the two colours it was drawn in left the look's list: write `variant="primary"`, with a dialog in front of an act that cannot be undone, and read `pigment` and `on-pigment` in a style of theirs |
| `records-skeleton-filters-removed` | Remove `filters` from `RecordsSkeleton`; `TableSkeleton` keeps it |
| `key-value-columns-two-removed` | `KeyValue` draws one column or three: leave `columns` out, or write `columns={3}` and take the list out of the `CardBody` around it, since three columns pad themselves |
| `layout-face-and-ground` | A layout that loads the earlier font files fails the build: take `face` from `src/styles/face.ts`, and `themeColor` from `groundOf` |
| `shell-alerts-in-rail` | Pass `alerts` to `AppShell` beside `tools`. No type check, test or build shows a missing bell: look at a page on a desktop |
| `page-lead-removed` | A page headed by a sentence draws no line under it: delete the `description` passed beside `name`, the function that worked it out, the import it needed, and `lead` on `LoadingPage`. A workspace's audience sentence is read by nothing any more and may go with it |
| `record-beside-removed` | `record` takes no `beside`, and its line always ends with the figure: delete the option, and where the line is drawn beside that same figure, write the line in that file |

1.0.1 adds two, for what 1.0.0 stopped drawing:

| Migration | The edit |
|---|---|
| `tiles-band-draws-no-finding` | A band of tiles draws no `finding` and no sparkline: put what must be read in the tile's `note`, or move the tile into a `Row` with any other `split`. Nothing fails: look at the page |
| `shimmer-class-removed` | The class draws nothing: use `NotYet` for a card on its way and `Skeleton` for a line |

1.10.0 adds three, for what the look says itself since:

| Migration | The edit |
|---|---|
| `layout-face-module` | Take the `next/font` call that sets `--font-face-sans` out of the layout; import `face` from `src/styles/face.ts` and write `className={face.variable}` on `<html>` |
| `corners-computed` | Set `--radius-control`, `--radius-card` or `--radius-tag` in place of one of `--radius-xs` to `--radius-xl`, which are worked out from them |
| `main-button-from-pigment` | Set `--pigment` in place of `--accent-fill`, or the main button turns to the look's own colour under the pointer |

A project created from Meridian whose layout nobody edited has it replaced, and is not asked for the fourth.

## Adding the assistant

The panel (`src/components/patterns/assistant/`) already came with `src/components/`, and `AppShell` mounts it when
`optional:app/(dashboard)/layout.tsx` passes `assistant`, a promise it does not await: `assistant={connection().then(() => assistantConfig(process.env) !== null)}`. A product that adopts the assistant also brings
`optional:app/api/assistant/route.ts`, the rest of `src/lib/assistant/` and `optional:src/data/collections.ts`;
add `@ai-sdk/anthropic` and `@ai-sdk/openai-compatible` to the dependencies (`adopt` already brought `src/lib/collection.ts` and `zod`). Point `optional:src/data/collections.ts` at their data. The assistant reads only through view tools: bring `optional:src/logic/tools.ts` with a view tool and its prepared query for each page it should answer on (`agents.md`), and `optional:src/data/roles.ts`, which the route imports. Bring `optional:src/data/access.ts` with their own session and permissions in its policy (the route and every server action ask it), and set `ASSISTANT_PROVIDER`, `ASSISTANT_API_KEY` and `ASSISTANT_MODEL`
(plus `ASSISTANT_BASE_URL` for `openai-compatible`): it stays off until they are set. The "Show the assistant" switch is
in `optional:src/views/settings.tsx`.

Three things an adopter meets here. The layout's promise is a request-time part of every page, so each page's HTML
carries that part's flight data beside the prerendered one: one adopter measured a page going from 65 to 90 KiB of
HTML (11.2 to 12.0 KiB compressed), so a team should expect each page's HTML
figure to move and record its baseline again (`node scripts/sizes.ts --write-baseline --base <url>`). The assistant walk-through (`node scripts/assistant.ts`) drives the sample's own Home,
Now, Members (its lookups through `explore_members`, each request handing it), API keys (a key's revocation, found
through `explore_keys`, expiring on moving on) and Settings, asks the sample's Usage and Tests through their prepared
queries, and reports those steps as not applicable in a product that replaced them; what the product's own
Home hands the assistant is checked by a journey the product writes, a script named in `browserChecks` in
`scripts/verify.config.ts`, as `optional:journeys/workspaces.ts` is. To have the assistant call a view tool of the
product's own for a question, name it in `fakeModel` in the same file (`{ when: 'which runs failed', tool: 'view_tests',
input: { period: '7d' } }`): the fake model matches `when` (a case-insensitive pattern) before its own branches and
answers with the tool's result, so the journey can compare what the assistant cites with what the page shows (a
question with the word "fail" in it is still refused as a bad key, so `when` should not need that word). A check
of the product's own that judges a time goes in `timedChecks`, which the timed diagnostics run alone. And a test setup of the product's own (a provider
around every render, a polyfill) goes in a second file listed after `./tests/setup.ts` in `setupFiles` in
`vitest.config.ts`: `tests/setup.ts` is Meridian's, and an update replaces it.

When their `rows` becomes a real database, two things matter. Pages read through `read()` (`optional:src/data/read.ts`),
which caches per caller's scope and refreshes exactly the tenant a write touched, so do not wrap the read in a second
cache; writes call `updateTag` after the commit (`cache.md`, "Authorized, scoped reads" and "Writes authorize, then
invalidate"). And raise the connection pool's idle timeout past `pg`'s 10-second default, since a cache miss is a round
trip each. Issue #7 has the numbers.

## When the data source signs in the person, not the server

The template reads on the server: `read()` in `optional:src/data/read.ts` caches per scope and reads with a credential the
server holds. A product whose only source is an API that decides what the caller may read from the caller's own session
cookie has no such credential, and a cached function cannot read `cookies()`. It keeps another shape, and this is it:

- **Pages read in the browser**, with the person's cookie, through the client the product already has. The route is then
  a static shell. Put each table that keeps its filters in the address (`useQueryState`) inside a `<Suspense>` of its
  own, with the table's skeleton as the fallback: reading the address makes everything up to the nearest boundary
  render in the browser, so a boundary around the whole page costs the page its prerendered masthead (issue #22
  measured the largest paint on a phone at 2.2 s that way, against 0.6 s).
- **Who is signed in is learned in the browser too.** Pass `ConsoleRail` and `ConsolePalette` the value once it is
  known, `access={chrome}` (`null` for nobody), and draw `RailPending` from `@/views/console-chrome` in the rail's place
  until then. `RailPending` is also what the fallback of a `<Suspense>` around the shell draws in the rail's column,
  so the prerendered HTML holds the rail's space.
- **The assistant's route reads as the person.** It forwards the session cookie the request carried to the API,
  uncached, and builds its collections from the answer. A collection over a list calls `queryRows(rows, key, query)`
  from `@/lib/collection`, so `where`, `sort`, `limit` and `offset` mean what they mean in the sample, and answers its
  `aggregate` with `aggregateRows(rows, query)` over the same rows; a collection over a database answers it as one
  grouped query. A change the page makes through its own call is named in `pageOnly` with no implementation, and the
  assistant then says it is made on the page, where "nobody can" would be untrue.

## The database behind the collections

Meridian's sample serves fixtures; a product's collections read a database. What adopters met, and what held (issues #16 and #17):

- **The pool survives a dropped connection.** Keep idle connections for minutes (`idleTimeoutMillis`, `customize.md`), and
  listen for their loss: `pool.on('error', (e) => console.error('db: an idle connection closed', e))`. Without the
  listener, the database or its pooler closing an idle connection is an uncaught error and the server exits. Set
  `connectionTimeoutMillis` so a database that does not answer fails a read rather than hanging it.
- **Behind a transaction pooler** (PgBouncer, Neon's pooled endpoint, Supabase's): pass no session setting to the pool. A
  `statement_timeout` or any startup option is refused at connect ("unsupported startup parameter") and every connection
  fails; set limits with `SET LOCAL` inside each transaction instead. A session advisory lock does not hold across
  transaction pooling: take a start-up lock with `pg_try_advisory_lock`, try it once, and carry on without it. Connect
  migrations, and anything that needs a session, to the direct endpoint.
- **Schema changes run on start, never in the build.** Apply the product's own migrations from `instrumentation.ts`
  (`register`, on the Node.js runtime) under that non-blocking lock, so one instance migrates and the rest serve; keep the
  migrator's bookkeeping in a schema the role may write (`public`); never stop the server on a failure, and report the
  outcome at a health route so a deploy can read it. A build has no database to migrate and must not need one.
- **A role that may read and write but not create.** Deployed roles often lack `CREATE`, and a migrator that starts with
  `CREATE SCHEMA` is refused even where tables may be created. The first schema can ship as a one-off SQL file a person
  with the owner's role runs once, but that settles only a schema that never changes: every later migration that adds a
  table or a column is refused to the application role on each start, rolls back, and the server keeps serving the old
  schema (issue #98). A release with a schema change takes one of two roads, and the project says which in its README:
  - **A migration role the start-up migrator prefers.** Give the deployment a second connection string,
    `MIGRATION_DATABASE_URL`, for a role that owns the schema, on the direct endpoint (not the transaction pooler). The
    migrator in `instrumentation.ts` connects with it when it is set and with the application's otherwise; the pages
    never read it. This suits a host that may hold the owner's credential.
  - **A release step before the new version serves.** Where the running app must not hold the owner's credential, the
    release runs the product's own migrate command with the owner's role, then switches traffic to the
    new version. The start-up migrator then finds nothing pending.
  Either way, read the health route after the deploy, and have it name the cause: a migration refused for permission
  (Postgres `SQLSTATE 42501`, `insufficient_privilege`) reports which migration and says "the application role may not
  change the schema: run the pending migrations with the owner's role", not a bare failure.

## Route A2: a static HTML page (data fetched as JSON)

The simplest case. Create a new Meridian project (the skill's create step and its brand-colour check) and point a module in
`optional:src/data/` at the same JSON the page fetched today (read the file at build time, or fetch it in a server component).
Rebuild each section of the page as a Meridian page or card; the old page can stay where it is until they switch.

## Route B: another React stack (Vite, Create React App, Remix, Astro islands)

Create a new Meridian project next to theirs (the skill's create step and its brand-colour check), then port into it: their routes become pages,
their data hooks or fetch calls move into `optional:src/data/` (as server functions or client hooks), their domain types come
along unchanged. A read that ran in the browser carried the person's cookies and was allowed by the API's CORS; moved
to the server it carries neither, so forward the session it needs explicitly, or keep it a client read with a
`preload` (`customize.md`). Their old app stays exactly as it is: the new one is finished when it meets the standard (`standard.md`) with every
route and action of the old one accounted for in the scoreboard, and switching over is the person's call. Route A's
fake-API step and its route-description step hold for the new project: a `fakeApi` that answers what the old app asked for, and `scripts/verify.config.ts`
describing the new project's routes. Its `.env` is not copied: the new project reads the same variable name, set by
whoever deploys it.

## Route C: not React (Vue, Svelte, Angular, server templates)

Meridian's components are React, so the honest options are:

- **A new Meridian project** for the dashboard, talking to their existing backend (usually the best result), or
- **Tokens only**: copy `src/styles/tokens.css` (plain CSS custom properties, framework-agnostic) and rebuild their
  components against those roles by hand, following the card specifications in `src/components/*/*/README.md` of a created project (or of an adopted one: adopt copies them too). Tell
  them the test commands cannot validate a non-React app; run the contrast check on the tokens and audit their pages with
  `node scripts/audit.ts --base <their dev server URL> --routes <their routes>` from a Meridian checkout.

When the request does not say which, take the new project and record it in the brief's Decisions: it keeps their app
untouched and is the one the test commands can hold to the standard.
