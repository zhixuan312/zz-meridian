# Assistant

The assistant is a panel beside the page where a person asks about what they are looking at, opened by Ask, at the page's top right.

Status: beta

## Anatomy

1. **Launcher**: a button that reads "Ask", with the Agent mark before the word. Under a pointer it is a 32px button at the page's top right, level with the page's name (`words`). Under a finger it is a 36px pill, first in the top bar's tools; under 380px wide the word stands alone.
2. **Panel**: a third column of the shell — an `aside` named "Assistant", on the ground with a `line` edge, as the rail is. Below 1024px the same panel is a modal dialog (the sheet) instead.
3. **Head**: 56px; the Agent mark, "Assistant" (`t-card`), "Clear" and "Close" (small ghost buttons, an icon and the word; named "Clear conversation" and "Close assistant", which begin with the words shown). Clear is there only while there is a message to clear.
4. **Thread**: the messages in order, scrolling inside the panel, kept at the newest. A question asked on another page than the one before it carries a quiet "On <page>" caption above its bubble. Once an answer has come, the page's questions not asked yet stand under it, under "More to ask about this page". A change the assistant wants to make is a Proposal card in the message. A failed turn shows a critical Banner with Retry under the thread.
5. **Composer**: a Textarea (grows to six rows) and Send (primary, icon only), on a `line` top edge.

## Composition

Agent mark, Textarea, Button, Spinner, Banner, Proposal, Prose. The conversation and the open state live in the shell, so the thread survives navigation.

## Variants

One. Width `assistant-width` (400px). Messages: a person's in a `fill-hover` bubble, `ink`, right-aligned; the assistant's is markdown read by `Prose` at `sm`, `ink-2`, on the panel's ground at the start of the line, with "Assistant" said to a screen reader and not drawn, in a block marked `data-assistant-text` — a reply may be a paragraph, a list, a table or a code block, so a check reads that handle rather than guessing which element the text landed in. The person's own message is plain text, as typed. All type is `t-small`.

## Sizes

Head 56px, composer padding 12px above and below and 16px at the sides, thread padding 16px, message gap 16px. Launcher 32px high and 76px wide under a pointer, 36px high under a finger, where the `hit` class gives 44px.

## States

| State | Look |
|---|---|
| Closed | Nothing renders; the launcher is `aria-expanded="false"` |
| Open, empty | Under "Questions to start with", one bordered `surface` button per question, full width, at most five: the ones the page's cards ask (Ask about), then the ones its view shares (`SharedContext.questions`). Pressing one sends it as the person's own. A page that offers none shows one sentence of help instead, `ink-3`, centred |
| Open, thread | Messages; the thread follows the newest |
| Thread, several pages | A question is captioned with the page it was asked on ("On Members") where that page is not the last one's |
| Error | A critical alert with what happened and Retry; the thread stays |
| Signed in as someone else | The thread is cleared and the alert says so: "You are signed in as someone else now, so the earlier conversation was cleared. Ask again.", with no Retry |
| Cleared | Back to the empty state, and a reply still arriving is stopped. Clear conversation goes with the thread, so it is absent while there is none, and focus moves to the composer |
| Waiting | Until the first words arrive, the thread ends with a Spinner and "Working on an answer" in `ink-3` (the Spinner is the status, so it is announced once); Send is disabled until the answer ends |
| Change waiting | A Proposal with Approve and Dismiss ("Approve and remove" for a removal) |
| Change applied, failed, dismissed or expired | The Proposal shows its state with no buttons; expired shows its reason |
| Send disabled | 45% opacity, while the text is empty |

From 1024px the column travels with the page's edge as the page narrows or widens, over `dur-enter` (Motion, and the Shell's Behaviour). The sheet appears at once and its scrim fades. Under a pointer the launcher's states ease `color`, `background-color` and `border-color` with `--dur-hover`; under a finger they change at once. A press takes either form down 1px.

## Behaviour

- The launcher opens and closes the panel; Close assistant and Escape close it (not the Escape that cancels an input method's composition). Opening the column puts focus on it, and closing it puts focus back on the launcher, unless the person has moved to something else. The conversation is kept, and so is a message typed and not sent.
- Approve and Dismiss answer the waiting change; once the answer arrives the assistant continues on its own, and the page refreshes once after a change applies.
- Queries never draw a card; a mutation with no preview draws nothing.
- The thread lasts: it is kept in this browser's local storage under `<slug>.assistant`, the last 100 messages, until Clear conversation removes it. One thread serves the whole console and is sent nowhere but the assistant route.
- The thread is one person's, for the tenant they act for. `AssistantScope` (`scope.tsx`), around the shell in the dashboard layout, hands the panel that scope (`<tenant>/<subject>`); the thread is stored with it, and a change of either (another sign-in, View as, another tenant) starts an empty thread and removes the earlier one, on the first console page, before any panel opens. Each request names the scope; a route that now answers someone else refuses with 409, and the panel clears the thread and says why, with no Retry, then refreshes the route (`router.refresh()`): the layout resolves the scope of whoever is signed in now, and the next question is asked as them. The console records the scope it last loaded for (`loadThread` and `dropThread` write it beside the thread), and a tab writes only while that is its own scope (`saveThread`) and removes only a thread of its own scope (`forgetThread`), so a tab left open for the earlier person, whenever its reply lands, never replaces or deletes the thread the person now signed in stored from another tab; signing out removes it whoever's it is (`clearThread`). A shell rendered without `AssistantScope`, as a preview, keeps its thread under no scope.
- It loads after the page is on screen. A change that was waiting when the page closed or reloaded comes back expired: "The page was reloaded before anyone approved it." Sending a new message while one is waiting expires it: "You moved on before approving it." A change approved but reloaded before its result arrived comes back expired too, so it never runs again: "The page was reloaded before the change finished. Check the page to see whether it applied."
- If storage is full the newer half is kept; if storage is unavailable the thread lasts for the visit only.
- Each question is sent with the page it was asked on, and keeps that label when asked on another page later.
- Retry asks for the answer again.
- Enter sends; Shift+Enter adds a line.
- On send the browser reads the page: `path`, the page's title (the route's declared `document.title`, or the `h1` in the scroll region for a route that declares none), the shared context its view published (`context`, from `useShareView`) and the text of the scroll region, and sends them with the messages to `/api/assistant`. A node marked `data-assistant="omit"` is left out of that text (`pageText` in `page-text.ts`): it is taken out of the layout for the one read and put back as it was. A value shown once, such as a newly issued key's secret or a one-time link, is drawn so marked, or outside the scroll region (a `Dialog` portals to the document's body), so a question asked while it is on screen never sends it.
- When the assistant is off for the request, the shell renders no launcher and no panel, not even hidden markup: under a pointer nothing stands in the launcher's place, in the top bar its place from 1024px is an empty, inert `data-assistant-slot`, and the panel's place is empty, because the column mounts only for an assistant that is on and has been opened.

## Surfaces

- **Console**: from 1024px a third column of the shell at `--assistant-width`; the page narrows by that much.
- **Mobile** (under 1024px): the same panel as a sheet fixed to the right edge over the page, at most the viewport less 48px; below 640px (`sm`) the whole width, since a strip of cut page words beside it reads as nothing. Over the page it is a modal dialog on the `Dialog` primitives: named "Assistant", `aria-modal`, the page behind hidden from assistive technology, Tab held inside, and the scrim or Escape closing it.

The two shapes are drawn by CSS breakpoints. The one thing the panel reads in script is a `matchMedia` query for the same breakpoint, because a media query cannot come from CSS and the two shapes are not the same thing to a browser: the sheet must be modal and the column must not be. It is a media query, never a measurement of the window.
- **Embed**: not applicable; the host is the assistant.

## Agents

This is the agent's seat in the product. It reads the page the person is on and answers; it changes nothing without a person: every mutation arrives as a Proposal in the thread. The Agent mark in the head and on the launcher says whose words the replies are. It reads none of what a page marks `data-assistant="omit"`, and none of another person's or tenant's thread.

## Accessibility

- The launcher is a button named "Ask" with `aria-expanded`; the panel is a complementary landmark named "Assistant" from 1024px, and a modal dialog named "Assistant" below it.
- The composer's textbox is named "Message"; Send and Close assistant are named buttons.
- Escape closes. Contrast follows Textarea, Button and the ground.

## Content

- Empty: "Ask about this page: what a figure means, or why it moved."
- Placeholder: "Ask about this page".
- Page label: "On <page title>", for example "On API keys".
- Questions: "Questions to start with", and "More to ask about this page" under an answer.
- Clear: "Clear conversation". Error: what happened and what to do, in one line, with "Retry"; for example "The assistant could not reach its provider. Try again."

## Do and do not

- Do keep the panel quiet: one column of text.
- Do not render it, hidden or not, when the assistant is off.
- Do not measure the window to choose column or sheet: the breakpoint is CSS, and the one media query the panel reads is for what the sheet is to assistive technology.

## Implementation

```tsx
<AppShell rail={<Rail />} assistant={connection().then(() => assistantConfig(process.env) !== null)}>…</AppShell>
```

The layout does not await it: `connection()` makes the choice per request, and the shell resolves the promise with `use()` inside three small `<Suspense>` boundaries, one for the launcher's place in the top bar, one for Ask at the page's top right and one for the column, so the request never blocks the frame and the page around them prerenders. Only the boolean reaches the browser.

**The launcher is its own module** (`launcher.tsx`), and the shell imports it and the panel as two dynamic chunks. That
is not tidiness: this file pulls in `useChat`, the AI SDK's client and zod schemas, `react-markdown`, `remark-gfm` and
`micromark` — 448 KB in one adopter's build (issue #7) — and the launcher is the only part of the assistant a page
draws while the panel is closed. The shell therefore mounts `AssistantColumn` the first time somebody opens the panel,
and keeps it mounted after that so the thread survives closing and reopening. `scripts/assistant.ts` measures the split:
it lists the page's scripts with the panel closed, opens it, and fails when opening it fetched nothing new.

The shell draws both parts, so a product passes neither. For a preview or a frame of your own: `AssistantLauncher` takes `open`, `onClick`, `onIntent` (called when a press is likely) and `words` (the form under a pointer); `AssistantPanel` takes `messages`, `busy`, `onSend`, `onClose`, `onDecide`, `onClear`, `error`, `onRetry`, `questions`, `draft`, `onDraft`, `inline` and `className`; `AssistantColumn` is the panel with its thread, given `open`, `onClose`, `ask` and `onAsked`.
