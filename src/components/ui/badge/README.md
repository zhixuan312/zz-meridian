# Badge

A badge is a short label for a state or a category, drawn as the look's word `tag` says, on a soft tint of its tone; a status badge always says its state in words, and the colour only repeats it.

Status: beta

## Anatomy

1. **Container**: a tag (`radius-tag`, a pill in this look), 22px tall, 8px horizontal padding, on the tone's ground.
2. **Dot** (optional): a 6px circle in the tone's fill colour, 6px before the word.
3. **Label**: one or two words, `text-xs` 12px, `weight-label` 500.

## Variants

| Tone | Means | Ground | Label | Dot |
|---|---|---|---|---|
| Neutral (default) | A category without judgement: a plan, a draft | `fill-track` | `ink-2` | `ink-3` |
| Accent | News: new, invited, live in the product's own sense | `info-tint` | `info-ink` | `info` |
| Positive | Good: operational, healthy, paid | `positive-tint` | `positive-ink` | `positive` |
| Warning | Needs attention: degraded, near a limit | `warning-tint` | `warning-ink` | `warning` |
| Critical | Bad: failing, outage, past due | `critical-tint` | `critical-ink` | `critical` |

The accent tone is drawn in `info`, which is the accent in this look; a brand whose own colour reads as an alarm sets another.

**How a state is drawn** is one word of the look, `tag` in `tokens/look.tokens.json`: `quiet`, `outlined` (every state is a tag with a 1px edge in its own hue and no dot) or `filled` (the same with no edge). The rest of this section is `quiet`, this look's.

What is normal is quiet. `well` is a state that is as it should be ("Active", "200 OK"): it is drawn as `neutral` is while the look's word `tag` is `quiet`, and as `positive` is where a brand draws every state as a tag. `positive` is the grey of `ink-3` and `positive-tint` is transparent, so only accent, warning and critical draw a tinted pill. Under a pointer a neutral or a positive badge has no ground and no side padding: it is its dot and its word in `ink-2`, regular weight, on the column's own edge.

## Sizes

One size: 22px tall, `text-xs`, gap 6px. In a dense table it sits on the row's centre line.

## States

A badge is not interactive: it has no hover, focus or pressed state. When a badge must open something (a filter), use a Button or a Segmented option instead.

## Behaviour

Static. A badge whose state is live (updating) takes a dot; the pulse belongs to Status dot's `live`, not to the badge.

## Surfaces

Same on every surface: a badge is sized in text, and its colours carry meaning, so they never bridge to the host's colours on the embed.

## Agents

Not applicable.

## Accessibility

- Contrast on a card (light, meridian): `positive-ink` on `positive-tint` 7.09:1, `warning-ink` on `warning-tint` 5.48:1, `critical-ink` on `critical-tint` 5.74:1, `info-ink` on `info-tint` 5.14:1, and a neutral badge's `ink-2` on `fill-track` 6.14:1. Every tone holds 4.5:1 in both themes.
- Colour is never the only signal: the word states the state.

## Content

- One or two words, sentence case: "Operational", "Rate limited", "Past due". Not "OK" or "Error!".
- A status code goes beside the badge, not inside it, so the column aligns: `503` then "Server error".

## Do and do not

- Do use status tones only for status; a plan or a region is neutral.
- Do not put more than two badges on one row of a table.
- Do not use a badge as a button.

## Implementation

```tsx
import { Badge } from '@/components/ui/badge';

<Badge tone="warning" dot>Degraded</Badge>
```

Props: `tone` (`neutral` | `well` | `accent` | `positive` | `warning` | `critical`), `dot`, span attributes. The `Tone` type is shared by Status dot and Progress. The drawing is one class, `.tag`, in `src/styles/base.css`.
