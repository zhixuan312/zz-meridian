# Tile

The Tile is what the product's overview opens on: one conclusion in the product's largest size, on the look's `tile`, the brand's pigment here, with the scale it comes from. A product has one; every other page leads with a card on paper.

Status: beta

## Anatomy

1. **Ground**: `tile`, `radius-xl` 24px (16px under a pointer), with the edge `tile-line` (none in this look) and the shade `shadow-tile`; all words on it are `on-tile`. In this look `tile` is `pigment` and `on-tile` is `on-pigment`.
2. **Kicker**: what is stated and over what time, `text-xs`.
3. **Conclusion**: one figure or short phrase in the hero role (`text-hero`), one line high.
4. **Sentence** (optional): one sentence, `text-base`.
5. **Facts** (optional): at most two, each a figure and what it counts.
6. **Scale** (optional): one pen stroke a value, oldest first, the last being now.
7. **Light**: the light of now, centred on the top of the last stroke.
8. **Under the scale**: its start, middle and end; then the legend, what one stroke is, with `now` at its end.

## Composition

The Tile is one component of its own and composes no card. The light is drawn in four layers from `src/components/patterns/tile/light.json`, 48px across. It is the look's `spark`, one gold here, lit toward white at its heart, the same in every theme and accent, and marks the current value of a scale and nothing else.

## Data

- `conclusion`, `sentence` and `facts` are written by the view's code from the period's figures; the Tile computes none of them.
- `scale.values` is one value a step. A stroke's height is its share of the largest value, never less than a twentieth; `null` or 0 is a dot on the baseline.
- `scale.labels` is three strings: start, middle, end.
- `scale.description` says the scale in a sentence, for a screen reader and an agent.

## Variants

| Variant | Use |
|---|---|
| Whole | Kicker, conclusion, sentence, facts and scale |
| No sentence, or no facts | The period has none to state |
| No scale | There is no series: the words stand alone |

## Sizes

| Part | Size |
|---|---|
| Padding | `card-pad` plus 1px at the sides; 20px above and below, 24px on a desk with a pointer |
| Wide (its own width from 48rem, 672px) | Words and scale side by side, 5 to 6, 48px apart, the scale on the words' foot; at least 172px high inside the padding |
| Narrow | The scale under the words, 24px apart; as high as its words and scale |
| Strokes | 96px tall at the largest, 4px wide |

The layout follows the Tile's own width, not the screen's.

## States

| State | What changes |
|---|---|
| Rest | As above |
| A day with nothing | A dot on the baseline in its place |
| Every value nothing | A row of dots; the light stands on the last |
| No `now` | The legend line holds the legend alone |
| No record to state | The Tile is filled the same way; when wide it keeps its height without a sentence |

The Tile has no hover, pressed, focus, selected or disabled state, and no loading, empty or error state of its own: a page draws its loading shape, and where the figures could not be read it draws a card that says so.

## Behaviour

Nothing in the Tile is pressed, and nothing in it moves of itself. It takes no cursor from the page's Meridian.

## Surfaces

- **Console**: wide at the top of the overview, narrow beside the open assistant where its width falls under 48rem.
- **Mobile**: narrow.
- **Embed**: the same Tile without its shade.

## Agents

An agent reads the figures from the view's shared context and the scale from its `description`. The component shares nothing itself and writes nothing. Home marks its wrapper as the card worth asking about.

## Accessibility

- The Tile is a region named by its kicker ("Revenue · last 30 days").
- The facts are a list of terms: each label is the term and comes before its figure in the markup, though the figure is drawn first.
- The strokes are one image named by `scale.description`; the light and the legend's stroke are decorative.
- The kicker, conclusion, sentence, facts, labels and legend are text. The Tile holds no heading.
- Contrast: `on-tile` on `tile` 4.72:1 (dark, meridian) and 5.70:1 (light, meridian). Every word on the Tile is drawn at full strength. The light's heart holds 3:1 on it: on a pale Tile the heart is the Tile's own hue, dark.

## Content

- The kicker names the measure and the time: "Revenue · last 30 days".
- The conclusion is the figure alone: "$298K".
- The sentence states one record or one change, with no praise: "Up 6.2% on the 30 days before."
- A fact is a figure and what it counts: "$9.9K" "a day on average".
- The legend says what one stroke is: "Revenue a day".

## Do and do not

- Do keep one Tile in a product, on the page it opens on.
- Do not pass a third fact: only two are drawn.
- Do not use the light for a state, a control or a name.

## Implementation

```tsx
import { Tile } from '@/components/patterns/tile';

<Tile
  kicker="Revenue · last 30 days"
  conclusion="$17K"
  sentence="Up 6.2% on the 30 days before."
  facts={[{ value: '$8.7K', label: 'a day on average' }]}
  scale={{ values: [8200, 9100, 10400], labels: ['20 Sept', '21 Sept', 'Today'], legend: 'Revenue a day', now: 'Today so far $4.1K', description: 'Revenue a day, 20 Sept to today: $17K in all' }}
/>
```

Props: `kicker`, `conclusion`, `sentence`, `facts`, `scale` (`values`, `labels`, `legend`, `now`, `description`), `className`.
