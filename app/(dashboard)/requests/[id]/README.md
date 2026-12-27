# Request page

One request: who sent it, what it returned, where its time went, and its bodies, with Replay when it failed.

Status: beta

## Structure

| Part | Pattern | Under a pointer, from 1024px | Phone |
|---|---|---|---|
| Head | Detail head: the ID in mono with its status Badge; one line of facts (method and route, latency, customer, when; the customer opens its page); Copy as cURL, More actions, and Replay as the primary when the request failed (5xx or 429) | The ID and its status with the actions on their row, the facts under them. In a wide window under a finger the way back, "← Requests", stands above the ID | The way back, the ID, the workspace and the status in the top bar; the facts wrap, then Copy as cURL and More actions on their own row; Replay floats over the end of the phone's bar |
| 1. Request | Card with a Key value, three columns: received, endpoint, latency, response size, customer (opening its page), region, the request it replays when it is a replay, model and tokens only on the routes that call a model, and cost; the ID and status are in the head, not repeated | The page's width | One column |
| 2. Trace | Card with one bar per phase on a shared scale: gateway, auth, queue, the route's own work, the response; each its name, what it is and its time, over an axis of 0, half and the total | The page's width | The same |
| 3. Request body, Response body | Two cards, each a code block (wrapping, never scrolling sideways) and Copy | 1/3 + 2/3; with no request body captured, Response body alone at the page's width | Stacked |

## States

| State | What shows |
|---|---|
| Loading | `loading.tsx`: this page's own still state, since the request log stands in a route group of its own (`app/(dashboard)/requests/(list)/`). The head keeps the way back, the room of the line of facts (24px under a pointer, 52px on a phone) and of the two actions; under it the request, its trace and one body, each a still card (`NotYet`) at its place and height at both widths |
| Success | Status `neutral`; the route's own phase (Model, Search, Storage or Parse) in the accent; no primary action |
| Rate limited, rejected, not found | Status `warning`; the trace ends at the limit, the validation or the lookup phase, in `critical`; tokens and cost read "None, refused"; the response is a short error body |
| No captured request body | No Request body card is drawn, and Response body takes the page's width; Copy as cURL adds no body option |
| Captured empty body | The card explicitly names zero bytes and keeps Copy available for the exact empty value; Copy as cURL sends it with `--data-raw ''` |
| Failed | Status `critical`; the route's own phase and the error phase in `critical`; tokens and cost read "None, it failed"; Replay is the primary for someone who may replay |
| Failed, for a Viewer | The same, with no Replay and nothing in its place: the page does not say who can replay. More actions holds no Open API keys for anyone who may not open them |
| Replayed | A toast "Replayed: 200 OK" (or 201) naming the new request, with Open; the new request leads the list and its page shows "Replay of" linking back |
| Replay saved, refresh failed | The successful replay toast still names the new request and offers Open, with a warning to reload the list before replaying again; the committed replay is never reported as refused |
| Replay refused | A critical toast "Not replayed" with the reason; nothing is written |
| Replay unconfirmed | When no answer comes back, a critical toast "Replay unconfirmed" asks to check the request list before replaying again |
| Unknown ID | The page renders the console's Not found screen itself (`MissingPage`, see `app/not-found/README.md`), with `noindex`, rather than throwing `notFound()`, so the screen is in the first HTML |

Copy as cURL produces a POSIX-shell command. It sends captured text with `--data-raw`, without reparsing JSON: whitespace, numeric precision, duplicate keys and a leading `@` stay literal. An explicitly empty body is sent; `null` is omitted. The method, address and body are shell-quoted, so captured shell expressions are never executed. The Authorization header reads `API_KEY` from the caller's shell rather than embedding its value in the copied text.

## Data

The request from the `requests` collection (`src/data/collections.ts`), queried by id. A request keeps its customer's name, so the page works out the customer's page on the server from the `customers` collection, by name: the head's fact and the Customer value link to `/customers/<id>`, and a name the customers do not hold, or cannot be read for, is text. Replay is the page's Server Action (`actions.ts`, `replayRequest`): it authorizes, reads the request, and creates a new one with the same method, route, customer, region and model, naming the one it replays, then refreshes the tenant's request reads. A product calls its gateway there with the stored request; the sample's gateway answers a replay of a 5xx or a 429, the only requests that offer Replay, with the route's success. Its trace and payloads come from `traceOf()` and `payloadsOf()` in `src/system/fixtures/sample-records.ts`. Phases add up to the request's latency; the axis shows 0, half and the total, and a request that took no time draws every phase at the start. Its tokens and its cost come from `usageOf()` beside them, which prices the request from the `models` collection's records and from no other list: its tokens at its model's prices a million, in and out, the price of a call when it reached no model, and nothing when it was refused or failed. A cost too small for four decimals keeps its first two digits ("$0.0000018"), so one that is not zero never reads as zero.

The fixture trace describes the sample's seven routes, not an arbitrary gateway's phases. A product replacing the request source replaces that trace source as well. Every phase stays within the recorded latency, including refusals and requests shorter than the usual gateway/auth phases; zero latency gives every phase zero duration at arrival.

## Embed view

None of its own. An agent shows a request through `meridian_requests` (inline rows open this page in the console).

## Surfaces

- **Console**: as above. Between the two, in a window from 744px to 1023px beside the compact rail, the head is the phone's with Replay beside the other actions.
- **Mobile**: one column; the trace keeps its full width, so short phases stay visible (each bar is at least 4px).
- **Embed**: not offered; the inline list links here.

## Agents

Replay is a person's action here: it is `pageOnly`, so no agent can run or propose it. The page shares its context through `requestContext` in `src/logic/request-context.ts`.

### What the agent reads

The request, its status, latency (with its definition), customer and region, its tokens on a route that calls a model and what it cost (with how a cost is worked out), every phase with its start and duration, the payloads' sizes (their text is in the page text), and what code found: where most of the time went, the latency against the route's p95, and, for a failed request, that it counts in the error rate. It says that one request is one sample, and that replaying it is the person's. It is between 1,254 and 1,527 characters over the sample's 240 requests, within the budget of 2,800 every context is held to.

```text
- Most of its time went to Rate limit (Over 1,200 requests a minute): 159ms, 93% of 171ms.
```

- **Console assistant:** this text in its prompt's `<view-context>` block, with the page's address and query, and the page text after it for anything the context does not cover.
- **MCP App:** no embed view yet; an MCP server can return this context as a tool's text (`docs/agents.md`).

### What the agent does here

Protagonist: Request.

The page marks the Request card `data-protagonist="Request"` on a wrapper whose display is `contents`; it leaves its question for the assistant's panel, which opens on it: "Why did <method> <route> for <customer> answer <status> in <latency>?".

- "How did the other sampled requests to this route end?" — the sampled requests to its route, by status class, which says they are a sample of the latest requests
- "Is this route slower for some customers than others?" — the latency p95 of the sampled requests to its route, by customer
- "How often does this route fail in each region?" — the errors and limits of the sampled requests to its route and their share, by region
- "Which other requests to this route failed, and where do I open them?" — the sampled requests to its route whose status class is 5xx, with up to 20 of them, each with its request's address

One request's prepared query (`requestExplore` in `src/logic/request-explore.ts`) takes the page's `id` beside the call and reads one source, the sampled log, with the measures of the request log's query. Its `fixed` reads the request by the id under the person's rights and holds every call to the request's route, so a call can neither narrow nor group by another route; an id that names no request is answered that there is no such request, and nothing else is read.

## Accessibility

- The trace carries a hidden table of phases and durations.
- The ID is the page title; "Copy request ID" in the menu copies it.

## Content

- Facts are values ("2.1s", "Parallax AI"), not labels.
- The trace says each phase in words and time ("Storage · Read from the document store · 28ms").

A zero-latency trace keeps its zero durations and has no heaviest-phase timing insight: no phase consumed time.
