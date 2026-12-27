# Text roles

Text roles are the fourteen jobs a line of text can do, each one class, from the poster-sized display line to the tabular figure in a column.

Status: beta

## Anatomy

| Role | Class | Size | Under a pointer | Weight · tracking · leading | Use |
|---|---|---|---|---|---|
| Display | `t-display` | `text-display` 52–104px | 56px | 600 · −0.035em · 0.96 | Sign-in, not found, the Atlas front door |
| Page | `t-page` | `text-page` 36–56px | 28px on 36px | 600 · −0.035em (−0.02em under a pointer) · 1.02 | The page's name: one per screen |
| Hero | `t-hero` | `text-hero` 52–80px | 46px on 52px | 600 · −0.035em (−0.03em) · 0.95 | The figure in a Featured metric and on the Tile |
| Section | `t-section` | `text-xl` 24–32px | 20px on 26px | 600 · −0.022em (−0.012em) · 1.3 | A heading inside a page, a dialog's title |
| Figure | `t-figure` | `text-2xl` 32–42px | 20px on 28px | 600 · −0.03em (−0.015em) · 1 | A Metric tile's number |
| Card | `t-card` | `text-md` 16px | 16px on 20px | 600 · −0.012em · 1.3 | A card's title |
| Lead | `t-lead` | `text-md` 16px | 14px on 24px | 400 · `ink-2` · 1.6 | An opening paragraph on a standalone page |
| Body | `t-body` | `text-base` 14px | 14px on 22px | 400 · 1.55 | Running text; the inherited size |
| Small | `t-small` | `text-sm` 13px | 13px on 20px | 400 · 1.5 | Secondary copy, table cells |
| Caption | `t-caption` | `text-xs` 12px | 12px on 18px | 400 · `ink-3` · 1.45 | Meta lines, notes under charts |
| Kicker | `t-kicker` | `text-xs` 12px | 12px on 16px | 500 · `ink-3`, as written | Where a title sits: "Meridian · Production" |
| Eyebrow | `t-eyebrow` | `text-xs` 12px | 12px on 16px | 500 · `ink-3`, as written | Group labels, a readout's date, axis names |
| Mono | `t-mono` | `text-sm` 13px, the sans (Sora) with tabular figures | 13px on 20px | 0 · 1.55 | Identifiers, keys, routes, hashes |
| Number | `t-num` | inherited | inherited | tabular, lining | Any column of numbers |

The large sizes are fluid (`clamp()` on the viewport width) on a phone, a tablet and in an embed. Under a pointer they are one fixed ladder, 12, 13, 14, 16, 20, 28 and 46px, with the display line alone over it at 56px, so a page's one conclusion is the only large figure on it. Every line is a whole number of pixels high.

## Figures

Inside `t-figure` and `t-hero` the figure is one style: its currency sign (`.unit.pre`), its cents (`.frac`) and its unit (`.unit`: %, ms, K, M) are the same size and ink as its digits. "$298.43", "2.9M", "0.90%" and "294ms" are each read as one figure.

## Behaviour

- Headings balance their lines; paragraphs avoid a lone last word.
- Never shrink type to make it fit: cut words, or let a title wrap.

## Surfaces

- **Console**: as specified.
- **Mobile**: the fluid sizes reach their floor (page 36px, hero 52px, display 52px).
- **Embed**: the host's `--font-sans` replaces Sora when it sends one; sizes and roles hold.

## Agents

Not applicable.

## Accessibility

- Contrast (dark): `ink` 17:1 on surface, `ink-2` 7.9:1, `ink-3` 6.3:1; light `ink-3` at least 4.7:1. Every role clears 4.5:1 on every plane in both themes.
- The weights are the look's, in `tokens/look.tokens.json`: `weight-title` and `weight-card` 600 for names, `weight-figure` 600 for figures, `weight-label` 500, and running text 400. `track-title` and `track-figure` are added to each role's own letter spacing. No others; never a weight below 400 on a dark ground.

## Content

- Kickers say where you are, never what to do. A page's name is a noun, and on a page that leads with figures the line under it is a sentence that states them; a dialog's is a verb ("Rotate key").

## Do and do not

- Do use the role for the job, even when two roles share a size.
- Do not add a size or a weight; reach for the role that does the job.
- Do not set `ink-3` (a caption) on an accent wash (`accent-tint`): it falls to 4.45:1 in light. Use `ink-2`, or `accent-ink` for the accent's own words.

## Implementation

`src/styles/base.css`. Sizes are also Tailwind utilities (`text-page`, `text-hero`, `text-2xs` …) for the rare case a role class does not fit.

`keepHyphenated` (`@/components/base/text-roles`) holds a hyphenated identifier on one line wherever a sentence names a region, a key or a route, since a break after its hyphen reads as two words. The Banner, the Toast and the Incident card pass their text through it.

```tsx
import { keepHyphenated } from '@/components/base/text-roles';

<p>{keepHyphenated('Traffic is shifting to eu-central-1.')}</p>
```
