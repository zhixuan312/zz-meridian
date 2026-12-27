/**
 * What must read in a brand's look, and what moves so that it does.
 *
 * Papers stay as they are. A word or a mark moves in lightness only, at its own hue, to the nearest place where every
 * pair it stands in passes; the pairs are the engine's own list (`src/lib/contrast-pairs.ts`). The six chart colours are
 * chosen together. Everything is measured on the six-digit colour that is written, so a rounding cannot fail a pair later.
 */
import { AVATARS, MIXES, PAIRS, SPARK, TEXT } from '../../src/lib/contrast-pairs.ts';
import { deltaE, hex, oklchOf, oklchToRgb, over, parse, ratio, rgbToOklab, simulate } from '../../src/lib/color.ts';
import { load, resolver, tokensOf } from '../tokens.ts';
import { compute, inkOn } from './compute.ts';
import type { Theme } from './evidence.ts';
import type { BrandSystem, Value } from './system.ts';

export type Paint = [number, number, number, number];
export type Lch = { L: number; C: number; h: number };
/** The colours of one theme by name; null is a name nobody has decided. */
export type Colours = Record<string, string | null>;

// ---- colours -------------------------------------------------------------------------------------------------------

export const paint = (value: string): Paint => parse(value) as Paint;
export function lch(value: string): Lch {
  const p = paint(value), { L, C } = oklchOf(p), [, a, b] = rgbToOklab(p);
  return { L, C, h: C < 0.002 ? 0 : (Math.atan2(b, a) * 180 / Math.PI + 360) % 360 };
}
/** The colour as six hex digits: lightness and hue are kept, and chroma gives way where a screen cannot show it. */
export function colour({ L, C, h }: Lch): string {
  const l = Math.min(1, Math.max(0, L));
  const shows = (c: number) => { const [x, a, b] = rgbToOklab(oklchToRgb(l, c, h)); return Math.abs(x - l) < 0.004 && Math.abs(Math.hypot(a, b) - c) < 0.004; };
  let c = Math.max(0, C);
  if (!shows(c)) { let low = 0; for (let n = 0; n < 12; n++) { const mid = (low + c) / 2; if (shows(mid)) low = mid; else c = mid; } c = low; }
  return hex(oklchToRgb(l, c, h));
}
export const shift = (value: string, change: Partial<Lch>): string => colour({ ...lch(value), ...change });
export const contrast = (a: string, b: string): number => ratio(paint(a), paint(b));
export const apart = (a: string, b: string): number => deltaE(paint(a), paint(b));
/** `share` of the first in the second, mixed as the engine's stylesheets mix them. */
export function blend(a: Paint, b: Paint, share: number): Paint {
  const p = rgbToOklab(a), q = rgbToOklab(b), [L, x, y] = p.map((v, i) => v * share + q[i]! * (1 - share)) as [number, number, number];
  return [...oklchToRgb(L, Math.hypot(x, y), Math.atan2(y, x) * 180 / Math.PI), 1];
}
export const mix = (a: string, b: string, share: number): string => hex(blend(paint(a), paint(b), share));
/** Degrees between two hues, 0 to 180. */
export const turn = (a: number, b: number): number => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
/** The colour at this hue and chroma that has `want` contrast with a ground, on the side where the ground's words stand. */
export function reading(want: number, ground: string, { C, h }: Pick<Lch, 'C' | 'h'>): string {
  const dark = lch(ground).L > 0.6;
  let near = lch(ground).L, far = dark ? 0 : 1;
  for (let n = 0; n < 16; n++) { const L = (near + far) / 2; if (contrast(colour({ L, C, h }), ground) >= want) far = L; else near = L; }
  return colour({ L: far, C, h });
}
/** White or near-black, whichever reads better on a fill; white where both do, as brands write it. */
export const wordsOn = (fill: string, ink = '#0B0C12'): string => (contrast('#FFFFFF', fill) >= TEXT || contrast('#FFFFFF', fill) >= contrast(ink, fill) ? '#FFFFFF' : ink);

// ---- what the engine works out itself -----------------------------------------------------------------------------

/** The strengths of the engine's own washes and of the deepest part of a stack, as Meridian's files hold them. */
const strengths = new Map<Theme, Record<string, number>>();
function strengthOf(theme: Theme): Record<string, number> {
  let s = strengths.get(theme);
  if (!s) {
    s = Object.fromEntries(tokensOf(load(resolver().mods.theme!.contexts[theme]!)).map((t) => [t.name, typeof t.value === 'number' ? t.value : Number(t.value?.alpha ?? 1)]));
    strengths.set(theme, s);
  }
  return s;
}
/**
 * The names of the pairs that a brand does not set, as `compute.ts` works them out: a wash is the line's or the ink's
 * colour at Meridian's strength. Said here again, and lightly, since a value is tried hundreds of times;
 * tests/brand-system-solve.test.ts holds the two together. The phone bar's glass is asked of `compute.ts` itself.
 */
function computed(theme: Theme, name: string, c: Colours): Paint | null {
  const of = (n: string) => (c[n] ? paint(c[n]) : null);
  if (name.startsWith('fill-')) { const line = of('line'), stroke = line && line[3] > 0 && line[3] < 1 ? line : c.ink && c.ground ? paint(inkOn(c.ink, c.ground)) : null; return stroke && [stroke[0], stroke[1], stroke[2], strengthOf(theme)[name]!]; }
  if (name === 'link-inline') return of('accent-ink');
  if (name === 'link-inline-hover') return of('ink');
  if (!name.startsWith('glass-') || Object.values(c).some((v) => !v)) return null;
  const { components, alpha } = compute(theme, c as Record<string, string>, false)[name]!.value as { components: [number, number, number]; alpha: number };
  return [...components, alpha];
}
const colourOf = (theme: Theme, name: string, c: Colours): Paint | null => (c[name] ? paint(c[name]) : name in c ? null : computed(theme, name, c));
export { computed as computedColour };

// ---- the pairs ----------------------------------------------------------------------------------------------------

/** One thing that must read: `move` is the name that moves when it does not. */
type Need = { move: string; on: string[]; min: number; what: string; measure: (c: Colours) => number | null };
const needsOf = new Map<Theme, Need[]>();
export function needs(theme: Theme): Need[] {
  const known = needsOf.get(theme);
  if (known) return known;
  const flat = (c: Colours, layers: string[]): Paint | null => {
    let back = colourOf(theme, 'ground', c);
    for (const layer of layers) { const p = colourOf(theme, layer, c); if (!back || !p) return null; back = over(p, back) as Paint; }
    return back;
  };
  const out: Need[] = [];
  for (const [fg, bg, min, what] of PAIRS) {
    // A computed word moves by the name it is worked out from. A link in a sentence is the brand's link or its accent's
    // words, whichever the engine draws: each is held to both papers.
    const on = [bg].flat(), move = { 'link-inline': 'accent-ink', 'link-inline-hover': 'ink', 'glass-in': 'ink', 'glass-in2': theme === 'light' ? 'ink' : 'ink-2' }[fg] ?? fg;
    out.push({ move, on, min, what, measure: (c) => { const back = flat(c, on), p = colourOf(theme, fg, c); return back && p && ratio(over(p, back), back); } });
  }
  for (const [fg, share, bg, min, what] of MIXES) out.push({ move: fg, on: [bg], min, what, measure: (c) => { const back = flat(c, [bg]), p = colourOf(theme, fg, c); return back && p && ratio(blend(over(p, back) as Paint, back, strengthOf(theme)[share]!), back); } });
  for (const tint of AVATARS.tints) out.push({ move: tint, on: ['surface'], min: AVATARS.min, what: 'the initials on it', measure: (c) => {
    const back = flat(c, ['surface']), hue = colourOf(theme, tint, c), ink = colourOf(theme, 'ink', c);
    return back && hue && ink && ratio(blend(hue, ink, AVATARS.letters), blend(hue, back, AVATARS.ground));
  } });
  out.push({ move: 'spark', on: [SPARK.ground], min: SPARK.min, what: "the light on the Tile's scale", measure: (c) => {
    const back = flat(c, [SPARK.ground]), spark = colourOf(theme, 'spark', c);
    if (!back || !spark) return null;
    const at = lch(hex(back));
    return ratio(at.L > SPARK.pale ? [...oklchToRgb(SPARK.dark, at.C, at.h), 1] : [...SPARK.lift.map((n, i) => Math.min(1, spark[i]! + n / 255)), 1] as Paint, back);
  } });
  out.push({ move: 'spark', on: [SPARK.ground], min: SPARK.min, what: 'now on the Tile, a stroke', measure: (c) => { const back = flat(c, [SPARK.ground]), spark = colourOf(theme, 'spark', c); return back && spark && ratio(over(spark, back), back); } });
  needsOf.set(theme, out);
  return out;
}

export type Miss = { name: string; theme: Theme; with: string; ratio: number; min: number; what: string };
/** Every pair that does not read. A pair with an undecided name is not measured: that name is a fault of its own. */
export function misses(theme: Theme, c: Colours): Miss[] {
  return needs(theme).flatMap((n) => { const r = n.measure(c); return r !== null && !(r >= n.min) ? [{ name: n.move, theme, with: n.on.join(' over '), ratio: Math.floor(r * 100) / 100, min: n.min, what: n.what }] : []; });
}

// ---- the chart's six ----------------------------------------------------------------------------------------------

const SERIES = [1, 2, 3, 4, 5, 6].map((n) => `series-${n}`);
/** The engine's chart checks (`scripts/contrast.ts`, `palette`): lightness, least chroma, and what neighbours must differ by. */
export const CHART = { band: { light: [0.43, 0.77], dark: [0.48, 0.67] }, chroma: 0.1, seen: 15, cvd: 8 } as const;
const seenApart = (a: string, b: string) => { const [p, q] = [paint(a), paint(b)]; return { seen: deltaE(p, q), cvd: Math.min(...(['protan', 'deutan'] as const).map((k) => deltaE(simulate(p, k), simulate(q, k)))) }; };
export type ChartFault = { name: string; fault: string };
/** `series-1` may be paler in chroma than the rest: it is the brand's own colour, and a grey brand is grey. */
export function chartFaults(theme: Theme, c: Colours): ChartFault[] {
  const out: ChartFault[] = [], [low, high] = CHART.band[theme];
  SERIES.forEach((name, i) => {
    const value = c[name], next = c[SERIES[i + 1] ?? ''];
    if (!value) return;
    const { L, C } = lch(value);
    if (L < low - 0.005 || L > high + 0.005) out.push({ name, fault: `lightness ${L.toFixed(3)} is outside ${low} to ${high}, where a chart's marks are` });
    if (i > 0 && C < CHART.chroma) out.push({ name, fault: `chroma ${C.toFixed(3)} is under ${CHART.chroma.toFixed(2)}, so it would read as a grey` });
    if (!next) return;
    const d = seenApart(value, next);
    if (d.seen < CHART.seen) out.push({ name: SERIES[i + 1]!, fault: `it is ${d.seen.toFixed(1)} from ${name} beside it, and needs ${CHART.seen}` });
    if (d.cvd < CHART.cvd) out.push({ name: SERIES[i + 1]!, fault: `in colour-blind sight it is ${d.cvd.toFixed(1)} from ${name} beside it, and needs ${CHART.cvd}` });
  });
  return out;
}

/** Hues that look like themselves at a chart's lightness. Between them lie olive and mud. */
const HUES = [252, 190, 158, 78, 48, 345, 318, 290, 222];
/** Hues near a red are left to what is wrong. */
const ALARM = 22;
type Mark = { value: string; h: number; L: number; cost: number; labs: number[][] };
const labsOf = (value: string) => { const p = paint(value); return [p, simulate(p, 'protan'), simulate(p, 'deutan')].map((x) => rgbToOklab(x)); };
const far = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!) * 100;
/**
 * Six colours that hold beside each other. The first is the brand's, moved only as the checks need. The others are given
 * ones, kept as near as they can be, or hues around the wheel from the brand's at one chroma and near one lightness, so
 * that they belong together. A beam of the best rows is kept from one slot to the next: the same brand always gives the
 * same six. Null when no row passes, which a paper of the chart's own middle lightness can cause.
 */
export function chartColours(theme: Theme, c: Colours, targets: (string | null)[], like: (string | null)[] = [], hard = false): string[] | null {
  const surface = c.surface!, brand = lch(targets[0]!), [low, high] = CHART.band[theme], grey = brand.C < 0.05;
  const pairs = new Map(needs(theme).filter((n) => SERIES.includes(n.move)).map((n) => [n.move, n.min + 0.05]));
  const chroma = grey ? CHART.chroma + 0.008 : Math.min(0.155, Math.max(CHART.chroma + 0.008, brand.C * 0.8));
  const steps = hard ? 14 : 6, levels = Array.from({ length: steps + 1 }, (_, n) => low + 0.006 + n * (high - low - 0.012) / steps), hues = hard ? Array.from({ length: 18 }, (_, n) => n * 20) : HUES, middle = theme === 'light' ? 0.6 : 0.62;
  const make = (slot: number, at: Lch, cost: number, floor: number): Mark[] => {
    const value = colour(at), now = lch(value);
    if (now.C < floor || now.L < low || now.L > high || contrast(value, surface) < (pairs.get(SERIES[slot]!) ?? 0)) return [];
    return [{ value, h: at.h, L: now.L, cost, labs: labsOf(value) }];
  };
  const near = (slot: number, target: string): Mark[] => {
    const at = lch(target), floor = slot === 0 ? 0 : CHART.chroma + 0.002, out: Mark[] = [];
    if (at.L >= low && at.L <= high && at.C >= floor && contrast(target, surface) >= (pairs.get(SERIES[slot]!) ?? 0)) out.push({ value: target, h: at.h, L: at.L, cost: 0, labs: labsOf(target) });
    for (const L of levels) for (const dh of slot === 0 ? [0] : [0, 10, -10, 20, -20]) out.push(...make(slot, { L, C: Math.max(at.C, floor), h: (at.h + dh + 360) % 360 }, 1 + Math.abs(L - at.L) * 40 + Math.abs(dh) * 0.25, floor));
    return out;
  };
  const around = (slot: number): Mark[] => hues.flatMap((h) => {
    if (!grey && turn(h, brand.h) < 28) return [];
    const from = grey ? 90 : turn(h, brand.h);
    // Only an amber is itself when it is this pale; a pale teal beside deep colours is the loudest thing on a chart.
    return levels.filter((L) => hard || L < 0.68 || h === 78).flatMap((L) => make(slot, { L, C: chroma, h }, Math.abs(L - (h === 78 ? middle + 0.06 : middle)) * 40 + (turn(h, ALARM) < 30 ? 5 : 0) + (slot === 1 && (from < 60 || h === 158 || h === 78) ? 3 : 0) + (like[slot] && turn(lch(like[slot]).h, h) > 14 ? 5 : 0), CHART.chroma + 0.002));
  });
  let rows: { marks: Mark[]; cost: number }[] = near(0, targets[0]!).map((m) => ({ marks: [m], cost: m.cost * 6 }));
  for (let slot = 1; slot < 6; slot++) {
    const next = targets[slot] ? near(slot, targets[slot]!) : around(slot), grown: typeof rows = [];
    for (const row of rows) for (const mark of next) {
      const last = row.marks[slot - 1]!, seen = far(last.labs[0]!, mark.labs[0]!), cvd = Math.min(far(last.labs[1]!, mark.labs[1]!), far(last.labs[2]!, mark.labs[2]!));
      if (seen < CHART.seen + 0.4 || cvd < CHART.cvd + 0.4) continue;
      let cost = row.cost + mark.cost + Math.max(0, 14 - cvd) * 0.3;
      for (const m of row.marks) { const d = far(m.labs[0]!, mark.labs[0]!); if (d < (hard ? 5 : 9) && !targets[slot]) { cost = Infinity; break; } cost += Math.max(0, 16 - d) * 0.6 + (turn(m.h, mark.h) < 28 ? 16 : 0); }
      if (cost < Infinity) grown.push({ marks: [...row.marks, mark], cost });
    }
    // Rows of one cost are kept in the order they were made, so nothing depends on chance.
    rows = grown.sort((a, b) => a.cost - b.cost).slice(0, 160);
  }
  // A grey-toned card in the middle of the scale leaves little room: the whole wheel is looked at before giving up.
  return rows[0]?.marks.map((m) => m.value) ?? (hard ? null : chartColours(theme, c, targets, like, true));
}

// ---- the solver ---------------------------------------------------------------------------------------------------

/** What a value that moves is held to beyond the pair's own number. One that reads as it is stays, bare. */
const MARGIN = 0.08;
/** What moves first: a fill, then the words on it. Anything the pairs name and this does not comes last, as a word. */
const ORDER = ['accent', 'accent-hover', 'pigment', 'pigment-hover', 'tile', 'on-accent', 'on-pigment', 'on-tile', 'spark', 'ink', 'ink-2', 'ink-3', 'accent-ink'];
const STATED = new Set<Value['from']>(['given', 'read', 'measured', 'chosen']);
export type Move = { theme: Theme; name: string; from: string; to: string; for: string };
export type Unmet = Miss & { value: string };
export type Solved = { system: BrandSystem; moved: Move[]; unmet: (Unmet | (ChartFault & { theme: Theme }))[]; ms: number };

/** The nearest lightness, at the value's own hue, where `fits` holds; null where there is none. */
function nearest(value: string, fits: (candidate: string) => boolean): string | null {
  const at = lch(value);
  for (let n = 1; n <= 250; n++) for (const L of at.L > 0.5 ? [at.L - n * 0.004, at.L + n * 0.004] : [at.L + n * 0.004, at.L - n * 0.004]) {
    if (L < 0 || L > 1) continue;
    const candidate = colour({ ...at, L });
    if (fits(candidate)) return candidate;
  }
  return null;
}

/** Moves what does not read in each theme. The system it is given is not changed; a value that was stated is kept beside. */
export function solve(given: BrandSystem): Solved {
  const started = performance.now(), system = structuredClone(given), moved: Move[] = [], unmet: Solved['unmet'] = [];
  for (const theme of ['light', 'dark'] as const) {
    const values = system[theme], c: Colours = {};
    // A value that moved before starts again from the brand's own, so that it never drifts.
    for (const [name, v] of Object.entries(values)) c[name] = v.stated && STATED.has(v.from) ? v.stated : v.value as string | null;
    const all = needs(theme), names = [...new Set([...ORDER, ...all.map((n) => n.move)])].filter((n) => c[n] && !SERIES.includes(n));
    const why = new Map<string, string>();
    const fails = (own: Need[], at: Colours, margin = 0) => own.filter((n) => { const r = n.measure(at); return r !== null && !(r >= n.min + margin); });
    for (const name of names) {
      const own = all.filter((n) => n.move === name), fill = /^on-(accent|pigment|tile)$/.exec(name)?.[1], hover = `${fill}-hover`;
      const say = (list: Need[]) => `${list[0]?.what ?? ''} (${list[0]?.on.join(' over ') ?? ''})`;
      // The fill under a pointer gives way first: it is a step of ours from the fill, and the words stay what they are.
      const follow = () => {
        if (!fill || !c[hover] || contrast(c[name]!, c[hover]) >= TEXT) return;
        const next = nearest(c[hover], (v) => contrast(c[name]!, v) >= TEXT + MARGIN && apart(v, c[fill]!) > 3);
        if (next) { c[hover] = next; why.set(hover, say(own.filter((n) => n.on.at(-1) === hover))); }
      };
      if (fill && c[fill] && contrast(c[name]!, c[fill]) >= TEXT) follow();
      const now = fails(own, c);
      if (!now.length) continue;
      if (fill && c[fill]) {
        // Words and fill are settled together: the words as they are, white, or near-black, whichever moves the fill least.
        // Changing the words costs as much as 0.07 of lightness, so a button a little too pale for its white words darkens.
        const both = all.filter((n) => n.move === fill || (n.move === name && n.on.at(-1) === fill)), dark = c.ink && lch(c.ink).L < 0.3 ? c.ink : '#0B0C12';
        const ways = [c[name]!, '#FFFFFF', dark].flatMap((words, i) => {
          const at = { ...c, [name]: words }, to = fails(both, at).length ? nearest(c[fill]!, (v) => !fails(both, { ...at, [fill]: v }, MARGIN).length) : c[fill]!;
          return to ? [{ words, to, cost: Math.abs(lch(to).L - lch(c[fill]!).L) + (i ? 0.07 : 0) }] : [];
        }).sort((x, y) => x.cost - y.cost);
        if (ways[0]) {
          if (ways[0].to !== c[fill]) { c[fill] = ways[0].to; why.set(fill, say(now)); }
          if (ways[0].words !== c[name]) { c[name] = ways[0].words; why.set(name, say(now)); }
          follow();
        }
        if (!fails(own, c).length) continue;
      }
      // A quiet bar is told from its track by standing further from the paper, on the words' side: never by sinking into it.
      const away = (v: string) => name !== 'chart-neutral' || !c.ink || !c.surface || (lch(v).L - lch(c.surface).L) * (lch(c.ink).L - lch(c.surface).L) > 0;
      const to = nearest(c[name]!, (v) => away(v) && !fails(own, { ...c, [name]: v }, MARGIN).length) ?? nearest(c[name]!, (v) => away(v) && !fails(own, { ...c, [name]: v }).length);
      if (to) { c[name] = to; why.set(name, say(now)); }
    }
    if (SERIES.every((n) => c[n]) && c.surface && (chartFaults(theme, c).length || all.some((n) => SERIES.includes(n.move) && !((n.measure(c) ?? n.min) >= n.min)))) {
      const six = chartColours(theme, c, SERIES.map((n) => c[n]!)) ?? chartColours(theme, c, SERIES.map((n, i) => (i && !STATED.has(values[n]!.from) ? null : c[n]!)));
      six?.forEach((v, i) => { if (v !== c[SERIES[i]!]) { c[SERIES[i]!] = v; why.set(SERIES[i]!, 'the six chart colours, told apart beside each other'); } });
    }
    for (const [name, v] of Object.entries(values)) {
      const to = c[name], start = v.stated && STATED.has(v.from) ? v.stated : v.value;
      if (!to || typeof start !== 'string') continue;
      if (to === start) { v.value = start; delete v.stated; continue; }
      v.value = to;
      if (STATED.has(v.from)) v.stated = start;
      moved.push({ theme, name, from: start, to, for: why.get(name) ?? '' });
    }
    unmet.push(...misses(theme, c).map((m) => ({ ...m, value: c[m.name] ?? '' })), ...chartFaults(theme, c).map((f) => ({ ...f, theme })));
  }
  return { system, moved, unmet, ms: performance.now() - started };
}
