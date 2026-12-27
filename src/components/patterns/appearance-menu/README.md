# Appearance menu

The appearance menu lets a person choose the theme, the accent and the density, applies the choice at once, and keeps it on this device.

Status: beta

## Anatomy

1. **Trigger**: an icon button (sliders icon), 32px, or 44px in the phone bar's More sheet.
2. **Theme**: a radio group: System, Light, Dark, each with its icon, the choice checked in `accent`.
3. **Accent**: one menu radio row per preset and the product's own accent when it is not a preset (`ACCENTS`), with a swatch, its name and the chosen check.
4. **Density**: a radio group: Comfortable, Compact.

## Composition

Menu (`surface-raised`, `radius-lg`, `shadow-overlay`, 240px), its labels and separators, reading and writing `usePreferences()`.

## States

| Part | Rest | Hover | Chosen | Focus |
|---|---|---|---|---|
| Trigger | `ink-3` | `fill-hover`, `ink` | open: `fill-active`, `ink` | 2px `accent` outline |
| Radio row | `ink` | `fill-hover` | check in `accent` | highlighted |

The menu floats in over `dur-enter`; the page re-themes at once (no transition on colour tokens, so nothing flashes half-changed).

## Behaviour

- A choice applies immediately: `data-theme`, `data-accent` and `data-density` on `<html>`, stored in `localStorage` as `<slug>.preferences` (`STORAGE_KEY`).
- A script in `<head>` applies the stored choice before the first paint, so a reload never flashes the other theme.
- System removes `data-theme`, so the operating system decides; dark is the default when it states nothing.

## Surfaces

- **Console**: not in the frame. How the console looks is set in Settings, and the Command palette offers the themes. A product may place the menu where it wants it.
- **Mobile**: in the account row of the phone bar's More sheet; it opens upward.
- **Embed**: absent. The host decides the theme; the accent is the product's.

## Agents

Not applicable: appearance is the person's own choice.

## Accessibility

- The trigger is named "Appearance". Theme, accent and density use menu radio groups with `aria-checked`.
- Every choice participates in the menu's arrow-key, Home/End and typeahead navigation; Tab is not a way between menu items.
- A check and a name, not colour alone, identify the chosen accent.

## Content

- Name presets by what they look like (Indigo, Azurite, Verdigris, Cobalt violet, Ink), never by a brand.

## Do and do not

- Do keep it to these three choices. Anything else belongs in Settings.
- Do not offer an accent a product's brand cannot carry; remove presets in `src/lib/preferences.ts` instead.

## Implementation

```tsx
import { AppearanceMenu } from '@/components/patterns/appearance-menu';

<AppearanceMenu />
```

Props: `className`, on the trigger.
