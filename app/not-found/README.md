# Not found

The not-found screen meets any address that leads nowhere: it says so plainly, shows the address walked back to the deepest page that still exists, and offers that page as the way back.

Status: beta

## Structure

For an address outside the console, a standalone screen on the flat ground, from `src/views/standalone.tsx` (shared with Sign in). The sentence, the lead and the footer are prerendered, and the root footer drops the services' state: it keeps the copyright and the Design Atlas link, and reads nothing for the request, so the screen does not keep every route rendering at request time.

Under the template's `refusal: 'explain'` the address and the ways back depend only on the path that was asked for, so they are resolved in the browser (`RootMissing`). Until the screen mounts it draws `AddressPlace`, the same boxes at the same sizes, so the response is the same for every address, never names `/_not-found` (not even for a moment), and nothing moves when the address arrives. Under `refusal: 'absent'` the address and the ways back stay a server read behind a `<Suspense>` whose fallback is `AddressPlace`, after `connection()`: the walk-back steps past every page the person may not open, and that list must not be sent to the browser. Such a product keeps partial Atlas pages, which is the accepted cost of withholding them.

| Part | Content |
|---|---|
| Corner | The app mark and the product name, linking home |
| Kicker | "404 · Not found" |
| Sentence | "This page isn't here." at `text-display`: the protagonist |
| Lead | "The link may be mistyped or out of date, or what it pointed to has been removed." |
| Address | A sunk field, body-size mono: the part that exists as a link to that page, the part that does not under a dashed critical rule, and one line saying which is which |
| Actions | Back to the nearest page (primary, `lg`), then a link to the home page when that is somewhere else (`nav`'s label for `/`) |

Inside the console the screen is `MissingPage` (`src/views/missing-page.tsx`): a record page renders it itself when its ID is missing (`/requests/<id>`), and `app/(dashboard)/not-found.tsx` renders it for any other `notFound()`. A record page renders rather than throws because a `notFound()` thrown inside the dashboard's loading boundary shows only once the JavaScript arrives, which on a slow phone put the largest paint past 2.5s; the page keeps `noindex`. The rail stays; the sentence becomes the page title with the same lead as its one line, at the data width, on the same left edge as every data page (on a phone the title is in the top bar and the lead is not drawn), and one card holds the address at `text-xl` as the protagonist and the same actions (`md`). A miss at the root there offers Search pages (the command palette) as the second action.

The words come from `src/views/not-found.tsx`; the address, the actions and their root-screen deferral (`AddressPlace`, `RootMissing`) from `src/views/not-found-address.tsx`, once. The home page's own name is read from `nav` (`homeLabel`), not written here: a product whose front page is a ranked list, not "Home", names it once in `src/app.config.ts` and both buttons follow.

## States

| State | What shows |
|---|---|
| A missing record (`/requests/req_9x7k`) | `/requests` links to Requests; `/req_9x7k` is marked; "Requests is still here. Nothing in it answers to req_9x7k."; Back to Requests, Go to the home page (`nav`'s label: Home here) |
| A deeper miss (`/settings/billing/invoices/2026`) | `/settings` links to Settings; the rest is marked; "Settings is still here; the rest of the address leads nowhere." |
| No part exists (`/this-page-does-not-exist`) | `/` links home; the rest is marked; "No page in Meridian lives at this address."; Go to the home page (and, in the console, Search pages) |
| A long ID (60 characters or more) | The address breaks anywhere rather than overflowing; the sentence says "the address above" instead of repeating an ID over 32 characters |
| Percent-escapes (`/requests/a%20b`) | Decoded for reading where they decode, shown as typed where they do not |
| A trailing slash | Ignored: `/requests/` is Requests itself, not a miss |
| A page the person may not open, under the product's `refusal: 'absent'` (a Viewer's `/keys`, or `/keys/anything`) | The walk-back steps past every page the person may not open (`withheldEntries` in `src/data/access.ts`), so it reads as an address that names nothing: `/` links home, the rest is marked, "No page in Meridian lives at this address." `/keys` itself is a matched route, so `gate` draws `MissingPage` in the shell at 200; `/keys/anything` matches no route and gets this screen. Under `explain`, the sample's choice, `/keys` draws the no-access page and `/keys/anything` walks back to API keys as any address does, in the browser |

Matching is on segment boundaries and the longest navigation entry wins: `/requests` claims `/requests/req_1` but not `/requestsx`, and Docs (`/system/start/...`) wins over Design (`/system`). Under `refusal: 'absent'` only the entries the person may open take part.

## Surfaces

- **Console** and **Mobile**: as above; actions stack full width below 640px.
- **Embed**: not offered. An embed view that cannot find its record says so inside its own frame.

## Agents

Not applicable: an agent never navigates; it opens a view by address, and a bad address returns a tool error, not this screen.
