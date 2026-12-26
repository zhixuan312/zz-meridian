# Figure rows

Figure rows are a named group of figures as the rows of one card, each row a figure, its name and one line. Use them where a group of figures has a name of its own or stands in a narrow column.

Status: beta

## Anatomy

1. **Card head**: `title`, the name of the group.
2. **Rows**: one Metric tile a row, a hairline (`line`) between two rows.
3. **Name**: the tile's label, at the start of the row, `text-base` in `ink`.
4. **Figure**: the tile's value at the end of the row, right-aligned, `text-xl` in `ink`, its unit and cents at the same size.
5. **Line**: the tile's change or note under the name, across the row.
6. **Finding** (optional): the tile's finding, under the line.

## Composition

A Card with a Card header and a body holding Metric tiles. The tiles are written as anywhere else; the styles of `[data-figure-rows]` in `src/styles/base.css` take away each tile's card (ground, border, radius, shadow) and lay it out as a row. A tile's icon, sparkline and foot are not drawn.

## Data

Each figure is its Metric tile's: the value, the change and what it is measured against, the note and the definition (`hint`). The card computes nothing and holds no figure of its own.

## Variants

None: every group is drawn the same way.

## Sizes

| Part | Size |
|---|---|
| Row | At least 64px high, 8px above and below, the name and the figure 16px apart |
| Name row | At least 24px high |
| Card | The Card's padding (`card-pad`) and radius (`radius-lg` 16px) |

A row whose line wraps is taller than the others.

## States

| State | What changes |
|---|---|
| Rest | As above |
| A change | The line holds the Delta and "vs previous period", or the tile's `compare` |
| A note | The line holds the note, on up to two lines |
| A word for the figure | The word stands where the figure does |
| Not read | A dash and "Could not be read", as the views pass it to the tile |
| A finding | A third line under the change |

The card has no hover, pressed, focus, selected, disabled or loading state of its own, and no empty state: a page leaves out a group that has no figure. The page's loading state draws its shape.

## Behaviour

Nothing in the card is pressed. A row keeps its tile's controls: a name with a `hint` shows what the number counts when pressed, and a finding with a day points the page's Meridian at it.

## Surfaces

- **Console**: a card in a column of a row, such as Home's two groups beside its list of sentences.
- **Mobile**: the same rows.
- **Embed**: the same rows.

## Agents

The card shares nothing itself. A view that draws it puts each figure, with its unit, change and definition, in its shared context (decision 0011).

## Accessibility

- The title is a heading, and each row's name is a heading, as a tile's is.
- A row is read in the order it is written: name, figure, line.
- Contrast (dark, meridian): name and figure `ink` on `surface` 16.72:1; the line's `ink-3` 6.32:1.

## Content

- The title names the group and, where the figures are a period's, the period: "The company, last 30 days", "Running it".
- A row's name is two or three words; its line is one short fact: "296 active · 14 on trial · 10 past due".

## Do and do not

- Do give it two figures or more.
- Do not make a card of a single figure, and do not put anything but Metric tiles in it.
- Do not use the compact tile here: rows lay out the default one.

## Implementation

```tsx
import { FigureRows } from '@/components/patterns/figure-rows';
import { MetricTile } from '@/components/patterns/metric-tile';

<FigureRows title="Running it">
  <MetricTile label="Services operational" value="6 of 7" note="1 degraded" />
  <MetricTile label="Compute in use" value={0.64} format="percent" note="The fullest is us-east, at 81%" />
</FigureRows>
```

Props: `title`, `children`.
