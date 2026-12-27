# 0019 · A brand is values with their sources

Date: 2026-12-28 · Status: accepted; decision 0020 changes what it says of layout

## Context

People want a dashboard that looks like their own company's. An earlier attempt put a design system's own components into Meridian's pages: it passed every check and did not look like the brand, because it had never been put beside the brand's real pages. ZZ Deck learns a template once and makes every deck in it after; a dashboard had nothing like it.

A trial gave Meridian's pages the values of four very different brands and changed no component. A judge who had built none of it, shown only pictures, matched all four among decoys, and named what still gave each away. Every reason was a value with no name, or a rule that chose badly.

## Decision

- A brand system is a folder of values under the look's closed list, each with where it came from. It holds no layout, no component and no CSS.
- The list says which names a brand sets and which the engine works out. A form (how a state is drawn, how large things are) is a word from a short list.
- What the material does not show is filled by one written rule a name and marked `derived`. Nothing invented is passed off as the brand's.
- No typeface or logo is taken from a website. An open typeface is fetched from npm with its licence; for any other the nearest open one stands in, and says so.
- The solver runs when a brand is learned and never again. A project holds its own copy, which is never rewritten, and an update never reads the computer's store.
- Likeness is judged by somebody who built none of it, beside the brand's real pages, and more than once: each round found what the one before could not.

## Consequences

- Corners, weights and letter spacing are the look's now. Sizes, spacing and layout stay the engine's, so a dashboard in a brand is as tidy as Meridian's own, and a brand whose signature is its layout keeps only the rest of it.
- A product in a learned brand has one accent, and the accent presets are not offered in it.
- Adding a name to the list means a token in both themes, a part that draws it, a rule, and the list's version on it.
