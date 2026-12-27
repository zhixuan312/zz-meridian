# API keys page

The keys that let services call Meridian: create one with only the scopes it needs, see when each was last used, and revoke one with a confirmation.

Status: beta

## Structure

| Row | Pattern | Under a pointer, from 1024px | Phone |
|---|---|---|---|
| Head | PageFrame: "API keys" and one line, "Keys let your services call Meridian. Each one carries only the scopes it needs." Create key (primary) stands on the name's row, for someone who may create | The name with the line under it | The name in the top bar, the workspace under it; no line is drawn, and Create key ends the list's own head |
| 1 | Banner (accent), only right after a key is created: "Copy {name} now", the full key in a Copy field marked `data-assistant="omit"`, dismissable | Full width | Full width |
| 2 | Data table, "Every key" with how many beside its title: Name with its environment, Key (its hint, `zzm_live_…f601`, in mono, from 672px), Scopes (two and "+N", or "All scopes" for a key that has every one, from 1152px), Created by and Created (from 896px), Last used, and Revoke | Columns | Cards: name and environment, "Created …" and "Used …", Revoke |
| Sheet | Create a key: Name (required), Environment (a Segmented control: Live or Test), Scopes (checkboxes); Cancel and Create key | From the right, 440px | From the bottom |
| Dialog | Revoke: "Revoke {name}?", what fails and that it cannot be undone, when it was last used; Cancel and Revoke key (primary) | Centred | Bottom sheet |

The body (rows 1 and 2, under the head and beside the sheet and dialog) is the records template, `Records` from `src/components/templates/records`, with no summary.

## States

| State | What shows |
|---|---|
| Loading | `loading.tsx`: "API keys" in the head with a bar in its line's room, then the table as one still card, at the height the page's first rows have at both widths, so nothing moves when the page arrives. The keys are read per request, so the prerendered shell holds none |
| Default | The collection's keys, in its order |
| Just created | The accent Banner with the only full view of the secret; a toast "Key created" |
| Name missing | The Name field's error: "Name the key after what uses it" |
| Not created | A critical Banner at the top of the open sheet, "Key not created", with the server's reason; the sheet keeps what was typed |
| Revoked | The row leaves; a toast "Key revoked" |
| No keys | The first-run empty state with Create key, for someone who may create |
| Read-only | A Member without the Key manager add-on reads every key; Create key and Revoke are not drawn, and nothing on the page says who can use them |
| Never used | "Never" in `ink-3` |

## Data

The keys are the `keys` collection (`src/data/collections.ts`), read through `readAll('keys')` on every request. Create and Revoke are server actions (`actions.ts`) that write the caller's own collection (`collectionFor(scope, 'keys')`), then the view refreshes the route. A rejected create is said inside the sheet; a rejected revoke shows a critical toast and puts the row back. The secret is generated on the server and returned once, to the banner, which is the only place it is ever shown. Its Copy field is marked `data-assistant="omit"`, so a question asked while the banner is up sends the page text without it: the assistant reads that a key was created, never its value. The collection stores the key's hint (its prefix and last four characters) and the secret's SHA-256, never the secret, so the table shows the hint and nothing in the browser or the cache can reveal or copy a listed key. To replace a key, create a new one and revoke the old.

## Embed view

Not offered. Keys are secrets, and creating one is a page-only operation. In the console the assistant may propose revoking a key; the secret is hidden from it.

## Surfaces

- **Console**: as above. Between the two, in a window from 744px to 1023px beside the compact rail, the head is the phone's with Create key at its end, and the table keeps its columns while it is 640px wide. **Mobile**: cards, the sheet and the dialog rise from the bottom. **Embed**: not offered.

## Agents

An agent reads the page through the keys view tool and its prepared query, `explore_keys`, and on this page, where it is handed the keys' write tool, may propose revoking a key (a critical Proposal) by the id a drilled key gives; it never creates one, because a key's secret is shown once, on this page (`pageOnly`). The proposal waits for approval, and its approval removes the key through the same collection. The page shares its context through `keysContext` in `src/logic/keys-context.ts`.

### What the agent reads

Every key with its id, environment, hint (the first and last characters, never the secret), owner, scopes, when it was created and last used, the first eight in the page's order and then how many more (`explore_keys` finds them); and what code found: live keys unused for 30 days and live keys with every scope, the first five of each and then how many more, and an owner holding several live keys. It is 1,085 characters in the sample, within the budget of 2,800 every context is held to, which a test holds with eight times its keys too. The secret and its hash are never in it (`secretHash` is `hidden`), and the context says so, with the rule that creating a key is the person's.

- **Console assistant:** this text in its prompt's `<view-context>` block, with the page's address and query, and the page text after it for anything the context does not cover.
- **MCP App:** no embed view yet; an MCP server can return this context as a tool's text (`docs/agents.md`).

### What the agent does here

Protagonist: API keys.

The page marks the list `data-protagonist="API keys"` on a wrapper whose display is `contents`; the list leaves its question for the assistant's panel, which opens on it: "What stands out in the API keys, and why?".

- "How many live keys does each owner hold?" — the keys whose environment is live, by owner
- "Which keys have not been used since 1 September, and what are their ids?" — the keys whose last use is before 2026-09-01, with up to 20 of them, each with the id a revocation names
- "How many keys were created this year, live and test?" — the keys created after 2026-01-01, by environment

API keys' prepared query (`keysExplore` in `src/logic/keys-explore.ts`, set as `explore` on the API keys tool) reads one source, `keys`, with no date: narrowed by environment, owner, last use and creation, and grouped by environment or owner. A key's secret is in no filter, group, measure or drilled row, and its hash is `hidden` besides: a drilled key shows its hint, the first and last characters. A key never used is left out of any narrowing by its last use.

## Content

- "Create key", "Revoke key", "Key created", "Key revoked": one verb through the flow.
- The revoke dialog says the consequence in plain words: "Requests that use it fail at once with 401."

A committed create or revoke remains successful if refreshing cached reads fails. The action returns `ok: true` with an optional `warning`; the view shows that warning and still reveals the newly created secret once. The user must not repeat a committed write to refresh the list. The server logs the refresh failure.
