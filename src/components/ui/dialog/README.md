# Dialog

A dialog holds one task at a time over a dimmed page: confirm a destructive action, create a key, edit a short form. On phones it rises from the bottom as a sheet.

Status: beta

## Anatomy

1. **Scrim**: `scrim` over the page, dimming it; no blur, which cost a phone more than 100 ms on every open.
2. **Panel**: `surface-raised`, `radius-xl` 24px (16px under a pointer), `shadow-overlay`.
3. **Head**: title (`t-section`: 20px under a pointer, 24–32px elsewhere, `text-lg` on a phone), optional description (`t-small`, `ink-2`), one verb (`action`, only while there is something to do), close (32px ghost icon button). On a phone a grabber stands over it.
4. **Body**: the task; scrolls inside the panel when it is taller than the viewport, and fades at the edge it runs under.
5. **Footer** (optional): actions on a `surface-sunk` band, Cancel first, the primary last.

## Variants

| Variant | Use |
|---|---|
| Confirm | A destructive or irreversible action: says what will happen and what it touches; the primary button names the action. |
| Form | A short task with two to five fields. |
| Information | A longer explanation with one Close. Prefer a Sheet if the reader needs the page beside it. |

## Sizes

| Size | Width |
|---|---|
| sm | 400px |
| md (default) | 520px |
| lg | 720px |
| xl | 960px |

A table of up to six columns goes in an `xl` dialog. Past six columns, or when the reader needs the page beside it, the table goes on its own page.

Head padding 20px 24px 4px; body 12px 24px 24px; footer 14px 24px. Maximum height 720px or the viewport less 32px.

## States

| State | Spec |
|---|---|
| Opening | Scrim fades in; the panel rises 10px and scales from 98% over `dur-enter` 240ms `ease-out` |
| Closing | Fade and scale to 98% over 140ms |
| Error | A Banner (critical) at the top of the body says what failed; the fields keep their values |

## Behaviour

- Focus moves to the first field (or the close button) on open, is trapped inside, and returns to the trigger on close.
- Escape, the close button and the scrim close it. On a phone, pulling the grabber down past 96px closes it too; let go sooner, the sheet returns.
- A dialog whose task is on its way is `busy`: Escape, the scrim, the close button and the grabber do not close it, and `aria-busy` says so, until the action answers. Closing it would hide the answer to a request already sent, and invite a second one — a second record, on a create. A Cancel in the footer is the caller's to disable while the dialog is busy.
- Enter in a single-field form submits.

## Surfaces

- **Console**: centred.
- **Mobile**: under 640px it is a bottom sheet: full width, top corners rounded, safe-area padding, footer buttons stacked with the primary on top.
- **Embed**: in inline mode a dialog is not used; the task opens in the console. In fullscreen it behaves as on the console.

## Agents

When an agent proposes a write, it arrives as a Proposal on the page, not as a dialog; a person may open the proposal's details in a dialog. An agent never confirms a dialog.

## Accessibility

- Radix Dialog: `role="dialog"`, labelled by the title and described by the description; while it is open the rest of the page is `aria-hidden`.
- Title `ink` on `surface-raised` 18.54:1; description `ink-2` 7.09:1 (light, meridian).

## Content

- The title is the question or the task: "Revoke this key?", "Create API key".
- The description says the consequence in one sentence: "Requests signed with it will fail with 401 at once."
- The button that confirms repeats the verb: "Revoke key", never "OK" or "Yes".

## Do and do not

- Do use a dialog only when the task must interrupt; otherwise inline or a Sheet.
- Do not stack dialogs.
- Do not put a long form in a dialog; give it a page.

## Implementation

```tsx
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '@/components/ui/dialog';

<Dialog>
  <DialogTrigger asChild><Button>Revoke key</Button></DialogTrigger>
  <DialogContent title="Revoke this key?" description="Requests signed with it will fail with 401 at once." footer={<><DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose><Button variant="primary">Revoke key</Button></>}>
    …
  </DialogContent>
</Dialog>
```

Props of `DialogContent`: `title`, `description`, `action`, `footer`, `size` (`sm` | `md` | `lg` | `xl`), `busy`, and every Radix Dialog content prop. The panel classes are exported (`DIALOG_PANEL`, `DIALOG_HEAD`, `DIALOG_BODY`, `DIALOG_FOOT`) for static mocks.
