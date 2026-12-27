# Customer page

One customer, headed by what its record says: what it paid and how its week moved; then its share of revenue, its error rate beside the product's, where it stands and since when, who has it on our side, what it asks for and its latest requests.

Status: beta

## Structure

Four parts under the head, in this order. The page has no period control: every part names the window it covers.

| Part | Split | Pattern | Holds |
|---|---|---|---|
| Head | | Page frame | The customer's name and one sentence from its record (below), with nothing under it. Under the phone's bar a way back to Customers stands before the name; in a wide window under a finger the trail stands above it: "Business" (`/business`) / "Customers" (`/customers`), each a link. No freshness and no action; Ask, when there is an assistant, stands at the page's top right |
| 1. Three figures | tiles | Three Metric tiles, one band | `Requests`: its last 7 complete days, with the change on the 7 before; `Paid`: what it was billed in the last 30 complete days, with its share of the revenue of the same days as its line ("12.4% of revenue, 30 days"); `Error rate`: its 5xx and 429 over the 30 days, with the product's own over the same days as its line ("The product's 0.44%, 30 days") |
| 2. Where it stands | full | Card with a Key value, three columns | Its status beside its dot ("Active", "Past due since 01 Sept 2026", "On a trial that ends on 23 Oct 2026", "Left on 24 Nov 2025"), its plan, its owner on our side, its region, its seats and the day it joined. A press on the title says what the status alone does not: the invoice overdue, how many days the trial has left, the plan it moved from |
| 3. What it asks for, last 30 days | 1/3 | Card with a Bar list | How many requests beside the title; its requests by endpoint, the four largest and the rest folded into "3 others", summed, the endpoints it never called left out |
| 4. Its latest requests | the row's other two thirds | Data table | The newest five requests of the sampled log from it, newest first: the request, its status, its latency and when, each row opening its request; "All" at the end of the title's row opens the log filtered to its name (`/requests?q=` and the name, written by `encodeURIComponent`). With no request to list, parts 3 and 4 each take the page's width |

What a figure counts waits behind a press on its name.

### The sentence

The head's one sentence, under the customer's name: what its record says, worked out by `customerTitle` in `src/logic/customer-context.ts`. The sentence opens with the name, so a screen reader hears the name once.

| When | The sentence |
|---|---|
| Past due | "Lumen Studio is past due, and sent 2.3% less this week than last" ("more"); "Lumen Studio is past due" when it has no week to compare |
| On a trial | "Brightline is on a trial that ends on 23 Oct 2026" |
| It has left | "Ambervale Motors left on 24 Nov 2025" |
| Otherwise | "Northwind Labs paid $409,206.80 in 30 days and sent 9.8% more this week than last" ("less"); "Northwind Labs paid $409,206.80 in 30 days" when it has no week to compare |

"This week" is the last 7 days of its 14-day trend against the 7 before. A customer whose first 7 days hold no request has no week to compare, and one that has left has none. What a customer paid and sent covers the last 30 complete days, and its 14 days end yesterday.

### Every customer named opens this page

A customer is named by its name across the product, and wherever it is, the name opens `/customers/<id>`: a cell of the request log, a request's head and its Customer value, Revenue's wall and lines worth a look, Home's line worth knowing (one link, the whole sentence) and the bell's alert when one customer is past due. The request log keeps a customer's name, not its id, so the log's read works out the id on the server from the customers, by name; a name the customers do not hold stays text. A link in a cell of the log is followed as itself and does not also open the row. The Requests embed keeps the name as text: its inline row is one control that opens the request, and a link in its table would navigate the host's frame.

### At each width

From 1024px what it asks for and its latest requests share a row; under 1024px every part stacks. With a pointer, a page less than 900px wide inside its gutters (a window under about 1040px beside the compact rail, from 1124px to about 1224px beside the side bar, or a wider one beside the open assistant) splits that row in halves. The three figures stand side by side with a pointer from 1024px, and otherwise once the page is 48rem wide, with two across and the third under them where it is narrower; under a window 768px wide each is a row, its name and line at the left and its figure at the right. From 1124px the frame is the side bar, from 744px to 1123px a compact rail 76px wide, and under 744px the phone's bar.

## States

| State | What shows |
|---|---|
| Loading | `loading.tsx`: this page's own still state, since the list of customers stands in a route group of its own (`app/(dashboard)/customers/(list)/`). The head is as tall as the page's: "Customer", since the customer's name is not known yet, bars in the room of its sentence (24px under a pointer, 48px on a phone), and the way back to Customers. Under it every part as a still card (`NotYet`) at its place and height at both widths: the three figures, where it stands, and what it asks for beside its latest requests. Under `refusal: 'absent'` the head names nothing (`gatedLoading`), since it is drawn before the gate answers |
| Default | The status dot is `neutral` when active or left, `accent` on a trial, `critical` past due |
| Left | A customer that has left still has its page: its sentence says the day it left, and its figures are zeros, since the days they cover hold nothing of it; "What it asks for, last 30 days" says no request came in them |
| Quiet in the log | "Its latest requests" says in one line that no sampled request is from it, and that the log keeps a sample of the requests, not every one |
| Partial | A read that fails leaves its part saying so and the rest standing: the sampled log ("The sampled log could not be read" in Its latest requests), the product's days (the share and the product's error rate are said to be unread) |
| Absent | A part whose collection the person may not read is not drawn, with nothing in its place: without `requests:read` there is no Its latest requests, and without `days:read` no share and no product's error rate |
| Unknown id | The page renders the console's Not found screen itself (`MissingPage`), with `noindex`, rather than throwing `notFound()`, so the screen is in the first HTML |
| No access | The product's refusal page, before any read; its metadata names the feature, never the record. The need is `FEATURES.customers.needs` itself, so the page leads back into Business |
| Error | `error.tsx`, inside the shell at the data width, like every page: the head says "This view did not load"; one card says retrying usually works and where an incident would show, with Retry (primary), a second way out read from `nav` (Check Services where the product has one, the home page where it does not), and the reference when the error carries one |

## Data

One row of the `customers` collection through `read()` under `customers:read`, whose key is the id; the product's revenue and error rate over the last 30 complete days (`readDays('30d')`); and the newest five requests of the `requests` collection whose customer is this one's name (`readLatestFrom` in `src/data/requests.ts`). `readCustomer` in `src/logic/tools.ts` reads all three, each apart, and is shared by the page and the Customer tool; the page's metadata and its body share one read. Three ids are built ahead of time, the three largest customers; any other renders on its first request. Nothing writes.

Its share of revenue is what it paid over the revenue of the same 30 complete days. The busiest of its 14 days is the largest of its trend, dated from the day before the read. The page registers no collection with `useLive` (`src/lib/live.ts`): it is read fresh on each visit, and a change made elsewhere meanwhile shows on the next.

## Surfaces

- **Console**: as above. **Mobile**: one column; the three figures are three rows of one card, and the latest requests are the table's card list. **Embed**: not offered.

## Agents

The page itself takes no agent action. It shares one context with both agents (decision 0011), built by `customerContext` in `src/logic/customer-context.ts`.

### What the agent reads

Its insights lead with the sentence the page draws, word for word; where that sentence does not say how the week moved (a trial), the next line says how its requests moved over the last 7 days against the 7 before. Its facts are its plan and where it stands since when, its owner on our side, its requests over 30 days and over the last 7 against the 7 before, its revenue over 30 days with its share of the product's, the busiest of its 14 days, its error rate against the product's, the three endpoints it calls most with their shares, its region and seats, the day it joined, and the ids of its latest requests in the sampled log. A part that could not be read is named among what the data cannot say; one the person may not read is not mentioned. It says that how the customer compares with the others is on Customers. The context's own title stays the customer's name. It is 1,634 characters for Northwind Labs and 1,681 at most over the sample's customers, within the budget of 2,800 every context is held to:

```text
- Plan and status: Enterprise, active since 06 Apr 2024.
- Owner on our side: Hannah Schmidt.
- Requests, last 30 days: 68.9M.
- Requests, last 7 days: 17.0M, +9.8% vs the week before. (Its requests over the last 7 complete days, against the 7 before.)
- Revenue, last 30 days: $409,206.80, 12.4% of the product's revenue over the same days. (What this customer was billed for metered usage, before credits.)
- Busiest of its last 14 days: 01 Oct 2026, 2.9M requests.
- Error rate, last 30 days: 0.40%, against the product's 0.44%. (Share of its requests answered with a 5xx or a 429.)
- What it asks for, last 30 days: /v1/messages 72%, /v1/documents/:id 23%, /v1/sessions/:id 4%, and 4 more.
- Region and seats: us-east-1, 148 seats.
- Customer since: 06 Apr 2024.
- Its latest requests in the sampled log: req_qmi1vbyi3uqt, req_doqvt9src4gt, req_9ya4b9dj9133, req_j5xejbobqynr, req_e7sdbtja3k6t, newest first: the latest 5 only, where the log holds more at /requests?q=Northwind%20Labs; explore_customer counts them all by status class.
- Northwind Labs paid $409,206.80 in 30 days and sent 9.8% more this week than last
```

- **MCP App:** no embed view; an MCP server returns this context as the `customer` tool's text (`docs/agents.md`).
- **Console assistant:** this text in its prompt's `<view-context>` block, with the page's address, and the page text after it for anything the context does not cover.
- **Handoff:** the card "Where it stands" leaves its question for the assistant's panel, which opens on it: "What stands out in Northwind Labs's revenue and requests, and why?"

### What the agent does here

Protagonist: Where it stands.

The page marks the card `data-protagonist="Where it stands"` on a wrapper whose display is `contents`; its Ask is the one the Handoff line names.

- "Which routes do its sampled requests hit most?" — its requests in the sampled log, by route, which says they are a sample of the latest requests
- "How did all of its sampled requests end, by status class?" — every one of its requests in the sampled log, by status class
- "Which of its sampled requests failed, and where do I open them?" — its requests in the sampled log whose status class is 4xx or 5xx, with up to 20 of them, each with its request's address
- "How many tokens did it use in the last 30 days?" — the tokens, requests and revenue of its own row of the customers

One customer's prepared query (`customerExplore` in `src/logic/customer-explore.ts`, set as `explore` on the Customer tool) takes the page's `id` beside the call and reads two sources, neither with a date: its requests in the sampled log, grouped by route or status class, and its own row of the customers. Its `fixed` reads that row by the id under the person's rights and holds every call to the customer's name and id, so no other customer is read; an id that names no customer is answered that there is no such customer, and nothing else is read.

## Accessibility

- The heading is the only `h1`: the customer's name and the sentence, which opens with it. The status is words beside its dot, never the dot alone.
- The trail, where it is drawn, is two links, and the phone's way back is named "Back to Customers"; a press on a figure's name says the window it counts.

## Content

- Plans are proper names; statuses are words, never colour alone.
- Every part names its window: "30 days", "the last 7 complete days". The busiest of its 14 days is stated in the context and not drawn: a band of tiles draws no finding.
