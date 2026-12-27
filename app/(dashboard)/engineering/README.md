# Now

The Now page is the Engineering workspace's home: which services are up this moment and what is open, how steady the product has been, what each model and region carries, what ships and who has the work, and what changed.

Status: beta

## Structure

Nine parts under the head, in this order. Every chart and list is the card named, and the page leads with its one Featured metric.

| Part | Split | Pattern | Holds |
|---|---|---|---|
| Head | | Page frame with a Head status | The page's name, "Now", and one sentence about the services and the releases (below), with nothing under it. When a service is not operational the sentence stands beside a warning dot and is a link to `/services`. The freshness stands on the name's row. No period and no action; Ask, when there is an assistant, ends that row at the page's top right |
| 1. Days inside the band | full | Featured metric with a Trend chart, line, with `height="fill"` | The page's protagonist, marked `data-protagonist="Days inside the band"` on a wrapper whose display is `contents`: the days inside the band over every complete day kept, 357, its kicker saying of how many ("Days inside the band · of 360 complete days kept"); the days outside it as its caption ("Outside it on 17 Aug, 21 Sept and 22 Sept", or the day the count runs to when none is); and the p95 of each of the last 360 complete days as its chart, with the band drawn as the region under its ceiling (`band`: "Band: p95 under 350ms", from `facts.band` in `src/app.config.ts`) and a mark on each day outside it (`marks`, from each day's own state, so a day that left the band on its error rate is marked where its p95 stands inside the region). With the days not read, its place says so; with none kept, it is not drawn |
| 2. Services, now | 2/3 | Card with a Status list, `compact` | How many there are beside its title, and "All" at the end of the title's row, to `/services`. A line a service, the ones not operational first: its state, its last 90 days, its uptime and its p95. Past eight services, the ones not operational, then the three with the longest current runs (below) |
| 3. Open incident | 1/3 | Card with an Incident card, `bare` | The incident nobody has resolved: its state and severity, its owner and its ticket, which opens the Tickets page on it, and its newest three updates, newest first, each timed from its start ("at the start", "after 1.1h"). With several, "Open incidents": one under another, the most severe first and then the newest. With none, the card says so with when the last one was resolved and how long it lasted ("the last was resolved on 17 Aug 2026 and lasted 2.4h") |
| 4. Models, now | 2/3 | Data table | A row a model over the last 30 complete days, the most requested first: its name with the route it serves beside it, its requests, "p95, median day", its first token on the median day (a dash where the model streams none; the column drops when the table is narrow), and "Errors, 5xx and 429" with their share |
| 5. Compute in use | 1/3 | Card with a Bar list | GPU-hours used of those provisioned, a row a region, on the latest complete day; the fullest highlighted; beside each row's share, in a window 640px wide or more, its GPUs provisioned |
| 6. Work | 2/3 | Card with a list | How many tickets are open or waiting beside its title, and "All" to every ticket. At most seven of them: high priority first, then those nobody owns, then the rest, the newest opened first inside each. Each opens the Tickets page on it, with its priority, its state and its owner or "Nobody owns it"; the reader's own is marked "Yours" |
| 7. Shipping | 1/3 | Card with three lists | The releases in testing, each with what holds it ("Held by smoke on POST /v1/embeddings: failed"); the ones ready; the live version of each service; each list with its count, and "All" to every release |
| 8. Slowest endpoints | 2/3 | Data table | The six slowest endpoints by p95, the slowest first, with their requests and error rates, over the 30 days the endpoints cover |
| 9. Changes | 1/3 | Card with an Activity feed | The latest changes, newest first, live: an agent's change names the agent and the person it acted for |

What a card or a table covers waits behind a press on its title: the window of the models, the day of the compute, the order of the work, and, on Shipping, the required checks passed of all over the releases not yet out ("4 of 7"). The parts are one Suspense boundary, the page's body: a part with a boundary of its own would be written after the others.

### The sentence

The head's one sentence, under the page's name: what is wrong first and then what is waiting to ship, worked out by `nowTitle` in `src/logic/now-context.ts`. A screen reader hears the name, then the sentence.

| When | The sentence |
|---|---|
| A service is down | "Files is down", or "2 services are down" when several are |
| None is down and a service is degraded | "Inference API is degraded", or "2 services are degraded" |
| Every service is operational | "All 6 services are operational" |
| Then, the releases in testing | ", and 3 releases are in testing", ", and 1 release is in testing" or ", and no release is in testing" |
| The releases could not be read | The first clause alone |
| No service yet | The page draws its name alone |

A release is in testing as the Releases page counts it: it has not gone out and a required verification has no run, or its latest run failed or was skipped. In the sample: "Inference API is degraded, and 3 releases are in testing".

### More than eight services

Up to eight services "Services, now" hands the Status list every one, the ones not operational first and the rest in the team's order; past eight, `servicesShown` in `src/logic/now-context.ts` hands it the services not operational, then the three with the longest current runs, longest first, and a press on the card's title says so. The count beside the title is of every service either way.

### At each width

From 1024px the parts after the first stand in four rows, two thirds and one third, and in halves with a pointer where the page is less than 900px wide inside its gutters (a window under about 1040px beside the compact rail, from 1124px to about 1224px beside the side bar, or a wider one beside the open assistant); under 1024px every part stacks in reading order, the Featured metric first, then "Services, now". Where the Status list is narrow each row's strip drops under its name, and a Data table narrower than 640px becomes a card a row (the model, then its requests, its p95 and its errors; the endpoint, then its p95, its requests and its errors). From 1124px the frame is the side bar, from 744px to 1123px a compact rail 76px wide, and under 744px the phone's bar. On a phone the top bar holds the name and, under it, the workspace and the freshness, and the head holds the sentence alone. No part scrolls sideways.

## States

| State | What shows |
|---|---|
| Loading | `loading.tsx`. The head is as tall as the page's: "Now", bars in the room of its sentence (`NOW_SENTENCE`: 24px under a pointer, 49px on a phone) and the freshness. Under it the first screen's parts as still cards (`NotYet`) at their places and heights at both widths: the days inside the band, then the services beside the open incident. Nothing under the head moves when the page arrives, and the page's own fallbacks take the same room. Under `refusal: 'absent'` the head names nothing (`gatedLoading`), since it is drawn before the gate answers |
| Empty (nothing has arrived yet) | Every read answered and none holds a record of any part (`nothingArrived` in `src/logic/now-context.ts`): the body is one card, "No services yet", no part is drawn, and the head is the page's name alone |
| No service yet, other records | The parts that have records stand, and "Services, now" says no service is monitored yet |
| No complete day of compute yet | The compute was read and holds no day before today: "Compute in use" says no complete day of compute is recorded yet, and the context states no compute and no unknown about it |
| Partial (a read failed) | That part's card, with its title, says what could not be read ("The tickets could not be read") in its own place, and every other part stands. "Models, now" needs the usage and the models, and names whichever could not be read ("The usage could not be read", "The usage and the models could not be read"). With the releases not read, the sentence leaves out how many are in testing. The context names what could not be read |
| No open incident | "Open incident" stays and says when the last one was resolved and how long it lasted |
| Several open incidents | "Open incidents": one card holds them all, the most severe first |
| No access | The product's refusal page, before any read (`FEATURES.now.needs`: `services:read`, `incidents:read`, `releases:read`, `tests:read`, `days:read`, `usage:read`, `models:read`, `compute:read`, `endpoints:read`, `tickets:read` and `activity:read`, each of which every role that reads the dashboards holds: `DASHBOARDS` in `src/data/roles.ts`) |
| Error | `error.tsx`, inside the shell at the data width, like every page: the head says "This view did not load"; one card says retrying usually works and where an incident would show, with Retry (primary), a second way out read from `nav` (Check Services where the product has one, the home page where it does not), and the reference when the error carries one |

## Data

Every figure is read on the server by the Now tool's read (`nowTool` in `src/logic/tools.ts`), each collection apart from the others, so one that cannot be read leaves its part saying so (`unread` on the page's data) and the rest standing. `nowData` in `src/logic/now-parts.ts` turns the rows into what the parts draw; the page works nothing out.

- **The services and the incidents**: `readServices()` and `readIncidents()` in `src/data/metrics.ts`; an incident's ticket is joined to its title and the address the Tickets page finds it at.
- **The band and the sentence**: every complete day kept (`readDays('all')`), held to `facts.band` by `steady`, and each of the last 360 days' p95 in whole milliseconds for the Featured metric's chart; the services' states and the releases in testing for the sentence.
- **The models**: the `usage` rows of the last 30 complete calendar days, ending yesterday in the product timezone; gaps do not pull older rows into that window. A model's p95 and first token are the lower median of its recorded days', labelled from `models`.
- **Compute in use**: the `compute` rows of the latest complete day, a region's share its GPU-hours used over its GPUs times 24.
- **Shipping**: `readReleases()` in `src/data/engineering.ts`, through `releaseFigures`, `stageOf` and `unresolvedText` in `src/logic/releases-context.ts`. The verification runs are read with it, for the checks each release needs.
- **Work**: `readTickets()`; the reader's own is the ticket assigned to `resolveAccess().subjectId`, read on the server.
- **Slowest endpoints**: `readEndpoints()`. **Changes**: `readActivity()`, newest first.

The strips cross to the browser one character a day (`packNow` in `src/logic/now-context.ts`). The page, the embed view and the context share that read. Nothing writes. The body registers the eleven collections its feature needs (`services`, `incidents`, `releases`, `tests`, `days`, `usage`, `models`, `compute`, `endpoints`, `tickets` and `activity`) with `useLive` (`src/lib/live.ts`), and no others, because `GET /api/live` answers 403 for any name the caller may not read; so a change the product records, an approved Proposal among them, is drawn without a reload.

## Surfaces

- **Console**: as above at the data width.
- **Mobile**: one column, as "At each width" says.
- **Embed**: see Embed view.

## Agents

The page's prepared query reads the tickets, so the agent here may also propose a new ticket or a change to one, as on Tickets: each is a Proposal a person approves. It shares one context with both agents (decision 0011), built by `nowContext` in `src/logic/now-context.ts` from the figures the page draws; it states the fullest region's GPUs in a window too narrow to draw them too.

### What the agent reads

Its first insight is the sentence the page draws, word for word; the second, the days inside the band over every complete day kept with those outside it by date, with the page's address as its evidence; then the first open incident, the most severe and then the newest, with its owner and its ticket's title, and how many more are open ("And 5 more incidents open, 6 in all."). Its facts are the other parts' figures, each naming its window: the services, naming the first that is not operational and counting the rest; the first four models by requests with their p95; compute in use in the fullest region with the others counted; the releases not yet out by version, the first three in testing and the first three ready, each then counted ("and 12 more in testing"), with the required checks; how many tickets are in play and the first four that are high priority or nobody's, with the reader's own marked "yours"; the three slowest endpoints; and the changes counted with the newest. It is 1,850 characters for an Owner and 1,854 for a Viewer in the sample, within the budget of 2,800 every context is held to, which a test holds with several times its records too. As an Owner its facts and insights read:

```text
- Services now: 1 service degraded (Inference API degraded).
- Models, last 30 complete days: No model 467.1M requests, p95 419ms; Meridian Swift 306.0M requests, p95 471ms; Meridian Embed 184.8M requests, p95 236ms; Meridian Large 143.2M requests, p95 826ms. (A model's p95 is its median day's.)
- Compute in use, 02 Oct 2026: eu-west-1 85.3% of 172 GPUs, the fullest, and 3 other regions.
- Shipping: v0.8.3 (Embeddings), v6.1.0 (Dashboard) and v1.14.0 (Files) in testing; v2.9.0 (Inference API) ready; 4 of 7 required checks passed; 3 versions live.
- Work: 7 tickets open or waiting; high priority or nobody's: Inference API p95 above target in eu-west-1 (high, Jonas Weber); Parser rejects PDFs with an embedded font table (high, yours); Capacity plan for the next quarter of inference traffic (high, nobody); Large uploads time out behind the proxy (normal, nobody).
- Slowest endpoints, p95 over 30 days: POST /v1/files 1.4s; POST /v1/messages 612ms; POST /v1/embeddings 241ms.
- Changes: 5 latest; the newest 9 min ago: Maya Chen rotated the production signing key.
- Inference API is degraded, and 3 releases are in testing
- Steady: 357 of 360 days inside the band of p95 under 350ms and errors under 1%; outside it on 17 Aug 2026, 21 Sept 2026 and 22 Sept 2026. Evidence: /engineering
- Open incident "Elevated latency on Inference API in eu-west-1" on Inference API, minor, monitoring, with Jonas Weber, tracked in "Inference API p95 above target in eu-west-1": started 3 h ago; latest update 36 min ago. Evidence: /services
```

- **MCP App:** the text above as `ui/update-model-context`, with the same context as its structured part, from the inline view and from fullscreen alike.
- **Console assistant:** this text in its prompt's `<view-context>` block, with the page's address, and the page text after it for anything the context does not cover.
- **Handoff:** two cards leave their questions for the assistant's panel, which opens on them: the Featured metric "What stands out in the days inside the band over the last 360 complete days, and why?", and "Services, now" "Which service needs attention now, and why?". In fullscreen in a host each card carries Ask and posts its own.

### What the agent does here

Protagonist: Days inside the band.

- "Which months had days outside the band in the last 360 days?" — the days outside the band over every complete day kept, a month at a time
- "On which weekday do days fall outside the band most, over every complete day kept?" — the days and the days inside the band over every complete day kept, by weekday
- "Which model answered the most requests with the most errors over the last 30 days?" — the usage's requests and errors over 30 complete days, by model, against the 30 days before
- "How many high-priority tickets were opened in the last 30 days, and how many are closed now?" — the tickets opened in 30 complete days where the priority is high, and those of them closed now

Now's prepared query (`nowExplore` in `src/logic/now-explore.ts`, set as `explore` on the Now tool) reads five sources. `days` is windowed by complete days and bucketed by week, month or weekday, with the days inside the band, a count over the `inBand` each day carries, so it is the steady fact's number, the days, and their highest p95. `models` is the usage by model, `compute` by region with the share in use, `tickets` by when each was opened, and `runs` the verification runs by when each started. A drilled day or model-day opens the page, a ticket the Tickets page on it, and a run the Tests page on its release.

## Embed view

`/embed/now` (tool `meridian_now {}`); see `app/embed/now/README.md`.

## Accessibility

- The heading is the only `h1`: "Now", then the sentence. Part titles are `h2`, and an incident's title is an `h3` under its part's.
- Every state is a word beside its dot, and each service's strip carries its name and its days for a screen reader.
- "Yours" is a word, not a colour alone.

## Content

- Name services as customers know them.
- Each figure's window is named, on the card or behind a press on its title: "of 360 complete days kept", "the last 30 complete days", "02 Oct 2026".
- Column heads say what they count: "p95, median day", "Errors, 5xx and 429".
