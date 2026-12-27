# Key value

Key value lists the facts about one thing, a label and a value per row, divided by hairlines, so a reader can scan a record: a request's endpoint and status, a key's scope and last use.

Status: beta

## Anatomy

1. **Row**: at least 44px tall, 10px vertical padding, a `line` hairline under every row but the last.
2. **Label**: 128px wide, `text-sm`, `ink-3`.
3. **Value**: `text-sm`, `ink`, tabular figures; `mono` marks an identifier (`font-mono`: the same sans at the same size, always with tabular figures). Long values truncate with the full value in the title: a value that is text titles itself, and a value drawn as a node (a link, a method beside a route) takes the whole of it as the item's `title`.
4. **Action** (optional): a small ghost Button or a Copy button at the end of the row.

## Variants

| Variant | Use |
|---|---|
| One column (default) | A record's facts in reading order, in a card or a side panel |
| Three columns (`columns={3}`) | Many short facts in a card the width of the page. Each fact is a cell, its label (`text-xs`) over its value, three to a row on the page's own columns, with a hairline between cells and between rows; it draws no action and wraps no value. Under a finger the cells are rows, one under another. The list pads itself, so it stands in its card with no `CardBody` around it |

## Sizes

One size. In compact density only the card's padding changes; the rows stay 44px so a value never crowds its neighbour.

## States

Not interactive itself; an action inside follows its own card. An unknown value (`null`, `undefined` or empty text) shows an em dash in `ink-3`, never "0" or a blank; a value of 0 is 0.

## Behaviour

Static.

## Surfaces

- **Console**: one or three columns.
- **Mobile**: one column, also of a list that has three under a pointer: there each label stands over its value, which still truncates. In a one-column list the label keeps its 128px, and under 26rem (364px) of the list's width a value wraps instead of truncating.
- **Embed**: one column, at most six rows inline; the rest behind Expand.

## Agents

A record's key values are what an embed shares with the model when the person looks at it (`useShareView`), in the same order, so "this request" has a referent.

## Accessibility

- A `dl` of `dt` and `dd` pairs.
- Contrast (light): label `ink-3` on `surface` 5.3:1; value `ink` 18.5:1.

## Content

Labels are nouns in sentence case without colons: "Request ID", "Latency". Values are formatted by the shared formatters, with units: "1,842ms", "12,480 tokens".

## Do and do not

- Do put the identity first and the details after.
- Do not use Key value for a comparison across many items; use a Table.

## Implementation

```tsx
import { KeyValue } from '@/components/ui/key-value';

<KeyValue items={[{ label: 'Request ID', value: 'req_8f2k1x9a3m4c', mono: true }, { label: 'Latency', value: '1,842ms' }]} />
```

Props: `items` (`label`, `value`, `title`, `action`, `mono`, `wrap`), `columns` (1 | 3), `className`. `title` supplies the full text for a node value that truncates; `wrap` keeps the value readable in full instead of truncating, and omits the title.
