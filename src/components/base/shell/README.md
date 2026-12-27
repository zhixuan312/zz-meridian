# Shell

The shell is the layout contract every console page shares: a fixed frame where only one region scrolls, a rail or a phone's bar beside it, a masthead that scrolls away, and rows of cards in a few splits and a width per kind of page.

Status: beta

## Anatomy

1. **AppShell**: fixed to the viewport, so the document itself never scrolls. It holds the rail and the main column, the product's phone bar (`bar`, laid inside the main column over the page's foot), and places the global tools: in the top bar under a finger (`tools`), the alerts at the rail's foot under a pointer (`alerts`). It draws no phone drawer and no navigation trigger.
2. **Rail**: on the left from 744px, its own scroll, a `line` hairline on its right edge: the compact rail, 76px of marks each with its tooltip, to 1123px; the side bar, 260px, from 1124px. Below 744px it is hidden and the product's bar (the phone-bar pattern) takes over the navigation.
3. **PageFrame**: the one scroll region of a page, holding:
   - **Top bar**, under a finger: 56px, sticky, with safe-area top padding. Below 1024px it holds the back link (when the page passes `back`), the page's short name, the status line (workspace and freshness, offline and update-ready states) and the global tools; from 1024px the compact title (once the masthead leaves) and the global tools. Clear at rest; glass (`ground` at 72%, `backdrop-blur-xl`, a `line` hairline) once scrolled.
   - **Top bar**, under a pointer: it holds no tools and takes no room. It comes in once the page has scrolled 44px, 64px tall, with the page's name on the same glass, behind Ask.
   - **Ask**, under a pointer: the assistant's launcher at the page's top right, on the cards' edge, level with the page's name. It keeps its place while the page scrolls, and takes no room when there is no assistant.
   - **Masthead**, under a pointer: two rows on every page and at least 96px, so the first card starts on one line whatever page is open. The first row is the page's name (`t-page`) with the freshness (`meta`), the secondary `actions` and the page's one `primary` action at its end; the second is one line in `text-base` `ink-2`, 24px high: the sentence that states the page's figures, what a list page answers, or a record's facts. The line is never wrapped: past the head's width it is cut with an ellipsis. No kicker is drawn.
   - **Masthead**, under a finger: a page headed by a sentence draws the sentence, on as many lines as it takes, and its actions under it. A page headed by its name draws the name from 1024px, with its actions at the row's end; below that the top bar carries the name, and the masthead holds the actions alone, on one row, with the one line above them only on a page with a back link. The kicker stands over the heading from 1024px. The freshness is in the masthead from 1024px and in the top bar's status line below it.
   - The primary is an ordinary button at the end of the masthead's actions from 744px. Below that, over the phone's bar, it ends the head of the list it adds to, or floats above the bar's right end with its label on a page with no such list.
   - The masthead scrolls away with the content. A record more than one level deep puts its trail in the kicker: `kicker={<Breadcrumb items={[{ label: 'Teams', href: '/teams' }, { label: 'Atlas', href: '/teams/atlas' }, { label: 'Q3 review' }]} />}`. Breadcrumb's links carry `hit`, as any link laid out as a box must, or they fail the 44px touch rule.
   - **Body**: a `Stack` of `Row`s, with bottom padding that clears the bar, safe area and floating primary on a phone.
4. **Stack**: rows one `stack-gap` apart (14–20px by the width, 16px under a pointer), arriving in reading order on the first load; on a client navigation the shell marks its main area still, so a page already there does not replay its arrival, a new period or a new width beside the assistant marks the page area the same way, and it does the same on a first load that kept the reader waiting longer than the arrival lasts (Motion).
5. **Row**: one card, or cards split `1/2`, `thirds`, `2/3` or `1/3`, or a row of tiles.
6. **Assistant** (`assistant` is a `Promise<boolean>` the request resolves, so the layout never waits for it: pass `connection().then(() => assistantConfig(process.env) !== null)` without awaiting it, and read it back with `useAssistantAvailable()`, which returns the same promise). Under a pointer the launcher, with its words, stands at the page's top right, and there is nothing in its place until the promise resolves `true`. Under a finger it stands first in the top bar's row of tools, so the row's right end is always the bell, on the cards' right edge, whether there is an assistant, the person switched it off, or there is none. From 1024px that row holds the launcher's place while the promise is pending, a `data-assistant-slot` of the launcher's size, `aria-hidden` and with nothing in it that takes focus; it stays that way, empty and inert, when the promise resolves `false`, so nothing in the row shifts. The keyboard order follows the row as drawn: assistant, Search (from 744px), bell. The panel is a third column at `assistant-width` from 1024px and a sheet over the page below it. Nothing of it renders while it is closed, or at all when `assistant` is false — and the panel is a separate chunk from the launcher, asked for when a press is likely (the pointer over the launcher, its focus, a finger on it) and mounted the first time somebody opens it, so a page where nobody reaches for it does not download `useChat`, the AI SDK or the markdown renderer at all (issue #7). Once opened it stays mounted, so closing and reopening keeps the thread. The person's switch (Settings, "Show the assistant", stored as `assistant` in their preferences, on by default) hides the launcher and the panel without touching the conversation, which stays on the device. `useAssistantAvailable()` tells Settings whether the product has an assistant to switch.

## The four rules

1. **One scroller.** PageFrame is the only element on a page that scrolls, and only vertically. No card, table or list scrolls on its own.
2. **Cards are their content's height.** A list that can pass ten rows pages; a "top N" list stays at N.
3. **A few splits.** Full, `1/2`, `thirds`, `2/3`, `1/3`, side by side from 1024px and one column below it. Under a pointer they also follow the page's own width: below 900px of it (a narrow window, or the page beside the open assistant) `thirds` is two and one across, and `2/3` and `1/3` are two halves. And `tiles`, one card divided by hairlines. In a window under 768px each tile is a row, its name and line at the left and its figure at the right; from there the columns follow how many tiles it holds and its own width, never leaving a hole: one tile spans the row; two are two across; three are two across until 48rem, the last spanning the row, then three; four are two across until 62rem, then four; five or more run in rows of two, then three from 48rem, and the last tile spans whatever its row leaves empty. Cards in a row are the same height; every card is a direct child.
4. **Three widths, one per kind of page.** `data` fills the canvas at every size (`data-width` is 100%), so a wider screen shows more, not a centred strip: every analytical page uses it, and their titles sit on the same left edge. `form` is a form page's own measure (`form-width`: a 15rem head column, the column gap, a `field-width` card and the page's gutter). It fills the canvas until the canvas is wider than a form needs, and keeps the same left edge as every other page past that. Settings is the page that uses it. `reading` (`reading-width` 832px, centred) is for a page that is one long document, such as an article rendered with Prose. The top bar always takes the canvas width, so the tools and Ask never move; past a page's own width the margin is the `ground`.

## The title

A page's heading is one of two things, and the page says which.

- **A name.** `title="Members"` and no `name`: the heading is the name at the page-title size (`t-page`), and the top bar shows the same name. A list, a form and Settings are headed this way, and `description` is the one line under the name.
- **A sentence.** `name="Revenue"` beside `title="All 24 Enterprise customers sent more this week than last, in the highest 30 days yet"`: a page that leads with figures says what they come to. Under a pointer the name heads the page and the sentence is the one line under it. Under a finger the masthead draws the sentence alone: below 1024px the top bar carries the name, and from there it shows it once the heading has left. The heading is one `h1` in both, and holds the name, a colon and the sentence, so a screen reader hears "Revenue: All 24 Enterprise customers…", its list of headings still finds the page by its name, and so does anything that reads the heading for the name (the journeys and the navigation check look for it there). The top bar shows the name, never the sentence, and the document's title stays the name. `PageFrame` draws no `description` for a page that passes `name`: the sentence is the head's one line.

`speaksName` is for a sentence that opens with the page's name ("Home is quieter than last week"): the name is then not announced beside it. It is needed only when the sentence reads data, so it cannot be compared with the name until it has arrived.

The sentence is a line of text, not a headline: `text-base` 14px on a 24px line, regular, `ink-2`. The page's one featured figure keeps the page.

| State | The heading |
|---|---|
| A sentence | The name, drawn under a pointer and out of sight under a finger, then the sentence |
| On its way | The name as above, then a bar a line in the room the page says its sentence takes (`sentenceRoom`: `h` from 744px, `hp` on a phone below it, in whole pixels), hidden from assistive technology; when the page says none, one bar under a pointer and up to two under a finger. `title` may be a part that reads data: the heading is in the first HTML and the sentence takes the bars' place when it arrives |
| Loading | A loading state that knows the page will be headed by a sentence passes `name` and no `title`, and draws the same bars in the same `sentenceRoom`. `LoadingPage` does it when given `sentence` (Page loading, which says how the room is found) |
| Came to nothing | `title` rendered nothing, because the page could not work its sentence out: the name heads the page at the page-title size on every surface, and there is no second line |

**The sentence's room is held.** The bars stand in exactly the room the page says its sentence takes, so nothing under the heading moves when the sentence takes their place. The room is found on the page, as a still card's height is (Page loading). Under a pointer it is one line, 24px. On a phone a sentence wraps, 24px a line: keep it under ninety characters, which is two lines at 390px, and cut words before it wraps a fourth time.

**The heading has the head's whole width.** Under a pointer the actions stand on the name's row, so they never narrow the sentence. Under a finger the sentence has a row to itself and the actions wrap under it, 12px below: beside them its width would change when they arrive, and with it the lines it takes.

`PageTitle` is the heading alone, for a preview or a frame of your own; `PageFrame` draws it. A frame of your own that places a sentence's heading gives it a width that does not depend on what loads later. `LinesPending` is the bars alone, for another line whose room you know.

## Sizes

| Part | Value |
|---|---|
| Rail | `rail-compact` 76px from 744 to 1123px, `rail-width` 260px from 1124px |
| Assistant | `assistant-width` 400px (from 1024px) |
| Data width | `data-width` 100%: the canvas, for every analytical page |
| Form width | `form-width` 1205px under a pointer, the page's gutters included (1173 to 1253px under a finger, by the gutter): a `field-width` card and its head column; a form page grows no wider than that |
| Reading width | `reading-width` 832px: one long document |
| Stage width | `stage-width` 1560px: a standalone screen (sign in, not found) |
| Gutter | `gutter`: 16px on phones to 56px on wide screens (fluid); 32px under a pointer |
| Top bar | 56px under a finger; 64px under a pointer, once the page has scrolled |
| Masthead | Under a pointer 14px over the name, 20px under the line, 96px at least. Under a finger 16px under it, and from 1024px 24px over it and 40px under |
| Title, a name | `t-page`: 28px on a 36px line under a pointer, 36 to 56px elsewhere |
| The line under it, or a sentence | `text-base` 14px on a 24px line |
| Row gap | `stack-gap` 14–20px, 16px under a pointer (12px compact) |

## Two boundaries, and the pointer

Two things decide how the shell is drawn, and neither follows the other (`src/styles/base.css`).

- **The frame** follows the window's width: the phone's bar below 744px (`phone`), the compact rail from 744 to 1123px (`compact`), the side bar from 1124px (`wide`); `framed` is everything from 744px. A width on a boundary has the form that starts there. The room a page keeps at its foot for the bar, and the primary action's floating form with its copy in a list's head, go with the bar.
- **The grammar** follows the pointer: `desk` is a fine pointer from 1024px, `touch` everything else. Sizes, type, hover, the top bar's tools and the head's rows follow it. Under a finger the top bar holds Ask, Search (from 744px; on a phone it is behind More) and the alerts; under a pointer Search and the alerts are in the rail, and Ask is at the page's top right. A mouse in a window under 1024px has the grammar of a finger.

## Behaviour

- **The page area moves as one.** `PageFrame` is one `ViewTransition` boundary, and a transition says by its type what the page area runs (`moves.tsx`, `src/styles/motion.css`), over `dur-enter`:

  | Type | Named by | What runs |
  |---|---|---|
  | `page` | A change of route made from the frame: the rail, its menus, the command palette, the phone's bar and its More sheet, an alert, the back link, and a press the leave guard held | The old page area fades out and the new one in over it |
  | `period` | The period select, when it writes the address | The same fade; rows and lines stand still inside it |
  | `panel` | The assistant's column opening or closing, from 1024px | The page area narrows or widens, and the column travels with its edge. Each image keeps its own size, so no text is stretched |

  A transition with no type runs nothing: data that takes a still card's place, a refresh, a filter. Back and Forward change the page at once. The rail does not move, and the phone's bar and the toasts stay over the page. Under reduced motion, and in a browser without view transitions, every change is made at once. A link or a push of your own fades when it names the type: `<Link href="/services" transitionTypes={['page']}>`, `router.push('/services', { transitionTypes: ['page'] })`.
- **Nothing is dead while the page moves.** A browser finds no control inside an element whose image it is drawing, so a press on the page, the phone's bar or the column during a move ends the move and is handed to the control under it (`usePressThrough`). In a browser that does not offer `document.activeViewTransition` such a press is not answered until the move is over.
- From 1024px the compact title fades into the top bar (opacity and 4px rise over `dur-enter`) when the page title passes under it, measured with an IntersectionObserver under a finger and by the page's own scroll, 44px, under a pointer. It is the page's name: the `name` of a page headed by a sentence, the title of any other.
- The phone bar (the one under 744px) is a place of its own: it holds navigation and More (workspace switching, pages, install, account with View as, appearance and Sign out). It is not a drawer and the shell draws no trigger for it. The shell's top line below 1024px names the workspace and freshness, replacing them with "Offline · showing …" or "Update ready" through `useConnection()` and `formatShowing(date, now)`; Update ready applies the waiting version on press.
- **Safe areas.** The shell reads `--safe-top`, `--safe-right`, `--safe-bottom` and `--safe-left` (0px when unavailable) so the top bar, content and focused fields clear the notch, home bar and phone bar; the top bar and page edges use `safe-x`. Under a finger every press target is at least 44px; the page's last content stops above the bar and floating primary.
- **One primary action.** A page passes its main button as `primary` and its secondary controls as `actions`. PageFrame places it: at the end of the masthead's actions from 744px, and on a phone in the head of the list it adds to, or afloat above the bar's right end where the page has none; a detail page spreads `detailHead()` into the same props, which also supplies its back link, short top-line name and state.
- The shell never reads the address itself. A route with a parameter the build did not know (a record's page) has no pathname until the request, and whatever asks for one waits for it; so each part that does ask — the status line, the phone bar, the mark that holds a navigated page still, and the rail a product passes — waits behind its own boundary, and the frame and the page's own skeleton are prerendered for every route. `node scripts/route-policy.ts` fails a build in which a route's shell for an unknown parameter is an empty file.
- **Leaving with unsaved changes asks first.** A component that holds unsaved changes calls `useUnsavedChanges(dirty)`; `FormSection` does, with its `dirty`. While any does, the shell hears a plain click on a link anywhere on the page, in the rail a product passes and in the phone bar (including its More sheet, drawn in a portal outside the shell's own element), before the link's own handler runs, because a router's link component navigates in its handler unless the click was already prevented. It stops the click and asks "Leave without saving?" with Stay and Leave. Stay closes the question and leaves the address, the form and what was typed as they were, and discards the held navigation. Leave goes through the router to the link's address as written, path, query and fragment. Saving or discarding stops the holding at once, and so does a form that leaves the page (a page the router keeps hidden holds nothing while hidden). One question is open at a time.

  Dirty means a local draft differs from its last confirmed record, not proof that a request wrote nothing. After a missing response the caller keeps its draft; the question does not claim noncommit or promise to undo an already-sent request.
- **What is held, and what is not.** Held: a plain click in this tab on a link to another page of this origin, and a navigation started from code through `useLeave()`, whose `leave(go)` runs `go` at once when nothing is unsaved and otherwise asks first. The Rail's menu, the command palette, a table row that opens an address and the product's workspace switcher all go through it. A product that navigates from its own code goes through `useLeave` too; a navigation it makes when an action has completed (deleting the record the form belonged to) does not need to. Not held: a click with a modifier key or another button, a link that opens another tab or frame or downloads, a link to another origin or to the page already in view, all left to the browser. Closing or reloading the tab gets the browser's own warning while something is unsaved, and none otherwise.
- **Back and Forward are the browser's and are not held.** The router gives a page no way to hold a history step, and a guard that pretends to, by pushing the address back, breaks the Back button. Outside a shell (a card's preview, an embed) both hooks are harmless: nothing is registered and `leave(go)` runs `go`. `AppShell` asks the router for `useRouter`, so a test that stands in for `next/navigation` needs it. The question itself (`leave-question.tsx`) is a chunk of its own, fetched when something on the page first becomes unsaved, so a page that never asks does not download a dialog: a test waits for it (`findByRole`), as a person does. The guard never reads the address, so the shell stays prerendered.
- Never set `transform`, `filter` or `will-change` on `html`, `body` or anything above AppShell: it would turn the fixed frame into one that scrolls.

## Surfaces

- **Console**: as specified.
- **Under a finger, or below 1024px**: Ask, Search (from 744px) and the alerts are in the top bar. Below 1024px every split stacks to one column, the top bar carries the back link, the short page name and the workspace and freshness line, and the masthead holds the sentence of a page headed by one, or a record's facts, with the actions under it.
- **Mobile**: below 744px the rail is hidden, the product's phone bar is laid over the page's foot, and the primary ends the head of the page's list, or floats above the bar.
- **Embed**: not used. An MCP App view uses the Embed frame instead.

## Agents

Every console page keeps its state in its address (period, filters, the selected record), so an agent or a shared link opens exactly the same view. A title that is a sentence is worked out by code from the page's figures, and the page's shared context leads with the same sentence (`.agents/skills/zz-meridian/references/customize.md`, "A title that states the figures, and the facts beside it"): what a person reads at the head of the page is what an agent is told first.

## Accessibility

- `aside` named "Primary" for the rail; `main` for the content; one `h1` per page.
- A heading that is a sentence begins with the page's name, read out also where it is not drawn: "Revenue: All 24 Enterprise customers…". The bars that stand for a sentence on its way are hidden from assistive technology, so until it arrives the heading reads the name alone.
- The first Tab stop is "Skip to content", shown only while focused: it moves past the rail and the top bar to the masthead (`#content`), so the next Tab is the page's own first control.
- The compact title and the phone top-line title are `aria-hidden`: the page title is the heading.
- The back link is named "Back to <list>".

## Content

- A title that is a sentence states a figure the product records, with its unit and its period, and what is wrong today in the same sentence where its rule has a clause for it. It has no full stop, as a name has none, and no word of praise: the figure is what is said (`.agents/skills/zz-meridian/references/customize.md`, "A title that states the figures, and the facts beside it").
- A page works its title out with a function that has a branch for each thing it may say, with a test for each branch, and never writes the sentence by hand.

## Do and do not

- Do build every page from PageFrame, Stack and Row; a page has no layout of its own.
- Do put `*:min-w-0` on any grid you write yourself, and start it from one column. A grid item's default is `min-width: auto`, so a child that truncates never gets a width to truncate at: the column grows to its longest word and the page scrolls sideways — on a 390px phone, while `Row` beside it looks right. `Row` carries `*:min-w-0` for exactly this.
- Do not nest a scroller in a card; page the list instead.

## Implementation

```tsx
import { PageFrame, Row, Stack } from '@/components/base/shell';

<PageFrame name="Revenue" title={<Title … />} sentenceRoom={{ h: 24, hp: 48 }} meta={<Freshness … />} actions={<PeriodSelect … />}>
  <Stack>
    <Row split="2/3"><FeaturedMetric … /><div>…tiles…</div></Row>
    <Row split="1/2"><Card … /><Card … /></Row>
  </Stack>
</PageFrame>
```

`Title` is the page's own part: an async component that reads what the page reads and returns the sentence, or nothing when it could not be worked out. A page whose data is already in hand passes the sentence as a string.

```tsx
<PageFrame title="Tickets" description="Work that needs a person." primary={<Button variant="primary">New ticket</Button>}>…</PageFrame>
```

`src/components/base/shell/index.tsx` exports:

- `AppShell`: the props are the rail, the phone's `bar`, `tools`, `alerts`, `assistant` and children.
- `PageFrame`: `title`, `name`, `speaksName`, `sentenceRoom`, `description`, `kicker`, `back`, `short` (the name the top bar carries below 1024px, when it is not the title), `status` (the state shown there in place of the freshness), `meta`, `actions`, `primary`, `toolbar` (tabs or filters that govern the whole page, under the masthead), `width` (`data`, `form` or `reading`), `named` (`false` on a page that belongs to no address, whose top line then names no workspace) and children.
- `PageTitle`, `LinesPending`, `Stack`, `Row` (`split`) and `WIDTH`.
- `useAssistantAvailable`, `useUnsavedChanges`, `useLeave`, `useRailAlerts` (the alerts, for the rail to place) and `usePagePrimary` (the page's main action, for a list to place at the end of its head on a phone; a list that passes the ref of its own element shares it with the page's other lists, and only the first in the document gets it).

```tsx
const leave = useLeave();
<Button onClick={() => leave(() => router.push('/services', { transitionTypes: ['page'] }))}>Open Services</Button>
```
