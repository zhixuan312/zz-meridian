# Button

A button starts one action; each view has at most one primary button, and every other action is secondary or ghost.

Status: beta

## Anatomy

1. **Container**: the hit area. Secondary has a 1px `line-strong` border; primary is one flat fill; ghost has neither until the pointer is on it. No button casts a shadow in this look: `shadow-control` and `shadow-accent` are `none`.
2. **Icon** (optional): 16px (14px small, 18px large) before the label, `currentColor`.
3. **Label**: one to three words that say exactly what happens: "Create key", "Export", "Revoke key".
4. **Trailing icon** (optional): an arrow on actions that move forward; it slides 2px right on hover.

## Variants

| Variant | Use | Fill | Border | Label |
|---|---|---|---|---|
| Primary | The one main action of a view | `accent-fill`, the pigment | none | `on-fill` |
| Secondary (default) | Any other action | `surface` | `line-strong` | `ink` |
| Ghost | A low-emphasis action beside another: Cancel, a toolbar action | transparent | none | `ink-2` |

## Sizes

| Size | Height | Padding | Label | Icon | Radius |
|---|---|---|---|---|---|
| sm | `control-sm` 32px (28 under a pointer and compact) | 10px | `text-sm` 13px | 14px | `radius-md` 10px |
| md (default) | `control-md` 38px (32 under a pointer and compact) | 14px | `text-sm` 13px | 16px | `radius-md` 10px |
| lg | `control-lg` 46px (36 under a pointer, 38 compact) | 20px | `text-base` 14px | 18px | `radius-lg` 16px |

Label weight `weight-medium` 500 at every size; icon to label `space-1-5` 6px (sm) or `space-2` 8px. Labels never wrap and never truncate; a label that does not fit is shortened in the copy.

## States

| State | Primary | Secondary | Ghost |
|---|---|---|---|
| Rest | as above | as above | as above |
| Hover | 6% darker (`brightness-[0.94]`) over `dur-hover`; the fill is a gradient image, so a colour change would not show through it | fill `surface-sunk`, border `line-control` at 40% | fill `fill-hover`, label `ink` |
| Pressed | 1px down, over `dur-press` | same | same |
| Focus (keyboard) | 2px `accent` outline, 2px offset | same | same |
| Busy | a Spinner takes the icon's place, at this button's own step (14, 16 or 18px); the colour stays, because the control is working and not unavailable; `aria-busy` is the announcement, the pointer is `progress`, and it stays focusable (`aria-disabled`, not `disabled`) | same | same |
| Disabled | 45% opacity, no pointer events | same | same |

Colour and border change over `dur-hover` 160ms; the trailing arrow moves over `dur-hover` with `ease-out`. Under reduced motion nothing moves; colours change at once.

## Behaviour

- Runs its action on click, Enter or Space. As a link (`asChild` around an `<a>`), it navigates and keeps the look.
- A disabled button says why nearby in text; greying out is never the only explanation.
- Disabled `asChild` links announce `aria-disabled`, leave the tab order, and block navigation and the child's handlers. Busy links remain focusable but block activation too; neither a child's handler nor native attributes can override those states.
- A server component may render it: `<Button disabled>` and `<Button busy>` carry no press handler there, so a page whose control is unavailable at one state still renders. `disabled` on a native button and `pointer-events-none` on an `asChild` child block the press instead; the handler is added on the client.
- Busy is for actions that take more than 300ms. It ignores presses (a submit's too) and keeps its place in the tab order, so a focused button that turns busy, a Retry whose read something else started, keeps the keyboard where it was; and a button that carries an icon keeps its width exactly, since the spinner is that button's own icon size. A button with no icon gains the slot, so it widens by one icon and the gap beside it: give an action that goes busy an `icon` if its width must not move.

## Surfaces

- **Console**: as specified.
- **Mobile**: the main action of a sheet or a standalone screen is `lg` and `block`, so it is a 44px target across the width.
- **Embed**: the same sizes; a button calls a tool or posts a message through the host, never navigates the frame. An action that destroys is not offered inline: the embed links to the console instead.

## Agents

Not applicable: a button is how a person acts. When an agent proposes an action, the person's Approve button lives in a Proposal.

## Accessibility

- Contrast (light, meridian): `on-fill` on `accent-fill` 5.70:1 at both ends; `on-accent` on `accent-hover` 7.38:1; secondary label 18.54:1. All five accents hold 4.5:1 in both themes (`pnpm contrast`).
- Every size meets the 24px minimum target. On a touch screen each answers in 44px around itself (`hit`), whatever its height.
- An icon-only action uses an Icon button with an `aria-label`, not Button.

## Content

- Verb first, sentence case: "Create key", "Export CSV", "Revoke key". Not "Submit", "OK" or "Click here".
- The same name through the flow: the button that says "Revoke key" leads to a toast that says "Key revoked".

## Do and do not

- Do keep one primary per view; make the second action secondary or ghost.
- Do put Cancel (ghost) before the primary, the primary last in reading order.
- Do name an action that destroys by its verb and ask first in a Dialog ("Revoke key"); an action that can be undone runs at once and offers Undo in the toast.
- Do not colour a button with a status hue to decorate it.

## Implementation

```tsx
import { Button } from '@/components/ui/button';

<Button variant="primary" icon={<Plus />}>Create key</Button>
<Button asChild><Link href="/requests">View requests</Link></Button>
```

Props: `variant` (`primary` | `secondary` | `ghost`), `size` (`sm` | `md` | `lg`), `icon`, `trailing`, `busy`, `block`, `asChild`, and every native button attribute.

The frame, variant and size roles compile into shared CSS. Caller utilities remain in the later utilities layer and can override those roles without repeating the variant's full class list in each rendered button and client chunk.
