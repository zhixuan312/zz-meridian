/**
 * Every foreground the specifications put on a background, with the contrast it needs: text 4.5:1; focus rings,
 * control outlines and chart marks 3:1 (WCAG 1.4.11). A background given as a list is composited in order over the
 * ground. Pure data, so the contrast gate and the Atlas's colour page measure the same pairs.
 */
export const TEXT = 4.5, UI = 3;
export type Pair = [fg: string, bg: string | string[], min: number, what: string];

export const PAIRS: Pair[] = [
  ['ink', 'ground', TEXT, 'body text on the page'],
  ['ink', 'surface', TEXT, 'body text in a card'],
  ['ink', 'surface-raised', TEXT, 'text in a menu or dialog'],
  ['ink-2', 'ground', TEXT, 'secondary copy on the page'],
  ['ink-2', 'surface', TEXT, 'secondary copy and inactive navigation'],
  ['ink-2', 'surface-sunk', TEXT, 'a segmented option at rest'],
  ['ink-2', ['frame'], TEXT, 'inactive navigation in the rail'],
  ['ink-3', ['frame'], TEXT, 'a group label in the rail'],
  ['on-place', ['frame', 'place'], TEXT, 'the current place in the rail'],
  ['accent-ink', ['frame', 'accent-tint'], TEXT, 'the mark of the current place in the rail, under a finger'],
  ['ink-3', 'ground', TEXT, 'captions on the page'],
  ['ink-3', 'surface', TEXT, 'axis ticks, captions and placeholders in a card'],
  ['ink-3', 'surface-sunk', TEXT, 'captions in a recessed area'],
  ['on-head', 'head', TEXT, 'a table head'],
  ['ink-3', 'surface-raised', TEXT, 'a shortcut hint in a menu'],
  ['ink', ['surface', 'fill-hover'], TEXT, 'a row under the pointer'],
  ['tile-mark', 'tile', UI, 'a stroke of the Tile\'s scale'],
  ['ink', 'field', TEXT, 'what is written in a field'],
  ['ink-3', 'field', TEXT, 'the hint in an empty field'],
  ['ink', 'chosen', TEXT, 'the chosen option of a switch'],
  ['on-button', 'surface', TEXT, 'a button that is not the main one'],
  ['on-button', 'surface-sunk', TEXT, 'a button that is not the main one, under the pointer'],
  ['ink-inverse', 'surface-inverse', TEXT, 'tooltip text'],
  ['on-accent', 'accent', TEXT, 'primary button label'],
  ['on-pigment', 'pigment', TEXT, 'words on the main button'],
  ['on-pigment', 'pigment-hover', TEXT, 'words on the main button under the pointer'],
  ['on-tile', 'tile', TEXT, 'words on the Tile'],
  ['on-accent', 'accent-hover', TEXT, 'a mark on a control that is on, under the pointer'],
  ['link', 'surface', TEXT, 'a record\'s link in a card'],
  ['link', 'ground', TEXT, 'a record\'s link on the page'],
  ['link-hover', 'surface', TEXT, 'a record\'s link in a card, under the pointer'],
  ['link-hover', 'ground', TEXT, 'a record\'s link on the page, under the pointer'],
  ['link-inline', 'surface', TEXT, 'a link in a sentence in a card'],
  ['link-inline', 'ground', TEXT, 'a link in a sentence on the page'],
  ['link-inline-hover', 'surface', TEXT, 'a link in a sentence in a card, under the pointer'],
  ['link-inline-hover', 'ground', TEXT, 'a link in a sentence on the page, under the pointer'],
  ['accent-ink', 'surface', TEXT, 'the mark of a sorted column'],
  ['accent-ink', ['surface', 'accent-tint'], TEXT, 'a count on the active tab'],
  ['info-ink', 'surface', TEXT, 'news in a card'],
  ['info-ink', ['surface', 'info-tint'], TEXT, 'a badge that is only news'],
  ['ink', ['surface', 'accent-tint'], TEXT, 'a selected row'],
  ['ink-2', ['surface', 'accent-tint'], TEXT, 'muted text in a selected row or on an accent wash (ink-3 is not enough there)'],
  ['ink-2', ['surface', 'fill-track'], TEXT, 'a count on an inactive tab'],
  ['positive-ink', 'surface', TEXT, 'an improving delta'],
  ['positive-ink', ['surface', 'positive-tint'], TEXT, 'a positive badge'],
  ['warning-ink', 'surface', TEXT, 'a warning message'],
  ['warning-ink', ['surface', 'warning-tint'], TEXT, 'a warning badge'],
  ['critical-ink', 'surface', TEXT, 'an error message'],
  ['critical-ink', 'ground', TEXT, 'an error under a field on the page'],
  ['critical-ink', ['surface', 'critical-tint'], TEXT, 'a critical badge'],
  ['accent', 'surface', UI, 'focus ring, active marker and the highlighted mark in a card'],
  ['accent', 'ground', UI, 'focus ring on the page'],
  ['line-control', 'surface', UI, 'a checkbox or radio at rest'],
  ['line-control', 'surface', UI, 'the track of a switch that is off, at rest'],
  ['info', 'surface', UI, 'the dot of a state that is only news'],
  ['positive', 'surface', UI, 'a positive status dot'],
  ['warning', 'surface', UI, 'a warning status dot'],
  ['critical', 'surface', UI, 'a critical status dot'],
  ['chart-neutral-strong', 'surface', UI, 'a neutral comparison line'],
  ['chart-neutral', ['surface', 'fill-track'], 1.15, 'a quiet bar on its track, told by where it ends'],
  ['series-1', 'surface', UI, 'chart slot 1'],
  ['series-2', 'surface', UI, 'chart slot 2'],
  ['series-3', 'surface', UI, 'chart slot 3'],
  ['series-4', 'surface', UI, 'chart slot 4'],
  ['series-6', 'surface', UI, 'chart slot 6'],
  ['glass-in', ['glass-under', 'glass-face'], 5, 'the active place on the phone bar glass'],
  ['glass-in', ['glass-under', 'glass-face-bottom'], 5, 'the active place on the phone bar glass, at its darkest'],
  ['glass-in2', ['glass-under', 'glass-face'], 5, 'an inactive place on the phone bar glass'],
  ['glass-in2', ['glass-under', 'glass-face-bottom'], 5, 'an inactive place on the phone bar glass, at its darkest'],
];

/**
 * A mark the specifications mix rather than name: `fg` mixed into `bg` in OKLab, as `color-mix(in oklab, ...)` mixes,
 * by the share the number token `share` holds, and measured on that same background.
 */
export type Mix = [fg: string, share: string, bg: string, min: number, what: string];

export const MIXES: Mix[] = [
  ['accent', 'chart-stack-hi', 'surface', UI, 'the deepest part of a stack'],
];

/** An avatar's initials as the part draws them: its tint mixed toward the ink, on the same tint thinned into the paper, both in OKLab. */
export const AVATARS = { tints: ['avatar-1', 'avatar-2', 'avatar-3', 'avatar-4', 'avatar-5', 'avatar-6'], ground: 0.22, letters: 0.52, min: TEXT } as const;

/**
 * The heart of the light on the Tile's scale as the part draws it: `spark` with each channel lit by this many of 255. On a
 * Tile paler than `pale` (its OKLCH lightness) a lit heart would not be seen, and it is the Tile's own hue at `dark`
 * (`.light-heart` in src/styles/base.css). A look that gives off no light draws today's stroke in `spark` itself.
 */
export const SPARK = { lift: [28, 66, 121], ground: 'tile', pale: 0.64, dark: 0.3, min: UI } as const;
