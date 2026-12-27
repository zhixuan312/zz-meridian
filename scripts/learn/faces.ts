/**
 * The typeface that stands in for a brand's own, and its weight for each role. A declared weight is a number the type's
 * maker chose: at "300" one face can be as dark as another at 400. So a weight is chosen by how dark the words look, with
 * the measure the readers use (`lib/ink.ts`), and a face by its class, then by whether it can be that dark, then by how
 * wide it runs. A brand's own typeface needs none of this: it is worn, where it is open, at the weights the brand declares.
 *
 *   node scripts/learn/faces.ts    measures each of them on this computer, and prints the table below
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Face, Role } from './evidence.ts';
import type { Browser } from './lib/browse.ts';
import type { SampleRow } from './lib/ink.ts';
import type { OpenFace } from './open-face.ts';

export type StandIn = 'Sora' | 'Inter' | 'Geist' | 'Figtree' | 'Source Sans 3' | 'Source Serif 4';
const FONTS = path.join(import.meta.dirname, 'fonts');
/** Both are published with these axes and under this licence: see `fonts/SOURCES.md`. */
export const STAND_INS: Record<StandIn, { file: string; licence: string; kind: 'sans' | 'serif'; weights: [number, number] }> = {
  Sora: { file: path.join(FONTS, 'Sora.woff2'), licence: path.join(FONTS, 'Sora-OFL.txt'), kind: 'sans', weights: [100, 800] },
  Inter: { file: path.join(FONTS, 'Inter.woff2'), licence: path.join(FONTS, 'Inter-OFL.txt'), kind: 'sans', weights: [100, 900] },
  Geist: { file: path.join(FONTS, 'Geist.woff2'), licence: path.join(FONTS, 'Geist-OFL.txt'), kind: 'sans', weights: [100, 900] },
  Figtree: { file: path.join(FONTS, 'Figtree.woff2'), licence: path.join(FONTS, 'Figtree-OFL.txt'), kind: 'sans', weights: [300, 900] },
  'Source Sans 3': { file: path.join(FONTS, 'SourceSans3.woff2'), licence: path.join(FONTS, 'SourceSans3-OFL.txt'), kind: 'sans', weights: [200, 900] },
  'Source Serif 4': { file: path.join(FONTS, 'SourceSerif4.woff2'), licence: path.join(FONTS, 'SourceSerif4-OFL.txt'), kind: 'serif', weights: [200, 900] },
};
const NAMES = Object.keys(STAND_INS) as StandIn[];
/** The weights each file of a face holds. */
export type Held = { weights: [number, number] }[];

/**
 * Well-known typefaces nobody may simply take, or that a computer brings with it, and what kind each is: a grotesque drawn
 * as a geometric face is another brand, however near its width. By the start of the name, without its spaces and marks.
 */
const KNOWN: { what: string; stands: StandIn[]; names: string }[] = [
  { what: 'a neutral grotesque', stands: ['Inter', 'Geist'], names: 'sohne helvetica neuehaas haasgrot akkurat graphik suisse aktiv unica neueunica univers sfpro sfui sfcompact sanfrancisco applesystem blinkmacsystemfont systemui segoe roboto arial nimbussans theinhardt untitledsans neuemontreal maisonneue foundersgrotesk' },
  { what: 'a geometric face', stands: ['Figtree', 'Sora'], names: 'circular linetocircular gotham avenir futura gilroy cera productsans googlesans proxima centurygothic sofiapro airbnbcereal' },
  { what: 'a humanist face', stands: ['Source Sans 3'], names: 'myriad frutiger calibri lucidagrande lucidasans tahoma verdana trebuchet gillsans candara corbel freightsans whitney' },
  { what: 'a book face with serifs', stands: ['Source Serif 4'], names: 'times georgia garamond adobegaramond baskerville caslon adobecaslon minion tiempos cambria palatino bodoni didot publico canela freighttext' },
];

const SIZES = [14, 24, 48] as const;
/** For each size, the darkness at each hundred of the face's own weights, and the mean width of a letter there, in em. */
export type Drawn = { dark: number[][]; wide: number[] };
export type FaceTable = Record<StandIn, Drawn>;

/** Measured on 28 December 2026 in Chrome 159 on macOS. The numbers move by about 0.005 between computers. */
export const DRAWN: FaceTable = {
  Sora: { dark: [[0.076, 0.12, 0.161, 0.2, 0.237, 0.272, 0.305, 0.338], [0.075, 0.118, 0.16, 0.199, 0.236, 0.271, 0.305, 0.338], [0.074, 0.118, 0.159, 0.199, 0.236, 0.272, 0.307, 0.34]], wide: [0.501, 0.506, 0.511, 0.516, 0.52, 0.524, 0.528, 0.532] },
  Inter: { dark: [[0.057, 0.104, 0.149, 0.19, 0.221, 0.251, 0.28, 0.313, 0.347], [0.057, 0.105, 0.149, 0.19, 0.222, 0.252, 0.281, 0.314, 0.349], [0.057, 0.105, 0.149, 0.191, 0.224, 0.254, 0.284, 0.317, 0.352]], wide: [0.473, 0.48, 0.488, 0.495, 0.499, 0.503, 0.508, 0.513, 0.518] },
  Geist: { dark: [[0.079, 0.119, 0.156, 0.191, 0.224, 0.255, 0.283, 0.31, 0.335], [0.078, 0.118, 0.156, 0.19, 0.223, 0.255, 0.285, 0.312, 0.338], [0.08, 0.12, 0.157, 0.192, 0.226, 0.257, 0.286, 0.313, 0.339]], wide: [0.454, 0.46, 0.467, 0.473, 0.484, 0.495, 0.506, 0.516, 0.527] },
  Figtree: { dark: [[0.138, 0.176, 0.202, 0.231, 0.263, 0.297, 0.327], [0.139, 0.177, 0.203, 0.232, 0.265, 0.299, 0.329], [0.139, 0.178, 0.205, 0.235, 0.268, 0.302, 0.332]], wide: [0.458, 0.462, 0.466, 0.47, 0.475, 0.481, 0.488] },
  'Source Sans 3': { dark: [[0.075, 0.104, 0.174, 0.202, 0.228, 0.273, 0.289, 0.305], [0.075, 0.104, 0.175, 0.203, 0.228, 0.274, 0.291, 0.306], [0.076, 0.105, 0.176, 0.205, 0.231, 0.277, 0.293, 0.309]], wide: [0.411, 0.417, 0.431, 0.437, 0.443, 0.455, 0.459, 0.464] },
  'Source Serif 4': { dark: [[0.072, 0.113, 0.178, 0.2, 0.223, 0.271, 0.289, 0.307], [0.072, 0.111, 0.175, 0.198, 0.221, 0.27, 0.289, 0.307], [0.072, 0.111, 0.175, 0.198, 0.221, 0.27, 0.289, 0.307]], wide: [0.461, 0.462, 0.463, 0.466, 0.47, 0.478, 0.481, 0.484] },
};

const between = (row: number[], at: number) => { const i = Math.min(row.length - 2, Math.max(0, Math.floor(at))); return row[i]! + (row[i + 1]! - row[i]!) * (at - i); };
const rowAt = (table: FaceTable, name: StandIn, size: number) => table[name].dark[size < 19 ? 0 : size < 36 ? 1 : 2]!;
const held = (name: StandIn, weight: number) => Math.min(STAND_INS[name].weights[1], Math.max(STAND_INS[name].weights[0], weight));
/** How dark a stand-in is at a weight and a size. */
export const darknessAt = (name: StandIn, weight: number, size: number, table = DRAWN): number => between(rowAt(table, name, size), (held(name, weight) - STAND_INS[name].weights[0]) / 100);
/** The weight whose words are as dark as this, in steps of ten. The darkest or the lightest there is where none is. */
export function weightFor(name: StandIn, darkness: number, size: number, table = DRAWN): number {
  let best = STAND_INS[name].weights[0];
  for (let w = best; w <= STAND_INS[name].weights[1]; w += 10) if (Math.abs(darknessAt(name, w, size, table) - darkness) < Math.abs(darknessAt(name, best, size, table) - darkness) - 1e-9) best = w;
  return best;
}

/** The weight a browser draws where a face is asked for one: the same where a file holds it, else the nearest in CSS's own order. */
export function drawnAs(holds: Held, weight: number): number {
  if (holds.some(({ weights: [a, b] }) => weight >= a && weight <= b)) return weight;
  const above = holds.map((h) => h.weights[0]).filter((w) => w > weight).sort((a, b) => a - b), below = holds.map((h) => h.weights[1]).filter((w) => w < weight).sort((a, b) => b - a);
  const order = weight > 500 ? [...above, ...below] : weight < 400 ? [...below, ...above] : [...above.filter((w) => w <= 500), ...below, ...above];
  return order[0] ?? weight;
}
/** The same for a part that carries no more than `most`: the heaviest there is under it. */
export function drawnUnder(holds: Held, weight: number, most: number): number {
  const drawn = drawnAs(holds, Math.min(weight, most)), under = holds.filter((h) => h.weights[0] <= most).map((h) => Math.min(most, h.weights[1]));
  return drawn <= most || !under.length ? drawn : Math.max(...under);
}

/** What a brand's words are like in one role. `darkness` is null where only a declared weight is known. */
export type Setting = { role: Role; darkness: number | null; declared: number | null; size: number; track: number; seen: Face['seen'] };
export type Chosen = {
  /** How much wider the stand-in runs than the brand's own typeface, in em a letter; 0 where nothing stands in. */
  wider: number;
  /** `own`: what is drawn is the brand's own typeface, one of those we hold or the open one that was found. */
  name: string; standIn: StandIn | null; open: OpenFace | null; own: boolean; kind: 'sans' | 'serif'; why: string; holds: Held; settings: Setting[];
  /** The drawn face's weight for the first of these parts the material shows, with what it was matched to: the words set most, or those nearest a size. */
  weigh: (roles: Role[], near?: number) => { weight: number; why: string; setting: Setting } | null;
};
const squash = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/variable|var$|[^a-z0-9]/g, '');
/** A stand-in that is the brand's own typeface, by either of its names. */
const same = (f: Face): StandIn | undefined => NAMES.find((n) => squash(f.name) === squash(n) || (f.loaded && f.drawn !== null && squash(f.drawn) === squash(n)));

/**
 * The typeface that sets most of the material's words, and what is drawn for it: itself where it is one we hold or was
 * found open, else the one we hold of its kind, and where its kind is not known or two are held, the one that can be as
 * dark as its words and comes nearest in width.
 */
export function chooseFace(all: Face[], found: OpenFace | null = null, table = DRAWN): Chosen | null {
  const words = all.filter((f) => f.kind !== 'mono' && f.name && f.role !== 'picture' && f.role !== 'other');
  // A headline counts for more than its letters: a brand is seen in it. A dashboard is set in one face.
  const weight = (f: Face) => f.letters * (f.role === 'title' || f.role === 'heading' ? 3 : 1);
  const sums = new Map<string, number>();
  for (const f of words) sums.set(squash(f.name), (sums.get(squash(f.name)) ?? 0) + weight(f));
  const main = [...sums].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  const own = words.filter((f) => squash(f.name) === main).sort((a, b) => weight(b) - weight(a));
  if (!own[0]) return null;
  // The darkness of a face that did not arrive is another face's.
  const settings = own.map((f): Setting => ({ role: f.role, darkness: f.loaded ? f.darkness : null, declared: f.declared, size: f.size, track: f.track, seen: f.seen }));
  const it = own.map(same).find(Boolean) ?? null, open = !it && found && squash(found.name) === main ? found : null;
  // A slab or a serif cut of a sans family is not of that family's kind.
  const known = KNOWN.find((k) => (k.stands[0] === 'Source Serif 4' || (own[0]!.kind !== 'serif' && !/slab|serif/.test(main!))) && k.names.split(' ').some((n) => main!.startsWith(n)));
  const kind = own[0].kind === 'serif' || (known && STAND_INS[known.stands[0]!].kind === 'serif') ? 'serif' : 'sans';
  const measured = own.filter((f) => f.loaded && f.widthPerEm !== null), wide = measured.length ? measured.reduce((n, f) => n + f.widthPerEm! * f.letters, 0) / measured.reduce((n, f) => n + f.letters, 0) : null;
  const named = own[0].name;
  let standIn: StandIn | null = null, why: string;
  if (open) why = `${named} is the brand's own typeface, and an open one (${open.licence.id}): its own files, from ${open.source}`;
  else if (it) { standIn = it; why = `${it} is the brand's own typeface`; }
  else {
    const dark = settings.filter((s) => s.darkness !== null);
    const miss = (n: StandIn) => Math.max(0, ...dark.map((s) => Math.abs(darknessAt(n, weightFor(n, s.darkness!, s.size, table), s.size, table) - s.darkness!)));
    const off = (n: StandIn) => (wide === null ? 0 : Math.abs(between(table[n].wide, (400 - STAND_INS[n].weights[0]) / 100) - wide));
    const of = known?.stands ?? NAMES.filter((n) => STAND_INS[n].kind === kind), fit = of.map((n) => ({ n, miss: miss(n) > 0.015 ? miss(n) : 0, off: off(n) })).sort((a, b) => a.miss - b.miss || a.off - b.off);
    standIn = !known && wide === null && !dark.length && kind === 'sans' ? 'Inter' : fit[0]!.n;
    why = known ? `${named} is ${known.what}, and ${standIn} is ${of.length > 1 ? 'the nearer to it of the two' : 'the one'} we hold` : wide === null ? `${named} could not be measured; ${standIn} is the plainest ${kind === 'serif' ? 'serif' : 'sans'} we hold` : `of the ${kind} faces we hold, ${standIn} can be as dark as ${named} and runs nearest to its width (${wide.toFixed(3)} em a letter)`;
  }
  const holds: Held = open ? open.files : [{ weights: STAND_INS[standIn!].weights }];
  const weigh: Chosen['weigh'] = (roles, near) => {
    for (const role of roles) {
      // How dark a face we have never measured is at a weight is not known, so there only a declared weight says anything.
      const told = settings.filter((x) => x.role === role && ((x.darkness !== null && !open) || x.declared !== null));
      const s = near ? told.sort((a, b) => Math.abs(a.size - near) - Math.abs(b.size - near))[0] : told[0];
      if (!s) continue;
      if (s.declared !== null && (it || open)) { const w = drawnAs(holds, s.declared); return { weight: w, setting: s, why: `the brand's own weight for its ${role}${w === s.declared ? '' : ` is ${s.declared}, and the nearest its files hold is ${w}`}` }; }
      if (standIn === null) continue;
      if (s.darkness === null) return { weight: held(standIn, s.declared!), setting: s, why: `the weight ${named} declares for its ${role}; how dark it looks was not measured` };
      const w = weightFor(standIn, s.darkness, s.size, table);
      return { weight: w, setting: s, why: `${standIn} at ${w} is as dark as the brand's ${role} (${s.darkness.toFixed(3)} at ${Math.round(s.size)}px${s.declared ? `, declared ${s.declared}` : ''})` };
    }
    return null;
  };
  // How much wider the stand-in runs than the brand's own, in em a letter; 0 where they are one, or nobody measured.
  const wider = standIn !== null && !it && !open && wide !== null ? between(table[standIn].wide, (400 - STAND_INS[standIn].weights[0]) / 100) - wide : 0;
  return { name: named, standIn, wider, open, own: Boolean(it ?? open), kind, why, holds, settings, weigh };
}

const hundreds = (name: StandIn) => { const [a, b] = STAND_INS[name].weights; return Array.from({ length: (b - a) / 100 + 1 }, (_, i) => a + i * 100); };
/** Measures each of them here, as Meridian draws words. A brand measured on this computer compares best with these. */
export async function measureStandIns(browser: Browser): Promise<FaceTable> {
  const out = {} as FaceTable, { measureFaces } = await import('./lib/ink.ts');
  // Which typeface was really drawn is a question to the stylesheet's own tools.
  await browser.page.send('DOM.enable'); await browser.page.send('CSS.enable');
  for (const name of NAMES) {
    const family = `Stand-in ${name}`, bytes = fs.readFileSync(STAND_INS[name].file).toString('base64'), [from, to] = STAND_INS[name].weights;
    await browser.page.eval(`(async () => { const f = new FontFace(${JSON.stringify(family)}, 'url(data:font/woff2;base64,${bytes})', { weight: '${from} ${to}' }); document.fonts.add(await f.load()); return 1; })()`);
    const weights = hundreds(name), rows: SampleRow[] = SIZES.flatMap((size) => weights.map((weight) => ({ family: `"${family}"`, weight, size, smoothing: 'antialiased' as const })));
    const done = (await measureFaces(browser, rows)).map((m) => { if (!m || m.system) throw new Error(`${name} was not drawn`); return m; });
    out[name] = { dark: SIZES.map((_, i) => done.slice(i * weights.length, (i + 1) * weights.length).map((m) => m.darkness)), wide: done.slice(2 * weights.length).map((m) => m.widthPerEm) };
  }
  return out;
}

if (import.meta.main) {
  // Chrome is needed to measure and never to choose or to check, so it is loaded only here.
  const { Browser } = await import('./lib/browse.ts');
  const browser = await Browser.open({ ms: 15_000 });
  try {
    await browser.view(1440, 'light');
    for (const [name, d] of Object.entries(await measureStandIns(browser))) console.log(`  ${/ /.test(name) ? `'${name}'` : name}: { dark: ${JSON.stringify(d.dark).replaceAll(',', ', ')}, wide: ${JSON.stringify(d.wide).replaceAll(',', ', ')} },`);
  } finally { browser.close(); }
}
