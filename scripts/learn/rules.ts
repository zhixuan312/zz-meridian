/**
 * What a brand's material does not show, filled by one written rule for each name. The table is the documentation too:
 *
 *   node scripts/learn/rules.ts    prints the rules as a Markdown table
 *
 * A rule reads what is already decided, in the table's order, and says why it gives what it gives. It fills only what is
 * unset. The ground and the main colour have a rule in a theme the brand does not show and none in one it does: there the
 * material or a person says them, and what hangs on them waits. Reading is not a rule's business: `solve.ts` follows.
 */
import type { Theme } from './evidence.ts';
import { inkOn } from './compute.ts';
import { CHART, apart, chartColours, lch, mix, reading, shift, turn, wordsOn, type Colours } from './solve.ts';
import { readList, setNames, type BrandSystem, type NameList, type Value } from './system.ts';

/** Whether a colour is a grey to the eye: a button, a link or a brand of it has no hue to give. A dark one hides more hue than a pale one. */
export const isGrey = (value: string): boolean => { const { L, C } = lch(value); return C < (L > 0.6 ? 0.025 : L > 0.3 ? 0.035 : 0.05); };
/** Hues a person takes for "wrong": from crimson to vermilion. */
export const isRed = (h: number): boolean => h <= 40 || h >= 350;

/** What every rule may ask about the brand, worked out once from its shown theme. */
type Facts = {
  /** The brand's own hue as a colour, or null for a brand of greys. */
  hue: string | null;
  /** The main button is white, black or grey, so the brand spends its hue on small things only. */
  restrained: boolean;
  /** The hues of this brand's states, each clear of the brand's own. */
  states: { positive: number; warning: number; critical: number; info: number | null };
};
type Ctx = { theme: Theme; dark: boolean; shown: boolean; c: Colours; other: Colours; facts: Facts; form: (name: string) => string | number | null };
/** Nothing, where what the rule reads is not decided yet. */
type Made = [value: string | null, why: string] | null | false;
type Rule = { name: string; rule: string; make: (x: Ctx) => Made };

/** The hue of what is not painted: the ground's own where it has one, else the ink's, at a chroma that stays a paper's. */
function paperHue(c: Colours): { h: number; C: number } {
  const [ground, ink] = [c.ground, c.ink].map((v) => (v ? lch(v) : { L: 0, C: 0, h: 0 }));
  return ground!.C >= 0.004 ? ground! : ink!.C >= 0.006 ? ink! : { h: 0, C: 0 };
}
/** The nearest hue of a range that keeps `clear` degrees from the brand's, or the far end where none does. */
function clearOf(brand: number | null, [low, wanted, high]: [number, number, number], clear: number): number {
  if (brand === null || turn(brand, wanted) >= clear) return wanted;
  let best = wanted;
  for (let d = 1; d <= Math.max(high - wanted, wanted - low); d++) for (const h of [wanted + d, wanted - d]) if (h >= low && h <= high) { if (turn(brand, h) >= clear) return h; if (turn(brand, h) > turn(brand, best)) best = h; }
  return best;
}
/**
 * What is wrong: a red that is told from the brand's own and from the amber beside it. It stays a red, from crimson to
 * vermilion: a rust reads as a warning and a pink as nothing at all, so beside a red brand it is lightness that parts them.
 */
function criticalHue(brand: number | null, warning: number): number {
  // A red brand's own red is its word for wrong too: its data and its people carry none, so where the red stands on a figure it says one thing.
  if (brand !== null && isRed(brand)) return brand;
  const told = (h: number) => Math.min(1, turn(h, warning) / 36, brand === null ? 1 : turn(h, brand) / 24);
  let best = 26;
  for (let d = 1; d <= 16; d++) for (const h of [26 + d, 26 - d]) if (h <= 34 && told(h) > told(best) + 1e-9) best = h;
  return best;
}
/** A state's three forms: a mark, words, and a paper pale enough to hold them. An amber is lighter than a red, as paint is. */
const statePart = (x: Ctx, h: number, part: 'mark' | 'ink' | 'tint', C = 1): string => {
  const amber = h > 50 && h < 110, red = isRed(h);
  // Where its hue could not go far enough from the brand's own, it steps away in lightness as well; an amber on white has no room to.
  const step = x.facts.hue && turn(lch(x.facts.hue).h, h) < 30 && (x.dark || !amber) && !red ? 0.06 : 0;
  const mark = shift('#808080', x.dark ? { L: (amber ? 0.79 : red ? 0.67 : 0.72) + step, C: (red ? 0.17 : 0.13) * C, h } : { L: (amber ? 0.66 : red ? 0.52 : 0.56) - step, C: (red ? 0.19 : 0.14) * C, h });
  if (part === 'mark') return mark;
  return part === 'ink' ? inkOf(x, mark) : mix(x.dark ? mark : shift(mark, { L: amber ? 0.8 : red ? 0.62 : 0.72, C: (amber ? 0.15 : 0.17) * C }), x.c.surface!, x.dark ? 0.2 : amber ? 0.24 : red ? 0.12 : 0.18);
};
/** The words of a state, from its mark. */
const inkOf = (x: Ctx, mark: string): string => {
  const { h, C } = lch(mark), amber = h > 50 && h < 110, red = isRed(h);
  return shift(mark, x.dark ? { L: amber ? 0.85 : red ? 0.76 : 0.82, C: Math.min(red ? 0.13 : 0.1, C) } : { L: amber ? 0.47 : red ? 0.43 : 0.44, C: Math.min(red ? 0.16 : 0.12, C) });
};
/** Whether a chart may be drawn in the brand's hue throughout: not for a brand that marks little, nor in a red, which is the word for wrong. */
const tinted = (x: Ctx) => Boolean(x.facts.hue) && !x.facts.restrained && !isRed(lch(x.facts.hue!).h);
/** A line or a stroke that is there to compare, at 3.4 to 1 on the card. */
const strokes = (x: Ctx): string => reading(3.4, x.c.surface!, tinted(x) ? { h: lch(x.c.accent!).h, C: Math.min(0.16, lch(x.c.accent!).C * 0.75) } : { h: lch(inkOn(x.c.ink!, x.c.ground ?? x.c.surface!)).h, C: Math.min(0.012, lch(inkOn(x.c.ink!, x.c.ground ?? x.c.surface!)).C) });
const from = (x: Ctx) => (x.dark ? 'light' : 'dark');
const known = (x: Ctx, ...names: string[]) => names.every((n) => x.c[n]);
const state = (name: 'positive' | 'warning' | 'critical', word: string): Rule[] => (['mark', 'ink', 'tint'] as const).map((part) => ({
  name: part === 'mark' ? name : `${name}-${part}`,
  rule: { mark: `${word}, at a hue at least 24 degrees from the brand's own where the state has room for it`, ink: `The words of \`${name}\`: its hue, dark on a light paper and pale on a dark one`, tint: `The paper of \`${name}\`: a little of it in the card's` }[part],
  make: (x) => known(x, 'surface') && [part === 'mark' || !x.c[name] ? statePart(x, x.facts.states[name], part) : part === 'ink' ? inkOf(x, x.c[name]!) : mix(x.c[name]!, x.c.surface!, x.dark ? 0.2 : 0.11), part === 'mark' ? `the material shows no ${name} state; ${word.toLowerCase()}, clear of the brand's own hue` : `worked out from ${name}`],
}));

/** Avatars: one quiet tint for everybody. Initials tell people apart, and six tints beside a brand's own colour belong to nobody. */
const avatar = (n: number): Rule => ({
  name: `avatar-${n}`,
  rule: "Two or more hues of the brand's own pale panels, in turn, where it paints any. Else one quiet tint for all six: the brand's hue at a low chroma; a cool grey for a red brand and for a brand of greys",
  make: (x) => {
    const theirs = !x.shown ? x.other[`avatar-${n}`] : null;
    if (theirs && lch(theirs).C > 0.08) return [shift(theirs, { L: x.dark ? 0.72 : 0.7 }), `the same person's hue as in the ${from(x)} theme`];
    const calm = !x.facts.hue || x.facts.restrained || isRed(lch(x.facts.hue).h);
    return [shift('#808080', { L: x.dark ? 0.72 : 0.6, C: calm ? 0.02 : 0.06, h: calm ? 260 : lch(x.facts.hue!).h }), calm ? 'a cool grey: a person is not an alarm' : "the brand's own hue, quietened"];
  },
});

const COLOURS: Rule[] = [
  { name: 'ground', rule: 'Shown, it is what the material shows. A dark one made for a light brand is near-black in the hue of its paper, or of its ink where the paper is white, at a low chroma; a light one made for a dark brand is a paper just under white', make: (x) => {
    if (x.shown || !x.other.ground) return null;
    const { h, C } = paperHue(x.other);
    return x.dark ? [shift('#808080', { L: 0.165, C: Math.min(0.02, C * 0.5), h }), "near-black in the hue of the brand's light paper and ink, at a low chroma"] : [shift('#808080', { L: 0.978, C: Math.min(0.004, C), h }), "just under white, in the hue of the brand's dark ground"];
  } },
  { name: 'surface', rule: 'A card on a light ground is white; on a dark one it is the ground one quiet step lighter', make: (x) => known(x, 'ground') && (x.dark ? [shift(x.c.ground!, { L: lch(x.c.ground!).L + 0.038, C: lch(x.c.ground!).C * 1.05 }), 'one quiet step up from the ground'] : ['#FFFFFF', 'a card is white paper']) },
  { name: 'surface-raised', rule: 'A menu or a dialog: white on white, told by its edge; on a dark ground one more step up', make: (x) => known(x, 'surface') && (x.dark ? [shift(x.c.surface!, { L: lch(x.c.surface!).L + 0.036 }), "the card's paper, one step lighter"] : [x.c.surface!, "the card's paper"]) },
  { name: 'frame', rule: 'The rail and the bar stand on white where the ground is tinted, and on the ground where it is white or dark', make: (x) => known(x, 'ground', 'surface') && [x.dark ? x.c.ground! : x.c.surface!, x.dark ? 'the rail stands on the ground' : "the rail is the card's paper, parted by a line"] },
  { name: 'ink', rule: 'Near-black on a light ground and near-white on a dark one, in the hue of the paper it is made from', make: (x) => {
    if (!known(x, 'ground')) return null;
    const { h, C } = paperHue(x.shown ? x.c : x.other);
    return [shift('#808080', x.dark ? { L: 0.965, C: Math.min(0.006, C * 0.3), h } : { L: 0.21, C: Math.min(0.012, C), h }), `near-${x.dark ? 'white' : 'black'}, in the brand's own paper hue`];
  } },
  { name: 'surface-sunk', rule: "A recess: a twenty-fifth of the ink in the card's paper; on a dark ground half-way back to the ground", make: (x) => known(x, 'surface', 'ink', 'ground') && [x.dark ? mix(x.c.surface!, x.c.ground!, 0.45) : mix(inkOn(x.c.ink!, x.c.ground!), x.c.surface!, 0.04), x.dark ? 'between the card and the ground' : "the card's paper with a little ink"] },
  { name: 'surface-inverse', rule: "A tooltip is the ink's own colour", make: (x) => known(x, 'ink') && [x.c.ink!, "the ink's colour, as a paper"] },
  { name: 'ink-inverse', rule: 'Words on a tooltip are the ground of the theme', make: (x) => known(x, 'surface') && [x.dark ? x.c.ground! : x.c.surface!, "the paper's colour, as words"] },
  { name: 'ink-2', rule: "The ink's hue at 7.4 to 1 on the ground: read easily, and second", make: (x) => known(x, 'ink', 'ground') && [reading(7.4, x.c.ground!, { h: lch(x.c.ink!).h, C: Math.min(0.045, lch(x.c.ink!).C) }), "the ink's hue at 7.4 to 1"] },
  { name: 'ink-3', rule: "The ink's hue at 5 to 1 on the ground: a caption", make: (x) => known(x, 'ink', 'ground') && [reading(5, x.c.ground!, { h: lch(x.c.ink!).h, C: Math.min(0.045, lch(x.c.ink!).C) }), "the ink's hue at 5 to 1"] },
  { name: 'line', rule: "A tenth of the ink in the card's paper", make: (x) => known(x, 'surface', 'ink', 'ground') && [mix(inkOn(x.c.ink!, x.c.ground!), x.c.surface!, 0.1), "a tenth of the ink in the card's paper"] },
  { name: 'line-strong', rule: 'The line with a tenth more of the ink', make: (x) => known(x, 'line', 'ink') && [mix(x.c.ink!, x.c.line!, 0.1), 'the line, one step stronger'] },
  { name: 'line-control', rule: "A field's edge at 3.4 to 1 on the card, in the ink's hue", make: (x) => known(x, 'surface', 'ink') && [reading(3.4, x.c.surface!, { h: lch(x.c.ink!).h, C: Math.min(0.035, lch(x.c.ink!).C) }), "the ink's hue at 3.4 to 1 on the card"] },

  { name: 'button-line', rule: "The edge of a field, one step quieter: the line with a tenth more of the ink. In a theme the brand does not show, an edge with a hue keeps it", make: (x) => known(x, 'line-strong', 'surface') && (!x.shown && x.other['button-line'] && !isGrey(x.other['button-line']) ? [mix(x.other['button-line'], x.c.surface!, 0.6), `the brand's edge, from the ${from(x)} theme`] : [x.c['line-strong']!, 'no second button was seen: the edge of a control']) },
  { name: 'field', rule: "The card's paper: a field is told by its edge, and is filled only where the material shows one filled", make: (x) => known(x, 'surface') && [!x.shown && x.other.field && x.other.surface && apart(x.other.field, x.other.surface) > 1.5 && x.c['surface-sunk'] ? x.c['surface-sunk'] : x.c.surface!, "the card's paper"] },
  { name: 'chosen', rule: "The chosen option of a switch: the card's paper on a light track, and on a dark one a paper that stands off it, with a seventh of the ink", make: (x) => known(x, 'surface', 'ink') && [x.dark ? mix(x.c.ink!, x.c.surface!, 0.14) : x.c.surface!, x.dark ? 'a paper lighter than the track' : "the card's paper"] },
  { name: 'chosen-line', rule: 'Its own paper, which shows no edge, where that stands off the track; else an eighth of the ink in it, so it is seen on white', make: (x) => known(x, 'chosen', 'ink', 'surface-sunk') && (apart(x.c.chosen!, x.c['surface-sunk']!) > 2.4 ? [x.c.chosen!, 'no edge: it stands off its track'] : [mix(x.c.ink!, x.c.chosen!, 0.13), 'an edge that is seen on white']) },
  { name: 'on-button', rule: 'The ink. In a theme the brand does not show, words with a hue keep it', make: (x) => known(x, 'ink') && (!x.shown && x.other['on-button'] && !isGrey(x.other['on-button']) ? [x.dark ? shift(x.other['on-button'], { L: 0.8, C: Math.min(0.12, lch(x.other['on-button']).C * 0.7) }) : shift(x.other['on-button'], { L: 0.5 }), `the brand's words, from the ${from(x)} theme`] : [x.c.ink!, 'no second button was seen: the ink']) },

  { name: 'pigment', rule: "The main button, shown, is what the material shows. In a theme it does not show it keeps the brand's colour; a white, black or grey one becomes that theme's ink", make: (x) => {
    if (x.shown || !x.other.pigment || !known(x, 'ink')) return null;
    return isGrey(x.other.pigment) ? [mix(x.c.ink!, x.c.ground!, x.dark ? 0.9 : 0.96), `the brand's button has no hue, so here it is the ${from(x)} theme's turned over`] : [x.other.pigment, `the brand's own, from the ${from(x)} theme`];
  } },
  { name: 'accent', rule: "The main button's colour; where that has no hue, the brand's strongest one; for a brand of greys the button itself", make: (x) => {
    if (!known(x, 'pigment')) return null;
    if (x.facts.hue && isGrey(x.c.pigment!)) return [x.facts.hue, "the brand's own hue, since its button has none"];
    return [x.c.pigment!, "the main button's colour"];
  } },
  { name: 'accent-hover', rule: 'One step darker, with the hue kept; a near-black one goes lighter', make: (x) => known(x, 'accent') && [shift(x.c.accent!, { L: lch(x.c.accent!).L + (lch(x.c.accent!).L < 0.36 ? 0.1 : -0.06) }), 'the accent, one step on'] },
  { name: 'accent-tint', rule: "The accent in the card's paper: a tenth, and more on a dark one", make: (x) => known(x, 'accent', 'surface') && [mix(x.c.accent!, x.c.surface!, x.dark ? 0.2 : isGrey(x.c.accent!) ? 0.07 : 0.1), "a little of the accent in the card's paper"] },
  { name: 'accent-ink', rule: "The accent as words: its own colour where it reads, and a pale one of its hue on a dark paper", make: (x) => known(x, 'accent') && [x.dark ? shift(x.c.accent!, { L: 0.8, C: Math.min(0.12, lch(x.c.accent!).C * 0.7) }) : x.c.accent!, 'the accent as words'] },
  { name: 'on-accent', rule: 'White where it reads, else near-black', make: (x) => known(x, 'accent') && [x.c.accent === x.c.pigment && x.c['on-pigment'] ? x.c['on-pigment'] : wordsOn(x.c.accent!), 'the words that read on the accent'] },
  { name: 'pigment-hover', rule: 'One step darker, with the hue kept; a near-black one goes lighter', make: (x) => known(x, 'pigment') && [!x.shown && x.other['pigment-hover'] && x.other.pigment === x.c.pigment ? x.other['pigment-hover'] : shift(x.c.pigment!, { L: lch(x.c.pigment!).L + (lch(x.c.pigment!).L < 0.36 ? 0.1 : -0.055) }), "the main button's colour, one step on"] },
  { name: 'on-pigment', rule: 'White where it reads, else near-black', make: (x) => known(x, 'pigment') && [wordsOn(x.c.pigment!, x.dark ? x.c.ground! : x.c.ink!), 'the words that read on the main button'] },

  { name: 'link', rule: "The accent's words, since a brand's link is its colour. The ink, told by its place, for a red brand (a page of red names reads as a page of errors) and where the main button has no hue. A coloured link of the other theme keeps its hue here", make: (x) => {
    if (!known(x, 'accent-ink', 'ink')) return null;
    if (x.other.link && !isGrey(x.other.link)) return [x.dark ? shift(x.other.link, { L: 0.78, C: Math.min(0.13, lch(x.other.link).C) }) : shift(x.other.link, { L: 0.5 }), `the brand's link, from the ${from(x)} theme`];
    const quiet = !x.facts.hue || x.facts.restrained || isRed(lch(x.facts.hue).h) || (!x.shown && Boolean(x.other.link));
    return quiet ? [x.c.ink!, x.facts.hue && isRed(lch(x.facts.hue).h) ? 'the ink: a red link reads as an error' : 'the ink: the brand spends no colour on it'] : [x.c['accent-ink']!, "the accent's words"];
  } },
  { name: 'link-hover', rule: "The accent's words for a link in ink, and one step further for a link in colour", make: (x) => known(x, 'link', 'accent-ink') && (isGrey(x.c.link!) ? [x.c['accent-ink']!, "the accent's words, under the pointer"] : [shift(x.c.link!, { L: lch(x.c.link!).L + (x.dark ? 0.07 : -0.09) }), 'the link, one step on']) },

  { name: 'tile', rule: "The card's paper: a brand's colour is spent on the strokes of its scale, and the figure stays ink. The brand's colour or its pale paper only where its own product paints large things in one. A dark theme made for a pale coloured Tile gets a deep one of the same hue", make: (x) => {
    if (!known(x, 'pigment', 'surface')) return null;
    const other = x.other.tile, own = !x.shown && other && x.other.surface && apart(other, x.other.surface) > 3;
    if (own) return x.dark && lch(other).L > 0.8 ? [mix(shift(other, { L: 0.6, C: 0.13 }), x.c.surface!, 0.24), "a deep paper of the hue the brand's pale one has"] : [x.c.pigment!, `the main button's colour, as in the ${from(x)} theme`];
    return [x.c.surface!, "the card's paper: no product page of the brand's paints a large block of its colour"];
  } },
  { name: 'on-tile', rule: 'The ink on paper, else the words of the main button', make: (x) => known(x, 'tile', 'ink') && [apart(x.c.tile!, x.c.surface!) < 3 ? x.c.ink! : x.c.tile === x.c.pigment && x.c['on-pigment'] ? x.c['on-pigment'] : wordsOn(x.c.tile!, x.dark ? undefined : x.c.ink!), 'the words that read on the Tile'] },
  { name: 'tile-line', rule: "The card's line where the Tile is paper; else the Tile's own colour, which shows no edge", make: (x) => known(x, 'tile', 'line') && [apart(x.c.tile!, x.c.surface!) < 3 ? x.c.line! : x.c.tile!, apart(x.c.tile!, x.c.surface!) < 3 ? "a card's line" : 'no edge: the colour is one already'] },
  { name: 'spark', rule: "The light: the accent on a pale Tile, the ink there for a red brand, since a red bar is a bad day, and a pale light of the Tile's own hue on a coloured one", make: (x) => known(x, 'tile', 'accent') && [apart(x.c.tile!, x.c.surface!) < 3 || lch(x.c.tile!).L > 0.7 ? (isRed(lch(x.c.accent!).h) && !x.dark ? shift(x.c.ink!, {}) : shift(x.c.accent!, {})) : shift(x.c.tile!, { L: 0.88, C: Math.min(0.08, lch(x.c.tile!).C) }), "the light, in the brand's own hue"] },
  { name: 'tile-mark', rule: "The strokes of the Tile's scale: on paper the colour of a comparison line, so that today alone is in the brand's colour; the Tile's own words on a coloured one", make: (x) => known(x, 'tile', 'accent', 'on-tile', 'surface') && (apart(x.c.tile!, x.c.surface!) >= 3 ? [x.c['on-tile']!, "the Tile's words"] : [x.c['chart-neutral-strong'] ?? strokes(x), 'days that are past stand back, so the present one is seen']) },

  { name: 'head', rule: "The card's paper: a band across a table's head is a choice, and is drawn only where the material shows one", make: (x) => known(x, 'surface') && [!x.shown && x.other.head && x.other.surface && apart(x.other.head, x.other.surface) > 0.8 ? x.c['surface-sunk']! : x.c.surface!, "no band is shown, so the head is the card's paper"] },
  { name: 'on-head', rule: 'The second ink', make: (x) => known(x, 'ink-2') && [!x.shown && x.other['on-head'] === x.other.ink ? x.c.ink! : x.c['ink-2']!, 'a column is named quietly'] },
  { name: 'place', rule: "The page a person is on, in the rail: a wash of the accent; of the ink where the main button has no hue", make: (x) => {
    if (!known(x, 'frame', 'ink', 'accent')) return null;
    const calm = x.facts.restrained;
    return [calm ? mix(x.c.ink!, x.c.frame!, x.dark ? 0.12 : 0.055) : mix(x.c.accent!, x.c.frame!, x.dark ? 0.18 : 0.09), calm ? 'a wash of the ink' : 'a wash of the accent'];
  } },
  { name: 'on-place', rule: "The accent's words on its own wash, the ink on a wash of ink", make: (x) => known(x, 'accent-ink', 'ink') && (x.facts.restrained ? [x.c.ink!, 'the ink'] : [x.c['accent-ink']!, "the accent's words"]) },
  { name: 'place-line', rule: 'The colour of the place itself, which shows no edge', make: (x) => known(x, 'place') && [x.c.place!, 'no edge: the wash is enough'] },

  { name: 'info', rule: "News: the brand's link where that has a hue that is not the accent's, else a blue, so it is no button; the accent's own hue only for a blue brand, and a grey for a brand of greys", make: (x) => known(x, 'surface', 'ink-3') && (x.facts.states.info === null ? [x.c['ink-3']!, 'a grey: the brand has no hue'] : [statePart(x, x.facts.states.info, 'mark', 1.1), 'news, in a hue that is no state']) },
  { name: 'info-ink', rule: "The words of `info`, by the same rule as a state's", make: (x) => known(x, 'info') && [shift(x.c.info!, x.dark ? { L: 0.82, C: Math.min(0.1, lch(x.c.info!).C) } : { L: 0.45, C: Math.min(0.15, lch(x.c.info!).C) }), 'worked out from info'] },
  { name: 'info-tint', rule: "The paper of `info`: a little of it in the card's", make: (x) => known(x, 'info', 'surface') && [mix(x.c.info!, x.c.surface!, x.dark ? 0.2 : 0.09), 'worked out from info'] },
  ...state('positive', 'A green'), ...state('warning', 'An amber'), ...state('critical', 'A red; for a red brand its own, since its data and its people carry none'),

  { name: 'chart-neutral', rule: "A bar that is there to compare: a fifth of the accent in the card's paper, so a chart is the brand's; a sixth of the ink for a brand of greys, one whose button has no hue, and a red one", make: (x) => known(x, 'surface', 'ink', 'accent') && (tinted(x) ? [mix(x.c.accent!, x.c.surface!, x.dark ? 0.32 : 0.22), "a little of the accent in the card's paper"] : [mix(inkOn(x.c.ink!, x.c.ground ?? x.c.surface!), x.c.surface!, x.dark ? 0.18 : 0.15), "a sixth of the ink in the card's paper"]) },
  { name: 'chart-neutral-strong', rule: "A line that is there to compare, at 3.4 to 1 on the card: in the accent's hue, or the ink's by the same rule", make: (x) => known(x, 'surface', 'ink', 'accent') && [strokes(x), tinted(x) ? "the accent's hue at 3.4 to 1" : "the ink's hue at 3.4 to 1"] },
  ...[1, 2, 3, 4, 5, 6].map((n): Rule => ({
    name: `series-${n}`,
    rule: n === 1 ? "The accent, moved only as far as a chart needs" : "Together with the other five: hues around the wheel from the brand's own, at one chroma and near one lightness, a red last, neighbours apart in ordinary and in colour-blind sight",
    make: () => null,
  })),
  ...[1, 2, 3, 4, 5, 6].map(avatar),
];

const BOTH: Record<string, { rule: string; make: (form: (name: string) => string | number | null, facts: Facts) => [string | number, string] }> = {
  'radius-control': { rule: '8: neither square nor soft', make: () => [8, 'no control was seen: 8 is neither square nor soft'] },
  'radius-field': { rule: "The control's; 10 beside a round one that was seen without a field", make: (f) => [Number(f('radius-control')) > 40 ? 10 : Number(f('radius-control')), "from the control's corner: a round button does not make a round field"] },
  'radius-card': { rule: 'One and a half times the control, 16 beside a round one', make: (f) => [Number(f('radius-control')) > 40 ? 16 : Math.round(Number(f('radius-control')) * 1.5), "from the control's corner"] },
  'radius-tag': { rule: "Round where the control is round, else the control's, at most 4", make: (f) => [Number(f('radius-control')) > 40 ? 999 : Math.min(4, Number(f('radius-control'))), "from the control's corner: a small thing has a small one"] },
  'radius-mark': { rule: "The ends of bars: round where the control is round, else half the control's, at most 3", make: (f) => [Number(f('radius-control')) > 40 ? 999 : Math.min(3, Math.round(Number(f('radius-control')) / 2)), "from the control's corner"] },
  'weight-title': { rule: '600', make: () => [600, "no title was measured: Meridian's own"] },
  'weight-card': { rule: "The title's weight, at most 600", make: (f) => [Math.min(600, Number(f('weight-title'))), "the title's"] },
  'weight-figure': { rule: "The title's weight: a figure is a headline in digits", make: (f) => [Number(f('weight-title')), "the title's: a figure is a headline in digits"] },
  'weight-label': { rule: 'Between plain words (400) and the card title, at most 500', make: (f) => [Math.max(400, Math.min(500, Math.round((400 + Number(f('weight-card'))) / 20) * 10)), "between plain words and the card's title"] },
  'weight-action': { rule: "The label's weight", make: (f) => [Number(f('weight-label')), "the label's"] },
  'weight-head': { rule: "The label's weight", make: (f) => [Number(f('weight-label')), "the label's"] },
  'track-title': { rule: 'None added', make: () => [0, "Meridian's own spacing"] },
  'track-text': { rule: 'None added', make: () => [0, "the typeface's own spacing"] },
  'track-figure': { rule: "Half the title's: digits close up sooner than letters", make: (f) => [Math.round(Number(f('track-title')) * 500) / 1000, "half the title's"] },
  shade: { rule: 'None: a line parts a card from the ground', make: () => ['none', 'no card was seen to cast a shade'] },
  glow: { rule: 'Flat: a light on now and a bar of glass are Meridian\'s own, and a brand has them only where it shows them', make: () => ['flat', 'no light and no glass were seen'] },
  tag: { rule: 'A dot and a word where the main button has no hue, since such a brand marks little; else filled, the commonest form', make: (_, facts) => (facts.restrained ? ['marked', 'no tag was seen, and the brand marks little: a dot in its hue, and a word'] : ['filled', 'no tag was seen: a pale fill is the commonest form']) },
  rules: { rule: 'Lines', make: () => ['lines', 'no table was seen: a line is the safer way to hold a row'] },
  density: { rule: 'Comfortable', make: () => ['comfortable', 'no table was seen'] },
  scale: { rule: 'Even', make: () => ['even', 'no page and no title was seen'] },
  hold: { rule: 'What goes with the size of the words: bands beside loud ones, no boxes beside fine ones, rows beside small ones, else cards', make: (f) => [({ loud: 'bands', fine: 'open', small: 'rows' } as Record<string, string>)[String(f('scale'))] ?? 'cards', 'no page was seen: it goes with the size of the words'] },
  shell: { rule: 'What goes with the parts: an inset sheet around rows; beside open parts a column, or a bar where the controls are large; a bar over cards and bands', make: (f) => [f('hold') === 'rows' ? 'inset' : f('hold') === 'open' && f('density') !== 'roomy' ? 'side' : 'top', 'its product was not seen: it goes with what holds the parts and how large the controls are'] },
  trend: { rule: 'What goes with the parts: a line in rows, strokes where the parts are open, else bars', make: (f) => [({ rows: 'line', open: 'pen' } as Record<string, string>)[String(f('hold'))] ?? 'bars', 'it goes with what holds the parts'] },
};

/** The rules, for the documents: one row a name. */
export function rulesTable(list = readList()): string {
  const { colours, both } = setNames(list), missing: string[] = [];
  const of = (name: string) => COLOURS.find((r) => r.name === name)?.rule ?? BOTH[name]?.rule ?? (missing.push(name), 'No rule: the material or a person says it');
  return ['| Name | Where the material does not show it |', '|---|---|', ...[...colours, ...both].map((n) => `| \`${n.name}\` | ${of(n.name)}. |`)].join('\n');
}
/** The names a brand sets that no rule fills: none, unless the list grew and this table did not. */
export const unruled = (list: NameList): string[] => { const { colours, both } = setNames(list); return [...colours.filter((n) => !COLOURS.some((r) => r.name === n.name)), ...both.filter((n) => !BOTH[n.name])].map((n) => n.name); };

const coloursOf = (values: Record<string, Value>): Colours => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v.value === 'string' ? v.value : null]));
function factsOf(system: BrandSystem): Facts {
  const shown = system.themes.shown.includes(system.themes.default) ? system.themes.default : system.themes.shown[0] ?? system.themes.default, c = coloursOf(system[shown]);
  const hue = [c.pigment, c.accent].find((v) => v && !isGrey(v)) ?? null, h = hue ? lch(hue).h : null, link = c.link && !isGrey(c.link) ? lch(c.link).h : null;
  const positive = clearOf(h, [132, 152, 178], 24), warning = clearOf(h, [58, 76, 96], 24), critical = criticalHue(h, warning);
  const state = (x: number) => [positive, warning, critical].some((s) => turn(s, x) < 32) || isRed(x) || (x > 40 && x < 185);
  // News in the brand's own colour looks like a button; a blue stands beside a violet, and a brand that is blue itself keeps its own.
  const info = link !== null && !state(link) && (h === null || turn(link, h) > 20) ? link : h === null ? null : state(h) || turn(h, 245) > 25 ? 245 : h;
  return { hue, restrained: Boolean(c.pigment && isGrey(c.pigment)), states: { positive, warning, critical, info } };
}

/** Fills what is unset, in a copy. A theme the brand shows goes first, since the other is made from it. */
export function fill(given: BrandSystem, list = readList()): BrandSystem {
  const system = structuredClone(given), { colours, both } = setNames(list), facts = factsOf(system), wanted = new Set(colours.map((n) => n.name));
  const form = (name: string) => system.both[name]?.value ?? null;
  // A value that waits for a person's choice (`chosen`, and null) is not a rule's to fill.
  const waits = (v?: Value) => v?.value === null && v.from === 'chosen';
  // How a page is arranged is read when a brand is learned. A folder made before that was read keeps the engine's own
  // arrangement, the first of the words, so that an update does not move a product's navigation.
  for (const n of both) if (n.words && n.since && n.since > system.names && form(n.name) === null) system.both[n.name] = { value: n.words[0]!, from: 'ours', why: 'this brand was learned before a page\'s arrangement was read: learn it again to have its own' };
  for (const n of both) if (BOTH[n.name] && form(n.name) === null && !waits(system.both[n.name])) { const [value, why] = BOTH[n.name]!.make(form, facts); system.both[n.name] = { value, from: 'derived', why }; }
  const { default: first, shown } = system.themes;
  for (const theme of [first, first === 'light' ? 'dark' : 'light'].sort((a, b) => Number(shown.includes(b as Theme)) - Number(shown.includes(a as Theme))) as Theme[]) {
    const values = system[theme], c = coloursOf(values), other = coloursOf(system[theme === 'light' ? 'dark' : 'light']);
    const x: Ctx = { theme, dark: theme === 'dark', shown: shown.includes(theme), c, other, facts, form };
    for (const rule of COLOURS) {
      if (!wanted.has(rule.name) || c[rule.name] || waits(values[rule.name])) continue;
      const made = rule.make(x);
      if (made && made[0]) { c[rule.name] = made[0]; values[rule.name] = { value: made[0], from: 'derived', why: made[1] }; }
    }
    if (c.accent && c.surface) {
      // The first is moved into a chart's range before the others are chosen beside it.
      const set = [1, 2, 3, 4, 5, 6].map((n) => c[`series-${n}`] ?? null), six = set.every(Boolean) ? null : chartColours(theme, c, [set[0] ?? c.accent, ...set.slice(1)], [1, 2, 3, 4, 5, 6].map((n) => other[`series-${n}`] ?? null));
      six?.forEach((v, i) => { const name = `series-${i + 1}`; if (!c[name] && wanted.has(name)) { c[name] = v; values[name] = { value: v, from: 'derived', why: i ? "chosen with the other five, around the wheel from the brand's own" : apart(v, c.accent!) < 0.5 ? 'the accent' : `the accent, moved to where a chart's marks are (lightness ${CHART.band[theme].join(' to ')})` }; } });
    }
    for (const n of colours) values[n.name] ??= { value: null, from: 'derived', why: c.ground && c.pigment ? (n.name.startsWith('series-') ? "no six colours stand apart on this card's paper: choose a lighter or a darker one" : 'no rule and nothing seen decides it') : `it waits for ${!c.ground ? 'the ground' : "the main button's colour"}` };
  }
  return system;
}

if (import.meta.main) console.log(rulesTable());
