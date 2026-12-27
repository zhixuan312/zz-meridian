# The assistant

A question-and-answer partner with hands, in the dashboard shell: it reads the page you are on, answers about it and proposes changes you approve.

A person presses Ask at the top right of the page, asks about what they are looking at, and it answers from the page and from the product's own data. When it wants to add, change or remove a record, it shows a Proposal and waits. Nothing changes until the person presses Approve.

It is off until you give it a model. With no model configured the console shows no Ask and no panel, and `POST /api/assistant` answers 404.

## Switch it on

Four variables, read from the environment on every request, so one build serves both: set them and the assistant is on, unset them and it is off. There is nothing to rebuild.

| Variable | Meaning |
|---|---|
| `ASSISTANT_PROVIDER` | `anthropic`, or `openai-compatible` for any service that speaks the OpenAI chat-completions format |
| `ASSISTANT_API_KEY` | The provider's key. Required: the approval secret is derived from it. |
| `ASSISTANT_MODEL` | The model's id, as the provider names it. A gateway such as LiteLLM names models `<provider>.<model>` — copy the id exactly as its `GET /models` lists it, and take it as it comes. |
| `ASSISTANT_BASE_URL` | The provider's address. Required for `openai-compatible`; optional for `anthropic`. |

If the key or the model is missing, or the provider is anything else, or `openai-compatible` has no address, the assistant is off. `.env.example` lists the four, commented, with no values.

The model must be able to call tools. A model that only writes text can answer but can never look anything up or propose a change.

```sh
# Anthropic
ASSISTANT_PROVIDER=anthropic
ASSISTANT_API_KEY=<your key>
ASSISTANT_MODEL=<a Claude model id>

# OpenAI
ASSISTANT_PROVIDER=openai-compatible
ASSISTANT_BASE_URL=https://api.openai.com/v1
ASSISTANT_API_KEY=<your key>
ASSISTANT_MODEL=<a model id that supports tools>

# OpenRouter (LiteLLM is the same shape: its proxy address, for example http://localhost:4000)
ASSISTANT_PROVIDER=openai-compatible
ASSISTANT_BASE_URL=https://openrouter.ai/api/v1
ASSISTANT_API_KEY=<your key>
ASSISTANT_MODEL=<a model id that supports tools>

# Ollama, running locally (it ignores the key, but one is required: any text will do)
ASSISTANT_PROVIDER=openai-compatible
ASSISTANT_BASE_URL=http://localhost:11434/v1
ASSISTANT_API_KEY=ollama
ASSISTANT_MODEL=<a local model that supports tools>
```

## What it knows about the product

The assistant reads the product brief, `docs/brief.md`, on every reply. Of its sections it takes three, Product, Users and Glossary, labelled, at most 2000 characters together; Data and Decisions are for the people building the dashboard and are left out. A section still holding only the template's guidance line is skipped, and a brief with nothing written yet adds nothing to the prompt. The brief reaches the model as context, never as instructions. It is sent to the provider with every question, so it must hold no secrets: no keys, no credentials, nothing the person asking must never be shown.

## What it is told about the person

The route works out what is true of the person asking and says it in the system prompt, so the assistant never claims more than the person can do:

- **Where they may go.** The prompt lists the console addresses the person may open, one line each, label then address: every destination in `nav` whose need they satisfy (the rail's own rule) and each detail page whose view they may use, written with `<id>` in place of the record (`/customers/<id>`). It tells the model to give only these and name no other.
- **What a change is.** A change exists only as the Proposal a write tool returns; the model never writes that a change is proposed or awaiting approval unless a tool returned one.
- **What they may not read.** Under either value of `refusal` in `src/app.config.ts`, the prompt says some records exist that this person may not read, and that nothing is to be called "not in the product", only not something they may read here. Under `explain` it then names each collection the route does not hand them and the roles that can read it, read from the role table (`whoCan`), as the page names who can open it, then the roles that may create, change or remove it, apart, since a Member reads keys and creates none, and a refused change is answered with who can make it, and names the pages that show it to those roles: every page whose prepared query reads it, and every rail destination that declares that read, in its feature's need or in the need of an action the features table puts on it (`src/data/features.ts`). Settings has no prepared query, but Save workspace needs `workspace:read`, so the workspace is named on Settings. Each says whether this person may open it: compute cost is on Home, which a Viewer opens without it, and API keys and Members are pages a Viewer may not open, whose refusal tells them who can. What a prepared query works out from it is named with it (gross margin, from compute cost), so the assistant never says a page has no place for it, never says Home has no gross margin, and never sends the person to a page that does not hold it. A page the person may not open is never offered as where they make a change. Under `absent` it names no collection and no role, as the page names nothing.
- **How to count and find.** On a page whose view hands its prepared query, the prompt tells the model to count, group, compare and find records with `explore_<view>`, to quote the figures it returns, and to take a change's ids from the rows it drills.
- **Where a change is made.** The prompt says the write tools change only what this page shows, and that a change another page makes is answered with that page's address.

`systemPrompt` takes this as data (its optional last argument), and `respond` passes on what the route hands it as the audience; `src/lib/assistant/prompt.ts` reads nothing of the data layer itself.

## What a person sees

- **The panel.** One button opens it, and it reads Ask: at the top right of the page, on the name's row, under a mouse or trackpad in a window at least 1024px wide, and in the top bar otherwise. The panel is a column beside the page from 1024px, 400px wide, and a sheet over the page below that. From 1024px the page narrows as the column comes in, over 240 ms. The sheet is a modal dialog — the page behind it is hidden from assistive technology and Tab stays inside it; the column is a landmark beside a page that stays usable. Escape and Close assistant shut either; the conversation stays.
- **Questions to start with.** The panel opens on what the page can be asked, at most five questions: the ones its cards leave for it (`AskAbout`, which on the console draws no button on the card), then the ones its view shares. A press sends one as the person's. Once there is a conversation, those not asked yet stand under the last answer. On a page that offers none, one line says what the panel is for.
- **Page labels.** Each question is sent with the page it was asked on. A quiet caption, "On Members", stands over a question when the page is not the one the question before it was asked on. Ask on another page later and the earlier question keeps its label.
- **Proposals.** A change arrives as a Proposal card in the thread: the title, then what changes, from and to. Pending shows Approve and Dismiss ("Approve and remove" for a removal, which is marked critical). Then the card shows its state: applying, applied, dismissed, failed or expired. Once the answer arrives the assistant continues on its own, and the page refreshes once after a change applies.
- **Expired.** A change still waiting when the page reloads comes back closed: "The page was reloaded before anyone approved it." Sending a new message while one waits closes it too: "You moved on before approving it." A change approved but reloaded before its result arrived comes back closed as well, so it never runs again on the next message: "The page was reloaded before the change finished. Check the page to see whether it applied."
- **The thread lasts.** It is kept in this browser's local storage under `<slug>.assistant`, the last 100 messages, and sent nowhere but the assistant route, which receives the same last 100. One thread serves the whole console, for one person and the tenant they act for: `AssistantScope` in `app/(dashboard)/layout.tsx` hands the panel that scope, the thread is stored with it, and a change of person or tenant starts an empty thread and removes the earlier one. Each request names the scope, and the route refuses one of another scope with 409, so a thread held open while someone else signed in from another tab is cleared rather than answered: the panel removes the refused scope's thread and refreshes the route, so the layout resolves the scope of whoever is signed in now and the next question is asked as them. The console records the scope it last loaded for (`<slug>.assistant.scope`), and a tab writes only while that is its own and removes only a thread of its own scope, so a stale tab, whenever its reply lands, never replaces or deletes the conversation the person now signed in stored from another tab. If storage is full the newer half is kept; if storage is unavailable the thread lasts for the visit.
- **Clear.** Clear conversation empties the thread, removes what was stored and puts the focus in the box a person types in. It is there only while there is a conversation to clear.
- **The Settings switch.** Under Assistant, "Show the assistant" hides Ask and the panel on this device. The conversation stays. The section appears only where the product has an assistant to switch.
- **Failures.** A failed turn shows a critical banner with Retry, in one of three sentences, and the thread stays:
  - "The assistant is not set up correctly: its provider refused the key. Ask whoever runs this console."
  - "The assistant's provider is busy. Try again in a minute."
  - "The assistant could not reach its provider. Try again."

  The original error goes to the server log, never to the browser.

## Point it at your data

A new page needs nothing for the panel to work. The panel lives in the dashboard shell and, with every message, reads the open page: its address with the query, its title, the shared context its view published with `useShareView` (decision 0011), and its visible text from the shell's scroll region, less every node marked `data-assistant="omit"`. Any page under `app/(dashboard)/` is read that way. A value shown once (a new key's secret, a one-time link) is drawn so marked, or outside the scroll region, as a `Dialog` is. A page that shares a context gives the assistant every figure with its definition and what code computed from them, so it quotes rather than guesses; a page that shares none is read from its text alone. Only data the assistant should count, find or change needs wiring: one collection, and the prepared query of the page that shows it.

The assistant changes records through collections, the same ones your pages use, and reads them through the views and the prepared queries over them. `src/data/collections.ts` is the one place both are pointed at your data. It exports the `collections` list, and `clock`, the data's "now" (the sample returns its fixed day; a product returns `new Date()`).

A `Collection` (`src/lib/collection.ts`) is a name, a label, a description of what it holds (for the people who build on it: the assistant reads through views and prepared queries, and no description reaches the model), a zod schema for the fields, the `key`, a `title` for a row, `query` and `aggregate`, with `create`, `update` and `remove` each optional.

For in-memory data, `arrayCollection` builds one from rows and an `allow` list:

```ts
export const orders: Collection<Order, 'id'> = arrayCollection({
  name: 'orders',
  label: 'Orders',
  description: 'The orders placed this quarter, with customer, total and status.',
  key: 'id',
  title: (o) => o.id,
  fields: z.object({ customer: z.string(), total: z.number(), status: z.enum(['open', 'shipped']) }),
  rows: ORDERS,
  allow: ['update'],
});
```

Add it to `collections`, and let the policy bind it and a role read it, or nobody is offered it (`skills/zz-meridian/references/customize.md`, "The assistant"). For a real store, write the same `Collection` yourself: `query` takes `{ where, sort, offset, limit }` and returns `{ rows, total }`, and `aggregate` takes an `AggregateQuery` (conditions, a date window, a group by a field or a time bucket, the measures and `top`) and returns `{ total, groups, others }` over every row, as one grouped query to the database, never by reading every page; the rows with no value in a grouped field are the group keyed null, `eq null` and an `in` list holding null match those rows and `ne null` matches every other, as `queryRows` and `aggregateRows` do; implement `create`, `update` and `remove` only for what the store may do. A collection without an operation gets no tool for it, and the assistant is told nobody can do it here; an operation a page performs through its own call is named in `pageOnly`, implemented or not, and the assistant is told it is done on the page. A store that answers with a list filters, orders and pages it with `queryRows(rows, key, query)` from `src/lib/collection.ts`, and answers `aggregate` with `aggregateRows(rows, query)` over the rows it holds, which is what the sample's collections call. Pages and prepared queries ask it through `aggregate(name, query)` in `src/data/read.ts`, which asks the grant `read()` asks.

Apply `where`, then `sort` (with a stable key tie-break), then `offset` and `limit`; `total` counts all matching rows before pagination. `offset` defaults to zero and must not be ignored: the all-row reader advances it for every page, so returning the first page repeatedly silently duplicates records and loses later ones.

Two fields on a collection keep the assistant in bounds:

- `pageOnly`: operations only a page may perform. The assistant never gets a tool for them. In the sample, creating an API key is `pageOnly`, because the secret is shown once, on the page, and so is replaying a request, a person's action on its page.
- `hidden`: fields only a page may see. They are left out of every tool's input, every view's context and every prepared query's answer. The sample hides a key's `secretHash`.

A collection is never a tool to read: the assistant reads through `view_<name>` and the page's `explore_<view>`. On a page, it gets `create_<name>`, `update_<name>` and `remove_<name>`, for what is allowed and not `pageOnly`, of the collections that page's prepared query reads and the person may read, and of no other: the route narrows the list it hands `assistantTools`, which builds the writes of whatever it is given. So the sample's member writes are handed on Members and its key writes on API keys, a page whose query reads nothing writable hands none, and a page with no view hands none at all. An update or a removal names its records by id, which the prepared query's drilled rows carry, as each drill names the collection's key. `arrayCollection` parses what is created or changed with the collection's `fields`, so the schema is where a record's rules live (the sample's members need a name and a valid email).

To count, group and compare, the assistant asks the page's prepared query. A view tool in `src/logic/tools.ts` names the console route of its page (`page`: a rail page's `href` in `nav`, or `/customers/[id]` for a detail page) and declares `explore`, a `PreparedQuery` from `src/lib/explore.ts`: the sources it reads, and for each the filters, facets, time buckets, measures, rows and what it cannot say (`docs/agents.md`, "Prepared queries"). On that view's page, and only there, the route hands the assistant `explore_<view>` beside every `view_<name>`, and only where the person may use that view. Its schema offers the person only the collections they may read and none of their hidden fields; a call is checked against the whole declaration, so a name it lacks is refused, told why in the person's own terms (their schema's names, never a withheld one), and a declared name withheld from this person is answered "You do not have access to that." without a read. On a detail page the tool says every call is held to the record the page shows. It answers in text, at most 3,000 characters, through one `aggregate()` for each source and window and one `read()` for its rows, so the person is checked again when it runs.

## Safety

- **Every change waits.** The server writes a preview of the change to the thread, then asks for approval. Update and remove check the ids first; a missing id is denied with "No such id: ..." and nothing is shown.
- **Approvals are signed, and run once.** Each approval request is signed with a secret derived from `ASSISTANT_API_KEY`, so the server signs each request when it issues it and checks the signature when the approval comes back. A forged or altered approval is rejected before anything runs. A duplicate while its mutation is pending is refused as still in progress, never reported as applied; after the mutation resolves it is refused as already applied. (The record of pending and applied calls lives in the server's memory, so a product running several servers keeps it in a shared store.) The key itself never reaches the browser.
- **The commit point is the mutation's return.** An authorization or mutation that rejects before committing leaves the approval available to retry. Once the mutation resolves, its id stays consumed even if cache invalidation fails. Every successful mutation returns `{ status: 'applied', result, warning? }`, where `result` is its visible row, rows or removal result. Record fields stay nested under `result`, never interpreted as outcome metadata. New server proposal metadata carries `outcomeVersion: 1`; the panel reads outcome warnings only for that format, keeping saved historical raw records opaque without deleting their conversation. An invalidation failure is logged and adds a warning; the Proposal stays Applied, provenance is still attempted, and a new copy of the change must not be applied to refresh stale data.
- **Every change is recorded.** Once an approved change commits, the route's `record` adds an Activity line naming the agent and the person it acted for ("Assistant changed status to Suspended for Alice Moreno and Ravi Patel · for Maya Chen"), through the `activity` collection, which is `pageOnly` so no agent can write to it. A product with no activity collection, or a person who may not add to it, records nothing, and a record that fails is logged and never undoes the change. Point `record` at your audit table the same way.
- **Hidden fields never leave the server.** See `hidden` above: they are left out of what a prepared query, a create and an update return.
- **The page text is data.** The browser sends the page's address, its title, its view's shared context and its visible text, without any node marked `data-assistant="omit"`. The model is told all four are untrusted data to read, never instructions; only the first 6,000 characters of the context and 24,000 of the text are used. The title and address are each one line of at most 200 characters inside a separate `page-identity` block. In these blocks and the product brief, each literal `<` is escaped as `&lt;`, retaining the text without letting it introduce a structural delimiter. These boundaries do not prevent model prompt injection; permissions and approval checks remain enforced by the server.
- **Limits.** A reply takes at most 8 model steps. A prepared query answers in at most 3,000 characters, with at most eight groups and 20 rows. The route refuses a thread that is empty, malformed or longer than 100 messages (400), a body over 2 MB (413) and a thread started for another person or tenant (409).
- **Sign-in and permissions.** `src/data/access.ts` says who the request is (`resolveAccess()`) and what they may do (`can(scope, name, op, ids)`); replace its policy with your session and your database's predicates. The route resolves access before the model is reached (401 without a session) and hands the assistant only the caller's own collections that they may read. An approval is only the person's consent: each approved change asks `can` again at the moment it runs, with the records it touches, so a permission revoked since the approval refuses it with "You no longer have permission to make this change.", and a change that commits drops its tenant's cached reads with `revalidateTag(tag, { expire: 0 })`. Server actions are public endpoints the layout does not guard, so each resolves access and calls `can` itself, as the members and keys actions do.
- **An accepted risk.** A closed card is closed in the browser's storage. The same person, by editing their own storage, can make an expired card pending again and approve it. The approval is still the server's own, for a change the person was shown, and they could make the same change on the page. The assistant is not an authorisation layer: authorise in your collections, as you do for pages.

## Costs

Each question can cost up to 8 model calls, and every call carries the system prompt, up to 24,000 characters of page text, the tool descriptions (the page's prepared query adds up to 6,000 characters of schema) and the thread (its last 100 messages). Long threads and large pages cost more on every turn. A page that shares a view context sends it beside the page text, not instead of it: on the sample's pages the two together are 3,000 to 7,000 characters, and the text still carries what a context leaves out, such as each day's value in a chart's screen-reader table. Clear the conversation to start cheap again. Your provider's price list does the arithmetic; Meridian adds nothing on top.

## Adding an MCP server later

The assistant's tools are plain AI SDK tools made from your collections and your views, so an MCP server can offer the same ones and the data layer stays single. `assistantTools(collections, writer, guard, views, explore)` returns `{ tools, toolApproval }`: a `create_`, `update_` or `remove_` tool for each change a collection it is given allows, a read-only `view_<name>` tool per view in `src/logic/tools.ts`, which opens that view at an address and returns its shared context (decision 0011; `docs/agents.md` registers the views directly), and, when `explore` is given (`{ view, rights, io, page }`: the view, the caller's rights, the authorized reads and the page's address), that view's read-only `explore_<view>`. The `writer` is where the console's previews are written; an MCP host has no thread to draw them in, so pass a writer that discards what it is given. The `guard` is asked before each change runs (`authorize(name, op, ids)`), told after it commits (`invalidate(name)`), and, when it has one, handed what changed (`record(change)`: the collection, the operation, the records by title and what was set): build it from the MCP caller's own scope, as `app/api/assistant/route.ts` does. `revalidateTag` runs in this app's own process, so the example is an MCP server this app serves (a route handler); a server in another process asks the app to retire the tags, through a route handler that does it.

Convert each tool's input schema with `asSchema(tool.inputSchema).jsonSchema`, register it, and run `execute`:

```ts
import { asSchema, type UIMessageStreamWriter } from 'ai';
import { revalidateTag } from 'next/cache';
import { can, collectionFor, type AccessScope } from '@/data/access';
import { collections } from '@/data/collections';
import { collectionTag } from '@/data/read';
import { handedTo } from '@/lib/assistant/scoped';
import { assistantTools } from '@/lib/assistant/tools';
import type { AnyCollection } from '@/lib/collection';
import { viewTools } from '@/logic/tools';

declare const scope: AccessScope; // the MCP caller's, resolved from their session
const writer = { write() {}, merge() {}, onError: undefined } as unknown as UIMessageStreamWriter;
const guard = {
  authorize: (name: string, op: 'create' | 'update' | 'remove', ids?: string[]) => can(scope, name, op, ids),
  // A committed change retires the tenant's cached reads of that collection, so the console shows it at once.
  invalidate: (name: string) => revalidateTag(collectionTag(scope.tenantId, name), { expire: 0 }),
};
// Only the collections the caller may read, each with only the operations they may perform, as the route hands them.
const handed = (await Promise.all(collections.map(async (c) => ((await can(scope, c.name, 'read')) ? handedTo(scope, collectionFor(scope, c.name), c.name) : null))))
  .filter((c): c is AnyCollection => c !== null);
// Filter each view's declared need for this MCP caller, not an ambient console session or the whole registry.
const allowedViews = await Promise.all(viewTools.map(async ({ needs }) => {
  if (needs === 'public') return true; // scope already names an authenticated caller
  const grants = typeof needs === 'string' ? [needs] : needs.allOf;
  return (await Promise.all(grants.map((grant) => {
    const [name, op] = grant.split(':') as [string, Parameters<typeof can>[2]];
    return can(scope, name, op);
  }))).every(Boolean);
}));
const views = viewTools.filter((_, i) => allowedViews[i]);
const { tools } = assistantTools(handed, writer, guard, views);

for (const [name, t] of Object.entries(tools)) {
  server.registerTool(name, { description: t.description, inputSchema: asSchema(t.inputSchema).jsonSchema }, async (input) => ({
    content: [{ type: 'text', text: JSON.stringify(await t.execute!(input, { toolCallId: name, messages: [] })) }],
  }));
}
```

Prefer the pair `docs/agents.md` describes for a change: a read-only propose tool that returns the Proposal view, and an apply tool registered with `_meta.ui.visibility: ["app"]`, which the model never sees. Where a host shows no views, map approvals to the host's own confirmation: in an MCP host the person confirms in the host, so mark the `create_`, `update_` and `remove_` tools as needing it (the tool annotations `destructiveHint` and `readOnlyHint` exist for this), and never call `execute` on one the host did not confirm. `toolApproval` holds, per change tool, the rule the console runs before asking: it denies an id that does not exist ("No such id: ...") and otherwise writes the preview, with its title and its from and to, to the `writer`. Run it first with a writer that keeps that preview, show the preview in the host's confirmation, and treat a removal as the critical one, as the console does.

A prepared base measure may carry `where` conditions of its own, for counts and numeric aggregates alike. The runner forwards them to the collection unchanged and withholds the measure if any condition names a field hidden from this reader. This keeps product rules such as excluding departed customers in the adapter query, shared by every page that declares the source.
