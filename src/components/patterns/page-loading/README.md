# Page loading

Page loading is what a route shows while its page streams in: the page's own head with bones where its data will be, then a still card in the place of each part that is coming.

Status: beta

## Anatomy

1. **Frame** (`LoadingPage`): the page's own frame. Its name is there when it is known (a bone when it depends on the record), with one bar in the place of the line under it. For a page headed by a sentence (`sentence`), the Shell's bars stand in the room that sentence will take (`sentenceRoom`). A page that knows the rest of its masthead passes it too: its kicker, the room of the line under its name (`description`), its freshness (`meta`) and what stands where its actions and its one main action will (`actions`, `primary`), so the masthead is as tall here as on the page.
2. **Still card** (`NotYet`): a part that is not yet there, a card at the part's own height with two bones at its top. Nothing in it moves; the bones fade in once, after a wait long enough to read (Skeleton). With `pigment` it is the overview's Tile, on the pigment and not on paper. One stands for one part, or for one band of parts that share an edge, never for a whole column of the page.
3. **Busy** (`Busy`): the body, announced once as busy under the page's name. A page whose masthead is already real uses it alone as its boundary's fallback.
4. **Shapes**, for a part whose height is not known yet: `FeaturedSkeleton` (the Featured metric, alone or, `beside`, as the opening row with three tiles in a column), `TilesSkeleton` (a row of tiles, three unless told), `ChartSkeleton` (a card with a chart-sized block), `LinesSkeleton` (a card of lines under a title, four unless told) and `TableSkeleton` (a card with an optional filter row and one line per row).

## Composition

Page frame, Card and Skeleton. It knows nothing of the product: each route composes still cards in the rows of its own page, so the routes still differ. Every page of the sample is made of still cards.

## Data

- `name` is the page's name, read aloud as "Loading customers".
- `title` is the page's heading, set the moment the state commits. Leave it out when the title depends on the record: a bone stands for the name.
- `sentence` says the page is headed by a sentence that states its figures (the Shell, "The title"). `title` is then the page's name: it heads the page under a pointer, and under a finger, where the masthead draws the sentence alone, it stays in the heading for assistive technology and in the top bar. The frame draws bars in the room the sentence will take, so the heading is as tall here as on the page that replaces this state, and the body does not jump. A record headed by a sentence passes no `title`, since its name is not known: a bone stands for the name, over the sentence's room, as the customer page's loading state does.
- `sentenceRoom` is the room that sentence takes, `h` from 744px and `hp` on a phone below it, in whole pixels as a still card's height is. The placeholder draws a bar a line in exactly that room, so the head is as tall before the sentence as after. The page passes the same room to `PageFrame`, whose own fallback for the sentence is the same placeholder: keep it in one constant beside the route's still cards (`REVENUE_SENTENCE` in the Revenue page's `loading.tsx`). Left out, the placeholder is one bar under a pointer and up to two under a finger.
- `back` is a record's way back to its list, for the phone's top line. A page with one also shows the line of the record's facts on a phone, so its loading state passes that line's room as `description` (`LinesPending` in the Shell).
- `width` is the page's own width; a skeleton at another width moves the content when the page arrives.
- `description` stands where the line under the page's name will, in its room: `LinesPending` from the Shell, as a request's loading state passes. Left out, it is one bar. A page headed by a sentence draws neither: the sentence is its one line.
- `kicker` and `meta` are the page's own, when they read no data: a masthead with no freshness wraps its last row where the page's does not. The kicker is drawn under a finger from 1024px alone.
- `actions` stands where the page's controls will, as wide as they are, so the masthead's last row wraps where the page's does: on a phone the controls take a line of their own under the sentence, and a narrower placeholder would leave that line out. A page passes its controls themselves, out of sight and out of reach (`aria-hidden`, `inert`), as Home does with `PeriodRoom` (`src/views/period-actions.tsx`), which draws the period control itself, and gives its own actions' fallback the same.
- `primary` stands where the page's one main action will (`PageFrame`'s `primary`): a bone at the button's height and width, such as `<Skeleton className="h-(--control-md) w-37 rounded-md" />` for "Invite member". It is drawn in the masthead beside the rail, and not over the phone's bar, where the action stands in its list's head. A loading state cannot know who is reading, so an action only some may press is held for everyone.
- `h` and `hp` are a still card's height (`NotYet`) from 1024px and below it; left out, `hp` is `h`. "A still card's height" below says how they are found.
- `count` (`TilesSkeleton`), `beside` (`FeaturedSkeleton`), `height` (`ChartSkeleton`, a height class), `lines` (`LinesSkeleton`), and `rows` and `filters` (`TableSkeleton`) size the shapes to the page they stand in for.

## A still card's height

A part stands where its still card stood when the two have one place and one size, within a pixel. The height is found, not worked out:

1. Build the product, start it (`next start`), and run `node scripts/arrival.ts --base <address> --as <persona> --routes <route>`. It measures the page as the server first sent it, then as it stands with its data, at 1440 and at 390.
2. An `off` line names a still card with nothing where it stood, and how far the nearest part is from it: `-2 px in height` means the part is 2 px shorter, so take 2 from `h` at 1440 or from `hp` at 390. When every card under the head is off in top by one amount, the head is what moved: correct `sentenceRoom`, or the room of whatever line the head draws.
3. A `bare` line names a card of the page that no still card stood for: give it one.

Heights are whole pixels. They hold for the data they were found with: a list's is its first page of rows, a record's is the record the check opens, and another record's parts may differ. **Find them again when a part changes**: another row, a longer line or another control changes the part's height, and nothing but this check says so.

## States

| State | Where it is composed |
|---|---|
| Route loading | each route's `loading.tsx`, in `LoadingPage` |
| Streaming body | a page's Suspense fallback, in `Busy` |
| Opening offline | a body in `Busy` while the connection is down: "This page needs a connection" and "It opens here by itself when you are back online." |
| Sentence on its way | `PageFrame`'s own fallback for its `title`: bars in `sentenceRoom`, the same as this state draws |

The whole route inside the shell is held still at [/system/states/loading](/system/states/loading).

## Behaviour

- A part takes its still card's place with no fade of the page: the card's paper is there from the first frame, and what it holds comes in over `dur-enter` on a page reached by a press (Motion).
- React can hold content for up to 300 ms after the last placeholder, though not always.

## Surfaces

- **Console**: every dashboard route's `loading.tsx` and the Suspense fallbacks of the Home, Revenue, Now, Usage, Customers, Requests, Services, Tests and Releases pages.
- **Mobile**: the still cards stack as the page does, each at its `hp`.
- **Embed**: not used; an embed view draws its own small state.

## Agents

An agent reads nothing from a loading state; it is announced to assistive technology only. A page that is loading offers no controls to act on.

## Accessibility

- One `role="status"` with `aria-busy` and the label "Loading customers" per page; the skeleton lines are hidden from assistive technology.
- The frame's title is the page's level-1 heading, so the page has its heading before its data. With `sentence` the heading reads the page's name alone ("Home:"): the bars that stand for the sentence are hidden from assistive technology.
- What stands where the actions and the main action will is out of the accessibility tree and out of the tab order (`aria-hidden`, `inert`): it is room, not a control. The real controls arrive in its place.

## Content

- The label is "Loading" and the page's name, lower case. No "please wait".

## Do and do not

- Do shape the skeleton like the page that replaces it.
- Do give each part of the first screen a still card at its own height, in the row the page puts it in; what is under the first screen needs none.
- Do pass `sentence` when the page passes `PageFrame` a `name`: the two heads are then one.
- Do hold the whole masthead when the page's is more than a title: the sentence's room, the freshness and the actions' width. On a phone, one bar and no actions in place of two lines and a row of controls drops the body by the difference when the page arrives.
- Do not draw a spinner for a whole page.
- Do not put a second busy status inside the first.

## Implementation

```tsx
import { LoadingPage, NotYet } from '@/components/patterns/page-loading';

export default function Loading() {
  return (
    <LoadingPage name="settings" title="Settings" width="form">
      <NotYet h={203} hp={307} />
      <NotYet h={286} hp={462} />
      <NotYet h={120} hp={224} />
    </LoadingPage>
  );
}
```

A page headed by a sentence, with the rest of its masthead held:

```tsx
<LoadingPage name="home" title="Home" sentence sentenceRoom={HOME_SENTENCE} meta={<Freshness updatedAt={DEMO_UPDATED_AT} now={DEMO_NOW} />} actions={<PeriodRoom />}>
  <HomeSkeleton />
</LoadingPage>
```

The page says the same room, so its own wait for the sentence is the loading state's:

```tsx
<PageFrame
  name="Home"
  title={<Title />}
  sentenceRoom={HOME_SENTENCE}
  actions={<Suspense fallback={<PeriodRoom />}><Actions /></Suspense>}
  …
/>
```
