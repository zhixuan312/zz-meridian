# Services

The Services page answers "is anything wrong, and since when": the uptime of all of them over 90 days, then each service, the ones not operational first, with its last 90 days and how long it has run, then every incident, the open ones first.

Status: beta

## Structure

Three parts under the head, in this order, each the page's width. The page leads with its one Featured metric.

| Part | Split | Pattern | Holds |
|---|---|---|---|
| Head | | Page frame | The page's name, "Services", and one sentence about the uptime and the longest clean run (below), with nothing under it. The freshness stands on the name's row; Ask, when there is an assistant, ends that row at the page's top right. No action: the product sends no incident updates, so it offers no subscription |
| 1. Uptime | full | Featured metric with a Trend chart, line, with `height="fill"` | The page's protagonist, marked `data-protagonist="Uptime"` on a wrapper whose display is `contents`: "Uptime · last 90 days", the mean the sentence states and written as the sentence writes it ("99.94%"); and the share of the services operational on each of the 90 days, the last the day in progress, drawn running, which its caption names ("The line is the share of the services operational each day."), so the line is not read as uptime. The chart's axis starts at 70% (`floor`), or lower when a day was lower. No change: a service keeps no 90 days before these. With no service it is not drawn |
| 2. Each service, 90 days | full | Card with a Status list, `run` | The summary of the worst state now and, where the list is 28rem wide or more, how many services there are, then every service, the ones not operational first and the rest in the team's order (the `order` of its record, the gateway first): what it is, its state, its p95 now, its last 90 days as a strip with its uptime, and how long it has run ("Operational for 69 days · its longest in 90", "Degraded today") |
| 3. Incidents | full | Card with Incident cards | One list in one card. The open ones first, newest first, each with a line above it of how long it has lasted so far ("Open for 3.2h so far"), its state and severity, its owner and its ticket, which opens the Tickets page on it, and every update, newest first, timed from its start. Then the resolved ones, newest first, a row each, saying how long it lasted ("lasted 2.4h"). With none open, or none resolved, one line says so |

What a card lists, and in which order, waits behind a press on its title. The parts are one Suspense boundary, the page's body, under a head that renders at once.

### The sentence

The head's one sentence, under the page's name: the uptime of the 90 days and how long a service has run without a mark, worked out by `servicesTitle` in `src/logic/services-context.ts`. A screen reader hears the name, then the sentence.

| When | The sentence |
|---|---|
| The service whose current run is the longest (the team's order decides a tie) is on its own longest run, and that run does not reach back to the first day of its strip | "99.94% uptime in 90 days, and Dashboard has run 69 days without a mark" ("1 day") |
| Otherwise: no service is operational today, the longest current run is not that service's longest, or it reaches the first day and is only "at least" that long | "99.94% uptime in 90 days" |
| Every service operational on every day | "100% uptime in 90 days" |
| No service yet | The page draws its name alone |

The uptime is the mean of each service's own, to two decimals. Exactly one reads "100%"; an uptime under one never reads as a whole one, so one that would round to "100.00%" reads "99.99%". The sentence, the Featured metric and the context write it the same way. A run is worked out by `run` in `src/lib/facts.ts` from the days each service's strip draws, the days the Status list counts its run from. In the sample Files is on its longest run too, at 47 days, and Dashboard's 69 days are the longest current run.

### At each width

The parts stack at every width, the Featured metric first. Where the Status list is narrow each row's strip drops under its name and keeps its uptime and its run under the strip. A long title or ticket wraps rather than being cut, and nothing scrolls sideways. From 1124px the frame is the side bar, from 744px to 1123px a compact rail 76px wide, and under 744px the phone's bar. On a phone the top bar holds the name and, under it, the workspace and the freshness, and the head holds the sentence, on two lines at 390px.

## States

| State | What shows |
|---|---|
| Loading | `loading.tsx`. The head is as tall as the page's: "Services", bars in the room of its sentence (`SERVICES_SENTENCE`: 24px under a pointer, 48px on a phone) and the freshness. Under it the first screen's parts as still cards (`NotYet`) at their places and heights at both widths: the uptime and each service's 90 days. Nothing under the head moves when the page arrives, and the page's own fallback for its body is the same still cards. Under `refusal: 'absent'` the head names nothing (`gatedLoading`), since it is drawn before the gate answers |
| All operational | The summary says "All services operational"; no warning colour anywhere |
| Degraded | The summary names how many are degraded; the service's dot pulses and its row says "Degraded today" |
| Outage | As degraded, in critical, "Down today"; a product that wants a count on the rail's Services entry sets `badge` in `src/app.config.ts` (the sample sets none) |
| No services | One card, "No services yet", and no part is drawn; the head is the page's name alone |
| Partial: the incidents not read | "Incidents" is a card that says the incidents could not be read; the Featured metric and every service stand, and the context says no incident is stated |
| No open incident | A line at the top of "Incidents" says no incident is open, and the resolved ones follow |
| Several open incidents | One under another in the card, newest first, each with how long it has lasted so far, before every resolved one |
| No access | The product's refusal page, before any read (`FEATURES.services.needs` is `services:read` and `incidents:read`, which every role that reads the dashboards holds) |
| Error | A services read that fails is the page's error: `error.tsx`, inside the shell at the data width, like every page: the head says "This view did not load"; one card says retrying usually works and where an incident would show, with Retry (primary), a second way out read from `nav` (Check Services where the product has one, the home page where it does not), and the reference when the error carries one |

## Data

Every figure is read on the server by the Services tool's read (`servicesTool` in `src/logic/tools.ts`); the page, its sentence and its context share that read, and the page works out nothing but the Featured metric's figures, from the strips it is handed, by the functions the context writes the same figures with.

- **The services and the Featured metric**: the `services` collection, `readServices()` in `src/data/metrics.ts`, in the order the team reads its stack. A service's uptime is worked out from its days by one rule (`uptimeOf()` in `src/system/fixtures/sample.ts`): a degraded day costs half an hour and a day of outage two hours, so it reads 100% exactly when its strip carries no mark. The last day of a strip is the day in progress, and is the service's state now. The Featured metric's figure is `meanUptime`, written by `formatUptime`, and its chart `operationalShare`, all in `src/logic/services-context.ts`, from the same strips. Every strip ends today, so the strips line up on their last day: the days the sentence, the chart and the context count are those of the longest strip (`stripDays`), a service that keeps fewer days keeps the latest of them, and on a day it does not keep it is counted neither operational nor below it.
- **The incidents**: the `incidents` collection, `readIncidents()` in `src/data/metrics.ts`, read apart from the services: a read that fails leaves `incidents` null and the part saying so. Newest first; those nobody has resolved are `open`, the others `resolved`. A record names who has the incident and, by its id, the ticket its work is tracked in; the read hands the card the owner's name and the ticket's title with the address the Tickets page finds it at. How long an incident lasted, or has lasted so far, is `lastedOf` in `src/logic/services-context.ts`, in the product's durations. The sample's rows are `INCIDENTS` in `src/system/fixtures/sample.ts` and `PAST_INCIDENTS` in `src/system/fixtures/sample-ops.ts`.
- **The sentence** is worked out in the read, on the server, from the services' uptimes and strips (`servicesHead`, with `longestRun` for the run it names), and handed to the page on `head`.

The strips cross to the browser one character a day (`packServices`). Nothing writes. The page registers no collection with `useLive` (`src/lib/live.ts`): it is read fresh on each visit, and a change made elsewhere meanwhile shows on the next.

## Surfaces

- **Console**: as above at the data width.
- **Mobile**: one column, the Featured metric first, as "At each width" says.
- **Embed**: none; see Embed view.

## Agents

The page itself takes no agent action. It shares one context with both agents (decision 0011), built by `servicesContext` in `src/logic/services-context.ts` from the figures the page draws.

### What the agent reads

Its first insight is the sentence the page draws, word for word. Its facts are the services now, naming the first that is not operational and counting the rest, the average uptime with its definition, and the first six services in the team's order with their state, latency now, uptime and run in the Status list's words, then how many more there are ("18 more services: 24 in all"). Its other insights are how many days had a service below operational and which services carry them, the lowest uptime, the first two open incidents with their owner, their ticket's title, how long each has lasted so far and the first sentence of its latest update, timed from its start, then how many more are open ("And 4 more incidents open, 6 in all."); and the newest three resolved incidents with how long each lasted, then how many more were resolved ("and 15 more resolved"). Unknowns: that the incidents could not be read, when they could not; that a monitoring incident is not yet confirmed fixed; and that latency is one reading with no history to call it unusual. It is 2,049 characters in the sample, the same for every persona, within the budget of 2,800 every context is held to, which a test holds with several times its records too:

```text
- Services now: 1 service degraded (Inference API degraded).
- Uptime, all services, 90 days: 99.94%. (The average of each service's uptime, which is 1 less what its marked days cost: half an hour a degraded day, two hours a day of outage.)
- Edge gateway: operational, latency 38ms now, uptime 99.95%, operational for 2 days.
- Inference API: degraded, latency 612ms now, uptime 99.93%, degraded today.
- Embeddings: operational, latency 241ms now, uptime 99.95%, operational for 30 days.
- Files: operational, latency 1.4s now, uptime 99.88%, operational for 47 days, its longest in 90.
- Webhooks: operational, latency 132ms now, uptime 99.95%, operational for 25 days.
- Dashboard: operational, latency 84ms now, uptime 99.98%, operational for 69 days, its longest in 90.
- 99.94% uptime in 90 days, and Dashboard has run 69 days without a mark
- 12 of the last 90 days had a service below operational; Inference API accounts for 3 of them, Edge gateway for 2. Evidence: /services
- Files has the lowest uptime, 99.88%, against 99.94% across all services.
- Open incident "Elevated latency on Inference API in eu-west-1" on Inference API, minor, monitoring, with Jonas Weber, tracked in "Inference API p95 above target in eu-west-1": open for 3.2h so far, since 03 Oct 2026, 05:48 UTC; latest update after 2.6h: "p95 back under 650ms.". Evidence: /services
- 3 incidents resolved, newest first: "Upload failures for files over 50 MB" on 17 Aug 2026, lasted 2.4h; "Webhook deliveries delayed up to 9 minutes" on 01 Aug 2026, lasted 54m; "Embeddings returned 503 for 6 minutes in us-east-1" on 14 Jul 2026, lasted 6m.
```

- **MCP App:** no embed view; an MCP server returns this context as the `services` tool's text (`docs/agents.md`).
- **Console assistant:** the same text in its prompt's `<view-context>` block, with the page's address and query, and the page text after it for anything the context does not cover.
- **Handoff:** the Featured metric leaves its question for the assistant's panel, which opens on it: "Which service is hurting uptime over the last 90 days, and why?"

### What the agent does here

Protagonist: Uptime.

- "Which service has the lowest uptime over the last 90 days, and how low?" — the services' lowest uptime, with each service drilled, in order of name, with its uptime
- "What is the uptime of the services degraded or down now, against those operational?" — the services' uptime, by their state now
- "How many incidents has each service had, and how many are still open?" — the incidents kept and those open, by service
- "Which major incidents are on record, and who had them?" — the incidents where the severity is major, drilled, each with its owner

Services' prepared query (`servicesExplore` in `src/logic/services-explore.ts`, set as `explore` on the Services tool) reads two sources, neither with a date. `services` reads each service's uptime over its last 90 days as the percentage the collection derives (`uptimePercent`), so their average is the uptime the sentence states, narrowed and grouped by the state now, with the services counted and the highest latency now. `incidents` is every incident kept, narrowed and grouped by state, severity and service. A drilled service or incident opens this page.

## Embed view

None of its own. The embed of what is happening now is Now's (`/embed/now`, `app/embed/now/README.md`); this page's 90-day record is not offered as an embed.

## Accessibility

- The heading is the only `h1`: "Services", then the sentence. Part titles are `h2`; "Incidents" is a region named by its title, and each open incident's title is an `h3` in it.
- Every state is a word beside its dot; the status summary is a live region; each strip is one Tab stop whose arrow keys read one day, with a screen-reader summary of its days.
- How long an incident lasted is text, never a colour or a length alone.

## Content

- Name services as customers know them; write incident titles as symptom and scope.
- A run is a count of whole days: "Operational for 69 days", never "No incidents for over two months".
- A duration is the product's: "3.2h", "54m", "6m".
