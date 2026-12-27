# Head status

Head status is a page head's one line when something is not normal: a warning dot, one sentence, and a way to the page where it is handled. A head with nothing wrong does not use it.

Status: beta

## Anatomy

1. **Dot**: the warning Status dot, named "Needs attention", the word every warning dot has, for a reader who cannot see the colour.
2. **Sentence**: `children`, in the type of the head it stands in.
3. **Arrow**: a 14px arrow. The whole line is one link to `href`.

## Composition

A link holding a Status dot, the sentence and an arrow icon. A page passes it where its title sentence goes.

## Data

The sentence is worked out by the page's read: what is down or degraded, with each service named. The component takes it as given and counts nothing.

## Variants

None: the dot is always the warning dot.

## Sizes

| Part | Size |
|---|---|
| Dot, sentence, arrow | 8px apart; the arrow 14px |
| Width | As wide as its words, never wider than the head |

## States

| State | What changes |
|---|---|
| Rest | The sentence takes the colour of the head around it: `ink-2` under a page's name |
| Hover | The line takes `ink`, over `dur-hover` on `ease-out` |
| Focus | The focus ring around the link |
| A long sentence under a pointer on a desk | One line, cut with an ellipsis |
| A long sentence under a finger, or under 1024px | It wraps, so its end is not lost |

It has no pressed, selected, disabled, loading, empty or error state: a page with nothing to report renders no Head status.

## Behaviour

A press or Enter follows `href`. The page it leads to is not prefetched: a phone at rest fetches no route before a press.

## Surfaces

- **Console** (a fine pointer, from 1024px): a row of its own in the head, exactly one line high.
- **Mobile**: inline, and it wraps.
- **Embed**: no embed view uses it.

## Agents

The component shares nothing itself. A view that draws it puts the same state in its shared context (decision 0011).

## Accessibility

- A link whose name is the dot's words followed by the sentence.
- The arrow is decorative; the dot's colour is never the only sign, because the sentence says what is wrong.
- Contrast (dark, meridian): the sentence at rest in `ink-2` on `ground` 8.45:1 and under the pointer in `ink` 17.92:1; the `warning` dot, measured on `surface`, 8.96:1.

## Content

- One sentence that names what is wrong: "The Webhooks service is degraded".
- No praise and no all-clear: when everything is operational there is no line.

## Do and do not

- Do point `href` at the page where the thing is handled.
- Do not use it for a figure, a record or news, and do not put two in one head.

## Implementation

```tsx
import { HeadStatus } from '@/components/patterns/head-status';

<HeadStatus href="/services">The Webhooks service is degraded</HeadStatus>
```

Props: `href`, `children`.
