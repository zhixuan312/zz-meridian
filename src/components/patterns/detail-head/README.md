# Detail head

A record's masthead: the way back to its list, its name or ID with its state, the facts that identify it, and its actions. It fills a PageFrame's own masthead, so a detail page keeps the one condensing head every page has.

Status: beta

## Anatomy

1. **Kicker**: an arrow and the parent list ("← Requests"), a link, in the kicker style (`t-kicker`). In a PageFrame it is drawn under a finger from 1024px; under a pointer the rail marks the list, and below 1024px the top bar carries the way back.
2. **Name**: the record's name at page-title size, or its ID (`mono`): at the same size under a pointer, at 60% of it elsewhere.
3. **State**: a Badge with a dot beside the name ("503 Unavailable", "Active").
4. **Facts**: three to five identifying facts under the name, separated by dots: the endpoint, the latency, the customer, when. A wrapped line never starts or ends on a dot.
5. **Actions**: a secondary "More actions" icon button (a menu, destructive items last after a separator), and the one main action passed to PageFrame as `primary`. On a phone the primary ends the head of the page's list, or floats above the bar's right end where there is none, while the menu stays in the masthead.

## Variants

| Variant | Use |
|---|---|
| `detailHead()` into a PageFrame | A console page about a record whose head needs no data to be a sentence, as a request's |
| `DetailHead` block | An embed view or a sheet, where there is no PageFrame |
| `compact` block | Inside an inline embed: a section-sized title and small facts |

## Sizes

The name is `text-page` (28px under a pointer, clamp 36 to 56px elsewhere); outside the pointer grammar an ID is 60% of it. In a PageFrame the facts are the head's one line, `text-base` 14px in `ink-2`; in the block they are `t-lead`. Actions are `control-md`. The compact block uses `t-section` and `text-sm`.

## States

| State | What changes |
|---|---|
| Rest | As above |
| Scrolled | The PageFrame top bar shows the name small; the facts and actions scroll away with the masthead |
| Phone | The head passes `back` to PageFrame (the parent list), a short name for the top line, the state for the line under it, and the primary action to its place on a phone; the facts stand in the masthead, over the actions |
| A failing record | Its state Badge is `critical`, and Replay (or the fix) becomes the primary action |

## Behaviour

- The kicker and the back link open the list at `parent.href`, as the page wrote it; only the browser's own Back returns to the list's last address (filters, page).
- Menu items run on select; a destructive one asks for confirmation on its own page or in a Dialog, never from the menu alone.

## Surfaces

- **Console**: as specified.
- **Mobile**: the top bar carries the back link, the name and the state; the facts wrap in the masthead, with the secondary actions under them; the primary leaves for the list's head or the bar's end.
- **Embed**: the `compact` block, without the menu; Open in the console replaces the actions.

## Agents

The facts are the record's identity in words, which is also what the view shares with the model (`useShareView`). An agent never acts from the head; a change it wants is a Proposal.

## Composition

Badge, Icon button, Menu and Buttons, laid into PageFrame's `back`, `short`, `status`, `kicker`, `title`, `description`, `actions` and `primary`.

## Accessibility

- The name is the page's `h1`; the state Badge is inside it, so it is read with the name.
- The menu trigger is named "More actions"; the phone back link is named "Back to <list>".

## Content

- Name a record by what a person calls it; fall back to its ID only when it has no name.
- Facts are values, not labels: "2.1s", not "Latency: 2.1s".

## Do and do not

- Do keep one primary action, and only when the record needs one (Replay for a failed request).
- Do not repeat in the facts what the cards below already show in full.

## Implementation

```tsx
import { detailHead } from '@/components/patterns/detail-head';

<PageFrame
  {...detailHead({
    parent: { label: 'Requests', href: '/requests' },
    name: r.id,
    mono: true,
    status: { tone: 'critical', label: '503 Unavailable' },
    facts: ['POST /v1/messages', '2.1s', 'Parallax AI', '1 h ago'],
    primary: <Button variant="primary" icon={<RotateCw />}>Replay</Button>,
    more: [{ label: 'Copy request ID', onSelect: copy }, { label: 'Block this key', tone: 'critical', onSelect: block }],
  })}
>
```

Props of both: `parent`, `name`, `mono`, `status`, `facts`, `actions` (secondary actions drawn beside the menu), `primary`, `more`. `DetailHead` also takes `compact` and `className`.
