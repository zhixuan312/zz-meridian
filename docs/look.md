# The look

A Meridian product is made of three layers: the engine, the look and the content. This page says what each one holds, so you can tell where a thing belongs before you change it.

## The three layers

| Layer | Is | Lives in |
|---|---|---|
| Engine | What is the same for every product: the shell (the frame every page stands in: its navigation, its top bar and its head), the parts, the charts, the assistant, the checks, layout, spacing, stacking order, the sizes of words and controls at each density, and how a part is drawn | `src/components/`, `src/styles/base.css`, `src/styles/motion.css`, `tokens/core.tokens.json`, `tokens/density.compact.tokens.json`, `scripts/` |
| Look | Values under a closed list of names, plus the files that carry the brand | `tokens/palette.tokens.json`, `tokens/theme.dark.tokens.json`, `tokens/theme.light.tokens.json`, `tokens/accent.*.tokens.json`, `tokens/look.tokens.json`, `src/styles/face.ts`, `src/styles/fonts/`, the logo and icon the brand records |
| Content | The product's own name, places, pages, data and definitions | `src/app.config.ts`, `app/`, `src/views/`, `src/data/`, `src/logic/` |

**Under a pointer** means a mouse or trackpad in a window at least 1024px wide. It names a way of drawing the whole page, and never the moment the pointer is over one part: that is *hover*. **Face** means the typeface, and nothing else.

To place a thing, ask these questions in order:

1. Is it this product's own words, pages, figures or choice of what to show? It is **content**.
2. Is it a value under one of the names in `tokens/look.schema.json`, such as a colour, a corner, a weight, a face, or a word that says how a state is drawn or how a page is arranged? Or is it the face's file, the logo or the icon? It is **look**.
3. Otherwise it is **engine**: a size, a space, how an arrangement is drawn, or how a part behaves and is drawn.

Three cases need care:

- The engine decides **that** something happens and how it moves, and the look decides the values it uses. A switch thumb slides: the sliding is the engine's, and the curve it follows is a look value. A table row lights on hover: the row's height is the engine's, and the colour of the light is the look's.
- How **far** or how **large** something moves is a size, so it is the engine's. The look sets only how long it takes and on which curve.
- The content decides **which** parts a page holds and what they say, including its definitions: what each figure counts. The engine decides how each part is drawn. On a list of members, the columns are content, and the way a column is drawn is the engine's.

## What a look may set

The names are in `tokens/look.schema.json`. Each says who gives it a value: `set`, by the brand, or `computed`, worked out by the engine from the set ones by one written rule (`scripts/learn/compute.ts`). A brand never writes a computed one, so no shadow, wash or glass has to be invented, and no two of them disagree.

A brand sets, for the light theme and for the dark:

| | Names |
|---|---|
| Papers | `ground` (the page), `frame` (the rail and the bar), `surface` (a card), `surface-sunk`, `surface-raised`, `surface-inverse` |
| Lines | `line`, `line-strong`, `line-control`; `field`, the paper of a field |
| Words | `ink`, `ink-2`, `ink-3`, `ink-inverse` |
| Its colour | `accent` with its `-hover`, `-ink`, `-tint` and `on-accent`; `pigment` (what the main button is filled with) with `pigment-hover` and `on-pigment` |
| Other buttons | `on-button`, `button-line`; `chosen` and `chosen-line`, the option a switch is on |
| Links | `link`, `link-hover`: the name of a record in a list, and a link that stands alone |
| The Tile | `tile`, `on-tile`, `tile-line`, `tile-mark` (the strokes of its scale), `spark` (now) |
| A table's head | `head`, `on-head` |
| The current place | `place`, `on-place`, `place-line` |
| States | `positive`, `warning`, `critical` and `info`, each a mark, its words (`-ink`) and its paper (`-tint`) |
| Charts | `series-1` to `series-6`, `chart-neutral`, `chart-neutral-strong` |
| People | `avatar-1` to `avatar-6` |

and once, for both themes:

| | Names |
|---|---|
| Corners | `radius-control` (a button), `radius-field`, `radius-card`, `radius-tag`, `radius-mark` (the end of a bar). The steps between, `radius-xs` to `radius-xl`, `radius-place` and `radius-pill`, are computed from the control's and the card's, so a nested corner always fits its parent and a checkbox never becomes a circle |
| Weights | `weight-title`, `weight-card`, `weight-figure`, `weight-label`, `weight-action`, `weight-head` |
| Letter spacing | `track-title`, `track-figure`, `track-text`, each added to the engine's own |
| Forms | Words from a short list, each drawn by the engine: `shade` (none, soft, lifted), `glow` (flat, lit), `tag` (quiet, marked, outlined, filled), `rules` (lines, room), `density` (compact, comfortable, roomy) |
| Arrangement | Four words more, which decide how a page is put together: `shell`, `hold`, `scale` and `trend` (below) |

### How a page is arranged

Colour alone does not tell two brands apart: take it away, and a page is known by where its navigation stands, what holds its parts, and how large its words are. Four words say so, and the first of each is Meridian's own.

| Word | Is |
|---|---|
| `shell` | Where the navigation stands from 744px up: `side` (a column at the left, edge to edge), `top` (a bar across the window, whose last places go to More where they do not fit), `inset` (a column on the ground, and the page a sheet of paper beside it) |
| `hold` | What holds the parts of a page: `cards` (a box each), `open` (no box, hairlines across the whole page), `bands` (large round fields of colour with paper cards in them), `rows` (no box, a strip with the part's name and dense lines under it) |
| `scale` | How far the large words stand from the small: `even`, `fine` (large and set light), `loud` (as large as the page holds), `small` (hardly larger) |
| `trend` | How the leading figure's days are drawn: `pen` (thin strokes), `bars` (columns that fill their width), `line` (a line over a wash) |

A page is written once and takes any of them: no page, view or prop changes. `src/styles/forms/` holds one stylesheet for each word but the first, and the generator brings in the chosen ones alone, through `src/styles/forms.css`, so a look pays only for what it wears. A part whose elements differ (the bar, the line) reads its word from `src/styles/look.ts`. Every rule stands inside the console's frame, so an MCP App view and the sign-in page are drawn as they always were. On a phone the navigation stays the bar at the foot; the other three words hold there too.

The engine computes the washes, the scrim, the shadows, the glass of the phone's bar, the chart's grid and glow, the lit edges, the accent's numbers, the font stacks, the tempo and the curves. An accent file holds a hue and a chroma, and may override any `theme` name for either theme.

`tokens/palette.tokens.json` is part of the look but defines no name of its own. It holds colours that the theme files refer to. The face's file, the logo and the icon are part of the look too. They are files, so they have no name in the list.

## What a look may not set

| Not the look's | Whose it is |
|---|---|
| Layout beyond the four words: the widths at which a page changes, how many columns it has, what stands beside what | Engine |
| Sizes and spacing: a look chooses one of three densities and gives no number | Engine |
| What is round for its meaning: a radio, a switch, a status dot, a person's mark | Engine |
| Which parts a page holds, and in what order | Content |
| Free CSS: a new rule, selector or animation | Engine |

A rule in a stylesheet that applies only under a pointer may set an engine name, such as a text size, a control height or the gutter. It never sets a look name: a look name has its value from the look's files alone.

A product's name is content, although the brand tool below sets it together with the look.

## How a look reaches a page

1. **Token files** in `tokens/` hold each value. `tokens/zz-meridian.resolver.json` says which files apply for a theme, an accent and a density.
2. **The generator**, `scripts/tokens.ts`, reads them.
3. **The generated stylesheets** are `src/styles/tokens.css`, which holds each name as a CSS custom property, `src/styles/theme.css`, which maps them into Tailwind, and `src/styles/forms.css`, which brings in the look's arrangement. `src/styles/look.ts` says a few values to code. Do not edit any of them. The dark theme is the default, the light theme follows the operating system or the `data-theme` attribute, and an accent follows `data-accent`.
4. **The engine reads names only.** A component asks for `surface` or `shadow-tile`, never for a colour or a shadow of its own. So a new value reaches every part with no component edit.

In an MCP App view (a view inside an AI chat client), the host's own style variables replace some of the names (`docs/surfaces.md`).

## How the list is kept true

`tokens/look.schema.json` is the list, with `"version": 3`. `tests/look-reach.test.ts` plants a value under every name and finds it in what a part draws, so no name says nothing, and `tests/look-arrange.test.ts` holds each word of the arrangement to its sheet. `tests/look-contract.test.ts` checks the list against the files. The test fails when:

- a theme file, an accent file or `tokens/look.tokens.json` defines a name that is not listed under its group, or the list holds a name that its files do not define;
- a name's type differs between the list and any file that defines it;
- an accent file overrides a name that is not listed;
- a hand-written stylesheet, meaning any file in `src/styles/` other than the generated `tokens.css`, `theme.css` and `forms.css`, or `app/globals.css`, defines a listed name;
- a listed name is missing from `src/styles/tokens.css`.

To add a name, change the token files and the list together, give it a rule in `scripts/learn/rules.ts` for a brand that does not show it, raise the list's version and write it on the name as `since`, so a brand learned before it reads as older and not as unfinished. Then update this page.

## How to change the look today

**Edit a value.** Change it in its token file, then run:

```sh
pnpm tokens
node scripts/contrast.ts
```

The first command writes the three generated stylesheets and `src/styles/look.ts`. The second checks that text and marks still read. A `theme` value has two homes, so change both theme files when the colour should differ in each. An accent file's override wins over the theme file, so if a change has no effect, look for the name there.

In a project made from Meridian, `tokens/` and `src/styles/` are Meridian's managed files. A hand edit there is your change to a managed file, and you have to deal with it at the next update. See `skills/zz-meridian/references/ownership.md`.

**Brand a product.** The brand tool sets a name, an accent, a logo, an icon and the default theme, and runs the generator for you:

```sh
node scripts/brand.ts --name "Atlas Ops" --accent azurite
node scripts/brand.ts --hex '#E4572E' --logo logo.svg --icon app-icon.svg --icon-ground '#10131c'
```

`--accent` picks a preset. `--hex`, or `--hue` with `--chroma`, makes a new accent from your own colour and adjusts it until it reads. `--theme` records the default theme. The header of `scripts/brand.ts` lists every flag. A project that has made no hand edit to what the brand generated can use `npx zz-meridian@<installed version> brand` instead (`docs/distribution.md`).

**Change the face.** `node scripts/brand.ts --look <folder>` does it with the rest of a brand. By hand, put the font file in `src/styles/fonts/` and name it in `src/styles/face.ts`, which hands it to the tokens as `--font-face-sans` and which `app/layout.tsx` imports. The `font-sans` value in `tokens/look.tokens.json` reads that property and names the fallbacks.

## Learning a brand

A brand system is one folder that holds a value for every name a brand sets, each with where it came from:

| File | Holds |
|---|---|
| `brand.json` | Each value with `from`: `given` (a person said it), `read` (declared in the material), `measured` (seen painted, with where), `chosen` (picked from a picture, which it names), `derived` (worked out, since the material does not show it, with the reason) or `ours`. Where a colour had to move to be readable, `stated` keeps the brand's own |
| `BRAND.md` | How the brand is used, in plain words. In a project that wears it, it is the register the work is judged by |
| `logo.svg`, `logo-dark.svg`, `icon.svg`, `fonts/` | Only files the person may use. A typeface that is itself open is fetched with its licence; none is taken from a website |
| `evidence/` | Pictures of what was read. It stays on the computer that learned the brand |

```sh
npx zz-meridian@latest learn <address or file>... --out <folder>
npx zz-meridian@latest learn check <folder>
npx zz-meridian@latest learn show <folder>
npx zz-meridian@latest learn use <folder>
```

A page is weighed by the area a colour paints and by what it paints, never by how often it is written. How it is put together is counted too: its fields of colour, its boxes, its hairlines, its rows, and the size and weight of its largest words. The four words of the arrangement follow from those counts, and `shell` from a page that shows the product at work. What the material does not show is filled by one written rule a name; `node scripts/learn/rules.ts` prints them. Then words and marks are moved in lightness, at the brand's own hue, only as far as reading needs. The rules run once, when a brand is learned, so a later release cannot change a brand.

A kept brand is what a new dashboard on that computer wears. A project holds its own copy in `.meridian/brand/` and its manifest names it, so it builds anywhere and an update keeps it. A name a later release adds takes its rule's value, and the update says which; a word of the arrangement takes Meridian's own instead, so an update never moves a product's navigation. `skills/zz-meridian/references/learn.md` is the way an agent learns one, and decision 0019 says why a brand is data.
