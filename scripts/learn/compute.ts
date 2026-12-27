/**
 * What the engine works out from what a brand sets: every `computed` name of tokens/look.schema.json, by one rule each.
 *
 * The rules are Meridian's own. Its set values put through them give the computed values its token files hold
 * (tests/learn-compute.test.ts, name by name), so a brand's washes, shades and glass are as strong as Meridian's and only
 * their colour is the brand's. Nothing here is moved to make it read: that is `solve.ts`, once, when a brand is learned.
 */
import { hex, oklchToRgb } from '../../src/lib/color.ts';
import type { Theme } from './evidence.ts';
import { apart, lch, mix, paint, shift, type Paint } from './solve.ts';

/** A token as its file holds it: the nearest value the format can type, and the CSS where that is not the whole of it. */
export type Made = { value: unknown; css?: string };
/** Every set colour of one theme, as a brand writes it. */
export type Set = Record<string, string>;

const round = (n: number, digits = 4) => Math.round(n * 10 ** digits) / 10 ** digits;
/** A colour in the token files' own form. */
export const token = ([r, g, b, a]: Paint) => ({ colorSpace: 'srgb', components: [r, g, b].map((n) => round(Math.min(1, Math.max(0, n)))), alpha: round(a), hex: hex([r, g, b]) });
const at = (p: Paint, alpha: number): Paint => [p[0], p[1], p[2], alpha];
const css = (p: Paint) => `rgb(${p.slice(0, 3).map((n) => Math.round(n * 255)).join(' ')} / ${round(p[3])})`;
const BLACK: Paint = [0, 0, 0, 1], CLEAR: Paint = [1, 1, 1, 0];

type Shade = [y: number, blur: number, spread: number, color: Paint];
const px = (value: number) => ({ value, unit: 'px' });
const shadow = (list: Shade[], text?: string): Made => ({ value: list.map(([y, blur, spread, color]) => ({ color: token(color), offsetX: px(0), offsetY: px(y), blur: px(blur), spread: px(spread) })), css: text });
const gradient = (from: string, to: string, text: string): Made => ({ value: [{ color: from, position: 0 }, { color: to, position: 1 }], css: text });
const NO_SHADE = shadow([[0, 0, 0, at(BLACK, 0)]], 'none'), NO_LIGHT = gradient('#00000000', '#00000000', 'none');

/** How strong each wash is, and the numbers a chart and the light are drawn with. */
const STRENGTH: Record<Theme, { wash: Record<string, number>; scrim: number; tint: number; line: number; edge: number; disabled: number; numbers: Record<string, number> }> = {
  light: {
    wash: { 'chart-grid': 0.07, 'chart-axis': 0.2, 'fill-hover': 0.04, 'fill-active': 0.07, 'fill-track': 0.07 }, scrim: 0.36, tint: 0.13, line: 0.38, edge: 0.5, disabled: 0.447,
    numbers: { 'chart-glow-a': 0.14, 'chart-glow-blur': 3, 'chart-area-a': 0.14, 'chart-stack-hi': 0.78, 'chart-stack-lo': 0.24, 'chart-stack-fade': 0.45 },
  },
  dark: {
    wash: { 'chart-grid': 0.06, 'chart-axis': 0.16, 'fill-hover': 0.045, 'fill-active': 0.08, 'fill-track': 0.07 }, scrim: 0.66, tint: 0.16, line: 0.4, edge: 0.55, disabled: 0.725,
    numbers: { 'chart-glow-a': 0.24, 'chart-glow-blur': 4, 'chart-area-a': 0.3, 'chart-stack-hi': 0.92, 'chart-stack-lo': 0.2, 'chart-stack-fade': 1 },
  },
};
/** The light an accent gives off, less of it from a stronger colour. */
const LIGHT = { light: { glow: 0.12, feature: 0.045, halo: 0.12, full: 0.085 }, dark: { glow: 0.17, feature: 0.12, halo: 0.16, full: 0.095 } } as const;

const ACCENT = 'var(--accent-l) var(--accent-c) var(--accent-h)', EDGE = 'var(--accent-l-ink) var(--accent-c)';
const tint = (times: number) => `calc(var(--accent-a-tint) * ${times})`;

/** The ink as a line or a wash of it is drawn: in the hue of the paper where that has one, or a grey wash on a warm paper reads as dirt. */
export function inkOn(ink: string, ground: string): string {
  const paper = lch(ground), own = lch(ink);
  return paper.C >= 0.004 && own.C < 0.02 ? shift(ink, { C: 0.03, h: paper.h }) : ink;
}

/** How far apart two colours stand before the eye tells them from each other. */
const TOLD = 3;
/** Whether the brand's links have a colour of their own. Where they are ink, a link in a sentence takes the accent's words. */
export const colouredLinks = (light: Set, dark: Set): boolean => [light, dark].every((c) => apart(c.link!, c.ink!) >= TOLD);

/** The computed names of one theme, and the two numbers of its accent (`accent-h`, `accent-c`). */
export function compute(theme: Theme, c: Set, links: boolean): Record<string, Made> {
  const dark = theme === 'dark', s = STRENGTH[theme], light = LIGHT[theme], out: Record<string, Made> = {};
  const put = (name: string, p: Paint) => { out[name] = { value: token(p) }; };
  const number = (name: string, value: number) => { out[name] = { value: round(value, 3) }; };
  const [ink, line, accent] = [paint(c.ink!), paint(c.line!), lch(c.accent!)];
  // A line that is a thinned colour says what this look's strokes are made of; one that is a plain colour does not, and the ink does.
  const stroke = at(line[3] > 0 && line[3] < 1 ? line : paint(inkOn(c.ink!, c.ground!)), 1), cast = dark ? BLACK : stroke;

  for (const [name, share] of Object.entries(s.wash)) put(name, at(stroke, share));
  const ground = lch(c.ground!);
  put('scrim', at(dark ? paint(shift(c.ground!, { L: 0.109, C: Math.min(0.018, ground.C * 2) })) : stroke, s.scrim));
  const quiet = lch(c['ink-3']!);
  put('ink-disabled', paint(shift(c['ink-3']!, { L: quiet.L + (lch(c.surface!).L - quiet.L) * s.disabled })));

  const link = (name: string, reads: string, value: string) => { out[name] = { value: token(paint(value)), css: `var(--${reads})` }; };
  if (links) { link('link-quiet', 'link', c.link!); link('link-inline', 'link', c.link!); link('link-inline-hover', 'link-hover', c['link-hover']!); }
  else { out['link-quiet'] = { value: token(paint(c['ink-2']!)), css: 'currentColor' }; link('link-inline', 'accent-ink', c['accent-ink']!); link('link-inline-hover', 'ink', c.ink!); }

  // The accent's numbers: the light and the glass are drawn from them, so they are the brand's own colours taken apart.
  const words = lch(c['accent-ink']!), wash = paint(c['accent-tint']!)[3], less = Math.min(1, light.full / Math.max(accent.C, 0.001));
  number('accent-h', accent.h); number('accent-c', accent.C);
  number('accent-l', accent.L); number('accent-l-hover', lch(c['accent-hover']!).L); number('accent-l-ink', words.L);
  number('accent-k-ink', accent.C < 0.002 ? 1 : words.C / accent.C); number('accent-sweep', 0);
  number('accent-a-tint', wash < 1 ? wash : s.tint); number('accent-a-line', s.line); number('accent-a-edge', s.edge);
  number('accent-a-glow', light.glow * less); number('accent-a-feature', light.feature * less); number('accent-a-halo', light.halo * less);

  /** An edge in a hue: as light as its words, as strong in colour as its mark. */
  const edge = (mark: string, name: string): Paint => { const m = lch(c[mark]!); return [...oklchToRgb(lch(c[name]!).L, m.C, m.h), s.line]; };
  put('accent-line', edge('accent', 'accent-ink')); put('info-line', edge('info', 'info-ink'));
  link('on-fill', 'on-pigment', c['on-pigment']!);
  out['accent-fill'] = gradient(hex(paint(c.pigment!)), hex(paint(c.pigment!)), 'linear-gradient(180deg, var(--pigment), var(--pigment))');
  out['edge-lit'] = gradient(hex(paint(c['accent-ink']!)), '#00000000', `linear-gradient(215deg, oklch(${EDGE} var(--accent-h) / var(--accent-a-edge)), oklch(${EDGE} calc(var(--accent-h) + 30 * var(--accent-sweep)) / calc(var(--accent-a-edge) * 0.4)) 40%, transparent 72%)`);

  for (const name of ['shadow-halo', 'shadow-card', 'shadow-control', 'shadow-accent']) out[name] = NO_SHADE;
  out['glow-ground'] = NO_LIGHT; out['glow-feature'] = NO_LIGHT;
  put('highlight-top', CLEAR);
  out['shadow-raise'] = shadow(dark ? [[24, 60, -30, at(cast, 0.8)]] : [[1, 2, 0, at(cast, 0.05)], [18, 40, -20, at(cast, 0.12)]]);
  out['shadow-overlay'] = shadow([...(dark ? [[16, 40, 0, at(cast, 0.5)]] : [[1, 2, 0, at(cast, 0.06)], [16, 40, -8, at(cast, 0.14)]]) as Shade[], [0, 0, 1, at(stroke, 0.08)]]);
  const tile = paint(c.tile!);
  out['shadow-tile'] = shadow([[2, 6, 0, at(tile, 0.1)], [22, 44, -18, at(tile, 0.42)]], '0 2px 6px color-mix(in srgb, var(--tile) 10%, transparent), 0 22px 44px -18px color-mix(in srgb, var(--tile) 42%, transparent)');
  out['shadow-marker'] = shadow([[0, 12, 0, paint(c.accent!)]], '0 0 12px var(--accent)');

  for (const [name, value] of Object.entries(s.numbers)) out[name] = { value };

  // The phone bar's glass: the raised paper thinned, words as far from it as the darkest thing that can lie under it asks.
  const own = lch(c.ink!), under = dark ? paint(c.ground!) : stroke, face = mix(c.surface!, c['surface-raised']!, 0.5);
  put('glass-in', dark ? ink : paint(shift(c.ink!, { L: 0.156 })));
  put('glass-in2', paint(dark ? mix(c.ink!, c['ink-2']!, 0.46) : shift(c.ink!, { L: 0.202, C: own.C * 1.5 })));
  out['glass-ac'] = { value: token(paint(c['accent-ink']!)), css: 'oklch(var(--accent-l-ink) calc(var(--accent-c) * var(--accent-k-ink)) var(--accent-h))' };
  put('glass-under', at(under, 1));
  put('glass-face', at(paint(face), 0.56));
  put('glass-face-bottom', at(paint(dark ? face : shift(c.ink!, { L: lch(face).L - 0.082, C: own.C * 1.8 })), 0.56));
  const filter = (text: string): Made => ({ value: text, css: text });
  out['glass-blur'] = filter(dark ? 'blur(16px) saturate(2)' : 'blur(14px) saturate(2.4) brightness(0.97)');
  out['glass-edge'] = filter(dark ? 'blur(2px) saturate(2) brightness(1.5)' : 'blur(1.5px) saturate(2.6) brightness(0.86)');
  const shine = at([1, 1, 1, 1], 0.6);
  out['glass-shade'] = shadow([[2, 1, -1.5, shine]], `inset 2px 2px 1px -1.5px rgb(255 255 255 / 0.6), inset -2px -2px 1px -1.5px rgb(255 255 255 / 0.36), inset 0 0 0 1px rgb(255 255 255 / 0.1), inset 0 -10px 16px -12px oklch(${ACCENT} / ${tint(1.2)})`);
  out['glass-cast'] = shadow([[14, 30, -8, at(cast, dark ? 0.5 : 0.32)]], dark
    ? `0 10px 30px -6px ${css(at(cast, 0.5))}, 0 2px 6px ${css(at(cast, 0.25))}`
    : `0 0 0 0.5px ${css(at(cast, 0.2))}, 0 14px 30px -8px ${css(at(cast, 0.32))}, 0 2px 6px ${css(at(cast, 0.12))}`);
  out['glass-lens'] = gradient(hex(paint(c.accent!)), hex(paint(c.accent!)), `linear-gradient(180deg, oklch(${ACCENT} / ${tint(0.65)}), oklch(${ACCENT} / ${tint(1.4)}))`);
  out['glass-lens-shade'] = shadow([[1.5, 1, -1, shine]], `inset 1.5px 1.5px 1px -1px rgb(255 255 255 / 0.6), inset -1.5px -1.5px 1px -1px rgb(255 255 255 / 0.4), inset 0 -6px 10px -7px rgb(255 255 255 / 0.3), 0 2px 10px -2px oklch(${ACCENT} / ${tint(1.4)})`);
  out['glass-held'] = gradient('#FFFFFF', '#FFFFFF', dark ? 'linear-gradient(180deg, rgb(255 255 255 / 0.12), rgb(255 255 255 / 0.06))' : 'linear-gradient(180deg, rgb(255 255 255 / 0.75), rgb(255 255 255 / 0.3))');
  return out;
}

const FALLBACK = { sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'], serif: ['ui-serif', 'Georgia', 'Times New Roman', 'serif'] };
const quoted = (family: string) => (/\s/.test(family) ? `"${family}"` : family);

/** The computed names that are one for both themes: the face, and the corners that hang on the two a brand sets. */
export function computeOnce(set: { 'radius-control': number; 'radius-card': number }, face: { name: string; kind: 'sans' | 'serif'; width: number }): Record<string, Made> {
  const control = set['radius-control'], card = set['radius-card'], families = FALLBACK[face.kind];
  const corner = (value: number, text: string): Made => ({ value: px(value), css: text });
  const time = (value: number): Made => ({ value: { value, unit: 'ms' } }), curve: Made = { value: [0.2, 0.7, 0.2, 1] };
  return {
    'font-sans': { value: [face.name, ...families], css: `var(--font-face-sans, "${face.name}"), ${families.map(quoted).join(', ')}` },
    'font-mono': { value: [face.name, ...families], css: 'var(--font-sans)' },
    'face-width': { value: round(face.width, 3) },
    'radius-xs': corner(Math.min(control / 2, 6), 'min(calc(var(--radius-control) / 2), 6px)'),
    'radius-sm': corner(Math.max(0, Math.min(control - 2, card - 4)), 'max(0px, min(calc(var(--radius-control) - 2px), calc(var(--radius-card) - 4px)))'),
    'radius-md': corner(control, 'var(--radius-control)'),
    'radius-lg': corner(card, 'var(--radius-card)'),
    'radius-xl': corner(Math.min(card * 1.5, 32), 'min(calc(var(--radius-card) * (1.5 - 0.5 * var(--pointer))), 32px)'),
    'radius-place': corner(Math.min(control, card * 0.75), 'min(var(--radius-control), calc(var(--radius-card) * 0.75))'),
    'radius-pill': corner(control * 4, 'calc(var(--radius-control) * 4)'),
    'dur-press': time(100), 'dur-enter': time(240), 'dur-grow': time(960),
    'ease-out': curve, 'ease-in-out': curve, 'ease-spring': curve,
  };
}
