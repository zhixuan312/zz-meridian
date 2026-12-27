# Featured metric

The featured metric is a page's protagonist: the one number a page leads with, at hero size, on the largest card, with its chart inside it. Two measures of equal standing share the one card as its two halves.

Status: beta

## Anatomy

1. **Kicker**: `t-kicker` in `ink-2`: the measure and the period ("Requests · last 30 days").
2. **Actions** (optional): an Ask about (drawn in an embed; on the console it leaves its question to the assistant's panel), a menu or a small filter. Not a "Live" badge, nor any other badge: Freshness in the masthead already says how fresh the data is. They are the card's, drawn once at its head whatever the number of figures.
3. **Hero figure**: `t-hero`, 46px under a pointer and 52 to 80px elsewhere. Its currency sign, its cents and its unit are part of the figure, at its own size and ink.
4. **Change** (when `delta` is given): beside the figure, near its baseline, the Delta and what the change is against in `ink-2`, with no ground of its own, in the caller's words: "vs previous period" unless `compare` says otherwise ("vs the week before"). A `delta` of `null` draws a dash before the words: there is nothing to compare with.
5. **Point pill**: while the Meridian reads a point, an inverse pill takes the change's place and names the point: the date, or what `pointLabel` makes of it ("Week of 14 Sept"). A figure with `points` and no `delta` keeps the change's row empty at rest, so the pill arrives without moving anything.
6. **Caption** (optional): one sentence that makes the period's number concrete, in `ink`, medium. It is about the period the kicker names, not about whichever point is being read.
7. **Finding** (optional): one fact the figure does not say ("21 of the last 30 days were above the average day of the 30 before"), in words alone. Under a caption it is the quieter of the two lines, close beneath it in `ink-2`; with no caption it takes the caption's place and look.
8. **Chart**: a Trend chart at `fill` height, or a Column chart at `fill` height when the points are periods and not days. A Column chart is given an axis formatter (`axisFormat`, from `AXIS_FORMATTERS`), so its ticks read as a scale ("$75") while the figure above a column keeps its cents.
9. **Foot** (optional): a band inside the card, under the chart and divided from it by a hairline. It holds up to three supporting figures, drawn by `FootFigures`: each a label, a figure under it and one line, in cells on the page's three columns with a hairline between them. A figure may take a `hint`: its label is then a button that shows how it is counted when pressed, and nothing else is drawn for it.

## Variants

| Variant | Prop | Use |
|---|---|---|
| One figure (default) | none | The number the page is about |
| Two figures | `peer` | Two measures of equal standing that are never added together. The card is still one surface: one edge, and a hairline between two halves. Each half has its own kicker, figure, change, caption, finding and chart; the actions and the foot are the card's |

### When two measures are peers

A page still has one featured card, and `node scripts/check.ts` reports a second. So when a page leads with two measures, decide which case it is:

- **They are peers**: neither is a part of the other, they are not added together, and the page is about both (what the agents produced this week and what a person decided; requests answered and what they cost). Pass the second as `peer`. One card, two halves, the first figure first.
- **One of them leads**: the other is context for it. The leading one is the featured figure and the other is a Metric tile beside it, or a supporting figure in the foot.

Never two featured cards side by side, and never more than two figures in one: a third measure of equal standing means the page has no protagonist, and it leads with a row of Metric tiles instead.

## Sizes

| Part | Spec |
|---|---|
| Card | `surface`, `radius-xl` 24px (16px under a pointer), a 1px `line` hairline, `card-pad` (20 to 28px, 20 under a pointer) inside |
| Kicker | `t-kicker`: `text-xs` 12px, 500, as written, in `ink-2` |
| Hero figure | `text-hero` (52 to 80px, 46 under a pointer). In a half, `text-page` (36 to 56px, 28 under a pointer) while the card is 42rem to under 64rem wide (588 to 895px), and `text-hero` from 64rem, so nine characters of number fit half a card as they fit a whole one |
| Change | `text-sm` 13px in `ink-2`, on a line at least 28px tall |
| Point pill | At least 28px tall, fully rounded, `text-xs` 12px, 12px of padding at each end. It grows a line rather than cutting its words |
| Caption | `text-base` 14px medium in `ink`. Under a pointer 16px below the change; elsewhere 22px, or 12px in two halves side by side; under 640px it follows the chart |
| Finding | Under a caption `text-sm` 13px in `ink-2`, 4px under it; alone, as a caption |
| Chart | 12px under what is above it, on the card's padding, under a pointer; elsewhere 16px (8px on a phone) and 8px into the padding at each side; never under 220px tall |
| Foot | A 1px `line` hairline above; `card-pad` at the sides and 14px above and below each cell. A label is `text-sm` 13px, 500, in `ink-2`; its figure is `t-figure` (20px under a pointer) in `ink`, 6px under it; its line `text-xs` 12px in `ink-3`. Under a finger the cells are rows, one under another |
| Between two halves | A 1px `line` hairline, edge to edge of the card |

## Composition

A section on `surface` with a `line` hairline: flat paper, as every card is. `glow-feature` and `shadow-halo` are `none` in this look and its lit edge is not drawn, so what makes it the protagonist is its figure's size and its place. It takes a row of its own, or the wide cell of a `2/3` row with Metric tiles in the narrow one.

The section is a container, so its layout answers to its own width and never to the window's. It takes the width its cell gives it: give it a width (`w-full`) when it stands outside a `Row`, because a container does not size itself from what it holds.

With `peer`, the two halves sit in one grid:

- **From 42rem of the card's width** (the `@2xl` step: 588px, because one rem is the root's 14px) they are two columns with a vertical hairline between them, and they share one set of rows: kicker, figure, change, caption, finding, chart. So the two figures stand on one baseline and the two changes on another, whatever one half's kicker or caption runs to, and each chart fills what its half has left. Here the change sits under its figure, not beside it, so one half's can never wrap while the other's does not.
- **Under 42rem** they are one column: the first figure, a horizontal hairline, the second. Each half is drawn as the one-figure card is, its change beside its figure when there is room.

A container query and a subgrid decide this, not a measurement in script, so the server draws the layout the browser keeps and the page's largest element never moves after it arrives.

## Data

As Metric tile: `value`, `points`, `delta`, `intent`, `format`, and `compare` for the words after the change. The caption is computed from the same data ("The last 30 days averaged 99K a day. The busiest day was 1 Oct, with 128K."), never typed in, and so is the finding.

- `value` is `null` when the period has no number: nothing was recorded, or the read was unavailable. The figure's line then holds `missing`, the words the caller gives ("No words recorded", "Unavailable"; "Not recorded" by default), smaller and in `ink-2`, at the figure's own height, so a period with no number draws the same card as one with a number. Never pass `0` for a number nobody measured.
- `points` holds one value for each point of the page's Meridian, oldest first, `null` where that point has no number: a pointed point with none reads `missing`. They are days on a page of days and weeks on a page of weeks; the card does not care which.
- A figure reads the page's cursor only when its `points` has one value for each of the Meridian's dates, which is the rule a chart joins the Meridian by. With any other number of points, or with none, it keeps the period's value and its change while the rest of the page reads the pointed day.
- `pointLabel` names a pointed point from its date. Leave it out when a point is a day. Give it when a point is a week, a month or a release, so the pill says "Week of 14 Sept" and not a bare date.
- With `peer`, each half reads its own `points`, and `pointLabel` names the point for both.
- A figure is never cut. Past nine characters of number (`FIGURE_MAX`), `fitFigure` sets it at a glance with its unit kept: "9,876,543,210" reads "9.9B", "$1,234,567.89" reads "$1.2M". The exact amount is in the table behind the figure. The two Extreme states hold the largest figures the formatters print.

## States

| State | What changes |
|---|---|
| Rest | as above |
| Meridian reading | The figure reads the pointed point; the inverse pill stands in the change's place and names it. The caption and the finding stay, unmoved: they are about the period the kicker names, so each must say so in its own words (see Content) |
| Points that are not the page's | The figure keeps the period and its change while the page reads a day |
| Nothing to compare (`delta` of `null`) | A dash before the comparison's words |
| Points and no change | The change's row is kept at rest too, a line of its own under the figure holding the point pill's empty place, so pointing at the chart changes what the figure says and never where anything below it stands, however long the point's name |
| No number (`value` of `null`) | The figure's line holds `missing`, smaller, at the figure's height; a pointed point that is `null` reads the same way |
| Without a chart | Kicker, figure, change, caption and finding only. A half with no chart is left without one |
| Without a foot, a finding or actions | Nothing is drawn in their place |
| Two figures, wide | Two halves side by side on shared rows, from 42rem of the card's width (588px) |
| Two figures, narrow | One column, a hairline between the halves |
| Loading | The card has none of its own: the page's loading state draws a still card at its height (`NotYet`, as in Revenue's `loading.tsx`) |

The card has no hover, pressed or focus state of its own: its chart, its actions and a foot label with a hint bring theirs.

## Behaviour

- Pointing at the chart, or moving through it with the arrow keys, points the page's Meridian; the figure follows it and lets go when the chart does.
- A `FootFigures` label with a `hint` shows it on a press (pointer, finger, Enter or Space) and hides it on a second press, Escape or focus leaving. Hover underlines it and opens nothing.
- Nothing in the card measures itself in script. The two layouts of the two-figure form are CSS, so there is no first frame in the other layout.

## Surfaces

- **Console**: the first row, whole, as on Revenue, Now, Services and Usage.
- **Mobile**: full width; the chart keeps at least 220px, and under 640px it stands right under the figure and its change, with the caption and the finding below it. Two figures are one column, the first figure first, and the foot's figures are rows.
- **Embed**: an inline view leads with it, its tiles under it, as Home's view draws it; fullscreen views use it as on the console.

## Agents

The featured number is one of the facts an embed view shares with the model. A finding is computed by code from the page's data, and the page's context carries the same sentence, written once, so a person and an agent read one fact and not two versions of it. A page with two figures shares both in its context, each with its own unit and change, and never their sum.

## Accessibility

- The kicker names the number; the figure is text; the chart carries its own table for screen readers. The reading order is kicker, actions, figure, change, caption, finding, chart, then the foot, which is the visual order from 640px; on a phone the chart is drawn before the caption. With two figures, the whole of the first half and then the whole of the second.
- The Delta says "up" or "down" to a screen reader, so the change never rests on colour or on an arrow.
- The foot's supporting figures are a description list (`dl`): each label is the `dt` of its figure, so a screen reader reads "Error rate, 0.90%".
- Contrast (dark, meridian, from `node scripts/contrast.ts --all`): the figure, the caption and the foot's figures, `ink` on `surface`, 16.72:1; the kicker, the change, the finding under a caption and the foot's labels, `ink-2` on `surface`, 7.88:1; the foot's lines, `ink-3` on `surface`, 6.32:1; the point pill, `ink-inverse` on `surface-inverse`, 16.31:1.

## Content

- One number a figure. The caption is a sentence a person would say out loud.
- The caption and the finding stay while a point is read, so each is true on its own, under any point's figure. Name the period or the day a sentence is about: "Last week averaged 103K a day", "The busiest day was 1 Oct, with 128K". Not "About 103K a day" alone under a figure by week: while another week is read it sits under that week's 644K and says something false of it.
- A finding is one fact, counted, with no praise in it: "The highest 30 days yet", "21 of the last 30 days were above the average day of the 30 before". Never "A great month". When its rule stops holding it leaves the card, with nothing weaker in its place.
- `compare` starts with "vs" and names the period before in plain words: "vs previous period", "vs the week before", "vs the same week last year".
- A foot's label is two or three words, its figure carries its unit, and its line says what the figure is against or from when: "Best day yet", "$142K", "01 Oct · 7 of the 10 best days".

## Do and do not

- Do use one per page, for the number the page is about, or the two numbers when they are peers.
- Do give both halves the same kind of chart over the same points, so the two read as one statement.
- Do not put two featured cards in a row, or a featured card on a list page; there the table is the protagonist.
- Do not add the two figures together, in the card or in its foot.
- Do not put a link, a button or a paragraph in the foot; a control belongs in the actions and a sentence in the caption.

## Implementation

```tsx
import { FeaturedMetric, FootFigures } from '@/components/patterns/featured-metric';

<FeaturedMetric
  kicker="Requests · last 30 days"
  value={total}
  points={daily}
  format={formatCompact}
  delta={0.057}
  finding={{ text: '21 of the last 30 days were above the average day of the 30 before' }}
  foot={<FootFigures figures={[
    { label: 'Error rate', value: '0.90%', line: '0.31 points under the period before', hint: 'Share of requests answered with a 5xx or a 429.' },
    { label: 'Latency p95', value: '294ms', line: 'The median day' },
  ]} />}
>
  <TrendChart height="fill" label="Requests per day" dates={dates} series={[{ key: 'r', label: 'Requests', values: daily, kind: 'area' }]} />
</FeaturedMetric>
```

Two figures, a week a point. `FeaturedFigure` is the type of one figure, and `peer` takes one whole, its chart as `children`:

```tsx
import { FeaturedMetric, type FeaturedFigure } from '@/components/patterns/featured-metric';

const decided: FeaturedFigure = {
  kicker: 'You decided · last week',
  value: 41,
  points: decidedByWeek,
  format: String,
  delta: -0.05,
  intent: 'neutral',
  compare: 'vs the week before',
  children: <ColumnChart height="fill" label="Decisions per week" dates={weeks} axisFormat={AXIS_FORMATTERS.count} columns={decidedColumns} />,
};

<Meridian dates={weeks}>
  <FeaturedMetric
    kicker="Agents produced · last week"
    value={1280}
    points={producedByWeek}
    format={formatCompact}
    delta={0.16}
    compare="vs the week before"
    pointLabel={(date) => `Week of ${formatDay(date)}`}
    peer={decided}
  >
    <ColumnChart height="fill" label="Work produced per week" dates={weeks} axisFormat={AXIS_FORMATTERS.count} columns={producedColumns} />
  </FeaturedMetric>
</Meridian>
```

Props: those of one `FeaturedFigure` (`kicker`, `value`, `missing`, `points`, `format`, `delta`, `intent`, `compare`, `caption`, `finding`, and the chart as `children`), and the card's own: `peer`, `pointLabel`, `foot`, `actions`, `className`.

`FootFigures` takes `figures`, a list of `FootFigure` (`label`, `value`, `line`, `hint`). The foot itself is the band, its hairline and the card's inset: a plain element put in it (a `dl`, a paragraph) stands on the card's text edge, 14px from the hairline and the card's end, and is otherwise unstyled. `FootFigures` is the way to draw figures there. `FeaturedMetricProps` is exported for a product that wraps the card.
