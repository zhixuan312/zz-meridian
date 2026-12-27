# Wordmark

The wordmark draws the product's name in the default brand's alphabet, as an SVG in the current text colour. It is for a name that stands as a sign: the Lockup sets it beside the mark, and the standalone pages set it at the top.

Status: beta

## Anatomy

1. **Letters**: the name in capitals, one pen for every letter, each letter five strokes tall, with round ends and joins. The drawings are `src/components/base/wordmark/alphabet.json`.
2. **Dot** (the A): a filled dot one stroke across, inside the letter.
3. **Gap**: between two letters, one stroke less what the two facing sides allow by their shape (full, round, diagonal or open).
4. **Room**: half a stroke around the letters, which `tight` drops.

## Variants

| Variant | Use |
|---|---|
| Default | The name standing on its own; the frame keeps half a stroke of room on every side |
| Tight (`tight`) | A neighbour is placed against the letters' edge, as the Lockup does; the frame is the letters' own box |
| Named (`label`) | The drawing is the only place the name is said |

## Sizes

`size` is the height of the letters in px, 16 by default. One stroke is a fifth of it. The frame of a default wordmark is six fifths of `size` high; a tight one is `size` high. The width follows the letters.

## States

| State | What is drawn |
|---|---|
| Rest | The letters in `currentColor` |
| A name the alphabet cannot draw | The name as plain text in the brand's face, `text-md` semibold, cut with an ellipsis where there is no room, as the Lockup sets it |

It has no hover, pressed, focus, selected, disabled, loading or error state, and nothing moves.

## Behaviour

- `drawable(name)` is true, in Meridian's own look, for one word of at most ten letters, each of which the alphabet has. A space, a digit, a mark of punctuation, an eleventh letter or an empty name makes it false, and so does wearing a brand's look: the strokes are Meridian's.
- `branded(name)` is true where the product's name is the brand it wears and that brand has a wordmark. `BrandWordmark` then draws `app.logo`, or `app.logoDark` on a dark ground, at the height asked and never wider than 168px. Both sides are stated, so nothing moves when it arrives.
- Capitals and small letters draw the same: the name is set in capitals.
- Given a name with a character the alphabet lacks, or an empty one, the component draws the name's plain text. It does not count letters: a name of eleven letters or more that the alphabet has is still drawn, so a caller that keeps the limit of ten asks `drawable` first.

## Surfaces

- **Console**: in the side bar through the Lockup, and at the top of a standalone page at 17px.
- **Mobile**: the same drawing wherever the page that holds it is drawn.
- **Embed**: no embed view uses it.

## Agents

Not applicable.

## Accessibility

- With `label` the drawing is an image named by it; a name set as plain text says itself where `label` is the same name.
- Without `label` it is hidden from assistive technology, so the caller says the name once beside it as text, as the Lockup and the standalone head do for a screen reader.
- It is not a control and takes no focus.
- The ink follows `currentColor`, so the contrast is the text colour's. With `ink` on `ground` (dark, meridian) it is 17.92:1.

## Content

- The name is the product's own, one word: "Meridian".
- `label` is that name and nothing else.

## Do and do not

- Do check `drawable(name)` and set any other name in the brand's face, whole.
- Do say the name once: either `label` or text beside the drawing.
- Do not use it for a heading, a sentence or a page's title, and do not light a letter.

## Implementation

```tsx
import { Wordmark, drawable } from '@/components/base/wordmark';

{drawable(app.name) ? <><Wordmark name={app.name} size={17} /><span className="sr-only">{app.name}</span></> : app.name}
```

Props: `name`, `size`, `label`, `tight`, `className`; `BrandWordmark` takes `height`, `label` and `className`.
