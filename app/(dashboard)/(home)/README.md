# Home

The Home is Main's home: the company's page. For a period it states what the company earns, who buys from it, how much it served and how steadily, and what it costs to run, then what is worth knowing across the company, a year of requests in whole periods and the facts of that year, with the way to where a thing is handled.

Status: beta

## Structure

Six parts under the head, in this order. The page opens on the Tile, the one part on the brand's pigment; every other part is a card on paper.

| Part | Split | Pattern | Holds |
|---|---|---|---|
| Head | | Page frame with a Head status | The page's name, "Home". One line under it only when a service is not operational: each one with its state ("Inference API is degraded"), beside a warning dot, a link to `/engineering`; nothing when every service is operational. The freshness and the period select (7D, 30D, 90D, All) stand on the name's row; Ask, when there is an assistant, ends that row at the page's top right |
| 1. Revenue | full | Tile | "Revenue · last 30 days"; the period's revenue at a glance ($3.3M); one sentence, at most two facts, and revenue a day as pen strokes (below) |
| 2. The company, last 30 days | thirds | Figure rows | Titled with the period. `Customers` (active, on trial and past due as its line), `Tokens served` (in trillions when it is one, and in how many requests), `Requests` (with its change) and, for an Owner and an Admin, `Gross margin` (its change in points). For anyone else three rows and nothing in the place of the fourth |
| 3. Running it | thirds | Figure rows | `Services operational` ("5 of 6"; "All operational", or how many are down and how many degraded: the head names them), `Days inside the band` (of M complete days), `Compute in use` (the share of the GPU-hours provisioned, and the fullest region) and, for an Owner and an Admin, `Compute cost` (with its change) |
| 4. Worth knowing | thirds | Sentence rows, narrow | At most four lines, in their order, each a link to the page where it is handled (below) and at most two lines high; with nothing to say, one line saying so |
| 5. The year | full | Card with a Column chart, on a Meridian of its own | Titled by the year's sentence (below); requests a window, from zero, the latest highlighted. How long a column is waits behind a press on the title |
| 6. A year, counted | full | Sentence rows | At most five facts over every complete day kept, whatever the period: each its kind (Total, Record, First) and its rule's own line, which carries its figure and its date |

What a figure counts waits behind a press on its name, and what a card explains behind a press on its title. No other chart is on Home: revenue by model and by plan are Revenue's, the endpoints and the responses by status class Usage's, and each service, the releases, the tickets and the activity Now's. The six parts are one Suspense boundary, the page's body: a part with a boundary of its own would be written after the others.

### The Tile

It says one sentence in every period, so it is filled the same: the record where the period set one, without its amount, which stands above it; otherwise how the period moved; and with no period before it, what a day brings. The facts are the ones the sentence leaves: how the period moved and a day's average beside a record, a day's average and the best day beside a change, the best day alone with neither. The scale has a stroke a complete day and one for the day in progress, last, under the light, with "Today so far $26K" on its line; when no day is in progress the last stroke is the latest day.

| Period | The sentence in the sample | The facts |
|---|---|---|
| 7D | "The highest 7 days of revenue yet." | +6.8% on the period before · $116K a day on average |
| 30D | "The highest 30 days of revenue yet, the 3rd record in a row." | +5.3% on the period before · $110K a day on average |
| 90D | "Up 25.8% on the 90 days before." | $103K a day on average · $142K the best day, 01 Oct |
| All | "About $77K a day." | $142K the best day, 01 Oct |

### The year's card

Its title states the year: "Requests grew 105.7% in a year, and p95 stayed between 277 and 294ms" in the sample at 30 days, from the first window to the latest and over the windows' p95 in whole milliseconds; with fewer than two windows, as with All, "Requests and latency, a period at a time". The sentence starts at the first window that begins on or after the first day with a request (`yearLine` in `src/logic/home-parts.ts`); a quiet day after that keeps its window. A window that holds the first request after days with none is not whole: its requests are short and its median day may have no p95, so measured from it flat traffic would read as growth and p95 as 0. When the days kept begin before the first request, the sentence grows from the first whole window and names it ("Requests grew … from the 30 days to 14 Sept 2026, and p95 stayed between …", a form the sample, whose first day has requests, never takes), its p95 range is over the windows from there, and with fewer than two windows from that one to the latest it is the sentence for fewer than two windows. A change that rounds to 0.0% reads "Requests held level". A window is a whole period of the period's length counted back from yesterday over every complete day kept: 51 of 7 days, 12 of 30, 4 of 90, one of All. The windows have a cursor of their own, apart from the days'.

A first whole window with zero requests cannot be a percentage baseline. `yearLine` returns `null` then: the card uses its neutral requests-and-latency title, and the shared context states no undefined growth percentage.

### The period's sentence

What the revenue says for the period chosen, worked out by `homeTitle` in `src/logic/home-context.ts`. The page does not draw it: the head draws the page's name and what is not normal now, and the Tile says the record. The shared context leads its insights with it, and the Tile's record is the same record.

| When | The sentence |
|---|---|
| The period is a record: its revenue is higher than that of every earlier whole period of its length, and at least six such periods are kept (`facts.recordNeedsPeriods` in `src/app.config.ts`) | "The highest 30 days yet: $3,300,438.74", then ", the 3rd record in a row" when the periods before it were each a record too. A record's sentence has no clause about the services |
| Otherwise, with a period before it | "Revenue is up 25.8% on the 90 days before" ("down"; "Revenue is level with the 90 days before" when the change rounds to 0.0%), then the services' clause |
| No period comes before it (All) | "$27,710,624.39 of revenue in 360 days", then the services' clause |
| The services' clause | As the last clause: ", and every service is operational"; ", and Inference API is degraded" (or "is down") for the one service in the worst state any is in, ", and 2 services are degraded" for several, and ", and no service is monitored yet" for a read that returned none. Left out when the services could not be read |
| The history could not be read, or no day is kept | There is none |

In the sample the four periods read "The highest 7 days yet: $810,137.13", "The highest 30 days yet: $3,300,438.74, the 3rd record in a row", "Revenue is up 25.8% on the 90 days before, and Inference API is degraded" and "$27,710,624.39 of revenue in 360 days, and Inference API is degraded". 90 days and All state no record: 360 days hold four whole periods of 90 and one of 360, fewer than a record needs.

### At each width

From 1024px the three cards share a row; under it every part stacks, the Tile first. With a pointer, a page less than 900px wide inside its gutters (a window under about 1040px beside the compact rail, from 1124px to about 1224px beside the side bar, or a wider one beside the open assistant) draws two cards to a row and Worth knowing across the next. In the Tile the scale stands beside the words where the Tile itself is 48rem wide or more, and under them where it is narrower. From 1124px the frame is the side bar, from 744px to 1123px a compact rail 76px wide, and under 744px the phone's bar. With a pointer from 1024px the name, the freshness and the period select are one row and the line about a service the row under it. Otherwise the top bar holds the name and, under it, the workspace and the freshness ("Main · Updated 4 min ago"), and the head holds the line about a service, then the period select. Nothing scrolls sideways.

The page's Meridian holds the period's complete days, then the day in progress. No part of the console's Home points at it: an address that names a day (`?day=2026-10-01`) opens the page pointed at it, and the context and Ask then speak of that day.

## States

| State | What shows |
|---|---|
| Loading | `loading.tsx` beside the page, in the route group `app/(dashboard)/(home)/` so that it is the Home's own and not every console route's. The head is as tall as the page's: "Home", bars in the room of its one line (`HOME_SENTENCE`: 24px under a pointer, 25px on a phone), the freshness, and the period select where it will stand (`PeriodRoom` in `src/views/period-actions.tsx`). Under it the first screen's parts as still cards (`NotYet`) at their places and heights at both widths: the Tile on its pigment, the three cards of one row, and the year's chart. Nothing under the head moves when the page arrives. Under `refusal: 'absent'` the head names nothing (`gatedLoading`), since it is drawn before the gate answers |
| Line on its way | The heading is in the first HTML: it holds "Home" and bars in the room of the line, and the body's fallback is the same still cards |
| History not read | The days a record is worked out from could not be read: the year's card and A year, counted each say the history could not be read, the Tile says how the period moved and no record, the head draws its name alone, the rest of the page stands, and the context says so |
| Empty (no complete day kept) | The body is one card, "No requests have arrived yet", with a link to API keys for a person who may read them; while a first day is in progress with traffic it reads "Today is still in progress" and says how many requests so far. No figure is drawn |
| Partial (a read failed) | That part says so in its own place and every other part stands: the Tile's card says the days could not be read, and a row whose figure could not be read shows a dash and "Could not be read". Worth knowing leaves out the lines whose reads failed; when nothing could be said and something was not read, it says so. The context says what could not be read |
| All time (no previous period) | The period is every complete day kept, and nothing comes before it: the Tile states no change, Requests and Compute cost draw "No earlier period to compare" where their change would be, and Gross margin says the same. Nothing is compared with zero |
| Stale | Freshness turns to warning: "Stale · 47 min ago" |
| Error | `error.tsx`, inside the shell at the data width, like every page: the head says "This view did not load"; one card says retrying usually works and where an incident would show, with Retry (primary), a second way out read from `nav` (Check Services where the product has one, the home page where it does not), and the reference when the error carries one |

## Data

Every figure is read on the server by the Home tool's read (`homeTool` in `src/logic/tools.ts`), which needs every grant it reads (`FEATURES.home.needs`: the days, compute, incidents, customers, services, verifications and releases; not what compute cost); a person lacking one is refused before anything is read. The verifications are read for the releases, whose stage they decide. Each collection is read apart from the others, so one that cannot be read leaves its part saying so (`unread` on the page's data names it) and the rest standing. `homeData` in `src/logic/home-parts.ts` turns the rows into what the parts draw: figures, lines and the points of their charts, never a row of the customers, the compute or its cost.

- **The period's figures** come from `readDays(period)`: the complete days counted back from yesterday, their totals and those of the same number of days before, and the day in progress on its own, counted in nothing. Revenue (a day's average and the best day), tokens served, requests and the days inside the band (`steady` with `facts.band`) are of those days. Compute in use is the GPU-hours used over those provisioned (`gpus × 24`) of the `compute` rows of the same days, with the fullest region.
- **What compute cost** is read only when the person may read it: the read asks `can(scope, 'costs', 'read')` once, the question `read()` and the assistant's query ask, and reads `costs` only on a yes. Then Compute cost is the period's `compute` summed, and Gross margin is revenue less compute cost, over revenue, over the same complete days, each with its change. For anyone else the page's data has no key that names a cost or a margin, and the context says neither: nothing stands in their place.
- **The year** comes from every complete day kept (`readDays('all')`): whole windows of the period's length counted back from yesterday (51 of 7 days, 12 of 30, 4 of 90, one of All), each with its requests, and the card's title from the first window to the latest, with the range of the windows' median p95. The period's sentence, its record and the facts of a year are worked out from the same days, on the server, and the page's client is handed the sentences and never the history.
- **The customers** are every customer that has not left: how many, how many active, on a trial and past due.
- **The services** are each service's state now: how many are operational, of how many, and each that is not, by name and state, for the head and the count in Running it.
- **Worth knowing across the company** is at most four lines, in this order, each with the address where it is handled: the newest incident nobody has resolved (`/engineering`); the largest customer paying `facts.concentrationAt` or more of the revenue of the last 30 complete days, whatever the period, with how many others do (`/customers/<id>`; no other line states a customer's share); a release that has passed every required check and has not gone out, as the Releases page stages it (`/releases?state=ready`); and the customers past due, with what they were billed. With none, one line says so.

The page's client is handed these figures and lines and works nothing out beyond a change against the period before. Revenue is what customers were billed for metered usage, before credits, and over 30 days it is the customers' revenue on Customers and Revenue to the cent.

The body registers the seven collections its feature needs (`days`, `compute`, `incidents`, `customers`, `services`, `tests` and `releases`) with `useLive` (`src/lib/live.ts`), before the empty state returns, so the page is drawn fresh in every state without a reload. It registers those and no others, because `GET /api/live` answers 403 for any name the caller may not read, and a person who reaches the page may read exactly what its feature needs: `costs`, which the page reads only for a person who may, is not registered. Nothing here writes, so no change hints; the page resyncs on open, on reconnect and on the safety poll.

## Surfaces

- **Console**: as above.
- **Mobile**: one column, the Tile first, its scale under its words; every row of figures keeps its name and line at the left and its figure at the right.
- **Embed**: `/embed/home` (tool `meridian_home { period, day? }`). An agent's surface never carries the Tile: it opens on the revenue card, a Featured metric on paper with revenue a day as a chart, the day in progress dashed. Inline: the revenue card and three tiles. Fullscreen: the page's six parts under the embed head, the revenue card in the Tile's place. Compute cost and gross margin follow the page's rule on both.

## Agents

The page shares one context with both agents (decision 0011), built by `homeContext` in `src/logic/home-context.ts` from the figures the page draws, and from the best day of revenue, which it states whenever there is one and the Tile draws only when the period is not a record. The page states each fact of a year in the line the context carries, under the same kind, so a person and an agent read one sentence. The activity feed, which marks an agent's own changes, is not on Home: it is one team's detail, on Now.

### What the agent reads

The period with the dates of the complete days it covers and freshness, then the figures, each with its unit, its change against the previous period and its definition (what a press on a figure's name shows comes from the same `HOME_METRICS` and `COMPANY_METRICS`): the customers by status, requests, gross margin for an Owner and an Admin, the services, revenue with a day's average and the best day, tokens served, the days inside the band, compute in use with the fullest region, and compute cost for an Owner and an Admin. Its insights lead with the period's sentence; then the year card's title, the facts of a year, each under its rule's kind (`factInsight`), and the lines worth knowing with their addresses. In the sample, as an Owner at 30 days, its facts, insights and unknowns read:

```text
- Customers: 320: 296 active, 14 on a trial, 10 past due. (Customers that have not left.)
- Requests: 1,101,098,030, up 4.7% vs the previous 30 days. (Every call answered, at any status.)
- Gross margin: 62.4%, up 0.3 points vs the previous 30 days. (Revenue less compute cost, over revenue.)
- Services: 5 of 6 operational; Inference API is degraded. (Each service's state now: neither degraded nor down.)
- Revenue: $3,300,438.74, up 5.3% vs the previous 30 days. (Billed for metered usage, before credits.)
- A day: $110,014.62 of revenue; the best $141,876.41 on 01 Oct 2026.
- Tokens served: 2.2T. (Input and output, every model.)
- Days inside the band: 28 of 30 complete days. (Complete days whose p95 and error rate stayed under the band.)
- Compute in use: 61.6%; the fullest eu-west-1, 72.0%. (GPU-hours used of those provisioned.)
- Compute cost: $1,242,000.00, up 4.5% vs the previous 30 days. (What the GPUs provisioned cost.)
- The highest 30 days yet: $3,300,438.74, the 3rd record in a row
- Requests grew 105.7% in a year, and p95 stayed between 277 and 294ms.
- Total: 9,600,136,928 requests answered in 360 days, from 08 Oct 2025 to 02 Oct 2026, 99.62% of them without an error.
- Total: $27,710,624.39 billed to customers in 360 days, from 08 Oct 2025 to 02 Oct 2026.
- Record: The highest day of requests yet: 44,940,181, on 01 Oct 2026.
- First: Requests first passed 25.0M in a day on 02 Jan 2026; 192 days have passed it since.
- Record: The highest weekday average yet: 42,815,463 requests a day, in the week to 02 Oct 2026.
- Elevated latency on Inference API in eu-west-1: monitoring, open for 3.2h, with Jonas Weber. Evidence: /engineering
- Northwind Labs pays 12.4% of the revenue of the last 30 days. Evidence: /customers/northwind-labs
- Inference API v2.9.0 passed every required check and has not gone out. Evidence: /releases?state=ready
- 10 customers are past due, billed $41,916.95 in the last 30 days. Evidence: /customers?status=past+due
Unknown:
- 3 Oct is in progress and counted in no total.
```

With a day pointed at, the line about that day takes the place of the facts of a year: the day and its weekday, its requests against the same weekday's median, and its revenue. The text is 2,213 characters at 7 days, 2,251 at 30, 2,261 at 90 and 2,146 at All for an Owner, and at most 2,057 for a person who may not read what compute cost, within the budget of 2,800 every context is held to. A part that could not be read is said once, "The compute could not be read, so what it states is missing, not zero."; when the history could not be read it says "The history could not be read, so this page is headed by its name and states no record, first or total.", and with All "No previous period is kept, so no figure has a change.". The context's own title stays "Home", the page's name.

- **MCP App:** the text above as `ui/update-model-context`, with the same context as its structured part, from the inline view and from fullscreen alike, on load and on every change.
- **Console assistant:** the same text in its prompt's `<view-context>` block, with the page's address and query, and the page text after it for anything the context does not cover.
- **Handoff:** the Tile leaves its question for the assistant's panel, which opens on it: "What stands out in revenue over the last 30 days, and why?", or, on a page opened at a day, "Why does revenue on 01 Oct 2026 look the way it does?". In a host the revenue card carries Ask and posts the same two.

### What the agent does here

Protagonist: Revenue.

The page marks the Tile `data-protagonist="Revenue"` on the wrapper around it, and the embed marks the revenue card the same way; its Ask is the one the Handoff line names.

- "Which model brought the most revenue in the last 90 days, and how did that move?" — the usage's revenue over 90 complete days, by model, against the 90 days before
- "How did gross margin move in each of the latest eight weeks of the last 90 days?" — the days' gross margin over 90 complete days, a week at a time, the latest eight, worked out against what compute cost in the same weeks
- "How many customers are on each plan, and what did each plan pay?" — the customers that have not left and their revenue over the last 30 complete days, by plan
- "How full were the GPUs in each region over the last 90 days?" — compute in use over 90 complete days, by region, against the 90 days before

Home's prepared query (`homeExplore` in `src/logic/home-explore.ts`) reads five sources. `days` is windowed by complete days and bucketed by day, week, month or weekday, with revenue, requests, tokens served and gross margin, a margin of the days' revenue and what compute cost over the same window. `usage` is the same days by model, `compute` by region, with the share of GPU-hours used, and `costs` is what compute cost a day. `customers` has no date: each customer's figures cover the last 30 complete days, narrowed and grouped by plan, status, region and owner. What compute cost, and so gross margin, is offered only to an Owner and an Admin: for anyone else the `costs` source and the gross margin are absent from the tool. A drilled day opens Home pointed at it, and a drilled customer its own page.

## Embed view

See `app/embed/home/README.md`.
