# Planes

The planes are what a page stands on: a flat ground, which the rail shares, and surfaces that step away from it, so a page is parted by paper and hairlines and not by shadows.

Status: beta

## Anatomy

1. **Ground** (`ground`): the page, one flat colour. There is no light on it and no grain: `glow-ground` is `none` in this look, and a repeated texture stalls rasterisation on high-density screens (decision 0006).
2. **Frame** (`frame`): the rail. It is transparent, so the rail stands on the ground, parted from the page by a `line` hairline.
3. **Surface** (`surface`): cards and tables, one step from the ground, with a `line` hairline and no shadow.
4. **Surface sunk** (`surface-sunk`): recessed areas inside a surface: table heads, wells, tracks.
5. **Surface raised** (`surface-raised`): what floats: menus, dialogs, toasts, with `shadow-overlay`.
6. **Surface inverse** (`surface-inverse`): tooltips and the cursor flag.
7. **Scrim** (`scrim`): behind dialogs and sheets.

## Values

| Role | Dark (default) | Light |
|---|---|---|
| `ground` | `#0B0C10` | `#F1F2F4` |
| `frame` | transparent | transparent |
| `surface` | `#14151A` | `#FFFFFF` |
| `surface-sunk` | `#0F1014` | `#F6F7F9` |
| `surface-raised` | `#1C1D23` | `#FFFFFF` |
| `surface-inverse` | `#E9EBF3` | `#121319` |
| `scrim` | `rgba(3,4,10,0.66)` | `rgba(16,18,28,0.36)` |

The neutrals are near grey with a trace of blue, so the pigment is the one colour a page fills with.

## Behaviour

- The root carries the ground colour and the body stays transparent. An accent changes no plane.
- `data-theme` on any element scopes that subtree to a theme; the Atlas uses it to show both side by side.

## Surfaces

- **Console** and **Mobile**: as specified.
- **Embed**: `ground` and `frame` are transparent so the host shows through, and the surfaces take the host's background colours through the token bridge.

## Agents

Not applicable.

## Accessibility

- Contrast is computed on every plane in both themes (`node scripts/contrast.ts`): `ink` on `ground` 17.9:1 (dark), `ink-3` on `ground` 6.8:1 (dark) and 4.7:1 (light).

## Do and do not

- Do separate with planes and space first, hairlines second, shadows only for what floats.
- Do not add a new plane colour; if something needs to stand apart, it is a Featured metric or the overview's Tile, not a sixth surface.

## Implementation

`src/styles/base.css` (the ground) and the `ground`, `frame` and `surface` roles in `tokens/theme.*.tokens.json`. Utilities: `bg-ground`, `bg-frame`, `bg-surface`, `bg-surface-sunk`, `bg-surface-raised`, `bg-surface-inverse`, `bg-scrim`.
