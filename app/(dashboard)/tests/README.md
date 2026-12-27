# Tests

What ran against each release: every verification run with its verdict, how long it took, when it started and, for a failed one, why, with a way to its release and to the requests of its endpoint.

Status: beta

## Structure

| Row | Pattern | Under a pointer, from 1024px | Phone |
|---|---|---|---|
| Head | PageFrame: "Tests" and one line, "What ran against each release, what failed and why, and where to look next." No button: the page changes nothing | The name with the line under it | The name in the top bar, the workspace under it; no line is drawn |
| 1 | Three Metric tiles, one band: Latest runs (of how many runs kept), Failing now and Skipped now (which, and how many more), each counting every run whatever the filters show | Three across | Three rows of one card |
| 2 | Data table, "Every run", or "Runs of v4.18.2, Edge gateway" when the address carries a release, with how many beside its title, and in the title's row the search, Verdict, and Runs (all of them, or the latest of each verification, which is what the tiles count): Verification with its endpoint, Release with its service, environment and commit (once the table is wider than 896px; until then the version stands beside the verification's name), Verdict, Duration (wider than 896px), Started, Why it failed (at every width, whole, over as many lines as it needs) | Columns | The search and a Filters button, then cards: verification and verdict, release, duration ("Not run" for a skipped run) and "Started …", then why a failed run failed, whole |

The body (rows 1 and 2, under the head) is the records template, `Records` from `src/components/templates/records`. The head is drawn by the server page, because nothing on it shares state with the body.

## States

| State | What shows |
|---|---|
| Loading | `loading.tsx`: "Tests" in the head with a bar in its line's room, then the row of tiles and the table, a still card each, and the page's own fallback is the same, at the height the page's first rows have at both widths, so nothing moves when the page arrives |
| Default | Every run, the most recently started first; the filters live in the address |
| Filtered | Only the runs that match, and "n of m" beside the table's title; the tiles keep counting every run |
| One release | The table is titled "Runs of v4.18.2, Edge gateway" and holds only that release's runs, reached from the Releases page; Clear in its filters returns to every run |
| No matches | The table's filtered-empty state with Clear filters |
| No runs | The table's first-run empty state; the row of tiles is not drawn |
| Release unavailable | A run that names no release the page has says "Unavailable" in the table's Release column, "release unavailable" beside the verification's name once that column is dropped, and "Release unavailable" on a card, in place of a version |
| Failed read | Nothing is shown that was not read: `error.tsx`, inside the shell at the data width, like every page: the head says "This view did not load"; one card says retrying usually works and where an incident would show, with Retry (primary), a second way out read from `nav` (Check Services where the product has one, the home page where it does not), and the reference when the error carries one |

## Data

The runs come from `readRuns` (`src/data/engineering.ts`), read on every request through the `tests` collection, the same read the assistant's tool uses. Each run carries the version, service, environment and commit of the release it names, joined on the server; the run itself stores only its own eight fields. The latest run of a verification is the one that started last for its release, suite and endpoint, worked out by `latestRuns` in `src/data/verification.ts`, which the tiles and the assistant share.

The page has no action, no server action and no control that reruns anything: the sample records what ran and does not run it.

## Surfaces

- **Console**: as above. Between the two, in a window from 744px to 1023px beside the compact rail, the head is the phone's, the tiles are three rows of one card under a window 768px wide and from there stand two across with the third under them until the page is 48rem wide, and the table keeps its columns while it is 640px wide. **Mobile**: cards of text, with no link, because a link one line of caption high is no target for a thumb; the table links a run to its endpoint's requests and to its release. **Embed**: not offered.

## Agents

An agent reads the page through the tests view tool and its prepared query, `explore_tests`; it cannot create or change a run. The page shares its context through `testsContext` in `src/logic/tests-context.ts`.

### What the agent reads

The three counts, labelled "Latest runs", "Failing now" and "Skipped now", of every run in the workspace; the list the person has filtered to (the context says when it is the latest run of each verification only), with each run's id, suite, endpoint, release, verdict, failure and age, capped at ten; and the latest runs that are failing, with why, the first five. Past each cap it says how many more there are (`explore_tests` finds them). It is 2,114 characters in the sample, within the budget of 2,800 every context is held to, which a test holds with four times its runs and releases too.

- **Console assistant:** this text in its prompt's `<view-context>` block, with the page's address and query, and the page text after it for anything the context does not cover.
- **MCP App:** no embed view; an MCP server can return this context as a tool's text (`docs/agents.md`).

### What the agent does here

Protagonist: Verification runs.

The page marks the list `data-protagonist="Verification runs"` on a wrapper whose display is `contents`; it leaves its question for the assistant's panel, which opens on it: "What stands out in the verification runs, and why?", or, filtered, "What do the verification runs failed, the latest of each have in common, and why?".

- "How many runs passed in the last seven days?" — the runs of the last 7 complete days by how they ended, against the 7 before
- "Which suite fails most often, over every complete day kept?" — the failed runs of every complete day kept, by suite
- "How long do the runs of each suite take?" — the p95 duration of the runs over the last 30 complete days, by suite
- "Which runs failed in the last seven days, and where do I open them?" — the runs of the last 7 complete days whose verdict is failed, with up to 20 of them, each with its release's runs as its address

Tests' prepared query (`testsExplore` in `src/logic/tests-explore.ts`, set as `explore` on the Tests tool) reads one source, `runs`, over the `tests` collection and windowed by when a run started: narrowed by verdict, suite, endpoint and release, grouped by any of them or a day or a week at a time, with the runs, the failed runs and the p95 duration. A run has no page of its own, so a drilled run opens the runs of its release (`/tests?release=<id>`).

## Content

- A verdict is one word: Passed, Failed or Skipped.
- A skipped run shows "Not run" in place of a duration.
- The copy never offers to rerun, retry or approve anything.
