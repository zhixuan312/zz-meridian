# Sentence rows

Sentence rows are a list of sentences, one fact from the records a row, with a hairline between rows. Use them for facts that read as sentences; a figure with a name is a Metric tile, and records with columns are a table.

Status: beta

## Anatomy

1. **List**: the rows, `text-sm`, a hairline (`line`) under every row but the last.
2. **Label** (optional): a short word for the kind of fact, in the eyebrow role, in a 64px column.
3. **Sentence**: `text`, in `ink`. It may hold a link.

## Composition

A list only. The page puts it in the body of a Card whose head names the list.

## Data

Each sentence is computed by the view's code from the records. `key` names a row once in its list.

## Variants

| Variant | Use |
|---|---|
| Default | A list the width of the page or of a wide column: one line a row |
| Narrow (`narrow`) | A list in one column of three: two lines a row, a longer sentence cut at the second |

## Sizes

| Part | Size |
|---|---|
| Row | At least 44px high; 64px when narrow; 8px above and below |
| Label column | 64px, 16px before the sentence |

A default row whose sentence wraps is taller than the others.

## States

| State | What changes |
|---|---|
| Rest | As above |
| Without a label | The sentence starts the row |
| A narrow sentence past two lines | Cut with an ellipsis at the second |
| A linked sentence | The link's own hover and focus |
| Empty | The list draws nothing; the page says in its card what does not hold yet |
| Loading, error | The page's, in the card that would hold the list |

The rows have no pressed, selected or disabled state.

## Behaviour

The list does nothing of its own. A link inside a sentence is followed by a press or Enter.

## Surfaces

- **Console**: in a card, at the page's width or in a column.
- **Mobile**: the same list; a sentence wraps to the width it has.
- **Embed**: the same list.

## Agents

The list shares nothing itself. A view that draws it puts the sentences in its shared context (decision 0011).

## Accessibility

- A list with one item a sentence, so a reader hears how many there are. A label is read before its sentence.
- A sentence cut in the narrow variant keeps its whole text in the page; give a cut link a `title` with the whole sentence, as Home does.
- Contrast (dark, meridian): sentence `ink` on `surface` 16.72:1; label `ink-3` 6.32:1.

## Content

- One fact a row, with its number and its date, and no adjective: "The busiest day was 1 Oct, with 128K requests".
- A label is one word: "Record", "Total", "First".

## Do and do not

- Do label every row of a list or none.
- Do pass `narrow` for a list in a column of three.
- Do not put a chart, a badge or a control other than a link in a sentence.

## Implementation

```tsx
import { SentenceRows } from '@/components/patterns/sentence-rows';

<SentenceRows rows={[{ key: 'busiest', label: 'Record', text: 'The busiest day was 1 Oct, with 128K requests' }]} />
```

Props: `rows` (each `key`, `label`, `text`), `narrow`, `className`.
