# App mark

The app mark is the product's sign: a new project starts with Meridian's own logo in `public/logo.svg`, and a project changes it for its own with `app.logo` or `--logo`. With `app.logo` unset, the mark is the neutral one: an accent tile holding a trend crossed by the line that reads it.

Status: beta

## Anatomy

With `app.logo` set, the mark is that drawing, drawn at the requested size; `app.logoDark` is drawn in its place on a dark ground. Where a brand's logo is its wordmark, which a square cannot hold, the mark is `app.icon` with its corners cut. In a brand's look with no logo it is the first letter of the product's name, in the brand's face, on `pigment`: the neutral mark is a drawing of Meridian's. With `app.logo` unset, it is the neutral
mark:

1. **Tile**: a 24-unit square with a 6.5-unit radius, filled with `accent` and a soft sheen from the top.
2. **Trend**: a 1.7-unit `on-accent` polyline.
3. **Meridian**: a vertical line about 64% of the way across and a dot where it meets the trend.

## Sizes

| Size | Use |
|---|---|
| 20px | The Embed frame's head |
| 24px (default) | A small header of your own |
| 28px | The head of a page that stands alone: sign-in, not found |
| 32px | The sign in the rail (Lockup), the offline page |

## Behaviour

- The tile is the accent, so the mark follows a preset and its `on-accent`; a preset whose `on-accent` is dark draws the trend dark on a light tile.
- `app.logo` in `src/app.config.ts` sets the product's logo, replacing the neutral tile: a root-relative local SVG path such as `/logo.svg`, served from `public/`. It renders as an `<img>` at 20, 24, 28 or 32 pixels. A value that is not such a path (a URL, a relative path, another file type), or an unset `app.logo`, renders the neutral mark.

## Surfaces

- **Console**: in the rail's sign, and alone in the compact rail.
- **Mobile**: on the pages that stand alone; the phone's bar draws no mark.
- **Embed**: at 20px in the Embed frame's head, so a reader knows whose card this is.

## Agents

Not applicable.

## Accessibility

- Beside the visible product name it is decorative: the logo has an empty `alt`, the default mark is `aria-hidden`. Never announce the mark and the name twice.
- Standing alone, pass the product name as `label`: the logo takes it as `alt`, the default mark as `role="img"` with `aria-label`.

## Do and do not

- Do set `app.logo` for your logo, replacing Meridian's default `public/logo.svg`, and keep the four size steps.
- Do not stretch it, outline it, or set it on a fill that is the accent.

## Implementation

```tsx
import { AppMark } from '@/components/base/app-mark';

<AppMark size={28} />                  {/* beside the name */}
<AppMark size={32} label="Acme Ops" /> {/* on its own */}
```

Props: `size` (`20` | `24` | `28` | `32`), `label`, `className`.
