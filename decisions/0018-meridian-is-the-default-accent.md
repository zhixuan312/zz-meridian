# 0018 · Meridian is the default accent

Date: 2026-12-18 · Status: accepted

## Context

The template's previous default accent carried a gradient across its fill, edge, halo and ground glow. A project made with Meridian should start in the product's own colour and can change it like any other preset. That colour is one calm blue-violet without gradients, the same as Meridian's own mark, and it passes contrast in both themes.

## Decision

- The default accent is `meridian`, the first preset in `tokens/zz-meridian.resolver.json`, `src/lib/preferences.ts` and `src/app.config.ts`. It has hue 277 in both themes, chroma 0.105 in the light theme and 0.145 in the dark theme, with its own per-theme lightness and opacity overrides and `accent-sweep` 0 for a flat accent.
- `meridian` still sets only a hue and a chroma like the other presets (decision 0003), and its overrides let a hue that is unusually luminous or needs no gradient hold contrast and read flat in both themes.
- Five accents ship: Indigo (`meridian`, the default), Azurite, Verdigris, Cobalt violet and Ink. Each has an `id` and a `name` beside it, read by every place that shows an accent's name; a project's own accent shows its id with a capital, except that when that name equals a preset's name the product's name goes in front and the colour is lower case (`<app.name> indigo`), so no two accents share a name. Adding or removing a preset is its token file, the resolver and the list in `src/lib/preferences.ts`.
- `on-fill` is the colour of text and icons on `accent-fill`, defaulting to `on-accent`; a preset or a project's own accent can override it and `accent-fill` per theme like any other token. Contrast holds `on-fill` on `accent-fill` at 4.5:1 at both ends of the fill.
- A project changes it as any preset is changed: `app.accent`, `--accent`, or its own colour with `--hex` or `--hue`/`--chroma`. An updated project keeps the accent its own `src/app.config.ts` names.
- The accent's gradients multiply their hue and lightness steps by `accent-sweep`: 1 as drawn, 0 flat at one hue.

## Consequences

- Every accent computes to its own full values in both themes, at the root and on any subtree whose accent is nested in another (the Settings swatches, the Atlas stages, an embed).
- The demo and a new project open in `meridian`; an updated project keeps its colour.
- In the light theme, `meridian` holds `on-fill` on `accent-fill` at 5.64:1 at both ends, its focus ring 5.46:1 on `surface` and 4.95:1 on `ground`; in the dark theme, `on-fill` holds 4.73:1 at both ends, the ring 3.89:1 on `surface` and 4.18:1 on `ground`.
