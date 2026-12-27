# Sheet

A sheet is a panel that slides in from the right for work that needs the page beside it: a record's details from a list, a set of filters, an edit form. Under 640px it rises from the bottom.

Status: beta

## Anatomy

1. **Scrim**: `scrim` over the page.
2. **Panel**: `surface-raised`, a `line` edge on its left, `shadow-overlay`.
3. **Head**: title (`t-section`), optional description, close; a hairline under it. On a phone a grabber stands over it.
4. **Body**: scrolls inside the panel.
5. **Footer** (optional): actions on a `surface-sunk` band.

## Sizes

440px wide, the full height; at most the viewport less 48px. Head 20px 24px 16px; body 20px 24px; footer 14px 24px. On phones: full width, up to 88% of the height, top corners `radius-xl` 24px.

## States

| State | Spec |
|---|---|
| Opening | Slides in from the right edge over `dur-enter` 240ms `ease-out`; from the bottom on phones |
| Closing | Fades over `dur-exit` 140ms |
| Loading | The body shows Skeletons in the shape of what is coming |

## Behaviour

- Modal: focus moves in, is trapped, and returns to the trigger on close. Escape, the close button and the scrim close it; on a phone, so does pulling the grabber down past 96px.
- A sheet whose task is on its way is `busy`: none of those closes it, and `aria-busy` says so, until the action answers.
- Opening a sheet does not change the address. The sample's sheets hold forms, filters and the phone's More, and a request opens as its own page (`/requests/[id]`). A product that opens a record in a sheet may write the address itself, through `open` and `onOpenChange`, so it can be linked and the back button closes it.

## Surfaces

- **Console**: from the right.
- **Mobile**: from the bottom, full width, safe-area padding.
- **Embed**: not used inline; in fullscreen, as on the console.

## Agents

An agent does not open a sheet. It points a person at a record ("show me the slowest request") by its address, which opens the record's own page.

## Accessibility

- Radix Dialog: `role="dialog"`, labelled by the title; while it is open the rest of the page is `aria-hidden`.
- Title `ink` on `surface-raised` 18.54:1; description `ink-2` 7.09:1 (light, meridian).

## Content

- The title is the record's name: "POST /v1/messages"; the description its identity: "req_8f3k2m1x · 4 minutes ago".

## Do and do not

- Do use a sheet when the person will compare with what is behind it.
- Do not open a sheet from a sheet.

## Implementation

```tsx
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';

<Sheet>
  <SheetTrigger asChild><Button>Open request</Button></SheetTrigger>
  <SheetContent title="POST /v1/messages" description="req_8f3k2m1x" footer={<Button>Replay request</Button>}>…</SheetContent>
</Sheet>
```

Props of `SheetContent`: `title`, `description`, `footer`, `busy`, `className` and every Radix Dialog content prop.

The enter motion from the right is a starting style and a transform transition, not a keyframe, because the leave is a fade: `motion.css`'s `.sheet-in` runs both directions and would fight it. The phone's rise from the bottom does use the `m-sheet-up` keyframe, inline, for the same reason — the class beside it animates the close too.
