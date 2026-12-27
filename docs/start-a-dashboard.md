# Start a dashboard

A new dashboard starts from this repository running, not from a blank page.

The journey from Meridian's own dashboard to yours — its order and the standard it ends at — is the `zz-meridian` skill's: `SKILL.md`, which a created project holds at `.agents/skills/zz-meridian/SKILL.md`.

The fastest way is to let your coding agent follow that skill: `npx zz-meridian@latest create my-dashboard --name "Acme Ops"` copies and brands the template and installs the `zz-meridian` skill into it; then describe the dashboard you need to Codex or Claude Code. The sections below are what each part does, for doing it by hand.

## Copy it

```sh
npx zz-meridian@latest create my-dashboard   # the template, branded, with the Atlas left out
cd my-dashboard
pnpm dev   # the template at http://localhost:3000
```

To keep the Atlas while you build, clone this repository instead (`git clone https://github.com/zhixuan312/zz-meridian.git my-dashboard`, then `pnpm install`): it serves the Atlas at `/system`, the specification of every part you are about to use. A project made with `create` has no Atlas and nothing to remove. In a clone, to ship without it, run `node scripts/brand.ts --no-atlas`: it deletes `app/system/` and the Atlas-only modules in `src/system/`, removes the two rail entries that point at `/system`, the footer link, the `/system` entries in `scripts/verify.config.ts` and the `/system/**` build tracing in `next.config.ts`. It keeps the rest of `src/system/`: every card's preview imports its specimen helpers, and the gate regenerates its registry.

## Name it

`node scripts/brand.ts --name "Acme Ops" --workspace "Production" --timezone "Europe/London"` does the naming in one command, and the branding too with `--hex '#RRGGBB'`, `--icon`, `--icon-ground` and `--theme`. Run directly, `--logo` keeps Meridian's default icon, so pass `--icon` with it; on a project set up by `zz-meridian`, use `npx zz-meridian@<the installed version> brand` with the same flags, and `brand --logo` without `--icon` removes the default icon there. With no flag `brand` prints the brand as it is now and the flag that changes each part, saying `Meridian's own (the default)` for a logo or icon nobody has changed. A new project starts with Meridian's own logo and icon. The rest of `src/app.config.ts` holds what makes the product yours:

- `app.name`: the rail, the document title, the sign-in screen.
- `app.workspace`: the environment the product runs as, shown under the name in a rail with one navigation and on the phone's status line, and in the name Settings starts the workspace with.
- `app.description`: the line a search engine and a link preview show under the name.
- `app.accent`: `meridian` (the default), `azurite`, `verdigris`, `cobalt-violet` or `ink`. A person can still change it in Settings.
- `app.timezone`: every date and every daily bucket is cut on it.
- `nav`: the rail. Adding a page is a route file plus a line here, with the `needs` of its feature. Meridian's own dashboard also declares `workspaces` and gives each entry a `workspace`; a product with one navigation needs neither, but while `workspaces` is declared, as it is in a new project, an entry without a `workspace` is drawn by no rail and no palette (`skills/zz-meridian/references/customize.md`, "Navigation", has both ways forward).
- `facts`: what the rules behind a page's facts are handed: how many periods of history a record needs (`recordNeedsPeriods`), the thresholds whose first crossing is a fact (`firsts`), the band a steady day stays inside (`band`), and the share of the revenue of the last 30 complete days that makes a customer worth knowing across the company (`concentrationAt`). The values are the sample company's; set your own, and delete a key none of your pages passes to a rule (`docs/data-display.md`, "Facts").

`--logo <path to an SVG>` copies your logo to `public/logo.svg` and sets `logo: '/logo.svg'`: the mark shows it at 20, 24, 28 and 32 pixels, with an empty `alt` beside the product name. `--icon <path to a square SVG>` copies a finished app icon to `public/app-icon.svg` and sets `icon: '/app-icon.svg'`; its ground is drawn to the edge with no rounded corners. `--icon-ground <CSS colour>` sets the colour the icon is drawn on (the accent otherwise) and is refused with `--icon` unless the project already has an `iconGround`. A new project starts with Meridian's own logo and icon, the icon on `#666197`. Through `zz-meridian brand`, giving `--logo` without `--icon`, while the icon is still Meridian's drawing, removes `public/app-icon.svg` and the `icon` and `iconGround` fields in the same step, so the icon is drawn from your logo; an icon of your own stays. Run directly, `node scripts/brand.ts --logo` keeps Meridian's default icon. With an icon set, the any sizes fill the square and the maskable pair sits at 80% on the ground; without one, the icon is still drawn from the logo. If the logo or icon is already a tile with its own background, pass that background's colour as `--icon-ground` and open `/icons/any-512` and `/icons/maskable-512` once to see one ground and no inner tile. `--theme dark|light` sets the default theme before anyone picks one.

## Brand it, if you need more than an accent

An accent preset is two numbers. `node scripts/brand.ts --hex '#RRGGBB'` (or `--hue <0-360> --chroma <0-0.24, typically 0.12-0.18>`) adds your brand's hue as a preset, makes it the default, holds contrast in every theme by itself, and warns when the hue sits within 20° of a status colour. By hand, copy `tokens/accent.meridian.tokens.json` to `tokens/accent.<name>.tokens.json`, set `accent-h` (OKLCH hue) and `accent-c` (chroma), add it to `tokens/zz-meridian.resolver.json` and set `accent` to its name in `src/app.config.ts` (the appearance menu lists it from there), then:

```sh
pnpm tokens          # regenerate the CSS
node scripts/contrast.ts   # every pair, every theme, your accent included
```

If a pair fails, adjust the hue or chroma, or give the preset a lightness override for that theme (see `tokens/accent.meridian.tokens.json`). The colour rule solves contrast before writing: `--hex` keeps your colour and moves only lightness as far as reading needs, with no gradients. In the light theme the main button wears the colour exactly with white or dark words; dark uses the marks' colour.

The script names a new preset `brand` by default. `--accent-name Brand_2-blue` chooses another name using only ASCII letters, numbers, hyphens and underscores. The name becomes a filename, resolver key and configuration literal; empty names, paths and punctuation are refused before any files are changed. Product names and user names may still contain quoted text, and timezone values still use IANA names such as `Europe/London`.

## Connect your data

The standard for connecting it is `docs/data-layers.md`: the four layers between your database and the screen, the contract your backend answers, the seven direct reads, and the ordered path a project with its own API or tables follows to reach them.

Your pages, your server actions and the assistant read and change records through `src/data/`, and read nothing else: `collections.ts` holds the collections, `access.ts` says who the request is and what they may do, and `read.ts` is the pages' authorized, cached `read(name, query)`. Replace the collections with yours (rows from your API, or `arrayCollection` while you build; a collection you write by hand has an `aggregate` too, `aggregateRows` over the rows it holds or one grouped query for a database), replace the policy in `access.ts` with your session and permissions, add `src/data/<product>.ts` for any other types and queries, and point your pages at them. What the sample pages still draw as a constant (types and the regions list) comes from `src/data/sample.ts`, the daily series the sign-in page shows from `src/data/sign-in.ts`, and the bell's alerts are worked out by `readAlerts` in `src/logic/alerts.ts`. The template's sample, Meridian's own dashboard, lives in `src/system/fixtures/` because the Atlas and every card preview read it; leave it there. Shape your records to the types the patterns define (`ActivityEvent`, `Incident`, `Service`) and they render without adapters. Two rules carry over:

- Read freshness from when the data arrived (the newest ingest time), never from `now()`.
- Return `null` for "not measured"; the formatters render it as a dash, never as zero.

The console keeps its collection-backed pages (Home, Revenue, Usage, Now, Members, API keys, Tickets, Tests, Releases) fresh without a reload: one stream per tab carries a hint that names only a collection, and the page refreshes through the same authorized `read()`. The sample stream is a single process; across processes, `skills/zz-meridian/references/live.md` holds the Postgres and Redis adapters a product writes for itself.

## Decide who may do what

The access layer is one folder, `src/data/`, and four edits take the sample's demo policy to yours:

1. **Sign in your own way.** `current()` in `src/data/access.ts` returns your `AccessScope` — the tenant, the person and an `authorizationKey` that changes whenever what they may see changes — or `null` when there is no session. Delete the demo's View as action and its cookie (`zz_meridian_view_as`, `src/data/view-as.ts`), which sign the request in as a sample person.
2. **Write your role table.** `src/data/roles.ts` holds `MAIN_ROLES`, `ADD_ONS` and `GRANTS`; `effective(role, addOns)` is what a member may do — their main role's grants plus every add-on's, a union with no deny — `whoCan(need)` is the roles that satisfy a need on their own, and `roleLabel(member)` is how a member reads ("Member + Key manager").
3. **Keep member writes behind the boundary, in your own transaction.** Store `role` and `addOns` on your people and let every create, update and remove pass `src/data/member-mutations.ts`: `membersFor(scope)` binds the members collection through the boundary, and `assignMemberRole({ id, role, addOns })` is the one role change. The demo serialises one write at a time per workspace with a promise queue; that is enough for a demo and not for a product — put the read, the check and the write in a database transaction your database provides, so two concurrent changes cannot both pass on a stale count.
4. **Name a feature, never a restated need.** Every nav item, page, view tool and action points at its feature's need by reference from `src/data/features.ts` (`needs: FEATURES.<id>.needs`); a page opens with `gate(feature)` from `src/data/access.ts` before it reads, and a view tool calls `requireNeed(...)` before it does.

```sh
pnpm test:t1   # the checks, which fail a nav item whose needs is not a need, and a surface that restates one
```

The rail and the command palette draw only the destinations the signed-in person satisfies, but that is presentation, not the gate: every page refuses on its own — a person who may not open it gets the product's `refusal` as a normal 200 (the NoAccess view under the sample's `explain`), and a request with no session goes to `/sign-in`. `skills/zz-meridian/references/customize.md` has the reference for the whole access layer.

## Arrange your pages

Every page is a `PageFrame` holding a `Stack` of `Row`s. Start from the closest preset and change what it shows, not how it is laid out. A page that leads with figures is headed by its `name` and one sentence that states them, worked out by a function with a test, with nothing under the sentence; a list or a form passes its name as the `title` and one line as the `description` (`docs/data-display.md`, "A title that states the figures"). What a card explains is its header's `description`, which waits behind a press on the card's title. A dashboard page leaves its width alone — `data` fills the canvas; a page that is mostly a form takes `width="form"`, a form's own measure from the canvas's left edge; a page that is one long document takes `width="reading"`:

| You need | Start from |
|---|---|
| A summary with one leading figure | Home (`/`), the product's overview, on the Tile; Revenue (`/business`), a page of one subject, on a Featured metric |
| A list of records with filters | Requests (`/requests`) |
| A list people create and move along | Tickets (`/operations-tickets`) |
| What ran and what is going out | Tests (`/tests`), Releases (`/releases`) |
| One record | Request (`/requests/[id]`) |
| Requests over a period, its facts, then breakdowns | Usage (`/usage`) |
| Services and incidents | Services (`/services`) |
| Settings and forms | Settings (`/settings`) |

A list of records is the records template, `Records` in `src/components/templates/records`: summary tiles over the table, with `RecordsSkeleton` as its loading state inside `LoadingPage` (`src/components/patterns/page-loading`). A page of parts draws a still card (`NotYet`) in each part's place while it loads, at the height the part will have, which `node scripts/arrival.ts` finds. A form reports unsaved changes to the shell through `useUnsavedChanges`, so leaving asks first. A copied page holds its writes in memory and shows some figures that are fixed; `skills/zz-meridian/references/customize.md` says which.

If a page seems to need a new style, it needs a pattern or a component instead: specify it in its layer (see `CONTRIBUTING.md`).

## Put it in front of an agent

Each route under `app/embed/` is an MCP App view. Register each as a `ui://` resource and a tool on your MCP server (`docs/agents.md`), and the dashboard appears in any MCP Apps host, inline beside the answer, with Expand, Ask and Proposals working.

The console's assistant is off until you set the `ASSISTANT_*` variables (`.env.example`); it uses the same collections, so nothing more is wired. See `docs/assistant.md`. Sign-in and permissions come from `src/data/access.ts`, which the assistant route and every server action (each `actions.ts`) already ask.

## Before you ship

```sh
pnpm test:t1       # the tests affected by the change since the last green run
pnpm test:t2       # Tier 2 measurements only, compared with the last run and never failing
pnpm test:release  # every Tier 1 test including the browser sweeps, then every Tier 2 measurement
```

While editing, run the smallest tests that prove the change, named by file, and look at the page when something visible changed; a check that passed is not run again on the same content. Run `pnpm test:t1` once when a piece of work is complete, `pnpm test:t2` only when its figures are wanted, and `pnpm test:release` once before the project ships. `pnpm test:t2` measures Tier 2 only — the sizes, contrast, the timed browser suites and `*.perf.test` — compares with the last run and never fails; `test:release` runs every Tier 1 test including the browser sweeps (`scripts/browser.ts --depth fn`), then every Tier 2 measurement. Each script can also be run alone against a served build when a question calls for it, with the flags at the top of the file. They look inside open shadow roots, so a web component's content is measured, pressed and walked like any other; a custom element they cannot look inside is reported as `unmeasured:`. `skills/zz-meridian/references/validation.md` says what each line means and what to do about it.
