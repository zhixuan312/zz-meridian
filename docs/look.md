# The look

A Meridian product is made of three layers: the engine, the look and the content. This page says what each one holds, so you can tell where a thing belongs before you change it.

## The three layers

| Layer | Is | Lives in |
|---|---|---|
| Engine | What is the same for every product: the shell (the frame every page stands in: its navigation, its top bar and its head), the parts, the charts, the assistant, the checks, sizes, corners, spacing, stacking order, density (comfortable or compact: how high a control is and how close the rows stand), how a part is drawn, and every size that applies only under a pointer | `src/components/`, `src/styles/base.css`, `src/styles/motion.css`, `tokens/core.tokens.json`, `tokens/density.compact.tokens.json`, `scripts/` |
| Look | Values under a fixed list of names, plus the files that carry the brand | `tokens/palette.tokens.json`, `tokens/theme.dark.tokens.json`, `tokens/theme.light.tokens.json`, `tokens/accent.*.tokens.json`, `tokens/look.tokens.json`, `src/styles/fonts/`, the logo and icon the brand records |
| Content | The product's own name, places, pages, data and definitions | `src/app.config.ts`, `app/`, `src/views/`, `src/data/`, `src/logic/` |

**Under a pointer** means a mouse or trackpad in a window at least 1024px wide. It names a way of drawing the whole page, and never the moment the pointer is over one part: that is *hover*. **Face** means the typeface, and nothing else.

To place a thing, ask these questions in order:

1. Is it this product's own words, pages, figures or choice of what to show? It is **content**.
2. Is it a value under one of the names in `tokens/look.schema.json`, such as a colour, a shade, a face, a tempo or a curve? Or is it the face's file, the logo or the icon? It is **look**.
3. Otherwise it is **engine**: a size, a corner, a space, a layout, or how a part behaves and is drawn.

Three cases need care:

- The engine decides **that** something happens and how it moves, and the look decides the values it uses. A switch thumb slides: the sliding is the engine's, and the curve it follows is a look value. A table row lights on hover: the row's height is the engine's, and the colour of the light is the look's.
- How **far** or how **large** something moves is a size, so it is the engine's. The look sets only how long it takes and on which curve.
- The content decides **which** parts a page holds and what they say, including its definitions: what each figure counts. The engine decides how each part is drawn. On a list of members, the columns are content, and the way a column is drawn is the engine's.

## What a look may set

The names are in `tokens/look.schema.json`, 98 of them. Each has a group. The group says which files define it.

| Group | Files that define it | Names |
|---|---|---|
| `theme` | both theme files, the same names in each | 88 |
| `accent` | every accent file | 2 |
| `look` | `tokens/look.tokens.json` | 8 |

The `theme` names have one value in the dark theme and one in the light:

- **Paper**: the page's ground, the rail's ground (`frame`; the rail is the navigation down a page's left side), a card's paper (`surface`), recessed areas, menus and dialogs, tooltips, and the dimming behind a dialog.
- **Lines**: hairlines, control outlines, chart gridlines and the chart baseline.
- **Fills**: the hover wash, the pressed wash, and the track of a progress bar or switch.
- **Ink**: the text colours, from titles down to disabled labels and text on a dark surface.
- **Accent and pigment**: the brand colour in its forms (the colour itself, its hover, its text form, its washes and outlines) and the text that reads on it. The pigment is the one colour that fills: the main button, the Tile (the single part of an overview drawn on the brand colour) and the mark on a still card (a part shown before its data has arrived). This group also holds the values of the edge, halo and glow effects.
- **Status**: what normal, warning and critical look like, each as a mark, as text and as a wash.
- **Charts**: six series colours, the neutral bars and lines, and the strengths of area, stack and glow effects.
- **Shade**: the shadow of a card, an overlay, a control and an accent fill, the highlight along a card's top edge, and the shade the Tile casts (`shadow-tile`).
- **Glass**: the phone bar's glass: its fill, blur, edge, shade and the lens that marks the current place.

The `accent` names are the brand's hue (`accent-h`) and chroma (`accent-c`). An accent file may also override any `theme` name for either theme, such as the lightness of the accent or the colour of text on it. An override does not change the name's group.

The `look` names are the same in both themes:

- **Face**: the sans for every word and number, and the face for identifiers and code. The default look has one face, Sora, for both.
- **Tempo**: how long a press, an entrance and a growing chart take.
- **Curves**: the three motion curves, for what arrives, what moves and what should feel physical, such as the navigation marker.

`tokens/palette.tokens.json` is part of the look but defines no name of its own. It holds colours that the theme files refer to.

The face's file in `src/styles/fonts/`, the logo and the icon are part of the look too. They are files, so they have no name in the list.

## What a look may not set

A look holds values only. It does not set:

| Not the look's | Whose it is |
|---|---|
| Layout: what sits where, and at which widths it changes | Engine |
| Sizes: type sizes, control heights, row heights, widths | Engine |
| Corners and spacing | Engine |
| Which parts a page holds, and in what order | Content |
| Free CSS: a new rule, selector or animation | Engine |

A rule in a stylesheet that applies only under a pointer may set an engine name, such as a text size, a control height, the gutter or a corner. It never sets a look name: a look name has its value from the look's files alone.

A product's name is content, although the brand tool below sets it together with the look.

## How a look reaches a page

1. **Token files** in `tokens/` hold each value. `tokens/zz-meridian.resolver.json` says which files apply for a theme, an accent and a density.
2. **The generator**, `scripts/tokens.ts`, reads them.
3. **The generated stylesheets** are `src/styles/tokens.css`, which holds each name as a CSS custom property, and `src/styles/theme.css`, which maps them into Tailwind. Do not edit either one. The dark theme is the default, the light theme follows the operating system or the `data-theme` attribute, and an accent follows `data-accent`.
4. **The engine reads names only.** A component asks for `surface` or `shadow-tile`, never for a colour or a shadow of its own. So a new value reaches every part with no component edit.

In an MCP App view (a view inside an AI chat client), the host's own style variables replace some of the names (`docs/surfaces.md`).

## How the list is kept true

`tokens/look.schema.json` is the list, with `"version": 1`. `tests/look-contract.test.ts` checks it against the files. The test fails when:

- a theme file, an accent file or `tokens/look.tokens.json` defines a name that is not listed under its group, or the list holds a name that its files do not define;
- a name's type differs between the list and any file that defines it;
- an accent file overrides a name that is not listed;
- a hand-written stylesheet, meaning any file in `src/styles/` other than the two generated ones, or `app/globals.css`, defines a listed name;
- a listed name is missing from `src/styles/tokens.css`.

To add or remove a name, change the token files and the list together, then update the counts on this page.

## How to change the look today

**Edit a value.** Change it in its token file, then run:

```sh
pnpm tokens
node scripts/contrast.ts
```

The first command writes the two stylesheets. The second checks that text and marks still read. A `theme` value has two homes, so change both theme files when the colour should differ in each. An accent file's override wins over the theme file, so if a change has no effect, look for the name there.

In a project made from Meridian, `tokens/` and `src/styles/` are Meridian's managed files. A hand edit there is your change to a managed file, and you have to deal with it at the next update. See `skills/zz-meridian/references/ownership.md`.

**Brand a product.** The brand tool sets a name, an accent, a logo, an icon and the default theme, and runs the generator for you:

```sh
node scripts/brand.ts --name "Atlas Ops" --accent azurite
node scripts/brand.ts --hex '#E4572E' --logo logo.svg --icon app-icon.svg --icon-ground '#10131c'
```

`--accent` picks a preset. `--hex`, or `--hue` with `--chroma`, makes a new accent from your own colour and adjusts it until it reads. `--theme` records the default theme. The header of `scripts/brand.ts` lists every flag. A project that has made no hand edit to what the brand generated can use `npx zz-meridian@<installed version> brand` instead (`docs/distribution.md`).

**Change the face.** `node scripts/brand.ts --look <folder>` does it with the rest of a brand. By hand, put the font file in `src/styles/fonts/` and name it in `src/styles/face.ts`, which hands it to the tokens as `--font-face-sans` and which `app/layout.tsx` imports. The `font-sans` value in `tokens/look.tokens.json` reads that property and names the fallbacks.

## Learning a look

Making a look from someone's material, such as a site, a deck or a template, is not in this release. It belongs to the next version. It will write values under the names above, so it adds to this design and does not replace it.
