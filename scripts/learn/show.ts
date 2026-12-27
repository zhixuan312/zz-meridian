/**
 * The page a brand's owner opens to say whether it is right: the brand's own pages beside a dashboard that wears it, a
 * sheet of every control and chart, and each value with where it came from, in both themes. One file, which opens with no
 * network, no install and no build.
 *
 *   node scripts/learn/show.ts <folder> [--out <file.html>]
 *
 * The dashboard is the specimen: Meridian's own pages, captured once as plain HTML (cli/scripts/specimen.ts). A brand's
 * values reach it as they reach a project: `wear.ts` writes the token files, in a temporary copy, and `scripts/tokens.ts`
 * makes the CSS. A brand that is not finished is drawn too, with Meridian's own value where one is missing, and the page
 * says so at its top. What the folder holds is data: a value that is not one is not drawn, and every word is escaped.
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { cssValue, tokensOf } from '../tokens.ts';
import { ReadStop, type Evidence, type Theme } from './evidence.ts';
import { openChrome } from './lib/browse.ts';
import { CLIENT, pageOf, STYLE, type Moved, type Picture, type Shown } from './lib/page.ts';
import { formOf } from './names.ts';
import { fill } from './rules.ts';
import { misses, type Colours } from './solve.ts';
import { checkSystem, faultLines, notOne, plain, readList, readSystem, setNames, svgFault, type BrandSystem } from './system.ts';
import { faceOf, shapeOf, wearTokens, type Face } from './wear.ts';

/** Where the page stands in a brand's folder: with what was read, which no project is given a copy of. */
export const PAGE = 'evidence/brand.html';
/** The most the file may weigh. */
export const LARGEST = 6_000_000;
const ROOT = path.resolve(import.meta.dirname, '../..');
const FILES = ['home', 'list', 'record', 'sign-in', 'home-phone', 'sheet', 'sheet-phone'] as const;

type Specimen = { css: string; pages: Record<string, string>; /** The navigation across the window for each page that has one, and the leading days as a line. */ nav: Record<string, string>; line: string };
export function readSpecimen(at = path.join(ROOT, 'cli/specimen'), size = 'comfortable'): Specimen {
  if (!fs.existsSync(path.join(at, 'style.css'))) throw new ReadStop('the pages a brand is shown on are not in this copy of Meridian: run npx zz-meridian learn show <folder>.');
  const read = (f: string) => fs.readFileSync(path.join(at, f), 'utf8');
  return { css: read('style.css'), pages: Object.fromEntries(FILES.map((f) => [f, read(`${size}/${f}.html`)])), nav: Object.fromEntries(['home', 'list', 'record'].map((f) => [f, read(`other/nav-${f}.html`)])), line: read('other/trend-home.html') };
}

// ---- the brand, whole enough to draw -------------------------------------------------------------------------------

/** Every name with a value that can be drawn. What was missing or is no value for its name takes Meridian's own, and is named. */
function drawable(system: BrandSystem): { system: BrandSystem; lent: string[] } {
  const list = readList(), { colours, both } = setNames(list), out = structuredClone(system), lent: string[] = [];
  const fits = (n: (typeof both)[number], v: unknown) => (typeof v === 'string' || typeof v === 'number') && notOne(n, v) === null;
  const parts = [['light', colours], ['dark', colours], ['both', both]] as const;
  for (const [part, names] of parts) for (const n of names) if (out[part][n.name] && !fits(n, out[part][n.name]!.value)) delete out[part][n.name];
  let whole: BrandSystem;
  try { whole = fill(out, list); } catch { whole = out; }
  for (const [part, names] of parts) {
    const file = JSON.parse(fs.readFileSync(path.join(ROOT, 'tokens', part === 'both' ? 'look.tokens.json' : `theme.${part}.tokens.json`), 'utf8')) as Record<string, unknown>, own = new Map(tokensOf(file).map((t) => [t.name, t]));
    for (const n of names) if (!fits(n, whole[part][n.name]?.value)) {
      const t = own.get(n.name)!, value = n.type === 'color' ? cssValue(t) : typeof t.value === 'object' ? t.value.value as number : t.value as string | number;
      whole[part][n.name] = { value: n.type === 'color' ? hexOf(value as string) : value, from: 'ours', why: 'not decided yet' };
      lent.push(`${part}.${n.name}`);
    }
    // Names of another list are not drawn.
    for (const k of Object.keys(whole[part])) if (!names.some((n) => n.name === k)) delete whole[part][k];
  }
  if (!['light', 'dark'].includes(whole.themes.default)) whole.themes.default = 'light';
  whole.themes.shown = (Array.isArray(whole.themes.shown) ? whole.themes.shown : []).filter((t) => t === 'light' || t === 'dark');
  return { system: whole, lent };
}
/** A colour of Meridian's own files may be thinned or computed; what is lent is one plain colour. */
const hexOf = (value: string): string => /^#[0-9a-f]{6}$/i.test(value) ? value : '#808080';

/** The CSS a project that wears this brand would have, from the same two scripts, in a folder of its own. */
function wornCss(system: BrandSystem, face: Face, logo: Buffer | null): { tokens: string; forms: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-show-'));
  try {
    fs.cpSync(path.join(ROOT, 'tokens'), path.join(dir, 'tokens'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'scripts')); fs.mkdirSync(path.join(dir, 'src/styles'), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'scripts/tokens.ts'), path.join(dir, 'scripts/tokens.ts'));
    fs.writeFileSync(path.join(dir, 'package.json'), '{ "type": "module" }\n');
    wearTokens(dir, { system, filled: [], face, art: { logo, logoDark: null, icon: null, iconGround: null } }, { accent: 'brand', logo });
    execFileSync(process.execPath, [path.join(dir, 'scripts/tokens.ts')], { cwd: dir, stdio: 'pipe' });
    const read = (f: string) => fs.readFileSync(f, 'utf8').replace(/\/\*[^]*?\*\//g, ''), sheets = path.join(ROOT, 'src/styles');
    const whole = (css: string, at: string): string => css.replace(/@import\s*"([^"]+)";/g, (_, f: string) => { const file = path.join(at, f); return whole(read(file), path.dirname(file)); });
    return { tokens: read(path.join(dir, 'src/styles/tokens.css')), forms: whole(read(path.join(dir, 'src/styles/forms.css')), sheets) };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const TYPES: Record<string, string> = { '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf' };
const fontCss = (face: Face): string => face.files.map((f) => `@font-face{font-family:"${face.name.replace(/[<>\\"]/g, '')}";font-weight:${f.weights[0]} ${f.weights[1]};font-display:block;src:url(data:${TYPES[path.extname(f.name).toLowerCase()] ?? 'font/woff2'};base64,${f.bytes.toString('base64')})}`).join('')
  + (face.figures ? `@font-face{font-family:"Figures";font-weight:${face.figures.weights[0]} ${face.figures.weights[1]};font-display:block;unicode-range:U+0024-0025,U+002B-002E,U+0030-0039;src:url(data:font/woff2;base64,${face.figures.file.bytes.toString('base64')})}:root{--font-face-figures:"Figures"}` : '');

// ---- the product's sign --------------------------------------------------------------------------------------------

const svgAt = (folder: string, name: string | undefined): Buffer | null => {
  if (!name || !/^(?:logo|logo-dark|icon)\.svg$/.test(name)) return null;
  const file = path.join(folder, name), st = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!st?.isFile() || st.size > 512 * 1024) return null;
  const bytes = fs.readFileSync(file);
  return svgFault(bytes.toString('utf8')) ? null : bytes;
};
const img = (svg: Buffer, w: number, h: number, on = '') => `<img src="data:image/svg+xml;base64,${svg.toString('base64')}" width="${w}" height="${h}" alt="" class="shrink-0${on}">`;
/** The captured product takes the brand's sign as a project would draw it: its wordmark, or its mark and a name, or a letter. */
function signed(html: string, name: string, art: { logo: Buffer | null; logoDark: Buffer | null; icon: Buffer | null }): string {
  const e = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), wide = art.logo ? shapeOf(art.logo.toString('utf8')) : null, wordmark = wide !== null && wide >= 1.5;
  const drawn = (w: number, h: number, one: Buffer, dark: Buffer | null) => (dark ? img(one, w, h, ' on-light') + img(dark, w, h, ' on-dark') : img(one, w, h));
  let out = html.replace(/\{\{mark:([\d.]+)\}\}([^]*?)\{\{\/mark\}\}/g, (_, size: string, letter: string) => {
    const n = Number(size), square = wordmark ? art.icon : art.logo;
    return square ? drawn(n, n, square, wordmark ? null : art.logoDark) : letter;
  });
  if (wordmark) {
    const high = Math.min(19.2, 168 / wide!);
    out = out.replace(/\{\{sign\}\}[^]*?\{\{\/sign\}\}/g, `<span class="block">${drawn(Math.round(high * wide!), Math.round(high), art.logo!, art.logoDark)}</span>`)
      .replace(/(<span data-lockup[^>]*>)<(?:img[^>]*|span[^>]*data-mark-letter[^]*?<\/span><\/span)>(<span data-lockup-words[^>]*?)margin-left:\s*[\d.]+px;?/g, '$1$2');
  }
  return out.replace(/\{\{\/?sign\}\}/g, '').replaceAll('{{initial}}', e((/[\p{L}\p{N}]/u.exec(name)?.[0] ?? name[0] ?? '').toUpperCase())).replaceAll('{{name}}', e(name));
}

// ---- pictures of the brand's own pages -----------------------------------------------------------------------------

type Found = { file: string; from: string; what: 'site' | 'picture' | 'pdf'; product: boolean; first: boolean; theme: Theme };
/** The pictures of the evidence, the product's first, and first those in the theme the page opens in; a folder with none of our readings gives its pictures by name. */
function pictures(folder: string, theme: Theme): Found[] {
  const at = path.join(folder, 'evidence'), out: Found[] = [];
  if (!fs.existsSync(at)) return out;
  const names = fs.readdirSync(at).sort(), real = (f: string) => /^[a-z0-9][a-z0-9-]*\.(?:png|jpg|webp)$/.test(f) && fs.lstatSync(path.join(at, f), { throwIfNoEntry: false })?.isFile();
  for (const f of names.filter((x) => /^[a-z0-9-]+\.json$/.test(x))) {
    let k: { as?: string; evidence?: Evidence };
    try { k = JSON.parse(fs.readFileSync(path.join(at, f), 'utf8')) as typeof k; } catch { continue; }
    const e = k.evidence;
    if (!Array.isArray(e?.pictures) || typeof e.source?.ref !== 'string') continue;
    const what = e.source.kind === 'site' ? 'site' : e.source.kind === 'pdf' ? 'pdf' : 'picture';
    for (const [i, p] of e.pictures.filter((x) => typeof x === 'string' && real(x)).entries()) out.push({ file: p, from: plain(e.source.ref, 90).replace(/^https?:\/\/(?:www\.)?/, '').replace(/\/$/, ''), what, product: k.as === 'product', first: i === 0, theme: (e.source.kind === 'picture' ? e.colours?.[0]?.seen?.theme === 'dark' : e.themes?.dark?.picture === p) ? 'dark' : 'light' });
  }
  if (!out.length) for (const f of names.filter(real)) out.push({ file: f, from: f.replace(/(?:-\d+)*(?:-(?:light|dark))?\.\w+$/, '').replaceAll('-', ' '), what: 'picture', product: false, first: !out.length, theme: /-dark\./.test(f) ? 'dark' : 'light' });
  return out.sort((a, b) => Number(b.product) - Number(a.product) || Number(b.theme === theme) - Number(a.theme === theme) || Number(b.first) - Number(a.first));
}

/** Cuts a picture to a frame's shape from `from` down, at its own size, in Chrome: a picture from outside is never decoded by our code. */
const CUT = String.raw`async function (data, ratio, most, from, quality) {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  let image; try { image = await createImageBitmap(new Blob([bytes])); } catch { return null; }
  const { width, height } = image, tall = Math.min(height, Math.round(width * ratio)), top = Math.min(Math.round(width * ratio * from), Math.max(0, height - tall)), k = Math.min(1, most / width);
  if (from && top < tall * 0.5) return { width, height, url: null };
  const canvas = new OffscreenCanvas(Math.round(width * k), Math.round(tall * k)), ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, top, width, tall, 0, 0, canvas.width, canvas.height);
  const out = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality })).arrayBuffer());
  let text = ''; for (let i = 0; i < out.length; i += 32768) text += String.fromCharCode(...out.subarray(i, i + 32768));
  return { width, height, url: 'data:image/webp;base64,' + btoa(text) };
}`;
async function cut(folder: string, found: Found[]): Promise<{ pages: Picture[]; phone: Picture | null }> {
  if (!found.length) return { pages: [], phone: null };
  const page = await openChrome({ proxy: 'http://127.0.0.1:9' });
  try {
    const world = (await page.send('Runtime.evaluate', { expression: 'globalThis' }, 5000)).result.result.objectId as string;
    const draw = async (f: Found, ratio: number, most: number, from = 0) => {
      const data = fs.readFileSync(path.join(folder, 'evidence', f.file));
      if (data.length > 32 * 1024 * 1024) return null;
      const r = (await page.send('Runtime.callFunctionOn', { functionDeclaration: CUT, objectId: world, arguments: [data.toString('base64'), ratio, most, from, 0.84].map((value) => ({ value })), awaitPromise: true, returnByValue: true }, 20_000)).result;
      return (r.result?.value ?? null) as { width: number; height: number; url: string | null } | null;
    };
    const pages: Picture[] = [], add = (f: Found, url: string, words: string) => pages.push({ url, from: f.from, words, file: f.file, theme: f.theme });
    let phone: Picture | null = null, lead: Found | null = null;
    for (const f of found) {
      // A picture's own width says what it is of, whatever it is called.
      const small = /-390-/.test(f.file);
      if (small ? phone : pages.length >= 3) continue;
      const done = await draw(f, small ? 844 / 390 : 900 / 1440, small ? 390 : 1440);
      if (!done?.url) continue;
      if (small || done.height > done.width * 1.4 && f.what === 'picture' && done.width < 900) { phone ??= { url: done.url, from: f.from, words: 'on a phone', file: f.file, theme: f.theme }; continue; }
      lead ??= f; add(f, done.url, f.what === 'pdf' ? 'a page of its guide' : f.product ? 'its product' : f.first ? 'its page' : 'another of its pages');
    }
    // A row holds two. Where the brand gives two pages, the first one's next screen is the third.
    if (pages.length === 2 && lead) { const next = await draw(lead, 900 / 1440, 1440, 1); if (next?.url) add(lead, next.url, 'further down the same page'); else pages.pop(); }
    return { pages, phone };
  } finally { page.close(); }
}

// ---- the page ------------------------------------------------------------------------------------------------------

/** What was moved for reading's sake, with the pair the brand's own value fails. */
function movedIn(system: BrandSystem): Moved[] {
  return (['light', 'dark'] as const).flatMap((theme) => {
    const c: Colours = Object.fromEntries(Object.entries(system[theme]).map(([k, v]) => [k, String(v.value)]));
    return Object.entries(system[theme]).filter(([, v]) => typeof v.stated === 'string' && /^(?:#[0-9a-f]{3,8}|oklch\([\d.\s/]+\))$/i.test(v.stated)).map(([name, v]) => {
      const own = misses(theme, { ...c, [name]: v.stated! }).filter((m) => m.name === name).sort((a, b) => a.ratio - b.ratio)[0];
      return { theme, name, stated: v.stated!, used: String(v.value), why: own ? `The brand's own reads ${own.ratio.toFixed(1)} to 1 as ${own.what}. It needs ${own.min}.` : "It was moved with the colours beside it, so that they are told apart." };
    });
  });
}

/** Draws the page of a folder and returns how many bytes it is. `ReadStop` where it cannot be drawn, with the reason. */
export async function drawPage(folder: string, { specimen, out }: { specimen?: string; out?: string } = {}): Promise<number> {
  readSpecimen(specimen);
  const { system: raw, faults } = readSystem(folder);
  if (!raw) throw new ReadStop(`${folder}: ${faults[0]!.name}: ${faults[0]!.fault}.`);
  // A chart was drawn as wide as its room, and the room is a look's own.
  const { system, lent } = drawable(raw), from = readSpecimen(specimen, String(system.both.density!.value)), check = checkSystem(folder);
  let face: Face, faceLent = false;
  try { face = faceOf(folder, raw); } catch { face = faceOf(folder, { ...system, face: { name: 'Inter', from: 'ours', standIn: 'Inter' } }); faceLent = true; }
  const art = { logo: svgAt(folder, raw.assets.logo), logoDark: svgAt(folder, raw.assets.logoDark), icon: svgAt(folder, raw.assets.icon) };
  const { pages, phone } = await cut(folder, pictures(folder, system.themes.default));

  const { tokens, forms } = wornCss(system, face, art.logo), worn = `${fontCss(face)}\n${tokens}`;
  const brand = plain(String(system.brand ?? ''), 80) || 'This brand', name = brand.length <= 18 || art.logo ? brand : 'Case Desk';
  const values = (html: string) => html.replace(/\{\{((?:weight|radius)-[a-z]+)\}\}/g, (_, n: string) => formOf(n, system.both[n]!.value!));
  // Two parts are other elements in another arrangement: the page keeps its own, or takes the other's.
  const arranged = (f: string, html: string) => html.replace(/\{\{nav\}\}([^]*?)\{\{\/nav\}\}/g, (_, own: string) => (system.both.shell!.value === 'top' ? from.nav[f] ?? own : own))
    .replace(/\{\{trend\}\}([^]*?)\{\{\/trend\}\}/g, (_, own: string) => (system.both.trend!.value === 'line' ? from.line : own));
  const shown: Shown = {
    brand, system, face: { drawn: face.name, own: Boolean(raw.face.files) || /own typeface/.test(String(raw.face.why ?? '')), lent: faceLent }, pages, phone, lent: new Set(lent),
    moved: movedIn(system), left: faultLines(check.faults), logo: art.logo !== null,
  };
  const data = JSON.stringify({ css: `${from.css}\n${forms}`, pages: Object.fromEntries(FILES.map((f) => [f, values(signed(arranged(f, from.pages[f]!), name, art))])) }).replaceAll('<', '\\u003c');
  const script = `sha256-${crypto.createHash('sha256').update(CLIENT).digest('base64')}`;
  // No address may be asked for anything, by the page or by a frame in it, whatever a value turns out to hold.
  const html = `<!doctype html>\n<html lang="en" data-theme="${system.themes.default}" data-accent="brand">\n<head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src '${script}'; base-uri 'none'; form-action 'none'">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${brand.replace(/[&<>]/g, '')}: its design system</title>\n<style id="worn">${worn.replaceAll('</', '<\\/')}</style>\n<style>${STYLE}</style>\n</head>\n<body>\n${pageOf(shown)}\n<script type="application/json" id="specimen">${data}</script>\n<script>${CLIENT}</script>\n</body>\n</html>\n`;
  const bytes = Buffer.byteLength(html);
  if (bytes > LARGEST) throw new ReadStop(`the page would be ${(bytes / 1e6).toFixed(1)} MB, and ${LARGEST / 1e6} is the most: the typeface or the pictures given are too large.`);
  const file = out ?? path.join(folder, PAGE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  return bytes;
}

if (import.meta.main) {
  const fail = (why: string) => { console.error(`learn show: ${why}`); process.exitCode = 1; };
  try {
    const { values, positionals: [folder, ...rest] } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, specimen: { type: 'string' } } });
    if (!folder || rest.length) fail('name one folder: learn show <folder> [--out <file.html>]');
    else {
      const out = values.out === undefined ? undefined : path.resolve(values.out), bytes = await drawPage(path.resolve(folder), { specimen: values.specimen, out });
      console.log(`${values.out ?? path.join(folder, PAGE)}   ${(bytes / 1e6).toFixed(1)} MB. Open it in a browser: it needs no network.`);
    }
  } catch (e) {
    if (!(e instanceof ReadStop) && !/^ERR_PARSE_ARGS/.test(String((e as NodeJS.ErrnoException).code))) throw e;
    fail((e as Error).message);
  }
}
