# 0020 · A brand arranges a page

Date: 2026-12-28 · Status: accepted

## Context

Decision 0019 gave a brand its colours, type and corners, and kept the layout Meridian's. Judges matched each learned dashboard to its brand. The owner put four side by side and said that they all looked about the same. In grey they did: one side bar, one row of cards, one size of figure, four times over. The judges had been asked which brand a page was, and colour alone answers that; nobody had asked whether two brands could be told apart without it.

## Decision

- Four words of the look arrange a page: `shell` (where the navigation stands), `hold` (what holds a part), `scale` (how large the large words are) and `trend` (how the leading figure's days are drawn).
- They are drawn by the engine, in stylesheets of its own and on the same elements, so a page that exists takes a new arrangement with no edit. A brand picks a word and brings no CSS.
- A look pays for the words it wears: the generator brings in the chosen stylesheets alone, and Meridian's own look brings in none.
- `learn` counts what a brand's pages hold and how large their words are, and chooses the words from that. A campaign's page always lies under a bar, so `shell` is read from a page that shows the product, and is otherwise worked out and named as worth a look.
- A brand is judged in grey as well as in colour.

## Consequences

- There are 144 combinations of the words, and a page has to hold in each. The parts carry this, not the pages: a rule addresses a part by a `data-` attribute that the part writes, and a test holds the two together.
- A brand's own signature that is not one of the words (a ribbon of colour, a drawn figure) is still not learned.
- A project whose brand was learned before keeps the arrangement it has until the brand is learned again.
