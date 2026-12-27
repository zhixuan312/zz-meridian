/**
 * Evidence to values: what each part of a brand's material is painted in becomes the names of the look, each with where
 * it was seen. What the person said outranks everything; a guide or a file they gave outranks a page; a product's page
 * outranks a campaign's. A higher source that is silent on a name leaves it to the next.
 *
 * Nothing is invented here. A name no source shows is left out, for `rules.ts` to fill. A name whose evidence says two
 * things, or says a colour and not its part, is set to null and listed with what was seen, for somebody to choose.
 */
import type { Arrangement, Density, Colour, Evidence, Role, Theme } from './evidence.ts';
import { cleanName, today } from './evidence.ts';
import { STAND_INS, chooseFace, drawnAs, drawnUnder, type Chosen } from './faces.ts';
import type { OpenFace } from './open-face.ts';
import { fill, isGrey, isRed } from './rules.ts';
import { apart, contrast, lch, mix, reading, shift, solve, turn, type Solved } from './solve.ts';
import { plain, readList, setNames, type BrandSystem, type NameList, type Seen, type Value } from './system.ts';

export type Kind = 'guide' | 'product' | 'marketing';
/** What a source is, where its kind and its address do not tell: a guide somebody publishes as a page, say. */
export type Weighed = { evidence: Evidence; as: Kind };
export type Said = {
  brand?: string; default?: Theme;
  light?: Record<string, string>; dark?: Record<string, string>; both?: Record<string, string | number>;
  face?: Pick<BrandSystem['face'], 'name' | 'kind' | 'licence'> & { files: NonNullable<BrandSystem['face']['files']> };
  /** The brand's own typeface, where `openFaceFor` found it open. */
  found?: OpenFace | null;
  assets?: BrandSystem['assets'];
  /** What an earlier run of this folder was told or had chosen for it: each value as it stands there, with its own source. */
  kept?: { light?: Record<string, Value>; dark?: Record<string, Value>; both?: Record<string, Value>; face?: BrandSystem['face'] };
};
/** `value` is a colour, or for a name of form one of its words. */
export type Candidate = { value: string; note: string; seen?: Seen };
/** `unset` is a name the check refuses until somebody chooses; without it the value stands and is worth a look. */
export type Open = { theme: Theme | 'both'; name: string; unset: boolean; why: string; candidates: Candidate[] };

const RANK: Record<Kind, number> = { guide: 3, product: 2, marketing: 1 };
/** An address that holds one of these shows the product at work, not a campaign. */
const PRODUCT = /dashboard|console|storybook|admin|template|\/\/(?:app|my|portal)\.|\/(?:app|portal)(?:\/|$)/i;
/** A page to sign in on is one box on a wide ground: its corner, its shade and its labels are that box's, and no card's. */
const SIGN_IN = /\/(?:log-?in|sign-?in|sign-?up|register|auth|sso)(?:[/?#.]|$)/i;
const kindOf = (e: Evidence): Kind => (e.source.kind !== 'site' ? 'guide' : PRODUCT.test(e.source.ref) ? 'product' : 'marketing');
/** What was read off a part belongs to its fill: where that is said to be another colour, these go with it. */
const BESIDE: Record<string, string[]> = {
  pigment: ['pigment-hover', 'on-pigment', 'accent', 'accent-ink', 'tile'], accent: ['accent-hover', 'on-accent', 'accent-ink'], tile: ['on-tile', 'tile-line', 'spark'],
  head: ['on-head'], place: ['on-place'], link: ['link-hover'], info: ['info-ink', 'info-tint'], positive: ['positive-ink', 'positive-tint'], warning: ['warning-ink', 'warning-tint'], critical: ['critical-ink', 'critical-tint'],
};
type Source = { e: Evidence; as: Kind; at: number };

const seenOf = (c: { seen: Colour['seen'] }, share?: number | null, on?: string | null): Seen | undefined =>
  (c.seen.file ? { file: c.seen.file, ...(share ? { share: Math.round(share * 1e4) / 1e4 } : {}), ...(on ? { on } : {}) } : undefined);
/** A colour as it was found: measured where there is a picture of it, read where a file only says so. */
function valueOf(c: Colour, why?: string): Value {
  const seen = seenOf(c, c.area, c.on);
  return { value: c.value, from: seen ? 'measured' : 'read', ...(why ? { why: plain(why) } : {}), ...(seen ? { seen } : {}) };
}
const PART: Partial<Record<Role, string>> = { ground: 'the page', section: 'a section', frame: 'the navigation', place: 'the current page', card: 'a card', 'main-button': 'the main button', 'second-button': 'a second button', input: 'a field', tag: 'a tag', 'table-head': "a table's head", link: 'a link', title: 'a title', heading: 'a heading', text: 'text', small: 'small text', line: 'a line', chart: 'a chart' };
const PAINT: Partial<Record<Colour['paint'], string>> = { fill: 'the fill of ', gradient: 'a stop in the gradient of ', line: 'the edge of ', words: 'the words of ' };
const noteOf = (c: Colour): Candidate => ({ value: c.value, note: plain(`${c.role === null ? 'in the picture' : `${PAINT[c.paint] ?? ''}${PART[c.role] ?? 'another part'}`}${c.area ? `, ${(c.area * 100).toFixed(c.area < 0.01 ? 2 : 1)}% of ${c.role === null ? 'it' : 'the page'}` : ''}${c.on ? `, on ${c.on === 'picture' ? 'a photograph' : c.on}` : ''}`), ...(seenOf(c) ? { seen: seenOf(c, c.area, c.on)! } : {}) });

type Group = { best: Colour; weight: number };
/** Near colours as one, the heaviest first. */
function groups(list: Colour[], weigh: (c: Colour) => number, near = 2.5): Group[] {
  const out: Group[] = [];
  for (const c of [...list].sort((a, b) => weigh(b) - weigh(a) || a.value.localeCompare(b.value))) {
    const at = out.find((g) => apart(g.best.value, c.value) <= near);
    if (at) at.weight += weigh(c); else out.push({ best: c, weight: weigh(c) });
  }
  return out.sort((a, b) => b.weight - a.weight);
}
const area = (c: Colour) => c.area ?? 0.0001 * c.count, count = (c: Colour) => c.count;

/** The sources, the highest first. */
const ranked = (given: (Evidence | Weighed)[]) => given.map((g, at): Source => ('evidence' in g ? { e: g.evidence, as: g.as, at } : { e: g, as: kindOf(g), at })).sort((a, b) => RANK[b.as] - RANK[a.as] || a.at - b.at);
/** The typeface of the highest source that shows one. A file names its typeface and cannot say how dark it looks; a page that sets the same one can. */
function leading(sources: Source[], found: OpenFace | null): Chosen | null {
  const lead = sources.map((s) => ({ s, face: chooseFace(s.e.faces, found) })).find((x) => x.face), face = lead?.face;
  if (!lead || !face?.settings.every((x) => x.darkness === null)) return face ?? null;
  const alike = sources.find((s) => s !== lead.s && chooseFace(s.e.faces, found)?.name.toLowerCase() === face.name.toLowerCase());
  return (alike && chooseFace(alike.e.faces.filter((f) => f.darkness !== null), found)) ?? face;
}
/** The brand's typeface, for whoever looks for its files (`open-face.ts`). */
export const brandFace = (given: (Evidence | Weighed)[]): Chosen | null => leading(ranked(given), null);

export function valuesFrom(given: (Evidence | Weighed)[], said: Said = {}, list: NameList = readList()): { system: BrandSystem; open: Open[] } {
  const sources = ranked(given);
  const open: Open[] = [], themes = ['light', 'dark'] as const;
  // A picture has no theme of its own to answer with: it is the one its largest colour is of.
  const seen = themes.filter((t) => sources.some(({ e }) => e.themes[t])), pictured = themes.filter((t) => sources.some(({ e }) => e.colours[0]?.seen.theme === t)), shown = seen.length ? seen : pictured.length ? pictured : themes.filter((t) => said[t]?.ground);
  const system: BrandSystem = {
    version: 1, names: list.version, brand: plain(said.brand ?? '', 80),
    source: [...(Object.keys(said).some((k) => !['brand', 'default', 'kept', 'found'].includes(k)) ? [{ kind: 'words' as const, ref: 'what the person said', read: sources[0]?.e.source.read ?? today() }] : []), ...given.map((g) => ('evidence' in g ? g.evidence : g).source).map((s) => ({ kind: s.kind, ref: plain(s.ref, 200), read: s.read }))],
    themes: { default: said.default ?? (shown.length === 1 ? shown[0]! : 'light'), shown: shown.length ? [...shown] : ['light'] },
    light: {}, dark: {}, both: {}, face: { name: 'Inter', from: 'derived', why: 'no typeface was seen: Inter is the plainest sans we hold', standIn: 'Inter' }, assets: said.assets ?? {},
  };
  if (system.themes.shown.length === 1) system.themes.why = `The material shows the ${system.themes.shown[0]} theme only. The ${system.themes.shown[0] === 'light' ? 'dark' : 'light'} one is made from it: its papers take the brand's hue at a low chroma, and its colours keep their hue and move only as far as reading needs.`;
  for (const theme of system.themes.shown) coloursFrom(sources, theme, system[theme], open);
  oneBrand(sources, system);
  formsFrom(sources, system, open, said.found ?? null, said.face?.files ?? said.kept?.face?.files);

  for (const part of ['light', 'dark', 'both'] as const) for (const [name, value] of Object.entries({ ...said.kept?.[part], ...said[part] })) {
    system[part][name] = typeof value === 'object' ? value : { value, from: 'given' };
    // What was seen beside another value of this name does not belong to the one that was said.
    if (part !== 'both') for (const next of BESIDE[name] ?? []) if (said[part]?.[next] === undefined && said.kept?.[part]?.[next] === undefined) delete system[part][next];
  }
  for (const theme of ['light', 'dark'] as const) if (said[theme]?.ground && !system.themes.shown.includes(theme)) { system.themes.shown.push(theme); if (system.themes.shown.length === 2) delete system.themes.why; }
  if (said.face) system.face = { ...said.face, name: cleanName(said.face.name), from: 'given' };
  else if (said.kept?.face) system.face = said.kept.face;
  const { colours, both } = setNames(list), known = new Set([...colours, ...both].map((n) => n.name));
  for (const part of ['light', 'dark', 'both'] as const) for (const name of Object.keys(system[part])) if (!known.has(name) && system[part][name]!.from !== 'given') delete system[part][name];
  return { system, open: open.filter((o) => said[o.theme]?.[o.name] === undefined && said.kept?.[o.theme]?.[o.name] === undefined && known.has(o.name)) };
}

/**
 * A brand has one main colour. Where a product's page shows it in one theme and only a campaign's shows the other, with a
 * white or a grey button, the campaign's button is not the product's: the main colour is the same in both.
 */
function oneBrand(sources: Source[], system: BrandSystem): void {
  const best = (t: Theme) => Math.max(0, ...sources.filter(({ e }) => e.colours.some((c) => c.role === 'main-button' && c.paint === 'fill' && c.seen.theme === t)).map((s) => RANK[s.as]));
  for (const [theme, other] of [['light', 'dark'], ['dark', 'light']] as const) {
    const mine = system[theme], main = system[other].pigment?.value;
    if (typeof mine.pigment?.value !== 'string' || typeof main !== 'string' || isGrey(main) || !isGrey(mine.pigment.value) || best(theme) >= best(other)) continue;
    for (const name of ['on-pigment', 'pigment-hover', 'accent', 'accent-ink', 'link']) delete mine[name];
    mine.pigment = { value: main, from: 'derived', why: `the main button of the brand's product, from the ${other} theme; the page that shows this theme is a campaign's` };
  }
}

// ---- one theme's colours ------------------------------------------------------------------------------------------

function coloursFrom(sources: Source[], theme: Theme, out: Record<string, Value>, open: Open[]): void {
  const dark = theme === 'dark';
  const of = (s: Source, roles: Role[], paints: Colour['paint'][], state?: Colour['state']) => s.e.colours.filter((c) => c.seen.theme === theme && c.role !== null && roles.includes(c.role) && paints.includes(c.paint) && c.state === state && c.on !== 'picture');
  /** The first source that answers, the highest first. */
  const first = <T>(ask: (s: Source) => T | null | undefined): T | null => { for (const s of sources) { const a = ask(s); if (a) return a; } return null; };
  const ask = (name: string, why: string, candidates: Candidate[], unset = true) => { if (unset) out[name] = { value: null, from: 'chosen', why: plain(why) }; open.push({ theme, name, unset, why: plain(why), candidates: candidates.slice(0, 6) }); };
  const set = (name: string, c: Colour | '' | null | undefined, why?: string) => { if (c) out[name] = valueOf(c, why); };
  const value = (name: string) => (out[name]?.value as string | null | undefined) ?? null;

  // A picture shows colours and not what they are for: its shares are offered, and somebody who looks at it chooses.
  const pictured = sources.flatMap((s) => (s.e.source.kind === 'picture' ? s.e.colours : [])).filter((c) => c.role === null && c.seen.theme === theme);
  const flat = [...pictured].sort((a, b) => area(b) * (b.flat ?? 0) - area(a) * (a.flat ?? 0));

  const ground = first((s) => { const g = s.e.themes[theme]?.ground; return s.e.source.kind !== 'picture' && g ? s.e.colours.find((c) => c.role === 'ground' && c.seen.theme === theme && apart(c.value, g) < 1.2) ?? { value: g, paint: 'fill', area: null, role: 'ground', on: null, count: 1, seen: { file: s.e.themes[theme]!.picture, theme } } satisfies Colour : null; });
  if (ground) set('ground', ground); else ask('ground', 'The material shows colours and not which of them is the page: choose the paper most of the page lies on.', flat.slice(0, 5).map(noteOf));
  const paper = value('ground');
  const others = paper && first((s) => { const rest = groups(of(s, ['ground', 'section'], ['fill']), area).filter((g) => apart(g.best.value, paper) > 1.2 && lch(g.best.value).L > 0.5 === !dark); return rest[0] && rest[0].weight > area(ground!) * 0.6 ? rest : null; });
  if (others) ask('ground', 'Another paper covers nearly as much of the page.', [noteOf(ground!), ...others.map((g) => noteOf(g.best))], false);

  // The main colour is what the main button is filled with.
  const button = first((s) => { const g = groups(of(s, ['main-button'], ['fill']), area); return g.length ? { s, g } : null; });
  if (button) {
    set('pigment', button.g[0]!.best);
    set('on-pigment', groups(of(button.s, ['main-button'], ['words']).filter((c) => c.on && apart(c.on, button.g[0]!.best.value) < 3), count)[0]?.best);
    set('pigment-hover', of(button.s, ['main-button'], ['fill'], 'hover')[0], 'the main button, told that a pointer is on it');
  } else {
    const stops = first((s) => { const g = groups(of(s, ['main-button'], ['gradient']), area); return g.length ? g : null; });
    const loud = stops ?? groups([...sources.flatMap((s) => of(s, ['card', 'section', 'chart', 'title', 'heading', 'line', 'table-head', 'tag', 'link', 'other'], ['fill', 'words', 'line'])), ...pictured.filter((c) => (c.flat ?? 1) > 0.3)].filter((c) => !isGrey(c.value) && lch(c.value).C > 0.08), (c) => Math.sqrt(area(c)) * lch(c.value).C);
    const named = first((s) => s.e.declared.find((d) => /^(?:accent1|.*(?:brand|primary))$/i.test(d.name) && d.painted && /^#[0-9a-f]{6}$/i.test(d.value) && !isGrey(d.value)));
    const sole = loud.length && !stops && !pictured.length ? loud.filter((g) => g.weight > loud[0]!.weight * 0.5) : [];
    const meant = named && loud.find((g) => apart(g.best.value, named.value) < 2);
    if (meant) set('pigment', meant.best, `painted, and named "${plain(named.name, 40)}" in the material`);
    else if (sole.length === 1) set('pigment', sole[0]!.best, 'no button is shown; it is the one strong colour the material paints');
    else ask('pigment', stops ? "The main button is filled with a gradient, and the look has one colour for it: choose the stop that is the brand's." : loud.length ? 'No main button was seen, and more than one strong colour is painted: choose what a main button is filled with.' : 'No main button and no strong colour were seen: say what a main button is filled with.', (loud.length ? loud : groups(flat, area)).map((g) => noteOf(g.best)));
  }
  const main = value('pigment');
  if (main && !isGrey(main)) out.accent = { ...out.pigment! };
  else if (main) hueFrom(sources, of, out, ask);

  // Papers. A card is a quiet paper: a campaign's coloured panels are not what a table lies on.
  const quiet = (c: Colour) => lch(c.value).C < (dark ? 0.02 : 0.008) && (dark ? lch(c.value).L < 0.4 : lch(c.value).L > 0.93);
  const card = paper && first((s) => {
    const g = groups(of(s, ['card'], ['fill']).filter(quiet), area, 0.8);
    if (!g.length || g[0]!.weight < 0.01) return null;
    return g.find((x) => apart(x.best.value, paper) > 0.8 && x.weight >= g[0]!.weight * 0.5) ?? g[0]!;
  });
  if (card) set('surface', card.best);
  set('frame', paper && first((s) => groups(of(s, ['frame'], ['fill']).filter((c) => quiet(c) && Math.abs(lch(c.value).L - lch(paper).L) < 0.08), area, 0.8)[0])?.best);
  const surface = value('surface') ?? (dark ? paper : '#FFFFFF');
  if (surface && !dark) set('surface-sunk', first((s) => groups(of(s, ['section', 'card', 'table-head'], ['fill']).filter((c) => quiet(c) && apart(c.value, surface) > 0.8 && apart(c.value, surface) < 6 && apart(c.value, paper ?? surface) > 0.8), area, 0.8)[0])?.best);
  set('line', surface && first((s) => groups(of(s, ['line', 'card', 'table-head'], ['line', 'fill']).filter((c) => lch(c.value).C < 0.03 && contrast(c.value, surface) > 1.04 && contrast(c.value, surface) < 2 && (c.paint === 'line' || c.role === 'line')), count, 1.5)[0])?.best);
  set('line-control', surface && first((s) => groups(of(s, ['input'], ['line']).filter((c) => lch(c.value).C < 0.05), count)[0])?.best);
  // The second button, where it is an outline or a quiet fill of the paper: its words and its edge are often the brand's own colour.
  const plainOn = (c: Colour) => surface !== null && c.on !== null && apart(c.on, surface) < (dark ? 12 : 4);
  set('on-button', surface && first((s) => groups(of(s, ['second-button'], ['words']).filter((c) => plainOn(c) && contrast(c.value, surface) >= 4), count)[0])?.best);
  set('button-line', surface && first((s) => groups(of(s, ['second-button'], ['line']).filter((c) => (plainOn(c) || (c.on !== null && apart(c.on, paper ?? surface) < 4)) && contrast(c.value, surface) > 1.1), count)[0])?.best);
  set('field', surface && first((s) => groups(of(s, ['input'], ['fill']).filter((c) => c.on !== null && (dark ? lch(c.value).L < 0.45 : lch(c.value).L > 0.9) && lch(c.value).C < 0.03), count)[0])?.best);
  set('head', first((s) => groups(of(s, ['table-head'], ['fill']).filter(quiet), area)[0])?.best);
  set('on-head', first((s) => groups(of(s, ['table-head'], ['words']), count)[0])?.best);

  // Words on this theme's papers: a band turned the other way round has inks of its own.
  if (paper) {
    const here = (c: Colour) => c.on !== null && Math.abs(lch(c.on).L - lch(paper).L) < 0.2, reads = (c: Colour) => contrast(c.value, paper);
    const words = (s: Source, roles: Role[]) => of(s, roles, ['words']).filter((c) => here(c) && lch(c.value).C < 0.09);
    const ink = first((s) => groups(words(s, ['title', 'heading', 'text', 'small']).filter((c) => reads(c) >= 9.5), (c) => c.count * (c.role === 'title' || c.role === 'heading' ? 3 : 1), 1.5)[0]);
    set('ink', ink?.best);
    const second = first((s) => {
      const all = groups(words(s, ['text', 'small', 'heading', 'title']).filter((c) => (!ink || (apart(c.value, ink.best.value) > 5 && reads(c) < reads(ink.best) - 1))), count, 1.5), most = all[0]?.weight ?? 0;
      return all.length ? all.filter((g) => g.weight >= Math.min(100, most * 0.3) && g.weight >= most * 0.02) : null;
    });
    const strong = second?.filter((g) => reads(g.best) >= 6.6)[0], faint = second?.filter((g) => reads(g.best) >= 4.5 && reads(g.best) < 6.6 && (!strong || reads(g.best) < reads(strong.best) - 1)).sort((a, b) => reads(a.best) - reads(b.best))[0];
    set('ink-2', strong?.best); set('ink-3', faint?.best);
    linksFrom(sources, of, here, out, open, theme);
  }
  // The place a person is on is only itself in a product's own navigation; a campaign marks a slide with the same signs.
  const place = first((s) => (s.as === 'marketing' ? null : { fill: groups(of(s, ['place'], ['fill']), area)[0], words: groups(of(s, ['place'], ['words']), count)[0] }));
  if (place?.words) { set('on-place', place.words.best); set('place', place.fill?.best); }
  // A Tile takes the brand's colour, or its pale paper, where the brand's own product paints large things in one: a campaign's panels are a campaign's.
  if (main && !isGrey(main)) {
    const big = first((s) => (s.as === 'marketing' ? null : groups(of(s, ['card', 'section'], ['fill']).filter((c) => turn(lch(c.value).h, lch(main).h) < 20 && lch(c.value).C > 0.028), area)[0]));
    if (big && big.weight > 0.01) set('tile', big.best, 'the brand paints a large part of its page in it');
  }
  // A brand that lies on several pale panels is known by them. A red one is left out, as an alarm.
  const panels = groups(sources.flatMap((s) => of(s, ['card', 'section'], ['fill'])).filter((c) => { const { L, C, h } = lch(c.value); return L > 0.88 && C > 0.012 && C < 0.1 && !isRed(h); }), area).filter((g) => g.weight > 0.02).map((g) => g.best);
  const told = panels.filter((c, i) => panels.slice(0, i).every((p) => turn(lch(p.value).h, lch(c.value).h) > 30)).slice(0, 6);
  if (told.length > 1) {
    const p = told[0]!, h = lch(p.value).h, by = `the hue of the largest pale panel the brand paints, ${p.value}`;
    for (let i = 1; i <= 6; i++) out[`avatar-${i}`] = { value: shift('#808080', { L: dark ? 0.72 : 0.7, C: 0.1, h }), from: 'derived', why: by };
    // Such a brand is its panels: the Tile is one of them, and what a chart compares with has their hue beside its own colour.
    if (!out.tile) set('tile', p, 'the largest of the pale panels the brand paints');
    if (surface) { out['chart-neutral'] = { value: mix(shift('#808080', { L: 0.7, C: 0.1, h }), surface, dark ? 0.32 : 0.36), from: 'derived', why: by }; out['chart-neutral-strong'] = { value: reading(3.4, surface, { h, C: 0.13 }), from: 'derived', why: by }; out['tile-mark'] = { value: reading(3.4, out.tile ? String(out.tile.value) : surface, { h, C: 0.13 }), from: 'derived', why: by }; }
  }
  statesFrom(sources, of, out, dark);
  chartFrom(sources, of, out);
}

type Of = (s: Source, roles: Role[], paints: Colour['paint'][], state?: Colour['state']) => Colour[];
type Ask = (name: string, why: string, candidates: Candidate[], unset?: boolean) => void;
/** The main button has no hue: the brand's is the strongest one its links, places and marks are painted in. */
function hueFrom(sources: Source[], of: Of, out: Record<string, Value>, ask: Ask): void {
  const WEIGHT: Partial<Record<Role, number>> = { place: 4, 'main-button': 3, 'second-button': 3, link: 3, tag: 2, frame: 2, heading: 2, title: 2, chart: 1, line: 1, text: 1, input: 1 };
  const roles = Object.keys(WEIGHT) as Role[];
  const strong = (c: Colour) => lch(c.value).C > 0.08;
  const named = sources.flatMap((s) => s.e.declared.filter((d) => /brand|primary|accent/i.test(d.name) && /^#[0-9a-f]{6}$/i.test(d.value) && lch(d.value).C > 0.08));
  const weigh = (c: Colour) => c.role === 'section' || c.role === 'card' ? 4 + Math.min(4, (c.area ?? 0) * 20) : WEIGHT[c.role!]! * Math.min(1, lch(c.value).C / 0.15) * (1 + Math.log10(Math.max(1, c.count))) * (named.some((d) => apart(d.value, c.value) < 1.5) ? 2 : 1);
  // A large field of colour is the brand's as surely as a mark is, whatever is written on it.
  const field = (c: Colour) => c.paint === 'fill' && (c.role === 'section' || c.role === 'card') && (c.area ?? 0) >= 0.02;
  for (const s of sources) {
    const spent = [...of(s, roles, ['fill', 'words', 'line']), ...of(s, ['section', 'card'], ['fill']).filter(field)].filter(strong);
    // A focus ring may be the browser's own blue or a kit's: it speaks for the brand only where the brand spends its hue elsewhere too.
    const all = [...spent, ...of(s, ['main-button', 'input'], ['line'], 'focus').filter((c) => strong(c) && spent.some((x) => turn(lch(x.value).h, lch(c.value).h) < 16))];
    // One hue is one candidate, whatever its shades: words on a dark ground are a paler shade of the brand's colour.
    const hues: { weight: number; of: Colour[] }[] = [];
    for (const c of [...all].sort((a, b) => weigh(b) - weigh(a) || a.value.localeCompare(b.value))) { const at = hues.find((g) => turn(lch(g.of[0]!.value).h, lch(c.value).h) < 16); if (at) { at.weight += weigh(c); at.of.push(c); } else hues.push({ weight: weigh(c), of: [c] }); }
    hues.sort((a, b) => b.weight - a.weight);
    if (!hues[0]) continue;
    const marks = hues[0].of.filter((c) => c.paint !== 'words' && !(c.role === 'tag' && lch(c.value).C < 0.1)), best = marks[0] ?? hues[0].of[0]!, name = named.find((d) => apart(d.value, best.value) < 1.5);
    out.accent = valueOf(best, `the main button has no hue; this is the strongest one the brand spends on its ${best.role === 'section' || best.role === 'card' ? 'largest fields' : `${best.role}s`}${name ? `, named "${plain(name.name, 40)}"` : ''}`);
    // A line drawn with some transparency is a digit off the colour the brand names.
    if (name && name.value.toUpperCase() !== best.value) { out.accent.value = name.value.toUpperCase(); out.accent.from = 'read'; }
    const words = hues[0].of.find((c) => c.paint === 'words' && Math.abs(lch(c.value).L - lch(best.value).L) > 0.08);
    if (words && marks[0]) out['accent-ink'] = valueOf(words, "the brand's hue as words");
    if (hues[1] && hues[1].weight > hues[0].weight * 0.6) ask('accent', "The main button has no hue, and two are used nearly as much on small things: look which is the brand's.", hues.slice(0, 5).map((g) => noteOf(g.of[0]!)), false);
    return;
  }
}

/** What links are painted in, by the letters they set: the ink where most of them are. */
function linksFrom(sources: Source[], of: Of, here: (c: Colour) => boolean, out: Record<string, Value>, open: Open[], theme: Theme): void {
  const main = out.accent?.value as string | undefined;
  for (const s of sources) {
    const links = of(s, ['link'], ['words']).filter(here), all = links.reduce((n, c) => n + c.count, 0);
    if (!links.length) continue;
    const coloured = groups(links.filter((c) => lch(c.value).C >= 0.09), count, 8), n = coloured.reduce((x, g) => x + g.weight, 0);
    if (n >= all * 0.25) {
      const best = coloured[0]!.best;
      // A coloured link in a campaign's prose is the brand; a column of coloured names in a table is a stripe, and in red a list of errors.
      if (s.as === 'marketing' && out.ink) {
        open.push({ theme, name: 'link', unset: false, why: "A page of the brand's paints its links in a colour. No table of its own was seen, so the name of a row is written in the ink and takes the colour under the pointer: look at a list in the brand's product.", candidates: groups(links, count).map((g) => noteOf(g.best)).slice(0, 5) });
        out.link = { value: out.ink.value, from: 'derived', why: `the name of a row is ink, told by its place; the brand's own link, ${best.value}, is for a link in a sentence` };
        if (!out['link-hover']) out['link-hover'] = valueOf(best);
        return;
      }
      out.link = valueOf(best);
      // Two shades of the main colour on two of a site's pages are the main colour.
      if (main && apart(best.value, main) < 8 && best.value !== main) out.link = { ...out.accent!, why: `links are painted in a near shade, ${best.value}, of the main colour` };
      if (isRed(lch(best.value).h)) {
        const seen = groups(links, count).map((g) => noteOf(g.best)).slice(0, 5);
        open.push({ theme, name: 'link', unset: false, why: 'The brand paints its links red. In a table a column of red names can read as errors: look at one.', candidates: seen });
      }
    } else if (out.ink) out.link = { ...valueOf(groups(links, count)[0]!.best, 'most links are written in the ink'), value: out.ink.value };
    return;
  }
}

/** A state's words and paper, by the hue of the tags that carry it. An orange between a red and an amber says neither. A tag filled with the main colour is not a state. A pale tag left as it is on a dark page says nothing of that theme: its words are for its own paper, and read on no card there. */
function statesFrom(sources: Source[], of: Of, out: Record<string, Value>, dark: boolean): void {
  const main = out.pigment?.value as string | null | undefined, stateOf = (h: number) => (isRed(h) ? 'critical' : h > 50 && h < 108 ? 'warning' : h > 118 && h < 182 ? 'positive' : h > 215 && h < 315 ? 'info' : null);
  for (const s of sources) {
    for (const c of groups(of(s, ['tag'], ['words']).filter((x) => lch(x.value).C > 0.06 && x.on && contrast(x.value, x.on) > 2.4 && lch(x.on).L > 0.6 === !dark), count).map((g) => g.best)) {
      const name = stateOf(lch(c.value).h);
      if (!name || out[`${name}-ink`] || (main && c.on && apart(c.on, main) < 4)) continue;
      out[`${name}-ink`] = valueOf(c, 'the words of a tag');
      const fill = of(s, ['tag'], ['fill']).find((f) => apart(f.value, c.on!) < 1.2);
      if (fill && lch(fill.value).C > 0.008) out[`${name}-tint`] = valueOf(fill, 'the paper of the same tag');
    }
  }
}

/** Charts the material shows: three hues or more are a palette, and fewer are a picture of one. */
function chartFrom(sources: Source[], of: Of, out: Record<string, Value>): void {
  for (const s of sources) {
    const six = groups(of(s, ['chart'], ['fill', 'line']).filter((c) => lch(c.value).C > 0.07), area, 8).slice(0, 6);
    if (six.length < 3) continue;
    const main = out.accent?.value as string | undefined, lead = main ? six.findIndex((g) => apart(g.best.value, main) < 8) : 0;
    const row = lead > 0 ? [six[lead]!, ...six.filter((_, i) => i !== lead)] : six;
    row.forEach((g, i) => { out[`series-${i + (lead < 0 ? 2 : 1)}`] = valueOf(g.best, 'a chart of the brand'); });
    delete out['series-7'];
    return;
  }
}

// ---- corners, weights and the words of form -----------------------------------------------------------------------

/** Round, for a control of any height the engine draws. */
export const ROUND = 999;
function formsFrom(sources: Source[], system: BrandSystem, open: Open[], found: OpenFace | null, own?: BrandSystem['face']['files']): void {
  const out = system.both, door = (s: Source) => SIGN_IN.test(s.e.source.ref);
  const first = <T>(ask: (s: Source) => T | null | undefined, of = sources): T | null => { for (const s of of) { const a = ask(s); if (a) return a; } return null; };
  const cards = [...sources.filter((s) => !door(s)), ...sources.filter(door)];
  type Found = { value: string | number; seen: Colour['seen']; why: string };
  const put = (name: string, found: Found | null) => { if (!found) return; const seen = seenOf(found); out[name] = { value: found.value, from: seen ? 'measured' : 'read', why: plain(found.why), ...(seen ? { seen } : {}) }; };
  const corner = (role: Role, most: number) => first((s): Found | null => {
    const all = s.e.corners.filter((c) => c.role === role && (role !== 'tag' || c.height <= 30));
    // Square boxes among cornered ones are bands and picture frames, unless they are most of them.
    const total = all.reduce((n, c) => n + c.count, 0), cut = all.filter((c) => c.px > 0), some = cut.reduce((n, c) => n + c.count, 0) >= total * 0.4 ? cut : all;
    const best = [...some].sort((a, b) => b.count - a.count || a.px - b.px)[0];
    return best ? { value: best.round && role !== 'card' ? ROUND : Math.min(most, Math.round(best.px)), seen: best.seen, why: `${best.count} of ${total} ${role === 'main-button' ? 'main buttons' : `${role}s`} have it${best.round ? ', fully round' : ''}` } : null;
  }, role === 'card' || role === 'tag' ? cards : sources);
  put('radius-control', corner('main-button', 40) ?? corner('input', 40)); put('radius-field', corner('input', 40)); put('radius-card', corner('card', 20)); put('radius-tag', corner('tag', 40));

  arrangeFrom(cards, system, open, put);

  const face = leading(sources, found);
  if (face) {
    system.face = { name: cleanName(face.name), from: 'read', why: plain(face.why), ...(face.open ? { files: face.open.files.map((f) => ({ file: `fonts/${f.name}`, weights: f.weights })), kind: face.kind, licence: `fonts/${face.open.licence.name}` } : { standIn: face.standIn! }) };
    // A campaign shouts in weights that a page of small words cannot carry, so each part has a most.
    // The brand's own file is drawn at the weight the brand declares; a stand-in at the weight that looks as dark.
    const weight = (name: string, roles: Role[], near: number, most: number) => {
      const w = face.weigh(roles, near);
      if (!w) return w;
      const seen = seenOf(w.setting), { declared, role } = w.setting;
      const [heavy, why] = own && declared !== null ? [drawnAs(own, declared), `the weight the brand declares for its ${role}`] : [w.weight, w.why];
      out[name] = { value: drawnUnder(own ?? face.holds, heavy, most), from: seen && w.setting.darkness !== null ? 'measured' : 'read', why: plain(heavy > most ? `${why}; ${most} is the most this part carries` : why), ...(seen ? { seen } : {}) };
      return w;
    };
    // A look whose words are as large as the page holds carries them as heavy as its face goes.
    const loud = out.scale?.value === 'loud', title = weight('weight-title', ['title', 'heading'], 40, loud ? 900 : 700);
    // Where the size of the words is the brand's mark, the weight is that of its largest words and not of its commonest title.
    const lead = leadOf(sources.flatMap((s) => s.e.arranged ?? [])), drawn = Number(out['weight-title']?.value ?? 0);
    if (lead && title && (loud ? drawn < lead.weight - 40 : out.scale?.value === 'fine' && drawn > 520)) out['weight-title'] = { value: drawnUnder(own ?? face.holds, lead.weight, 900), from: 'measured', why: `its largest words, ${lead.title}px high, are set at ${lead.weight}`, ...(seenOf(lead) ? { seen: seenOf(lead) } : {}) };
    // Nothing on the page is heavier than its title by more than a step: a brand that whispers its titles does not shout its rows.
    const most = Math.min(loud ? 900 : 660, Math.max(500, Number(out['weight-title']?.value ?? 640) + 20));
    weight('weight-card', ['heading'], 19, most); weight('weight-label', ['tag', 'table-head', 'frame'], 13, Math.min(500, most - 40)); weight('weight-action', ['main-button', 'second-button'], 15, Math.min(660, most)); weight('weight-head', ['table-head'], 14, Math.min(660, most));
    if (title) {
      // Meridian's own title is set at -0.02 em; what is added is the difference.
      const add = Math.min(0.03, Math.max(-0.03, Math.round((title.setting.track + 0.02) * 1000) / 1000)), seen = seenOf(title.setting);
      // A stand-in that runs wider than the brand's own is set a little tighter, by less than half the difference: closer, words would touch.
      if (face.wider) out['track-text'] = { value: Math.max(-0.02, Math.min(0.008, Math.round(face.wider * -500) / 1000)), from: 'derived', why: `${face.standIn} runs ${Math.abs(face.wider).toFixed(3)} em a letter ${face.wider > 0 ? 'wider' : 'narrower'} than ${cleanName(face.name)}` };
      out['track-title'] = { value: add, from: seen ? 'measured' : 'read', why: `the brand sets its titles at ${title.setting.track} em, and Meridian's stand at -0.02`, ...(seen ? { seen } : {}) };
    }
  }

  // A card's shade, a tag's form, a table's lines and its height.
  put('shade', first((s): Found | null => {
    const cards = s.e.corners.filter((c) => c.role === 'card').reduce((n, c) => n + c.count, 0), cast = s.e.shadows.filter((x) => x.role === 'card' && !/inset/.test(x.value) && !/ 0px 0px 0px [\d.]+px$/.test(x.value)), n = cast.reduce((a, x) => a + x.count, 0);
    if (!cards) return null;
    return n >= cards * 0.3 ? { value: 'lifted', seen: cast[0]!.seen, why: `${n} of ${cards} cards cast a shade` } : { value: 'none', seen: s.e.corners.find((c) => c.role === 'card')!.seen, why: `${n} of ${cards} cards cast a shade: a line parts them from the ground` };
  }, cards));
  const tags = first((s) => { const mine = s.e.colours.filter((c) => c.role === 'tag' && !c.state); return mine.length ? { s, fills: mine.filter((c) => c.paint === 'fill'), lines: mine.filter((c) => c.paint === 'line') } : null; }, cards);
  if (tags) {
    const n = (l: Colour[]) => l.reduce((a, c) => a + c.count, 0), pale = tags.fills.filter((c) => lch(c.value).C > 0.008 && !(system[c.seen.theme].pigment?.value && apart(c.value, String(system[c.seen.theme].pigment!.value)) < 4));
    const some = tags.lines[0] ?? pale[0], hues = new Set(tags.s.e.colours.filter((c) => c.role === 'tag' && c.paint === 'words' && lch(c.value).C > 0.09).map((c) => Math.round(lch(c.value).h / 45)));
    // On a campaign's page one coloured label is a label; tags of two hues are states.
    if (some && ((tags.s.as !== 'marketing' && !door(tags.s)) || hues.size > 1)) put('tag', n(tags.lines) >= n(tags.fills) * 0.6 && tags.lines.length ? { value: 'outlined', seen: tags.lines[0]!.seen, why: `${n(tags.lines)} tags have an edge and ${n(tags.fills)} a fill` } : { value: 'filled', seen: some.seen, why: `${n(tags.fills)} tags have a fill and ${n(tags.lines)} an edge` });
    else if (some) open.push({ theme: 'both', name: 'tag', unset: false, why: "The page shows a label or two and no states: look at the brand's product for how a state is drawn.", candidates: [['filled', 'a word on a pale fill'], ['outlined', 'a word with an edge in its own hue'], ['quiet', 'a dot and a word, and a tag only where one is needed']].map(([value, note]) => ({ value: value!, note: note!, ...(seenOf(some) ? { seen: { file: some.seen.file! } } : {}) })) });
  }
  // How large things are: by the height of its controls, which every page shows, and of its rows, where a table is seen.
  const part = (ask: (d: Density) => boolean) => first((s) => { const d = s.e.density.find((x) => x.width >= 1000 && ask(x)); return d ? { s, d } : null; });
  const control = part((d) => d.part === 'main-button') ?? part((d) => d.part === 'input' || d.part === 'second-button'), row = part((d) => d.part === 'row' && d.count >= 3);
  if (control || row) {
    const c = control?.d.px, r = row?.d.px, at = (row ?? control)!, high = (c ?? 0) >= 44 || (r ?? 0) >= 58, low = (c ?? 34) <= 34 && (r ?? 46) <= 46;
    put('density', { value: high ? 'roomy' : low ? 'compact' : 'comfortable', seen: at.s.e.corners[0]?.seen ?? { file: at.s.e.pictures[0] ?? null, theme: system.themes.default }, why: [c ? `a control is ${Math.round(c)}px high` : '', r ? `a row is ${Math.round(r)}px high` : ''].filter(Boolean).join(', ') });
  }
  const rows = first((s) => { const r = s.e.density.find((d) => d.part === 'row' && d.width >= 1000 && d.count >= 3); return r ? { s, r } : null; });
  if (rows) {
    const { s, r } = rows, seen = s.e.lines[0]?.seen ?? { file: s.e.pictures[0] ?? null, theme: system.themes.default }, lines = s.e.lines.filter((l) => l.role === 'line').reduce((n, l) => n + l.count, 0);
    put('rules', { value: lines >= r.count * 0.3 ? 'lines' : 'room', seen, why: `${lines} lines for ${r.count} rows` });
  }
}

/** The page that speaks for the brand: the first that is a page, and not a window behind a question about cookies. */
const leadOf = (pages: Arrangement[]): Arrangement | undefined => pages.find((p) => p.tall) ?? pages[0];
const many = (n: number, what: string, more = 's') => `${n} ${what}${n === 1 ? '' : more}`;
/**
 * The words that arrange a page, from how the brand's own pages are put together. Every page votes: what it holds many of
 * counts, and how large its words are says what stands beside them where nothing is counted. A campaign's page is laid
 * under a bar whatever the product looks like, so the navigation is read off a product's page alone; without one the
 * word follows from the rest (`rules.ts`), and is named as worth a look.
 */
function arrangeFrom(sources: Source[], system: BrandSystem, open: Open[], put: (name: string, found: { value: string; seen: Colour['seen']; why: string } | null) => void): void {
  const whole = (p: Arrangement | null) => Boolean(p) && [p!.title, p!.weight, p!.body, p!.fields, p!.boxed, p!.lines, p!.rows].every(Number.isFinite) && Boolean(p!.seen);
  const pages = sources.flatMap((s) => (Array.isArray(s.e.arranged) ? s.e.arranged.filter(whole) : [])), lead = leadOf(pages);
  const shot = sources.flatMap((s) => s.e.pictures)[0], look = () => open.push({ theme: 'both', name: 'shell', unset: false, why: "No page showed the brand's product at work: look at one for where its navigation stands.", candidates: [['top', 'a bar across the window'], ['side', 'a column at the left, edge to edge'], ['inset', 'a column on the ground, and the page a sheet beside it']].map(([value, note]) => ({ value: value!, note: note!, ...(shot ? { seen: { file: shot } } : {}) })) });
  if (!lead) {
    look();
    // A site that was read before this was: what it is like is not known, so nothing is moved until it is read again.
    if (sources.some((s) => s.e.source.kind === 'site')) { for (const n of readList().names) if (n.words && n.since === 3) system.both[n.name] ??= { value: n.words[0]!, from: 'ours', why: "this site was read before a page's arrangement was: give its address again to have its own" }; return; }
    // Slides and documents show no page of a site: the weight of their titles still says how the brand speaks.
    const said = sources.flatMap((s) => s.e.faces).find((f) => f.role === 'title' && f.declared !== null);
    if (said && (said.declared! >= 750 || said.declared! <= 350)) put('scale', { value: said.declared! >= 750 ? 'loud' : 'fine', seen: said.seen, why: `its titles are set at ${said.declared}` });
    return;
  }
  const { title: px, weight, body } = lead, words = `its largest words are ${px}px at ${weight}, beside text of ${body}px`;
  const scale = (px >= 56 && weight >= 700) || (px >= 48 && weight >= 800) ? 'loud' : (px >= 40 && weight <= 420) || (px >= 64 && weight <= 520) ? 'fine' : px / body <= 2.2 || (px <= 48 && body <= 15) ? 'small' : 'even';
  put('scale', { value: scale, seen: lead.seen, why: words });
  // What the first page is laid on counts most: a line or a box deep in a site may be one table of its prices.
  const most = (of: 'fields' | 'boxed' | 'lines' | 'rows') => pages.reduce((a, b) => (b[of] > a[of] ? b : a));
  const fields = most('fields'), boxed = most('boxed'), lines = most('lines'), rows = most('rows'), dark = system.themes.default === 'dark';
  // Small words beside large controls are a shop's and not a tool's.
  const large = sources.some((s) => s.e.density.some((d) => d.part === 'main-button' && d.width >= 1000 && d.px >= 44)), tool = body <= 15 && !large;
  const leans = { loud: 'cards', fine: 'open', small: rows.rows > 0 || dark || !large ? 'rows' : 'cards', even: 'cards' }[scale];
  const votes = ([
    ['cards', Math.min(2.5, lead.boxed / 3) + Math.min(1, boxed.boxed / 12), boxed, `${many(boxed.boxed, 'box', 'es')} with an edge or a shade on one page`],
    ['bands', fields.fields >= 2 ? Math.min(3.9, fields.fields * 1.3) : fields.fields * 0.4, fields, `${many(fields.fields, 'field')} of colour larger than a card on one page`],
    ['open', (lines.lines < 4 ? 0 : Math.min(2.5, lead.lines / 4) + Math.min(1, lines.lines / 12)) - lead.boxed * 0.3 - lead.fields * 0.5, lines, `${many(lines.lines, 'hairline')} across a page, and ${many(lead.boxed, 'box', 'es')} on the first`],
    ['rows', (rows.rows >= 20 ? 1.5 : 0) + (tool ? 0.5 : 0) + (dark ? 0.5 : 0), rows, `${many(rows.rows, 'row')} on one page, beside text of ${body}px`],
  ] as const).map(([value, n, at, why]) => ({ value, n: n + (value === leans ? 0.5 : 0), at, why: n > 0.6 ? why : `${why}: it goes with the size of the words` })).sort((a, b) => b.n - a.n);
  const [won, next] = votes;
  put('hold', { value: won!.value, seen: won!.at.seen, why: won!.why });
  // Where the parts lie on fields of colour, the leading figure lies on the brand's largest.
  if (won!.value === 'bands' && fields.fill) for (const theme of ['light', 'dark'] as const) if (fields.seen.theme === theme && !system[theme].tile) {
    const seen = seenOf(fields); system[theme].tile = { value: fields.fill, from: seen ? 'measured' : 'read', why: 'the largest field of colour on its pages', ...(seen ? { seen } : {}) };
  }
  // A brand that washes its pages in colour draws its days as a line over a wash.
  const washes = sources.flatMap((s) => s.e.colours).filter((c) => c.paint === 'gradient' && (c.area ?? 0) >= 0.02 && lch(c.value).C > 0.06);
  if (won!.value === 'open' && washes[0]) put('trend', { value: 'line', seen: washes[0].seen, why: 'its pages are washed in gradients' });
  const side = pages.find((p) => p.side);
  if (side) put('shell', { value: side.side === 'inset' ? 'inset' : 'side', seen: side.seen, why: 'a column of places stands at the left of its product' });
  const file = (p: Arrangement) => (p.seen.file ? { seen: { file: p.seen.file } } : {});
  if (won!.n - next!.n < 0.6) open.push({ theme: 'both', name: 'hold', unset: false, why: 'What holds the parts of a page is close: look at the pictures, and at the product if it can be seen.', candidates: votes.slice(0, 2).map((v) => ({ value: v.value, note: plain(v.why), ...file(v.at) })) });
  if (!side) look();
}

/** The whole way from evidence to a brand's values: read, filled by the rules, and moved until it reads. */
export function designSystem(given: (Evidence | Weighed)[], said: Said = {}, list: NameList = readList()): Solved & { open: Open[] } {
  const { system, open } = valuesFrom(given, said, list);
  return { ...solve(heldWeights(fill(system, list), list)), open };
}
/** A rule may give a weight between two of a face's files: what stands in the system is the one that is drawn. */
export function heldWeights(system: BrandSystem, list: NameList = readList()): BrandSystem {
  const holds = system.face.files ?? [{ weights: STAND_INS[system.face.standIn!].weights }];
  for (const { name, type } of setNames(list).both) { const v = system.both[name]; if (type === 'fontWeight' && v?.from === 'derived' && typeof v.value === 'number') v.value = drawnAs(holds, v.value); }
  return system;
}
