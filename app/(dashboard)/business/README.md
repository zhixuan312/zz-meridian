# Revenue

The Revenue page is the Business workspace's home: for a period it states what customers paid, against the period before and a year ago, the best day yet and who is past due; then who pays by plan, what they buy, revenue in whole periods, the customers' week and what is worth a look, each customer it names opening its page.

Status: beta

## Structure

Six parts under the head, in this order. Every chart is the card named, and the page leads with its one Featured metric.

| Part | Split | Pattern | Holds |
|---|---|---|---|
| Head | | Page frame | The page's name, "Revenue", and one sentence for the period chosen (below), with nothing under it. The freshness and the period select (7D, 30D, 90D, All) stand on the name's row; Ask, when there is an assistant, ends that row at the page's top right |
| 1. Revenue | full | Featured metric with a Trend chart, area, with `height="fill"`, and Foot figures | The page's protagonist, marked `data-protagonist="Revenue"` on the wrapper its card is stretched to fill: "Revenue · last 30 days", the period's revenue, its change on the period before, and revenue a day with the day in progress `running` (dashed), on the page's Meridian, its pill saying "so far" on that day. A figure past nine characters is rounded ("$3.3M"). In its foot three figures, each a name, a figure and one line: `Against a year ago` (the change, signed, with the window it is against: "08 Oct to 06 Nov 2025, first kept"), `Best day yet` (the best complete day kept, its day and how many of the ten best days kept fall in the period: "01 Oct · 7 of the 10 best days"), and `Past due` (how many, and their share of the revenue of the last 30 days, naming no customer: "1.3% of 30 days' revenue") |
| 2. Who pays | 1/3 | Card with a Composition bar, `stacked`, its parts as rows | Each plan's share of the period's revenue and its figure, Enterprise first, each plan named with how many customers it has, trials included ("Scale · 82") |
| 3. What they buy | the row's other two thirds | Card with a Bar list | The period's revenue by model, the largest first |
| 4. Revenue a period, by plan | full | Card with a stacked Column chart, on a Meridian of its own | One column a whole window of the period's length kept, counted back from yesterday (Home's year's windows: 51 of 7 days, 12 of 30, 4 of 90, one of All), Enterprise at the bottom, each column's total at rest while every column has room for the longest of them (47px for "$3.3M", and never under 36px) |
| 5. Every customer, the last 14 days | full | Card with a Segmented control and six compact Metric tiles | How many customers beside its title, and "All" at the end of the title's row, to `/customers`. The order, `Largest`, `Fell this week` or `Growing fastest`, Largest first; "N of M sent more this week than last" over every customer that has not left; then the six the order picks, each its name, its change this week against last, what it paid in 30 days and its plan, and its 14 days, the whole of it one link to `/customers/<id>` |
| 6. Worth a look | full | Sentence rows | At most four lines, in this order: the customers past due (how many, the largest named), the trials that end within 14 days (the soonest named), the largest rise of the week and the largest fall. A customer a line names is the link to its page, and the rest of the line is text. With none, one line says so |

What a figure counts and what a card covers wait behind a press on its name or its title. The six parts are one Suspense boundary, the page's body: a part with a boundary of its own would be written after the others. The wall's order is in the address (`?order=fell`), so a link and a reload open the same order.

### The period

The period control moves what is read from the daily records: the sentence's revenue and its record, the Featured metric with Against a year ago and Best day yet, who pays, what they buy and the windows of revenue a period by plan. Every part about customers reads the window a customer's figures cover and names it: 30 complete days for what a customer paid and sent, 14 for its trend, the last 7 against the 7 before for this week. A period is N complete days counted back from yesterday, or every complete day kept; the day in progress is counted in nothing and drawn as running.

**Against a year ago** compares the period with the same days 52 weeks (364 days) before when every one of them is kept. The sample keeps 360 complete days, so that window is kept at no period, and the figure compares the period with the earliest whole window of its length kept, naming it: its line reads "08 Oct to 06 Nov 2025, first kept", and the context "against 08 Oct to 06 Nov 2025, the first 30 days kept" (7 days compares with a week 353 days earlier, 30 days with a window 330 days earlier, 90 days with one 270 days earlier). With All no earlier whole window exists: it shows a dash and "No day comes before the period". A figure is never compared with a window it does not name.

**Best day yet** is the `record` rule over the days up to the best day, about that day, as Home's busiest day is: a best day with fewer than `facts.recordNeedsPeriods` days kept up to and including it is no record, and it shows a dash and "Too few days kept for a record".

### The sentence

The head's one sentence, under the page's name: what its customers and its revenue say for the period chosen, worked out by `revenueTitle` in `src/logic/revenue-context.ts`. A screen reader hears the name, then the sentence.

| When | The sentence |
|---|---|
| Every customer of a set sent more requests in the last 7 days of its trend than in the 7 before. The sets are tried in order: every customer that has not left, then each plan, the plan that brings the most revenue first | "All 24 Enterprise customers sent more this week than last" ("All 320 customers…" for the whole set), then ", in the highest 30 days yet" when the period is a record for revenue |
| No set holds, with a period before | "320 customers paid $3,300,438.74 in 30 days, 5.3% more than the 30 days before" ("less"; "level with the 30 days before" when the change rounds to 0.0%) |
| No set holds, and no period before (All) | "320 customers paid $27,710,624.39 in 360 days" |
| The history could not be read, or there is no customer or no whole period | The page draws its name alone |

One customer short and a set is not stated: the rule tries the next. In the sample it holds for the 24 on Enterprise at every period: "…, in the highest 7 days yet", "…, in the highest 30 days yet", and with no record clause at 90 days and All.

### At each width

From 1024px who pays and what they buy share a row; under 1024px every part stacks, the Featured metric first. With a pointer, a page less than 900px wide inside its gutters (a window under about 1040px beside the compact rail, from 1124px to about 1224px beside the side bar, or a wider one beside the open assistant) splits that row in halves. With a pointer from 1024px the foot's figures and the wall stand on the page's three columns, with hairlines between them; otherwise the foot's figures stack and the wall is two customers across. From 1124px the frame is the side bar, from 744px to 1123px a compact rail 76px wide, and under 744px the phone's bar. On a phone the top bar holds the name and, under it, the workspace and the freshness, and the head holds the sentence, on two lines at 390px, then the period select.

## States

| State | What shows |
|---|---|
| Loading | `loading.tsx`. The head is as tall as the page's: "Revenue", bars in the room of its sentence (`REVENUE_SENTENCE`: 24px under a pointer, 48px on a phone), the freshness, and the period select where it will stand (`PeriodRoom` in `src/views/period-actions.tsx`). Under it the first screen's parts as still cards (`NotYet`) at their places and heights at both widths: the revenue card with its foot, who pays beside what they buy, and revenue a period. Nothing under the head moves when the page arrives, and the page's own fallbacks take the same room. Under `refusal: 'absent'` the head names nothing (`gatedLoading`), since it is drawn before the gate answers |
| Empty (no customer and no complete day kept) | The body is one card that says "Nothing has arrived yet", with a link to API keys; no chart or figure is drawn, and the head is the page's name alone |
| Partial (a read failed) | That part's card, with its title, says what could not be read ("The usage by model could not be read") in its own place, and every other part stands; a figure of the foot that could not be read shows a dash and "Could not be read". The days feed the Featured metric (in its place, "The days could not be read" under its name), and who pays, whose card says the same; the day history feeds the sentence, Against a year ago, Best day yet and revenue a period; the customers feed the sentence, Past due, how many customers each plan has, the wall and Worth a look; the usage by model and the models feed what they buy, which names whichever could not be read, or both ("The usage by model and the models could not be read"). The context says what could not be read |
| No day kept yet | The Featured metric draws no chart, and a part about the days says "No complete day is kept yet" in its card |
| All time (no previous period) | The Featured metric draws no change, and Against a year ago shows a dash: nothing comes before the period |
| No access | The product's refusal page, before any read (`FEATURES.revenue.needs`: the customers, the days, the usage by model and the models, which every role that reads customers also holds) |
| Error | `error.tsx`, inside the shell at the data width, like every page: the head says "This view did not load"; one card says retrying usually works and where an incident would show, with Retry (primary), a second way out read from `nav` (Check Services where the product has one, the home page where it does not), and the reference when the error carries one |

## Data

Every figure is read on the server by the Revenue tool's read (`revenueTool` in `src/logic/tools.ts`, which takes `period`, 30d when not given). Each collection is read apart from the others, so one that cannot be read leaves its part saying so (`unread` on the page's data) and the rest standing. `revenueData` in `src/logic/revenue-parts.ts` turns the rows into what the parts draw, never a customer's record: the wall gets the six each order picks.

- **The period's figures** come from `readDays(period)` and its `revenueByPlan`; the windows, the year ago and the best day from every complete day kept (`readDays('all')`), read on the server, and the page is handed the sentences and figures, never the history.
- **The customers' figures** are every customer that has not left (`kept`), from the `customers` collection: what each paid in the last 30 complete days, its 14-day trend and its week (`week` in `src/logic/customers-context.ts`). Those that have left are counted in nothing.
- **What they buy** is the `usage` rows' revenue by model over the period's complete days, labelled from `models`.

Revenue over 30 days equals Home's and the customers' revenue to the cent. Nothing writes. The body registers `customers`, `days`, `usage` and `models` with `useLive` (`src/lib/live.ts`), before the empty state returns, so the page is drawn fresh in every state without a reload. Those are the collections its feature needs and no others, because `GET /api/live` answers 403 for any name the caller may not read, and a person who reaches the page may read exactly what its feature needs.

## Surfaces

- **Console**: as above at the data width.
- **Mobile**: one column, the Featured metric first with its three figures one under another; the wall two customers across.
- **Embed**: none.

## Agents

The page itself takes no agent action. It shares one context with both agents (decision 0011), built by `revenueContext` in `src/logic/revenue-context.ts` from the figures the page draws; the wall's order is the person's, and the context states the wall in that order.

### What the agent reads

The period with the dates of its complete days, the windows a customer's figures cover, and freshness; then revenue and the foot's three figures with their changes, windows and definitions, who pays by plan with how many customers each has, "N of M sent more this week than last" with the six customers of the order chosen, and what they buy by model. Its insights lead with the sentence the page draws, word for word; then the record, only when that sentence says it, and the lines worth a look with the page each opens. It does not carry the windows of revenue a period by plan or the wall's orders not chosen. The text is 1,989 characters at 7 days, 1,999 at 30, 1,943 at 90 and 1,958 at All, within the budget of 2,800 every context is held to. In the sample at 30 days its facts and insights read:

```text
- Revenue: $3,300,438.74, up 5.3% vs the previous 30 days. (Billed for metered usage, before credits.)
- Against a year ago: +124.2% against 08 Oct to 06 Nov 2025, the first 30 days kept. (The period against the same days 52 weeks before, or the earliest whole window of its length kept.)
- Best day yet: $141,876.41 on 01 Oct 2026; 7 of the 10 best kept are in the period. (The complete day kept with the most revenue, and how many of the best days kept fall in the period.)
- Who pays: Enterprise $2.0M, 62.1%, 24 customers; Scale $891K, 27.0%, 82 customers; Starter $360K, 10.9%, 214 customers.
- Past due: 10, 1.3% of the revenue of the last 30 days. (Customers whose latest invoice is overdue.)
- Every customer, the last 14 days: 254 of 320 sent more this week than last; largest: Northwind Labs $409K +9.8%, Halcyon Health $252K +8.6%, Atlas Freight $182K +6.8%, Yarrowby Travel $153K +7.3%, Inkwell Security $127K +10.7%, Dunmoor Legal $101K +8.3%.
- What they buy: Meridian Embed $37K, Meridian Large $2.6M, Meridian Swift $642K, No model $47K.
- All 24 Enterprise customers sent more this week than last, in the highest 30 days yet
- Record: The highest 30 days yet.
- 10 customers are past due, the largest Juniperth Travel, billed $12,044.73 in 30 days. Evidence: /customers/juniperth-travel
- 9 trials end within 14 days, the soonest Westmoor Foods on 05 Oct 2026. Evidence: /customers/westmoor-foods
- Wolden Labs sent 16.5% more this week than last, the largest rise. Evidence: /customers/wolden-labs
- Saltwick Media sent 4.7% less this week than last, the largest fall. Evidence: /customers/saltwick-media
```

- **MCP App:** no embed view; an MCP server returns this context as the `revenue` tool's text (`docs/agents.md`).
- **Console assistant:** this text in its prompt's `<view-context>` block, with the page's address, and the page text after it for anything the context does not cover.
- **Handoff:** the Featured metric leaves its question for the assistant's panel, which opens on it, about the period or the day the Meridian points at: "What stands out in revenue over the last 30 days, and why?", or "Why does revenue on 01 Oct 2026 look the way it does?".

### What the agent does here

Protagonist: Revenue.

- "How did revenue move in each of the latest eight weeks of the last 90 days?" — the days' revenue over 90 complete days, a week at a time, the latest eight
- "What did Scale customers pay on each weekday over the last 30 days, and in all against the 30 before?" — the days' Scale revenue over 30 complete days, by weekday, and its total against the 30 days before
- "Which model brought the most revenue in the last 90 days, and how did that move?" — the usage's revenue over 90 complete days, by model, against the 90 days before
- "What do the customers past due pay, by plan?" — the customers whose status is past due, their revenue over the last 30 complete days, by plan

Revenue's prepared query (`revenueExplore` in `src/logic/revenue-explore.ts`, set as `explore` on the Revenue tool) reads three sources. `days` is windowed by complete days and bucketed by day, week, month or weekday, with revenue and each plan's revenue. `customers` has no date: each customer's figures cover the last 30 complete days, narrowed and grouped by plan, status, region and owner. `usage` is the days by model, with revenue and requests. A drilled day or model-day opens the page at every day kept, and a drilled customer its own page.

## Accessibility

- The heading is the only `h1`: "Revenue", then the sentence. A figure's label is its name.
- A wall tile is one link whose name is the tile's text, the customer's name first; the order is a radio group named "Order of the customers", apart from the period's "Reporting period".
- In Worth a look, the customer's name is the link and the rest of the line is read around it.
- Past due is words as well as a number.

## Content

- Sentence case; money rounded at a glance ("$3.3M", "$409K") in the figures, the wall and the bars, in full in the lines worth a look and, in the context, for the period's revenue and the best day (who pays, the wall and what they buy are rounded there too); a change with its sign on Against a year ago.
- Each part about customers names its window; no figure is compared with a window it does not name.
