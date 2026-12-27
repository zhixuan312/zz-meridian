# Usage

The Usage page answers how many requests the period chosen had against the period before, what is true of the period by rule, how every day kept compares, and, over the last 30 complete days, when requests come, where from, what is asked for and how it was answered.

Status: beta

## Structure

Seven parts under the head, in this order. Every chart is the card named, and the page leads with its one Featured metric.

| Part | Split | Pattern | Holds |
|---|---|---|---|
| Head | | Page frame | The page's name, "Usage", and one sentence for the period chosen (below), with nothing under it. The freshness and the period select (7D, 30D, 90D, All) stand on the name's row; Ask, when there is an assistant, ends that row at the page's top right |
| 1. Requests | full | Featured metric with a Trend chart, area, with `height="fill"` | The page's protagonist, marked `data-protagonist="Requests"` on a wrapper whose display is `contents`: "Requests · last 30 days", the period's requests (`formatCompact`, "1.1B"), their change on the period before, and requests a day over the period's complete days with the day in progress `running`: the stretch into it is dashed and its pill says "so far" |
| 2. A year of requests, a day a cell | full | Card with a Heatmap, calendar form, `scale="max"`, `meridian` | Every complete day kept and the day in progress, a cell a date and a column a week. Pointing at a day of the period points the Featured metric's chart at it |
| 3. The period, counted | full | Sentence rows | At most three facts, each its kind (Record, First) and its line, from a rule of `src/lib/facts.ts` with its date (below). With none, one line says so |
| 4. When they come, last 30 days | full | Card with a Segmented control, then a Column chart or a Heatmap | `By hour` first: requests by hour of day in the product's reporting timezone, every weekday summed, the busiest hour highlighted; `By weekday and hour`: the Heatmap's hours form on `scale="quantile"`, its `timezone` that same zone. The choice is the view's own, not the address |
| 5. Where from, last 30 days | 1/3 | Card with a Bar list | Requests by region, each with its median latency in a window 640px wide or more |
| 6. What is asked for, last 30 days | the row's other two thirds | Card with a Bar list | Requests by endpoint, the three most requested and the rest folded into "4 others", summed (`ASKED` in `src/logic/usage-context.ts`) |
| 7. How it was answered, last 30 days | full | Card with a Composition bar | Responses by status class, in status colours: 2xx `neutral`, 3xx `neutral-ink`, 4xx `warning`, 5xx `critical` |

What a card covers, with its zone, waits behind a press on its title. The parts are one Suspense boundary, the page's body: a part with a boundary of its own would be written after the others. One Meridian holds the period's days and the day in progress, and an address that names a day (`?day=2026-09-21`) opens the page pointed at it.

### The period

The period control moves the sentence, the Featured metric and the period's facts. A period is N complete days counted back from yesterday (7, 30 or 90), or every complete day kept; the day in progress is counted in nothing and drawn as running. The calendar is every day kept whatever the period. When they come, where from, what is asked for and how it was answered are snapshots of the last 30 complete days: they do not follow the period, and each card's title says so.

### The sentence

The head's one sentence, under the page's name: what its requests say for the period chosen, worked out by `usageTitle` in `src/logic/usage-context.ts`. A screen reader hears the name, then the sentence.

| When | The sentence |
|---|---|
| The period is a record for requests: more than every earlier whole period of its length, with at least six such periods kept (`facts.recordNeedsPeriods` in `src/app.config.ts`) | "1.1B requests in 30 days, the busiest 30 days yet" |
| Otherwise, with a period before it | "3.1B requests in 90 days, 23.6% more than the 90 days before" ("less"; "level with the 90 days before" when the change rounds to 0.0%) |
| No period comes before it (All) | "9.6B requests in 360 days" |
| The history or the days could not be read, or no day is kept | The page draws its name alone |

In the sample 7 days reads "267.6M requests in 7 days, the busiest 7 days yet". 90 days and All state no record: 360 days hold four whole periods of 90 and one of 360, fewer than a record needs.

### The period, counted

Each fact is worked out on the server by `usageHead` in `src/logic/usage-parts.ts`, from every complete day kept, in this order:

1. The busiest day yet, when it falls in the period: the `record` rule over the days up to it, about it.
2. The first day requests passed the largest of `facts.firsts.requestsADay` they have passed, and how many of the period's days passed it: the `first` rule, given every day kept and the period's length (`period`), so a day inside the period is never called the first ever. With All the period is every day kept, and the line has no period clause.
3. The weekday average of the period's latest whole week, when it is the highest yet: the `record` rule over every week whose five weekdays are kept, the week inside the period.

In the sample at 30 days:

```text
The highest day of requests yet: 44,940,181, on 01 Oct 2026
Requests first passed 25.0M in a day on 02 Jan 2026; 192 days have passed it since, and 26 of the last 30 days passed it
The highest weekday average yet: 42,815,463 requests a day, in the week to 02 Oct 2026
```

### At each width

From 1024px where from and what is asked for share a row; under 1024px every part stacks, the Featured metric first. With a pointer, a page less than 900px wide inside its gutters (a window under about 1040px beside the compact rail, from 1124px to about 1224px beside the side bar, or a wider one beside the open assistant) splits that row in halves. The calendar shows the latest weeks that fit at 12px a cell and says how many of how many ("The latest 19 of 52 weeks" at 390px); the hours group in threes under 560px. From 1124px the frame is the side bar, from 744px to 1123px a compact rail 76px wide, and under 744px the phone's bar. On a phone the top bar holds the name and, under it, the workspace and the freshness, and the head holds the sentence, then the period select.

## States

| State | What shows |
|---|---|
| Loading | `loading.tsx`. The head is as tall as the page's: "Usage", a bar in the room of its sentence (`USAGE_SENTENCE`: 24px at both widths), the freshness, and the period select where it will stand (`PeriodRoom` in `src/views/period-actions.tsx`). Under it the first screen's parts as still cards (`NotYet`) at their places and heights at both widths: the requests, the year and the period counted. Nothing under the head moves when the page arrives, and the page's own fallbacks take the same room. Under `refusal: 'absent'` the head names nothing (`gatedLoading`), since it is drawn before the gate answers |
| Empty (no complete day kept) | The body is one card, "No requests have arrived yet", with a link to API keys for a person who may read them; while a first day is in progress with traffic it reads "Today is still in progress" and says how many requests so far. No chart or figure is drawn, and the head is the page's name alone |
| Partial (a read failed) | That part's card, with its title, says what could not be read ("The responses could not be read") in its own place, and every other part stands. The days feed the Featured metric (in its place, "The days could not be read" under "Requests") and the period's facts; with days read and none complete in the period, it draws no chart; the history feeds the calendar, the facts and the sentence; the hours and the regions feed when they come and where from; the endpoints feed what is asked for; the responses feed how it was answered. The context says what could not be read |
| All time (no previous period) | The sentence states the figure alone, the Featured metric draws no change, and the context says no previous period is kept |
| No access | The product's refusal page, before any read (`FEATURES.usage.needs`: the days, the hours, the regions, the endpoints and the responses, which every role holds) |
| Error | `error.tsx`, inside the shell at the data width, like every page: the head says "This view did not load"; one card says retrying usually works and where an incident would show, with Retry (primary), a second way out read from `nav` (Check Services where the product has one, the home page where it does not), and the reference when the error carries one |

## Data

Every figure is read on the server by the Usage tool's read (`usageTool` in `src/logic/tools.ts`, which takes `period`, 30d when not given). Each read is made apart from the others, so one that cannot be read leaves its part saying so (`unread` on the page's data) and the rest standing. `usageData` in `src/logic/usage-parts.ts` turns the rows into what the parts draw.

- **The Featured metric and the period's facts**: `readDays(period)`, the period's complete days, their totals and those of as many days before, and the day in progress on its own.
- **The calendar, the sentence's record and the facts**: every complete day kept (`readDays('all')`); the page is handed each day's requests and the facts' sentences.
- **When they come and where from**: `usageFigures()` in `src/data/usage.ts`, the `hours` and `regions` collections under `hours:read` and `regions:read`. A weekday's row sums to the requests of that weekday's days, and the hours of the day are the grid's columns summed.
- **What is asked for**: `readEndpoints()`, the `endpoints` collection. **How it was answered**: `readResponses()`, the `responses` collection. Both in `src/data/metrics.ts`, through `read()`.

The hours, the regions, the endpoints and the responses each add up to the requests of the last 30 complete days. Nothing writes. The page registers the collections its read touched — `days`, `hours`, `regions`, `endpoints` and `responses` — with `useLive` (`src/lib/live.ts`): a change recorded elsewhere redraws it, with the read's revisions travelling in its data so the stream asks what moved since.

## Surfaces

- **Console**: as above at the data width.
- **Mobile**: one column, the Featured metric first; the calendar its latest weeks, the hours grouped in threes.
- **Embed**: none.

## Agents

The page itself takes no agent action. It shares one context with both agents (decision 0011), built by `usageContext` in `src/logic/usage-context.ts` from the figures the page draws, with the day the Meridian points at; it states each region's median latency in a window too narrow to draw it too.

### What the agent reads

The period with the dates of its complete days, and freshness; then the period's requests with their change against the period before (with All they have none, and it says "No previous period is kept, so no figure has a change."), the busiest day kept, and each 30-day part under its card's name with its window: the busiest hour of the day and of the week, each region's share with its p50, the three most requested endpoints and "4 others", and the share of each status class. Its insights lead with the sentence the page draws, word for word, then the first, then the period's other facts. It says that the day in progress is counted in no total, and that the hours, the regions, the endpoints and the responses cover the last 30 complete days and do not follow the period. Pointed at a day, as the Meridian points and as the tool takes `day`, it says that day's requests and errors, and its address names the day (`/usage?period=30d&day=2026-09-21`). The text is 1,598 characters at 7 days, 1,607 at 30, 1,618 at 90 and 1,548 at All, and 1,726 at most pointed at any of their days, within the budget of 2,800 every context is held to. In the sample at 30 days its facts and insights read:

```text
- Requests: 1,101,098,030, up 4.7% vs the previous 30 days (1,051,357,951). (Every call answered, at any status.)
- Busiest day kept: 01 Oct 2026, 44,940,181 requests, of 360 complete days.
- When they come, the last 30 days: the busiest hour 14:00 UTC, every weekday summed; the busiest of the week Sunday 22:00 UTC, 43.9M requests.
- Where from, the last 30 days: us-east-1 45% (p50 92ms), eu-west-1 29% (p50 118ms), ap-southeast-1 17% (p50 164ms), us-west-2 9% (p50 101ms). (p50 is the median latency: half of the requests finished faster.)
- What is asked for, the last 30 days: POST /v1/messages 449.2M, GET /v1/search 295.4M, POST /v1/embeddings 184.8M, 4 others 171.6M.
- How it was answered, the last 30 days: 2xx 94.25%, 3xx 1.96%, 4xx 3.53%, 5xx 0.25%. (Responses by status class.)
- 1.1B requests in 30 days, the busiest 30 days yet
- First: Requests first passed 25.0M in a day on 02 Jan 2026; 192 days have passed it since, and 26 of the last 30 days passed it. Evidence: /?period=all&day=2026-01-02
- Record: The highest day of requests yet: 44,940,181, on 01 Oct 2026.
- Record: The highest weekday average yet: 42,815,463 requests a day, in the week to 02 Oct 2026.
```

- **MCP App:** no embed view; an MCP server returns this context as the `usage` tool's text (`docs/agents.md`).
- **Console assistant:** this text in its prompt's `<view-context>` block, with the page's address, and the page text after it for anything the context does not cover.
- **Handoff:** the Featured metric leaves its question for the assistant's panel, which opens on it, about the period or the day the Meridian points at: "What stands out in requests over the last 30 days, and why?", or "Why do requests on 21 Sept 2026 look the way they do?".

### What the agent does here

Protagonist: Requests.

- "How many requests came at 22:00 UTC on each weekday?" — the hours' requests where the hour is 22, by weekday, which names Sunday's cell and says requests are not kept by customer and hour, so who sent them cannot be said
- "Which hours of a Sunday are the busiest?" — the hours' requests where the weekday is Sunday, by hour, the largest first
- "How did requests and errors move in each of the latest eight weeks of the last 90 days?" — the days' requests and errors over 90 complete days, a week at a time, the latest eight
- "Which model answered the most requests in the last 30 days, and with what error rate?" — the usage's requests and error rate over 30 complete days, by model, against the 30 days before

Usage's prepared query (`usageExplore` in `src/logic/usage-explore.ts`, set as `explore` on the Usage tool) reads three sources. `hours`, the requests of each weekday and hour over the last 30 complete days, in the reporting timezone, has no date: it is narrowed by weekday and hour, grouped by either, names a weekday by its English name and an hour with the zone ("22:00 UTC" in the sample). `days` is windowed by complete days and bucketed by day, week, month or weekday, with requests, errors, their rate and the highest p95. `usage` is the same days by model. A drilled day or model-day opens the page pointed at that day.

## Accessibility

- The heading is the only `h1`: "Usage", then the sentence.
- The Trend chart, the Column chart and both Heatmaps carry a screen-reader table of their numbers: the calendar a row a date, the hours a weekday by hour. The Bar lists and the Composition bar give their figures as text.
- When they come is a radio group named "Count when they come", apart from the period's "Reporting period".
- The status classes are named in words beside their colours.

## Content

- Card titles are the part's own words, and a card that does not follow the period ends in its window: "When they come, last 30 days". The Featured metric's kicker names its measure and its period, "Requests · last 30 days".
- Times are in the product's reporting timezone, `app.timezone` in `src/app.config.ts` (UTC in the sample), and wherever Usage names a zone it names that one: the year's and When they come's descriptions, the hours Heatmap's readout, announcement and table (its `timezone`), the context, and the hours of the prepared query. The zone is a label, so a product that sets another one keeps true what it names: its `days` cut at that zone's midnight and its `hours` at that zone's hours, Monday's row its local Monday. The sample's `hours` are cut in UTC, as its `app.timezone` is.
- A press on such a title says the window in full: "over the last 30 complete days".
