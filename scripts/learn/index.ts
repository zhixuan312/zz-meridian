/**
 * Learns a brand from its own material: reads every address and file at once, turns what was read into `brand.json`,
 * leaves an outline of `BRAND.md` and the pictures, and draws the page a person opens (`show.ts`).
 *
 *   node scripts/learn/index.ts <address or file>... --out <folder> [--product <address or picture>]... [--brand <name>]
 *                               [--logo <svg> [--logo-dark <svg>]] [--icon <svg> [--icon-ground <colour>]]
 *                               [--font "<face>=<file>@<weights>"]...
 *
 * `--product` is the brand's own product at work (a console, a template, a picture of one): what it shows outranks a
 * campaign's page. Asked again with a folder it wrote, it keeps every value that was given or chosen there; with no
 * address and no file it works from what that folder already holds, so a choice is carried through in a second or two.
 * Exit code 1 when nothing could be read or a file given is not what it should be; nothing is written then.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fontWidth } from '../lib/font-width.ts';
import { cleanName, fileStem, ReadStop, type Evidence } from './evidence.ts';
import { wordsOf } from './names.ts';
import { notShown, outline } from './outline.ts';
import { keepOpenFace, openFaceFor } from './open-face.ts';
import { readOffice } from './read-office.ts';
import { readPdf } from './read-pdf.ts';
import { pictureKind, readPicture } from './read-picture.ts';
import { readSite } from './read-site.ts';
import type { Move } from './solve.ts';
import { FILE, isColour, LICENCE, plain, readList, readSystem, svgFault, TO_WRITE, writeSystem, type BrandSystem, type Value } from './system.ts';
import { designSystem, type Candidate, type Kind, type Open, type Said } from './values.ts';

/** A sentence for the person who asked; everything else thrown here is a fault of ours. */
class Stop extends Error {}

/** One source as the folder keeps it: `evidence/<stem>.json`. */
type Kept = { as: Kind | null; evidence: Evidence };
type Job = { ref: string; what: 'site' | 'picture' | 'office' | 'pdf'; as: Kind | null; stem: string };

const PARTS = ['light', 'dark', 'both'] as const;
/** Browsers open at once: each source has one of its own. */
const AT_ONCE = 4;

// ---- what was asked ------------------------------------------------------------------------------------------------

function jobOf(raw: string, as: Kind | null, taken: Set<string>): Job {
  const own = (name: string) => { let stem = fileStem(name, 'source'); for (let n = 2; taken.has(stem); n++) stem = `${fileStem(name, 'source').slice(0, 36)}-${n}`; taken.add(stem); return stem; };
  const file = path.resolve(raw), there = fs.statSync(file, { throwIfNoEntry: false });
  if (!there && (/^[a-z][a-z0-9+.-]*:/i.test(raw) || /^[\w-]+(\.[\w-]+)+(\/|$)/.test(raw))) {
    const ref = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
    if (!URL.canParse(ref)) throw new Stop(`${raw} is not an address`);
    return { ref, what: 'site', as, stem: own(new URL(ref).hostname.replace(/^www\./, '')) };
  }
  if (!there) throw new Stop(`${raw} is neither a file here nor an address`);
  if (!there.isFile()) throw new Stop(`${raw} is a folder: name the files in it`);
  const stem = own(path.basename(raw).replace(/\.[^.]*$/, '')), ending = path.extname(raw).toLowerCase();
  if (/^\.(pptx|potx|docx|dotx)$/.test(ending)) return { ref: file, what: 'office', as, stem };
  if (ending === '.pdf') return { ref: file, what: 'pdf', as, stem };
  const head = Buffer.alloc(32), fd = fs.openSync(file, 'r');
  try { fs.readSync(fd, head); } finally { fs.closeSync(fd); }
  if (pictureKind(head)) return { ref: file, what: 'picture', as, stem };
  if (ending === '.svg') throw new Stop(`${raw} is a drawing: give a logo with --logo and an app icon with --icon`);
  throw new Stop(`${raw} cannot be read: give a website's address, a PNG, JPEG or WebP picture, or a .pptx, .docx or .pdf file`);
}

function svgOf(flag: string, raw: string | undefined): Buffer | null {
  if (raw === undefined) return null;
  const file = path.resolve(raw);
  if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) throw new Stop(`${flag} ${raw} is not there`);
  const bytes = fs.readFileSync(file), fault = svgFault(bytes.toString('utf8'));
  if (fault) throw new Stop(`${flag} ${raw} ${fault}`);
  return bytes;
}
type Font = { name: string; file: string; bytes: Buffer; weights: [number, number] };
/** One file for each weight, or one that holds them all: `--font` is given as often as there are files. */
function fontsOf(raw: string[]): Font[] {
  const fonts = raw.map(fontOf).sort((a, b) => a.weights[0] - b.weights[0]);
  if (new Set(fonts.map((f) => f.name)).size > 1) throw new Stop('--font: a dashboard is set in one typeface, and more than one is named');
  const twice = fonts.find((f, i) => i > 0 && f.weights[0] <= fonts[i - 1]!.weights[1]);
  if (twice) throw new Stop(`--font: two files are given for weight ${twice.weights[0]}`);
  return fonts;
}
function fontOf(raw: string): Font {
  const m = /^([^=]+)=(.+)@(\d{1,4})(?:\s*(?:-|\.\.|\s)\s*(\d{1,4}))?$/.exec(raw), form = 'write it as "<face>=<file>@<weights>", such as "Inter=fonts/Inter.woff2@100-900"';
  if (!m) throw new Stop(`--font ${JSON.stringify(raw)} cannot be read: ${form}`);
  const name = cleanName(m[1]!), file = path.resolve(m[2]!.trim()), low = Number(m[3]), high = Number(m[4] ?? m[3]);
  if (!name) throw new Stop(`--font names no typeface: ${form}`);
  if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) throw new Stop(`--font: ${m[2]} is not there`);
  if (low < 1 || high > 1000 || low > high) throw new Stop(`--font: the weights are ${m[3]} to ${m[4] ?? m[3]}, and a face holds some of 1 to 1000, the lighter one first`);
  const ending = /\.(woff2|woff|ttf|otf)$/i.exec(file)?.[0].toLowerCase(), bytes = fs.readFileSync(file);
  if (!ending) throw new Stop(`--font: ${m[2]} is not a .woff2, .woff, .ttf or .otf file`);
  try { fontWidth(bytes); } catch (e) { throw new Stop(`--font: ${m[2]} cannot be read as a font: ${(e as Error).message}`); }
  return { name, file: `fonts/${name.replace(/[^A-Za-z0-9]+/g, '') || 'Brand'}-${low}${high > low ? `-${high}` : ''}${ending}`, bytes, weights: [low, high] };
}

/** A brand's name from its address, where nobody says it: the part a company registers, before the endings of a country. */
export function nameFrom(job: Pick<Job, 'ref' | 'what'>): string {
  if (job.what !== 'site') return cleanName(path.basename(job.ref).replace(/\.[^.]*$/, '').replace(/[-_]+/g, ' ')) || 'Brand';
  const parts = new URL(job.ref).hostname.split('.'), short = parts.length > 2 && /^(?:com?|gov|org|net|edu|ac)$/.test(parts.at(-2)!) ? 3 : 2, word = parts.at(-short) ?? parts[0]!;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

// ---- reading -------------------------------------------------------------------------------------------------------

async function read(job: Job, out: string): Promise<Evidence> {
  if (job.what === 'office') return readOffice(job.ref);
  if (job.what === 'pdf') return readPdf(job.ref, { out, name: job.stem });
  return job.what === 'picture' ? readPicture(job.ref, { out, name: job.stem }) : readSite(job.ref, { out, name: job.stem });
}
type Read = { job: Job; evidence: Evidence | null; why: string };
async function readAll(jobs: Job[], out: string): Promise<Read[]> {
  const done: Read[] = Array.from({ length: jobs.length }), queue = [...jobs.entries()];
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, jobs.length) }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [at, job] = next;
      try {
        const e = await read(job, out), some = e.colours.length || e.faces.length;
        done[at] = { job, evidence: some ? e : null, why: some ? '' : e.notes.join(' ') || 'It holds nothing that could be read.' };
      } catch (error) { if (!(error instanceof ReadStop)) throw error; done[at] = { job, evidence: null, why: error.message }; }
    }
  }));
  return done;
}
/** What an earlier run left in `evidence/`. A file somebody changed so that it is no reading is left out. */
function readBefore(folder: string): Map<string, Kept> {
  const at = path.join(folder, 'evidence'), out = new Map<string, Kept>();
  if (!fs.existsSync(at)) return out;
  for (const f of fs.readdirSync(at).filter((x) => /^[a-z0-9-]+\.json$/.test(x)).sort()) {
    try { const k = JSON.parse(fs.readFileSync(path.join(at, f), 'utf8')) as Kept; if (k.evidence?.source?.ref && Array.isArray(k.evidence.colours)) out.set(f.slice(0, -5), k); } catch { /* not a reading */ }
  }
  return out;
}

// ---- what is said at the end --------------------------------------------------------------------------------------

const quote = (s: string) => (/^[\w./:@~-]+$/.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`);
const themeWord = (t: Open['theme']) => (t === 'both' ? '' : `, ${t} theme`);
/** One thing to choose: what it is, what stands now, what there is to choose from, and the line that says so. */
function choice(o: Open, system: BrandSystem): string[] {
  const now = system[o.theme][o.name]?.value, { words, job } = wordsOf(o.name), best = o.candidates.find((c) => c.value !== now) ?? o.candidates[0], picture = (c?: Candidate) => c?.seen?.file ?? system.light.ground?.seen?.file ?? system.dark.ground?.seen?.file;
  const line = (c: Candidate) => `    ${String(c.value).padEnd(10)} ${c.note}${c.seen ? `   ${c.seen.file}` : ''}${c.value === now ? '   (stands now)' : ''}`;
  const seen = picture(best);
  return [
    `  ${words}${themeWord(o.theme)}: ${job.charAt(0).toLowerCase()}${job.slice(1)}   ["${o.theme}"."${o.name}"]`, `    ${o.why}`, ...o.candidates.map(line),
    ...(!o.unset && now !== undefined && now !== null && !o.candidates.some((c) => c.value === now) ? [`    ${String(now).padEnd(10)} stands now: ${system[o.theme][o.name]!.why ?? 'as it was seen'}`] : []),
    `    write: "${o.name}": ${JSON.stringify({ value: best?.value ?? '#RRGGBB', from: 'chosen', why: 'what you saw', ...(seen ? { seen: { file: seen } } : {}) })}`,
  ];
}
/** The pictures a person or an agent should look at: the product's first, then each source's first page. */
const toLookAt = (kept: Map<string, Kept>) => [...kept.values()].sort((a, b) => Number(b.as === 'product') - Number(a.as === 'product')).flatMap(({ evidence: e }) => e.pictures.slice(0, e.source.kind === 'site' ? 6 : 2));

function report(r: { folder: string; /** The readings that took the place of an earlier one. */ again: Set<string>; system: BrandSystem; open: Open[]; moved: Move[]; kept: Map<string, Kept>; failed: Read[]; held: string[]; words: string; page: string; said: string; aboutFace: string; seconds: number; named: boolean }): string {
  const { system, folder } = r, out: string[] = [], put = (title: string, lines: string[]) => { if (lines.length) out.push('', title, ...lines); };
  const { shown } = system.themes, all = ([...shown, 'both'] as const).flatMap((p) => Object.values(system[p])), ours = all.filter((v) => v.from === 'derived' || v.from === 'ours').length;
  const must = r.open.filter((o) => o.unset), look = r.open.filter((o) => !o.unset), waits = PARTS.flatMap((p) => Object.entries(system[p]).filter(([n, v]) => v.value === null && !must.some((o) => o.theme === p && o.name === n)));
  out.push(`${system.brand}: ${r.kept.size} ${r.kept.size === 1 ? 'source' : 'sources'}, ${r.seconds.toFixed(0)} seconds.${r.named ? '' : ` The name is taken from the material: say another with --brand.`}`);
  put('Read', [...r.kept].flatMap(([stem, { evidence: e, as }]) => [`  ${e.source.ref}${as === 'product' ? '   (its product)' : ''}${r.again.has(stem) ? '   (in place of the earlier reading of that name)' : ''}   ${e.pictures.length} ${e.pictures.length === 1 ? 'picture' : 'pictures'}`, ...e.notes.map((n) => `    ${n}`)]));
  put('Typeface', [`  ${r.aboutFace}`]);
  put('Not read', r.failed.map((f) => `  ${f.job.ref}: ${f.why}`));
  put('Written', [`  ${path.join(folder, FILE)}   ${all.length - ours} values from the material or from you, ${ours} worked out by rule${shown.length === 1 ? `; the ${shown[0] === 'light' ? 'dark' : 'light'} theme is made from them` : ''}`, `  ${path.join(folder, 'BRAND.md')}   ${r.words}`, `  ${r.page}`]);
  put('Kept, since it was given or chosen before', r.held.length ? [`  ${r.held.join(', ')}`] : []);
  put('To choose: the check refuses the brand until each is set in brand.json', [...must.flatMap((o) => choice(o, system)), ...(waits.length ? [`  ${waits.length} more ${waits.length === 1 ? 'value waits' : 'values wait'} for ${must.length === 1 ? 'it' : 'these'}: they are filled when you run this again with --out alone.`] : [])]);
  put('Worth a look: a value stands, and the material says more than one thing', look.flatMap((o) => choice(o, system)));
  const missing = notShown(system);
  put('Not shown, so worked out by rule', missing.length ? [`  ${missing.join(', ')}.`, "  A page or a picture of the brand's own product shows most of these: give it with --product."] : []);
  put('Moved so that it reads', r.moved.map((m) => { const v = system[m.theme][m.name]!; return `  ${wordsOf(m.name).words}${themeWord(m.theme)}: ${m.from} to ${m.to}, for ${m.for || 'reading'}${v.stated ? "   (the brand's own is kept beside it)" : ''}`; }));
  put('Look at', toLookAt(r.kept).map((p) => `  ${path.join(folder, 'evidence', p)}`));
  const steps = [must.length ? `Set what is left to choose in brand.json, and run: ${r.said} --out ${quote(folder)}` : look.length || missing.length ? `Look at the pictures. Correct brand.json where they say otherwise, with "from": "chosen", and run: ${r.said} --out ${quote(folder)}` : 'Look at the pictures beside the page.', `Finish BRAND.md: each place marked ${TO_WRITE}`, `${r.said} check ${quote(folder)}`, `${r.said} use ${quote(folder)}   keeps it, and makes it what a new dashboard wears`];
  put('Next', steps.map((s, i) => `  ${i + 1}. ${s}`));
  return out.join('\n');
}

// ---- the run ------------------------------------------------------------------------------------------------------

export async function main(args: string[]): Promise<number> {
  const started = Date.now();
  let read: ReturnType<typeof options>;
  try { read = options(args); } catch (e) { throw new Stop((e as Error).message.split('. ')[0]!); }
  const { values: o, positionals } = read, said = o.command ?? 'npx zz-meridian learn';
  if (o.out === undefined || !o.out.trim()) throw new Stop('--out names the folder the brand is written to');
  const folder = path.resolve(o.out), there = fs.statSync(folder, { throwIfNoEntry: false }), again = fs.existsSync(path.join(folder, FILE));
  if (there && !there.isDirectory()) throw new Stop(`${o.out} is a file, and --out names a folder`);
  if (there && !again && !readBefore(folder).size && fs.readdirSync(folder).some((f) => !f.startsWith('.'))) throw new Stop(`${o.out} holds other files and no brand: name a new folder`);

  // Everything that was given is checked before anything is read, and everything is read before anything is written.
  const before = readBefore(folder);
  // What is named as the product is read once, as that, wherever else it is named.
  const bare = (p: string) => p.replace(/\/$/, ''), products = new Set((o.product ?? []).map(bare));
  const taken = new Set(before.keys()), jobs = [...(o.product ?? []).map((p) => jobOf(p, 'product', taken)), ...positionals.filter((p) => !products.has(bare(p))).map((p) => jobOf(p, null, taken))];
  // The same source read again takes the place of its earlier reading; two of one name take the places of two.
  const free = new Set(before.keys()), placed = new Set<Job>();
  for (const j of jobs) {
    const u = j.what === 'site' ? new URL(j.ref) : null, ref = u ? u.origin + u.pathname : path.basename(j.ref), stem = [...before].find(([s, k]) => free.has(s) && k.evidence.source.ref === ref)?.[0];
    if (stem) { j.stem = stem; free.delete(stem); placed.add(j); }
  }
  if (!jobs.length && !before.size) throw new Stop(`name an address or a file to read: ${said} <address or file>... --out <folder>`);
  const logo = svgOf('--logo', o.logo), logoDark = svgOf('--logo-dark', o['logo-dark']), icon = svgOf('--icon', o.icon), fonts = fontsOf(o.font ?? []), brand = o.brand === undefined ? null : plain(o.brand, 80);
  if (logoDark && !logo && !fs.existsSync(path.join(folder, 'logo.svg'))) throw new Stop('--logo-dark is the logo for a dark ground: give the one for a light ground with --logo');
  if (o['icon-ground'] !== undefined && !isColour(o['icon-ground'])) throw new Stop('--icon-ground is a colour, such as #10131C');
  if (brand === '') throw new Stop('--brand is empty');
  const old = again ? readSystem(folder) : null;
  if (old && !old.system) throw new Stop(`${path.join(o.out, FILE)}: ${old.faults[0]!.fault}. Correct it, or name a new folder`);

  fs.mkdirSync(folder, { recursive: true });
  const place = path.join(folder, 'evidence'), work = fs.mkdtempSync(path.join(folder, '.reading-'));
  try {
    const done = await readAll(jobs, work), failed = done.filter((d) => !d.evidence);
    if (jobs.length && failed.length === jobs.length) throw new Stop(`nothing could be read, and nothing was written:\n${failed.map((f) => `  ${f.job.ref}: ${f.why}`).join('\n')}`);
    const kept = new Map(before);
    for (const { job, evidence } of done) if (evidence) kept.set(job.stem, { as: job.as, evidence });

    // What somebody said or chose stands, whatever is read after it.
    const mine = (v: Value | undefined): v is Value => Boolean(v && v.value !== null && v.value !== undefined && (v.from === 'given' || v.from === 'chosen')), was = old?.system ?? null;
    const keep = (part: (typeof PARTS)[number]) => Object.fromEntries(Object.entries(was?.[part] ?? {}).filter(([, v]) => mine(v)));
    const holds = { light: keep('light'), dark: keep('dark'), both: keep('both'), ...(was && !fonts.length && (was.face.from === 'given' || was.face.from === 'chosen') ? { face: was.face } : {}) };
    const art = (bytes: Buffer | null, name: string, had?: string) => (bytes ? name : had && fs.existsSync(path.join(folder, name)) ? name : undefined);
    const assets: BrandSystem['assets'] = { logo: art(logo, 'logo.svg', was?.assets.logo), logoDark: logo && !logoDark ? undefined : art(logoDark, 'logo-dark.svg', was?.assets.logoDark), icon: art(icon, 'icon.svg', was?.assets.icon) };
    if (assets.icon) assets.iconGround = o['icon-ground'] ?? was?.assets.iconGround ?? '#FFFFFF';
    for (const k of Object.keys(assets) as (keyof typeof assets)[]) if (assets[k] === undefined) delete assets[k];
    const first = jobs.find((j) => j.what === 'site') ?? jobs[0];
    const told: Said = { brand: brand ?? was?.brand ?? nameFrom(first!), kept: holds, ...(was ? { default: was.themes.default } : {}), ...(Object.keys(assets).length ? { assets } : {}), ...(fonts.length ? { face: { name: fonts[0]!.name, files: fonts.map(({ file, weights }) => ({ file, weights })) } } : {}) };

    // An open typeface is looked up by its name, and never taken from the brand's own site.
    const list = readList(), weighed = [...kept.values()].map((k) => (k.as ? { evidence: k.evidence, as: k.as } : k.evidence)), looking = openFaceFor(weighed, told);
    const { face, said: aboutFace } = await looking;
    const { system, open, moved } = designSystem(weighed, { ...told, found: face }, list);

    const hadFonts = [...(was?.face.files ?? []).map((f) => f.file), was?.face.licence].filter((f): f is string => typeof f === 'string' && LICENCE.test(f));
    const brings = fonts.length ? fonts.map((f) => ({ file: f.file, bytes: f.bytes })) : face && system.face.files ? [...face.files, face.licence].map((f) => ({ file: `fonts/${f.name}`, bytes: f.bytes })) : [];
    const theirs = brings.filter((f) => !hadFonts.includes(f.file) && fs.existsSync(path.join(folder, f.file)) && !fs.readFileSync(path.join(folder, f.file)).equals(f.bytes));
    if (theirs.length) throw new Stop(`${theirs.map((f) => path.join(o.out!, f.file)).join(', ')} is a file this brand does not name, and would be written over: move it, then run this again`);

    // Only now is anything of the folder changed.
    fs.mkdirSync(place, { recursive: true });
    const named = new Set(PARTS.flatMap((p) => Object.values(system[p]).map((v) => v.seen?.file.replace(/^evidence\//, ''))));
    for (const { job, evidence } of done) if (evidence) {
      for (const f of before.get(job.stem)?.evidence.pictures ?? []) if (!named.has(f)) fs.rmSync(path.join(place, path.basename(f)), { force: true });
      for (const f of evidence.pictures) fs.renameSync(path.join(work, f), path.join(place, f));
      fs.writeFileSync(path.join(place, `${job.stem}.json`), `${JSON.stringify({ as: job.as, evidence }, null, 1)}\n`);
    }
    for (const [name, bytes] of [['logo.svg', logo], ['logo-dark.svg', logoDark], ['icon.svg', icon]] as const) if (bytes) fs.writeFileSync(path.join(folder, name), bytes);
    if (logo && !logoDark) fs.rmSync(path.join(folder, 'logo-dark.svg'), { force: true });
    // The files of the face before this one go with it, unless it is the one that stands. Any other file there is somebody's.
    if (fonts.length || face || !system.face.files) for (const f of hadFonts) fs.rmSync(path.join(folder, f), { force: true });
    if (fs.existsSync(path.join(folder, 'fonts')) && !fs.readdirSync(path.join(folder, 'fonts')).length) fs.rmdirSync(path.join(folder, 'fonts'));
    if (fonts.length) { fs.mkdirSync(path.join(folder, 'fonts'), { recursive: true }); for (const f of fonts) fs.writeFileSync(path.join(folder, f.file), f.bytes); } else if (face && system.face.files) keepOpenFace(folder, face);
    writeSystem(folder, system, list);
    const words = writeWords(folder, outline(system, [...kept.values()].map((k) => k.evidence)));

    const { drawPage, PAGE } = await import('./show.ts');
    let page: string;
    try { page = `${path.join(folder, PAGE)}   the brand beside a dashboard that wears it: open it (${((await drawPage(folder, { specimen: o.specimen })) / 1e6).toFixed(1)} MB)`; } catch (e) { if (!(e instanceof ReadStop)) throw e; page = `The page was not drawn: ${e.message}`; }
    const held = [...PARTS.flatMap((p) => Object.keys(holds[p]).map((n) => `${p === 'both' ? '' : `${p} `}${n}`)), ...(holds.face ? ['the typeface'] : []), ...(was && !logo && assets.logo ? ['the logo'] : [])];
    console.log(report({ folder: o.out, again: new Set([...placed].map((j) => j.stem)), system, open, moved, kept, failed, held, words, page: page.replace(folder, o.out), said, aboutFace, seconds: (Date.now() - started) / 1000, named: Boolean(brand ?? was) }));
    return 0;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
    if (!there && !fs.readdirSync(folder).length) fs.rmdirSync(folder);
  }
}

/** `BRAND.md`, unless somebody has written in it: then the new outline stands in `evidence/`, to be read beside it. */
function writeWords(folder: string, text: string): string {
  const file = path.join(folder, 'BRAND.md'), last = path.join(folder, 'evidence/outline.md'), had = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  const mine = had === null || (fs.existsSync(last) && fs.readFileSync(last, 'utf8') === had);
  fs.writeFileSync(last, text);
  if (!mine) return `as you wrote it; today's outline is in ${path.join('evidence', 'outline.md')}`;
  fs.writeFileSync(file, text);
  const left = text.split(TO_WRITE).length - 1;
  return `an outline: ${left} ${left === 1 ? 'place' : 'places'} still to write`;
}

function options(args: string[]) {
  const text = { type: 'string' as const };
  return parseArgs({ args, allowPositionals: true, options: { out: text, product: { ...text, multiple: true }, brand: text, logo: text, 'logo-dark': text, icon: text, 'icon-ground': text, font: { ...text, multiple: true }, /* where the package keeps its specimen, and how a person calls this: the command line says both */ specimen: text, command: text } });
}

if (import.meta.main) {
  try { process.exitCode = await main(process.argv.slice(2)); } catch (e) {
    if (!(e instanceof Stop)) throw e;
    console.error(`learn: ${e.message}`);
    process.exitCode = 1;
  }
}
