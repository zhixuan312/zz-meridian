# Card

A card is the one container for a group of related content: it sits one step above the canvas on `surface`, outlined by a hairline, and is the unit every row of a page is built from.

Status: beta

## Anatomy

1. **Container**: `surface`, 1px `line` border, `radius-lg` 16px. It is flat paper: `shadow-card` is `none` and `highlight-top`, the line along its top edge, is transparent in both themes.
2. **Header** (`CardHeader`, optional): the title, how many the card holds beside it (`count`, `ink-2`), and actions on the right. A description waits behind the title: at rest nothing is drawn for it, and a press on the title shows it in the tooltip's panel.
3. **Body** (`CardBody`): the content; `flush` removes the padding for a list or table that runs edge to edge, and a `Table` as its first child is then clipped by the body with its header row's top border dropped — the card's edge is the table's edge, with no second line under it and no square corner over the card's rounded one. A second table in the same body keeps its top border.
4. **Footer** (`CardFooter`, optional): a quiet band with a hairline above: a link to the full view, a caption.
5. **All** (`CardLink`, optional): the card's one link to the page that holds all of what it shows a part of. It ends the title's row and reads "All" with an arrow on every card.

## Variants

| Variant | Use | Difference |
|---|---|---|
| Default | Any group of content | As above |
| Divided header | The body is a table or a list that runs edge to edge | A `line` hairline under the header; header bottom padding 15px |
| Interactive | The whole card is one link (a customer, a service) | Hover: border `line-strong`, `shadow-raise` and the lit edge (`edge-lit`) |
| Wrapped header | A title that must be read whole: an objective, a record's name, the point of the card | `wrap`: the title wraps to as many lines as it needs, and carries no `title` attribute |

## Sizes

| Part | Spec |
|---|---|
| Padding | `card-pad`: 20 to 28px by the width, 20px under a pointer, 16px compact; on all sides of the body |
| Header | top `card-pad` minus 4px; title `t-card` 16px/600 |
| Body | 12px under the header |
| Footer | 12px vertical, `card-pad` horizontal, `text-sm` 13px `ink-2` |
| Radius | `radius-lg` 16px; anything nested inside steps down to `radius-md` 10px |

A card never sets its own outer margin: the row's gap places it. Cards in one row are the same height (the grid stretches them); a card is its content's height otherwise.

## States

| State | Spec |
|---|---|
| Rest | as above |
| Title cut | from 1024px a header without `wrap` keeps its title to one line and cuts it with an ellipsis where it has no room; below that the title wraps whole; a title that is plain text carries its whole text as the heading's `title` |
| Description at rest | the title alone; no mark and no line |
| Description open | after a press on the title (pointer, finger, Enter or Space), the panel above it; a second press, Escape or focus leaving closes it. Hover underlines the title and opens nothing |
| Hover (interactive only) | border `line-strong`, shadow `shadow-raise` and the lit edge, over `dur-enter` |
| Focus (interactive only) | the 2px `accent` focus ring of the link that wraps the card |
| Loading | the same card holding Skeletons in the shape of its content |
| Empty | the card keeps its header; the body holds an Empty state |
| Error | the card keeps its header; the body holds a Banner (critical) with Retry |

## Behaviour

A card is not interactive unless it is one link; then the whole card is the target and nothing inside it is a second control. `interactive` only draws the hover: the caller wraps the card in its link (`<Link href="/customers/northwind" className="block rounded-lg"><Card interactive>…</Card></Link>`).

A header given a `description` draws its title as a button (see the Tooltip's card, A part's description); without one the title is plain text. A description behind a title needs a text title: a title built of elements, such as a link, is drawn as given, no press shows its description, and a screen reader is told it with the heading. Do not put such a title inside a link.

From 1024px a header's title is one line unless the header takes `wrap`. Where a narrow column or the actions beside it leave it no room, it is cut with an ellipsis, and a title that is plain text carries its whole text as the heading's `title`, so a pointer reads it and the audit finds the cut held. A title built of elements gets no `title`: keep it short enough not to be cut, or pass `wrap`. Pass `wrap` whenever the title must be read whole, on a phone as much as at 1440px: a title the reader has to hover for is a label, not the point of the card.

## Surfaces

- **Console**: as specified.
- **Mobile**: same; rows stack, so cards run full width, and a title wraps whole instead of being cut.
- **Embed**: the card takes the host's `--color-background-primary` and `--color-border-primary` through the bridge, so it sits in the host as one of its own; `radius-lg` follows `--border-radius-lg`.

## Agents

A card is the unit an agent is asked about: on the embed surface a card's header may carry an Ask action (AskAbout), which posts a question about exactly what the card shows.

## Accessibility

- A card with a title is a region of its page: the title is an `h2` (`t-card`) so headings outline the page.
- A cut title's whole text is its `title`, for a pointer. A screen reader reads the heading's own text, which is whole however it is drawn.
- Contrast (light, meridian): title `ink` on `surface` 18.54:1; the description is read in the tooltip's panel, `ink-inverse` on `surface-inverse` 17.0:1.
- The border is decorative; the title and spacing carry the grouping.

## Content

- Title: a noun phrase, sentence case, no full stop: "Busiest endpoints", "Monthly quota".
- Description, read when asked for: what the numbers count or over what time: "Requests in the period", "p95, last 24 hours".

## Do and do not

- Do group by space first; reach for a card only for a real object with an edge.
- Do not nest a card inside a card; use a Divided header or a sunken well (`surface-sunk`) instead.
- Do not give a card a coloured background to make it stand out; use the one emphasis a row allows (a Metric tile's `emphasis`).

## Implementation

The look is one class, `.card`, in `src/styles/base.css` (border, `surface`, `radius-lg`, `shadow-card`, `highlight-top`, and the clip a flush first child needs), so a card costs a short class in the HTML and the page payload instead of a dozen utilities. The Data table's own wrapper uses it too. A utility on the card still overrides it.

```tsx
import { Card, CardBody, CardFooter, CardHeader } from '@/components/ui/card';

<Card>
  <CardHeader title="Busiest endpoints" description="Requests in the period" divided />
  <CardBody flush>{list}</CardBody>
  <CardFooter><Link href="/usage">All endpoints</Link></CardFooter>
</Card>
```

`Card`: `interactive` and div attributes. `CardHeader`: `title`, `count`, `description`, `actions`, `divided`, `wrap` (let the title wrap to as many lines as it needs, for a title that is the point of the card rather than a label in a list; without it a title that is plain text is also the heading's `title`), `className`. `CardBody`: `flush` (no padding, and a first-child `Table` is clipped with its top border dropped), `className` and div attributes. `CardFooter`: div attributes. `CardLink`: `href` and `label` (what a screen reader hears in place of "All": "All customers"). An embed that draws a card with no header imports `Card` from `@/components/ui/card/card`, which loads no popover.
