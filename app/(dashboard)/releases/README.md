# Releases

What is live in each environment, what is ready to go out and what is still in testing, and for a release in testing which required verification is missing, failed or skipped.

Status: beta

## Structure

| Row | Pattern | Under a pointer, from 1024px | Phone |
|---|---|---|---|
| Head | PageFrame: "Releases" and one line, "What is live in each environment, what is ready to go out, and what is still in testing." No button: the page changes nothing | The name with the line under it | The name in the top bar, the workspace under it; no line is drawn |
| 1 | Three Metric tiles, one band: Live versions, Ready to release, In testing, each counting every release whatever the filters show, with the versions it counts | Three across | Three rows of one card |
| 2 | Data table, "Every release" with how many beside its title, and the search, State and Environment in the title's row: Release with its service and environment and a Live mark on the version that is out, State, Verification (each one still unresolved on its own line once the table is wider than 672px; until then, how many failed, were skipped or have not run), Commit (wider than 896px), Released or changed ("Last change", the age alone, until the table is wider than 672px) | Columns | The search and a Filters button, then cards: release and state, verification and "Released …" or "Changed …" |

The body (rows 1 and 2, under the head) is the records template, `Records` from `src/components/templates/records`. The head is drawn by the server page, because nothing on it shares state with the body.

## States

| State | What shows |
|---|---|
| Loading | `loading.tsx`: "Releases" in the head with a bar in its line's room, then the row of tiles and the table, a still card each, and the page's own fallback is the same, at the height the page's first rows have at both widths, so nothing moves when the page arrives |
| Default | Every release, the most recently released or changed first; the filters live in the address |
| Filtered | Only the releases that match, and "n of m" beside the table's title; the tiles keep counting every release |
| In testing | The state "In testing", "1 of 2 passed" and a line for each verification still unresolved, its verdict first, such as "No run yet: contract on POST /v1/files"; in a table under 672px and on a card, how many of each verdict, such as "1 not run" |
| Ready | The state "Ready to release": every required verification passed and the release has not gone out |
| Released | The state "Released"; the version released last for its service and environment also carries Live |
| No matches | The table's filtered-empty state with Clear filters |
| No releases | The table's first-run empty state; the row of tiles is not drawn |
| Failed read | Nothing is shown that was not read: `error.tsx`, inside the shell at the data width, like every page: the head says "This view did not load"; one card says retrying usually works and where an incident would show, with Retry (primary), a second way out read from `nav` (Check Services where the product has one, the home page where it does not), and the reference when the error carries one |

## Data

The releases come from `readReleases` (`src/data/engineering.ts`), read on every request through the `releases` collection, the same read the assistant's tool uses. Each release carries what its required verifications come to against every run, worked out by `verificationOf` in `src/data/verification.ts`: a required verification with no run reads as waiting for it, never as passed, and only the latest run of each counts. The live version of a service and environment is `currentVersions` in the same module.

The page has no action, no server action and no control that deploys, publishes or rolls back: the sample records where each release stands and does not move it.

## Surfaces

- **Console**: as above. Between the two, in a window from 744px to 1023px beside the compact rail, the head is the phone's, the tiles are three rows of one card under a window 768px wide and from there stand two across with the third under them until the page is 48rem wide, and the table keeps its columns while it is 640px wide. **Mobile**: cards. **Embed**: not offered.

## Agents

An agent reads the page through the releases view tool and its prepared query, `explore_releases`; it cannot create or change a release. The page shares its context through `releasesContext` in `src/logic/releases-context.ts`.

### What the agent reads

The three counts, labelled "Live versions", "Ready to release" and "In testing", of every release in the workspace; the live version of each service and environment; the list the person has filtered to, with each release's id, service, environment, state, verifications passed and commit, capped at ten; and, for the releases in testing, what each still waits for, the first five. The live versions are capped at ten too. Past each cap it says how many more there are (`explore_releases` finds them). It is 1,851 characters in the sample, within the budget of 2,800 every context is held to, which a test holds with four times its releases and their runs too.

- **Console assistant:** this text in its prompt's `<view-context>` block, with the page's address and query, and the page text after it for anything the context does not cover.
- **MCP App:** no embed view; an MCP server can return this context as a tool's text (`docs/agents.md`).

### What the agent does here

Protagonist: Releases.

The page marks the list `data-protagonist="Releases"` on a wrapper whose display is `contents`; it leaves its question for the assistant's panel, which opens on it: "What stands out in the releases, and why?", or, filtered, "What do the releases in testing, in production have in common, and why?".

- "How many releases went out in the last 90 days, and to which environments?" — the releases that went out over 90 complete days, by environment
- "Which services shipped most often in the last 90 days?" — the releases that went out over 90 complete days, by service
- "Which release failed the most verification runs in the last 30 days?" — the verification runs that failed over 30 complete days, by release
- "How many runs started each day this week, and how many failed?" — the verification runs and the failed ones over 7 complete days, a day at a time

Releases' prepared query (`releasesExplore` in `src/logic/releases-explore.ts`, set as `explore` on the Releases tool) reads two sources. `releases` is windowed by when a release last changed, which for one that went out is when it went out; it is narrowed and grouped by state, environment and service, where the record's pending is what this page calls Ready to release. `runs` reads the `tests` collection, windowed by when a run started, narrowed and grouped by release, verdict, suite and endpoint. A drilled release opens on this page searched for its version, and a drilled run opens the runs of its release (`/tests?release=<id>`). A count of runs is not what holds a release: only the latest run of each required verification does, which the page states as In testing.

## Content

- A state is named in the product's words: In testing, Ready to release, Released.
- A required verification that has not run reads "No run yet", or "not run" where they are counted, never as passed.
- The copy never offers to deploy, publish or roll back anything.
