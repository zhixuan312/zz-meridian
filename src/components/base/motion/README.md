# Motion

Motion has four jobs and no others: data arriving, a control answering a press, things floating above the page, and the page area moving from one state to another, with a duration for each job, one curve for all of them, two things that loop, and nothing that moves under reduced motion.

Status: beta

## Anatomy

| Job | What moves | Class | Duration · curve |
|---|---|---|---|
| Arrive | Rows rise 8px and fade in, in reading order | `arrive` (on a parent), `rise` | `dur-enter` 240ms · `ease-out`, `stagger` 45ms apart |
| Arrive | Bars grow from their baseline | `grow-x`, `grow-y` | `dur-grow` 960ms · `ease-out` |
| Arrive | A line draws; an area reveals left to right | `draw`, `reveal-x` | `dur-grow` · `ease-out` |
| Answer | A pressed control goes down 1px, with no scale and no bounce | `press` | `dur-press` 100ms · `ease-out` |
| Answer | Colour and outline change | transitions | `dur-hover` 160ms |
| Answer | An indicator slides (the rail's marker, the phone bar's lens, a switch's thumb) | transitions | `dur-enter` · `ease-spring` |
| Float | Menus and popovers drop 4px into place from 97% | `float-in` | `dur-enter` in, `dur-exit` out |
| Float | Dialogs rise 10px from 98% | `dialog-in` | `dur-enter` in, `dur-exit` out |
| Float | A sheet comes up from the bottom edge on a phone | `m-sheet-up` (Sheet) | `dur-enter` in |
| Float | The Atlas's drawer slides in from the left | `sheet-in` | `dur-enter` in, `dur-exit-sheet` out |
| Float | A toast rises 12px from 98% | `m-toast` (Toast) | `dur-enter` in |
| Move | The page area fades to another place or period | `page-fade`, a view transition's class | `dur-enter` · `ease-out` |
| Move | The page area changes width, and the assistant's column travels with its edge | `page-narrow`, a view transition's class | `dur-enter` · `ease-out` |

## Tempo

`dur-press` 100ms, `dur-enter` 240ms and `dur-grow` 960ms are the look's: a press is answered in the first, every change of view takes the second, a stroke or a bar takes the third. `dur-hover` 160ms, `dur-exit` 140ms, `dur-exit-sheet` 200ms, the steps (`stagger`, `stagger-bar`) and the loops (`dur-loop-spin`, `dur-loop-pulse`) are the engine's.

These are what move the page, each over `dur-enter`:

- **A change of place.** The new page area fades in over the old one; the rail, the phone's bar and the toasts stay.
- **The assistant opening or closing**, from 1024px. The page area narrows or widens and the assistant's column travels with the page's edge, so the two edges are one at every moment. No text is stretched on the way.
- **A change of period.** The same fade as a change of place; rows and lines inside it stand still.

What names each of them, and what a press does meanwhile, is in the Shell's Behaviour.

## Curves

The three names hold one curve in this look. They stay three because a look may give each its own.

| Token | Value | Use |
|---|---|---|
| `ease-out` | `cubic-bezier(0.2, 0.7, 0.2, 1)` | Everything that arrives: fast, then settles |
| `ease-in-out` | `cubic-bezier(0.2, 0.7, 0.2, 1)` | Moving from one place to another while visible |
| `ease-spring` | `cubic-bezier(0.2, 0.7, 0.2, 1)` | What should feel physical: the rail's marker, a switch's thumb, the phone bar's lens |

## Behaviour

- An animation plays when its data lands, once. Nothing moves while it is being read.
- A page arrives with motion only on the first load of a visit, and not then if the reader has already waited longer than the arrival lasts. A page reached by a click in the app, or one the router kept and shows again, is already there: the shell marks its main area `data-still` when the path changes, every arrival inside takes no time and ends in its final state, each card's paper stands at once where its still card stood while what the card holds fades in over `dur-enter`, and the mark lifts after `dur-grow` + `dur-enter` so a change made on the page afterwards still animates. A change of query alone is not a navigation. A new period and a new width beside the assistant are moves of the whole page area, which holds its own arrivals still for as long.
- Two things loop, and only two: a Spinner's ring while an action runs, and a live Status dot's pulse (a fresh stamp, a service that needs a look). A Skeleton is still: it fades in once, `dur-enter` after it is drawn, so a page that arrives at once shows no grey.
- Every keyframe lives in `src/styles/motion.css`, but one: the fade at a scrolling strip's edges, which follows the strip's own scroll, is with its class in `src/styles/base.css`.

## States

Under `prefers-reduced-motion: reduce` every duration and delay collapses, and arrivals (`arrive`, `rise`, `grow-*`, `draw`, `reveal-x`) show their final state outright; both loops stop, and no image of a view transition runs, so the page area changes at once.

## Surfaces

- **Console** and **Mobile**: as specified.
- **Embed**: arrivals play on the first render only, so a re-render in the thread never replays them.

## Agents

Not applicable.

## Accessibility

- Nothing flashes more than three times a second; but for the two loops, nothing moves without a person's action or new data.

## Do and do not

- Do cut any motion that does not explain a change.
- Do not animate layout properties on the page; animate `transform`, `opacity`, `clip-path` and stroke offsets.

## Implementation

`src/styles/motion.css`; the look's tempo and curves in `tokens/look.tokens.json`, the other durations in `tokens/core.tokens.json` (`duration-(--dur-enter)`, `ease-spring` as utilities).
