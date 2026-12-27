# Tooltip

A tooltip gives a short explanation of a control or a figure under the pointer or on keyboard focus; it is the inverse of the page so it reads as a point of focus, and it never holds an action, and a tooltip on hover is never the only place a fact lives.

Status: beta

## Anatomy

1. **Body**: `surface-inverse`, `radius-sm` 8px, padding 6px by 8px, `shadow-overlay`, at most 256px wide.
2. **Text**: `text-xs` 12px, `ink-inverse`, line height 1.3.

## A part's description

A card, a Metric tile and a figure of a Featured metric's foot show their description behind their title (`DescribedTitle`, `described-title.tsx`), in the same panel. It is not a tooltip: hover and focus open nothing.

| State | Spec |
|---|---|
| Rest | the title as it would be without a description: same face, size, weight, colour and cut; nothing is drawn for the words |
| Pointer on it | the pointer cursor and an underline; no icon and no dot |
| Focus | the system's focus ring round the title |
| Open | after a press (pointer, finger, Enter or Space): the panel above the title, flipped where there is no room; the title says `aria-expanded="true"` |
| Closed again | a second press, Escape, a press elsewhere or focus leaving the title |

The words are on a press and, where the assistant is on, in the page's context. A part with no description has a plain title and no button. The title is never inside a link. The target is 24px under a pointer and 44px under a finger (`.hit`).

## Variants

| Variant | Use |
|---|---|
| Label | Names an icon-only control: "Copy request ID" |
| Explanation | One or two sentences on what a figure counts: "95 of every 100 requests finished faster than this." |

## Sizes

One size; it wraps at 256px. Offset 6px from its trigger; it flips side and stays 8px from the window's edge.

## States

| State | Spec |
|---|---|
| Closed | not rendered |
| Opening | after 300ms of hover, at once on keyboard focus; then 120ms between neighbouring triggers. One that waited its delay enters with `m-pop` over `dur-enter`; one that opens at once, on keyboard focus or beside a neighbour, is drawn with no entrance |
| Open | as above |
| Closing | on pointer leave, blur, Escape or a press; fades over `dur-exit` 140ms |

## Behaviour

- Hover and focus open it; Escape or a press outside closes it.
- `toggle` is for a trigger whose only job is the explanation, such as a quiet icon beside a field: a press or a tap opens and closes it, so the explanation reads on touch, where nothing hovers. Use it where a title cannot hold the words: a part with a title takes them behind that title (above). Never set it on a trigger that does something else (a button, a link): the press would open the tooltip instead.
- It is never interactive: no links, no buttons inside.

## Surfaces

- **Console**: as specified.
- **Mobile**: rare; anything a person needs must also be on the page.
- **Embed**: the same, inside the frame. The host never draws it.

## Agents

Not applicable.

## Accessibility

- Contrast (light): `ink-inverse` on `surface-inverse` 17.0:1; both themes hold above 4.5:1.
- The trigger is described by the tooltip (`aria-describedby`); an icon-only trigger still needs its own `aria-label`.

## Content

A label in two to four words; an explanation in one sentence, ending with a full stop.

## Do and do not

- Do keep the definition of a metric visible too (as a hint line) when people need it to read the number.
- Do not wrap a part's title in a tooltip for its description: pass the description to the part.
- Do not put a link or an action in a tooltip; use a Popover or a Menu.
- Do not repeat the trigger's visible label.

## Implementation

```tsx
import { Copy } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { Tooltip } from '@/components/ui/tooltip';

<Tooltip content="Copy request ID"><IconButton label="Copy request ID" icon={<Copy />} /></Tooltip>
```

Props: `content`, `side` (`top` | `right` | `bottom` | `left`), `toggle`, `className`. `DescribedTitle` takes `description`, `clip` (classes that cut the title) and the title as children; `DescribedHeading` is the `h2` a card's head puts it in, which leaves a title that is not plain text as given. The app's Providers mount the shared Tooltip provider (300ms delay).
