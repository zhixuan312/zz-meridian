/**
 * Puts a brand's design system on a project: the two theme files, the look, the one accent, the typeface and the drawings.
 * `scripts/brand.ts --look <folder>` is its command. It writes values as they are given and computes the rest
 * (`compute.ts`); a name an older brand system does not hold takes its rule's value and is named. It never solves.
 */
import fs from 'node:fs';
import path from 'node:path';
import { evenDigits, fontWidth } from '../lib/font-width.ts';
import { NS } from '../tokens.ts';
import type { Theme } from './evidence.ts';
import { DRAWN, STAND_INS, drawnAs } from './faces.ts';
import { colouredLinks, compute, computeOnce, token, type Made, type Set } from './compute.ts';
import { fill } from './rules.ts';
import { paint } from './solve.ts';
import { LICENCE, checkSystem, faultLines, plain, type BrandSystem } from './system.ts';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- token files have no types
const THEMES: Theme[] = ['light', 'dark'];

/** The width of a word in Sora, which `face-width` counts from: `fontWidth` of the file, and the table's at 400. */
const SORA = 0.5175;
export type Face = { name: string; kind: 'sans' | 'serif'; width: number; files: { name: string; weights: [number, number]; bytes: Buffer }[]; licence: { name: string; bytes: Buffer } | { words: string } | null; /** A face whose digits are of many widths lends the digits of a table's columns from this one. */ figures: Figures | null };
type Figures = { name: string; weights: [number, number]; file: { name: string; bytes: Buffer }; licence: { name: string; bytes: Buffer } };
export type Look = { system: BrandSystem; filled: string[]; face: Face; art: { logo: Buffer | null; logoDark: Buffer | null; icon: Buffer | null; iconGround: string | null } };

export function faceOf(folder: string, { face }: BrandSystem): Face {
  if (face.standIn) {
    const s = STAND_INS[face.standIn], four = (400 - s.weights[0]) / 100;
    const read = (file: string) => ({ name: path.basename(file), bytes: fs.readFileSync(file) });
    return { name: face.standIn, kind: s.kind, width: DRAWN[face.standIn].wide[four]! / DRAWN.Sora.wide[3]!, files: [{ ...read(s.file), weights: s.weights }], licence: read(s.licence), figures: null };
  }
  const files = face.files!.map((f) => ({ name: path.basename(f.file), weights: f.weights, bytes: fs.readFileSync(path.join(folder, f.file)) })).sort((a, b) => a.weights[0] - b.weights[0]);
  const said = face.licence, beside = said && LICENCE.test(said) ? path.join(folder, said) : null;
  // Every file is read, so that a broken one stops here and not in a build; the plain weight's is how wide its words run.
  const wide = files.map((f) => { try { return fontWidth(f.bytes) / SORA; } catch (e) { throw new Error(`fonts/${f.name} cannot be read as a font: ${(e as Error).message}`); } });
  const plainest = drawnAs(files, 400), width = wide[files.findIndex((f) => plainest >= f.weights[0] && plainest <= f.weights[1])]!;
  // A licence is a file of the folder, copied beside the face, or words, written into a comment of the module that loads
  // it: with no star in them, no word closes that comment.
  const licence = beside && fs.lstatSync(beside, { throwIfNoEntry: false })?.isFile() ? { name: path.basename(beside), bytes: fs.readFileSync(beside) } : said ? { words: plain(said, 160).replaceAll('*', '') } : null;
  // The family's name goes into a stylesheet between quotes: what a name does not hold stays out.
  const lends = face.kind === 'serif' ? 'Source Serif 4' : 'Figtree', from = STAND_INS[lends], at = (p: string) => ({ name: path.basename(p), bytes: fs.readFileSync(p) });
  const figures = files.every((f) => evenDigits(f.bytes)) ? null : { name: lends, weights: from.weights, file: at(from.file), licence: at(from.licence) };
  return { name: plain(face.name, 60).replace(/["';,*/]/g, '').trim() || 'Brand', kind: face.kind ?? 'sans', width, files, licence, figures };
}

/** Reads and checks a folder, and changes nothing: a fault stops the run by name before a file is written. */
export function readLook(folder: string): Look {
  const { faults, filled, system } = checkSystem(folder);
  if (!system || faults.length) throw new Error(`${folder} is not a finished brand system, and nothing was written:\n  ${faultLines(faults).join('\n  ')}`);
  const art = (name?: string) => (name ? fs.readFileSync(path.join(folder, name)) : null), { assets } = system;
  return { system: fill(system), filled, face: faceOf(folder, system), art: { logo: art(assets.logo), logoDark: art(assets.logoDark), icon: art(assets.icon), iconGround: assets.iconGround ?? null } };
}

/** How many times as wide as high a drawing is, from its own box; null where it does not say. */
export function shapeOf(svg: string): number | null {
  const root = /<svg(?=[\s/>])[^>]*>/i.exec(svg.replace(/<!--[\s\S]*?-->/g, ''))?.[0] ?? '';
  const of = (name: string) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(root)?.[1];
  const box = of('viewBox')?.trim().split(/[\s,]+/).map(Number), [w, h] = box?.length === 4 ? [box[2]!, box[3]!] : [parseFloat(of('width') ?? ''), parseFloat(of('height') ?? '')];
  return w > 0 && h > 0 ? w / h : null;
}
/** A drawing this much wider than high holds the brand's name; a squarer one is a mark, and stands beside a name. */
const WORDMARK = 1.5;

/** The names of the accent, as Meridian's files write them: each reads the accent file's numbers. */
const BY_ACCENT: Record<string, string> = {
  accent: 'oklch(var(--accent-l) var(--accent-c) var(--accent-h))',
  'accent-hover': 'oklch(var(--accent-l-hover) var(--accent-c) var(--accent-h))',
  'accent-ink': 'oklch(var(--accent-l-ink) calc(var(--accent-c) * var(--accent-k-ink)) var(--accent-h))',
  'accent-tint': 'oklch(var(--accent-l) var(--accent-c) var(--accent-h) / var(--accent-a-tint))',
  'accent-line': 'oklch(var(--accent-l-ink) var(--accent-c) var(--accent-h) / var(--accent-a-line))',
  'on-fill': 'var(--on-accent)', pigment: 'var(--accent)', 'on-pigment': 'var(--on-fill)',
  'pigment-hover': 'color-mix(in srgb, var(--pigment) 94%, rgb(from var(--on-pigment) calc(255 - r) calc(255 - g) calc(255 - b)))',
};
/** A button that is not the main one repeats the ink and a control's edge where the brand gives it nothing else, so a host's own ink reaches it. */
const BUTTON: Record<string, string> = { 'on-button': 'ink', 'button-line': 'line-strong' };
/** The brand's accents that another name may simply repeat, the first that matches winning. */
const REPEATED = ['pigment', 'accent', 'accent-ink', 'accent-hover', 'pigment-hover', 'accent-tint', 'on-pigment'];

export type WearOptions = {
  /** The one accent's id: a file name and `app.accent`. */
  accent: string;
  /** A flag names the accent instead of the brand: `id` of a shipped preset, or null for a colour the caller writes next. */
  replaced?: { preset: string | null };
  /** The drawing `app.logo` will name, where it is the brand's own and not one a flag gave. */
  logo: Buffer | null;
};

/** Writes the token files, the face and the resolver of a look. The drawings and the app config are the caller's. */
export function wearTokens(root: string, look: Look, options: WearOptions): void {
  const at = (p: string) => path.join(root, p), read = (p: string): Json => JSON.parse(fs.readFileSync(at(p), 'utf8')), write = (p: string, v: Json) => fs.writeFileSync(at(p), `${JSON.stringify(v, null, 2)}\n`);
  const { system, face } = look, brand = plain(system.brand, 80);
  const colours = (theme: Theme): Set => Object.fromEntries(Object.entries(system[theme]).map(([k, v]) => [k, String(v.value)]));
  const c: Record<Theme, Set> = { light: colours('light'), dark: colours('dark') }, links = colouredLinks(c.light, c.dark);

  // Where a flag names the accent, a name the brand gave its accent's own colour follows the flag's.
  const follows = new Map<string, string>();
  if (options.replaced) for (const name of Object.keys(c.light)) {
    if (name in BY_ACCENT || name === 'on-accent') continue;
    const same = REPEATED.find((r) => THEMES.every((t) => c[t][name]!.toLowerCase() === c[t][r]!.toLowerCase()) && (name !== 'on-tile' || r === 'on-pigment') && (r !== 'on-pigment' || name === 'on-tile'));
    if (same) follows.set(name, `var(--${same})`);
  }
  /** One token of a file with its value changed: its type and what it is for stay. */
  const put = (file: Json, name: string, made: Made) => {
    const group = Object.values(file).find((g) => typeof g === 'object' && g !== null && Object.hasOwn(g, name) && typeof g[name] === 'object') as Json | undefined;
    if (!group) throw new Error(`the token files hold no "${name}"`);
    const { $type, $description } = group[name];
    group[name] = { $type, $value: made.value, ...($description ? { $description } : {}), ...(made.css === undefined ? {} : { $extensions: { [NS]: { css: made.css } } }) };
  };

  const numbers: Partial<Record<Theme, Record<string, number>>> = {};
  for (const theme of THEMES) {
    const file = read(`tokens/theme.${theme}.tokens.json`), { 'accent-h': h, 'accent-c': chroma, ...made } = compute(theme, c[theme], links);
    numbers[theme] = { 'accent-h': h!.value as number, 'accent-c': chroma!.value as number };
    file.$description = `${brand}, the ${theme} theme${system.themes.shown.includes(theme) ? '' : ': made from the other, since the brand shows none'}.`;
    for (const [name, value] of Object.entries(c[theme])) put(file, name, { value: token(paint(value)), css: BUTTON[name] && value === c[theme][BUTTON[name]!] ? `var(--${BUTTON[name]})` : options.replaced ? BY_ACCENT[name] ?? follows.get(name) : undefined });
    for (const [name, value] of Object.entries(made)) put(file, name, options.replaced && name in BY_ACCENT ? { ...value, css: BY_ACCENT[name] } : value);
    write(`tokens/theme.${theme}.tokens.json`, file);
  }

  const lookFile = read('tokens/look.tokens.json'), once = Object.fromEntries(Object.entries(system.both).map(([k, v]) => [k, v.value]));
  for (const [name, value] of Object.entries(once)) {
    if (name.startsWith('radius-')) put(lookFile, name, { value: { value, unit: 'px' } });
    else if (name.startsWith('track-')) put(lookFile, name, { value: { value, unit: 'em' }, css: `${value}em` });
    else put(lookFile, name, { value });
  }
  for (const [name, made] of Object.entries(computeOnce(once as { 'radius-control': number; 'radius-card': number }, face))) put(lookFile, name, made);
  const wide = options.logo ? shapeOf(options.logo.toString('utf8')) : null;
  lookFile.$description = `${brand}: the typeface, its weights, the corners and the forms.`;
  lookFile.$extensions = { [NS]: { brand: { name: brand, wordmark: wide !== null && wide >= WORDMARK ? Math.round(wide * 1000) / 1000 : 0 } } };
  write('tokens/look.tokens.json', lookFile);

  // One accent, the brand's: a preset is a colour of Meridian's, and none is offered beside it.
  const resolver = read('tokens/zz-meridian.resolver.json'), id = options.replaced?.preset ?? options.accent;
  if (!options.replaced) write(`tokens/accent.${id}.tokens.json`, {
    $schema: 'https://www.designtokens.org/schemas/2025.10/format.json',
    $description: `The accent of ${brand}. Its colours are in the theme files; these are its hue and chroma, for the light and the glass.`,
    accent: {
      $description: 'The two numbers an accent owns.',
      'accent-h': { $type: 'number', $value: numbers.light!['accent-h'], $description: 'Hue, in OKLCH degrees.' },
      'accent-c': { $type: 'number', $value: numbers.light!['accent-c'], $description: 'Chroma, in OKLCH.' },
    },
    $extensions: { [NS]: { overrides: { light: numbers.light, dark: numbers.dark } } },
  });
  const file = `accent.${id}.tokens.json`;
  // Only the accents the resolver names were offered; another file of that form is the team's.
  const offered = Object.values(resolver.modifiers.accent.contexts as Record<string, { $ref: string }[]>).flat().map((x) => x.$ref);
  for (const f of offered) if (/^accent\.[A-Za-z0-9_-]+\.tokens\.json$/.test(f) && f !== file) fs.rmSync(at(`tokens/${f}`), { force: true });
  resolver.name = brand;
  resolver.description = 'Palette, core and look always apply; three modifiers pick a theme, an accent and a density. The accent is one, the brand\'s own.';
  resolver.modifiers.accent = { description: "The brand's accent, the only one: data-accent on the root.", default: id, contexts: { [id]: [{ $ref: file }] } };
  write('tokens/zz-meridian.resolver.json', resolver);
  wearFace(root, face);
}

/** `src/styles/face.ts` for a face. Its call is all literals, since Next reads it without running it. */
export function faceModule(face: { name: string; files: { name: string; weights: [number, number] }[]; licence: string | null; figures?: { name: string; file: string; licence: string; weights: [number, number] } | null }): string {
  const weight = ([low, high]: [number, number]) => `weight: '${low === high ? low : `${low} ${high}`}'`, [first, ...rest] = face.files;
  const src = rest.length ? `src: [\n${face.files.map((f) => `  { path: './fonts/${f.name}', ${weight(f.weights)}, style: 'normal' },\n`).join('')}]` : `src: './fonts/${first!.name}', ${weight(first!.weights)}`;
  return `/**
 * GENERATED by scripts/brand.ts. The one typeface, ${face.name}${face.licence ? ` (licence: ${face.licence.replaceAll('*', '')})` : ''}, handed to the tokens as
 * --font-face-sans. A build fetches nothing. There is no monospace face: an ID, a key and a line of code are this one with
 * tabular figures (src/styles/base.css), so no second ${rest.length ? 'face' : 'file'} is loaded. Another script falls back to the system's face.
 */
import localFont from 'next/font/local';

${face.figures ? 'const own' : 'export const face'} = localFont({ ${src}, variable: '--font-face-sans', display: 'swap' });
${face.figures ? `
/** The digits of a table's columns, from ${face.figures.name} (licence: ${face.figures.licence}): this face's own are of many widths, and a column of them does not line up. */
const figures = localFont({ src: './fonts/${face.figures.file}', ${weight(face.figures.weights)}, variable: '--font-face-figures', display: 'swap', adjustFontFallback: false, declarations: [{ prop: 'unicode-range', value: 'U+0024-0025, U+002B-002E, U+0030-0039' }] });

export const face = { variable: \`\${own.variable} \${figures.variable}\` };
` : ''}`;
}
/** What a face puts in `src/styles/fonts/`. */
const fontFiles = (face: Face): { name: string; bytes: Buffer }[] => [...face.files, ...(face.licence && 'bytes' in face.licence ? [face.licence] : []), ...(face.figures ? [face.figures.file, face.figures.licence] : [])];
/** The files the module of the face before this one named: they go with it. */
function worn(root: string): string[] {
  const loader = path.join(root, 'src/styles/face.ts');
  return fs.existsSync(loader) ? [...fs.readFileSync(loader, 'utf8').matchAll(/(?:\.\/|licence: )fonts\/([A-Za-z0-9][A-Za-z0-9._-]*)/g)].map((m) => m[1]!) : [];
}
/** Files of the project's own that a face would write over: another file under its name, which no face here put there. */
export function fontsInTheWay(root: string, face: Face): string[] {
  const mine = new Set(worn(root)), at = (name: string) => path.join(root, 'src/styles/fonts', name);
  return fontFiles(face).filter((f) => !mine.has(f.name) && fs.existsSync(at(f.name)) && !(fs.statSync(at(f.name)).isFile() && fs.readFileSync(at(f.name)).equals(f.bytes))).map((f) => `src/styles/fonts/${f.name}`);
}
function wearFace(root: string, face: Face): void {
  const loader = path.join(root, 'src/styles/face.ts'), folder = path.join(root, 'src/styles/fonts');
  const licence = face.licence && 'bytes' in face.licence ? face.licence : null;
  const before = worn(root);
  fs.mkdirSync(folder, { recursive: true });
  for (const f of before) fs.rmSync(path.join(folder, f), { force: true });
  for (const f of fontFiles(face)) fs.writeFileSync(path.join(folder, f.name), f.bytes);
  fs.writeFileSync(loader, faceModule({ name: face.name, files: face.files, licence: licence ? `fonts/${licence.name}` : face.licence && 'words' in face.licence ? face.licence.words : null, figures: face.figures && { name: face.figures.name, file: face.figures.file.name, licence: `fonts/${face.figures.licence.name}`, weights: face.figures.weights } }));
}

/** `node scripts/learn/wear.ts <folder> <project>`: the project's own files a brand's typeface would write over, one a line. */
if (import.meta.main) {
  const [folder, project] = process.argv.slice(2);
  if (!folder || !project) { console.error('usage: node scripts/learn/wear.ts <folder> <project>'); process.exit(2); }
  for (const f of fontsInTheWay(path.resolve(project), readLook(path.resolve(folder)).face)) console.log(f);
}
