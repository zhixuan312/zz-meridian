# Install row

The Install row is the menu row that installs the dashboard as an app: "Install <App name>", gone once installed.

Status: beta

## Anatomy

1. **Row**: a 44px pressable row with the download icon and "Install <App name>".
2. **Sheet** (iPhone and Mac Safari): a small dialog titled "Install <App name>" with two numbered steps and a primary "Done" button. Chrome, Edge and Android get the browser's own install prompt instead.
3. **Prompt**: the browser's `beforeinstallprompt`, captured when the row's module loads, before any menu mounts the row, and never shown on its own.

## Composition

A button (or the browser's own install prompt) and the Dialog component for the two Safari sheets. It sits in the phone bar's More sheet and in the rail's workspace menu, below the links and above the account block. It takes an optional `label` for a product that wants its own words, and `className` for the menu's spacing.

## Data

- The row reads `app.name` for "Install <App name>". It never reads a session or a page.
- Installed means `display-mode: standalone`, iOS `navigator.standalone`, or the browser's `appinstalled` event. The row is absent when installed.
- Chrome, Edge and Android supply their own prompt through `beforeinstallprompt`; the row calls it on press. If the browser has not offered it, the row is absent there. iPhone and Mac Safari never offer it, so the row opens the two-step sheet instead.
- `preview` draws one static state for the Atlas: `row`, `ios`, `mac`, or `installed` (nothing). Products leave it unset.

## Variants

| Variant | When |
|---|---|
| Browser prompt | Chrome, Edge and Android: press opens the browser's install prompt |
| iPhone sheet | iPhone Safari: "1. Tap Share in Safari." then "2. Choose Add to Home Screen." |
| Mac Safari sheet | Mac Safari: "1. In Safari's menu bar, choose File." then "2. Choose Add to Dock." |

## Sizes

The row is 44px high with a 16px icon and 12px gaps. In the rail's menu it takes the menu's own row through `className`: 32px, 10px gaps. The sheet is Dialog `sm`.

## States

| State | What shows |
|---|---|
| Rest | Row, icon and label in `ink-2`, icon in `ink-3` |
| Hover | `fill-hover` behind, label in `ink` |
| Focus | 2px `accent` focus ring |
| Open | The browser's prompt or the device's sheet |
| Installed | The row is absent from both surfaces |

## Behaviour

- Pressing the row opens the browser's install prompt on Chrome, Edge and Android; accepting or dismissing hides the row, since a prompt is used once. After a dismissal it comes back when the browser offers another.
- Pressing it on iPhone or Mac Safari opens the two-step sheet; Done closes it. The app never opens a prompt by itself and never installs in the background.
- Once the app runs installed, the row does not render. A change of display mode or an `appinstalled` event hides it in place.

## Surfaces

- **Console**: in the rail's workspace menu, above Workspace settings and Sign out.
- **Mobile**: in the phone bar's More sheet, above the account row.
- **Embed**: absent; an embed lives inside a host, so it is never installed.

## Agents

Not applicable: installing is a person's choice in their browser.

## Accessibility

- The row is a button named "Install <App name>"; Tab reaches it, Enter and Space press it.
- The sheet is a modal dialog with a title "Install <App name>", two numbered text steps and a "Done" button; Escape, the scrim and Done close it, and focus returns to the row.
- Contrast: label `ink-2` on `surface-raised` 7.3:1 in dark, 7.1:1 in light; the icon `ink-3` 5.8:1 dark, 5.3:1 light.

## Content

- "Install <App name>", for example "Install Meridian".
- iPhone: "1. Tap Share in Safari." / "2. Choose Add to Home Screen."
- Mac Safari: "1. In Safari's menu bar, choose File." / "2. Choose Add to Dock."
- Button: "Done". Never say "Install now", "Get app" or interrupt with a banner.

## Do and do not

- Do hide the row once installed; it has no job there.
- Do open the browser's own prompt where it exists, and teach the two Safari steps where it does not.
- Do not prompt on page load, in a toast or over a task.

## Implementation

```tsx
import { InstallRow } from '@/components/patterns/install-row';

<InstallRow label={`Install ${app.name}`} className="mx-0 w-full" />
```

Props: `label`, `className`, and `preview` for the Atlas.
