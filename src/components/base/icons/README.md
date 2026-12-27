# Icons

Icons are Lucide line icons in `currentColor`, at Lucide's own stroke of 2 unless a part sets another, at the sizes below; they decorate, and the control beside them always carries the name.

Status: beta

## Anatomy

1. **Glyph**: a Lucide icon at Lucide's own stroke of 2. Some parts set their own: 1.75 for a place's icon in the side bar and in the phone's bar, in the Search input and an Empty state, 2.25 for the check on a chosen option and a sorted column's arrow, 3 inside a Checkbox. It is coloured by its context (`ink-3` at rest in navigation, `ink` when current, or `accent-ink` under a finger, `currentColor` in buttons).

## Sizes

| Size | Use |
|---|---|
| 10px (`size-2.5`) | The Agent mark's sparkles in the assistant's launcher |
| 12px (`size-3`) | Marks inside a small part: a breadcrumb's separator, a checkbox's check, a sorted column's arrow |
| 14px (`size-3.5`) | Small buttons, tile heads, inline links |
| 16px (`size-4`) | The default: buttons, navigation, menus |
| 18px (`size-[18px]`) | Large buttons |
| 20px (`size-5`) | A centred Empty state's disc, the back link in the phone's top bar |
| 22px (`size-5.5`) | The phone bar's places |

## Behaviour

- An icon in a control inherits the control's colour and changes with it over `dur-hover`.
- A trailing arrow moves 2px on hover (see Button).

## Surfaces

Same on every surface.

## Agents

The Agent mark uses Lucide's sparkles; no other icon may suggest an agent.

## Accessibility

- Icons are `aria-hidden`. An icon-only control has an `aria-label` (Icon button requires it).

## Do and do not

- Do use one family. Never mix in filled icons or another set.
- Do not use an icon in place of a word a person needs to read.

## Implementation

```tsx
import { Download } from 'lucide-react';

<Button icon={<Download />}>Export</Button>
```
