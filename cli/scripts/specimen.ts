/**
 * Captures the specimen `learn show` draws a brand on: Home, a list, a record, sign-in, Home on a phone, and a sheet of
 * every control and chart, as plain HTML with the one stylesheet they share. The files in cli/specimen/ are committed and
 * go into the package as they are.
 *
 *   node cli/scripts/specimen.ts            build a copy of this tree, capture it, write cli/specimen/ (about a minute)
 *   node cli/scripts/specimen.ts --check    exit 1 when the pages' own source has changed since the capture
 *
 * They are captured by a person and not by the package's build, so that a release needs no browser and no second
 * `next build`, and so that what a brand is judged on is looked at before it ships. tests/learn-show.test.ts runs the
 * check, so a change to a component is noticed before a release at the latest.
 *
 * They are captured once for each size a look may start from, since a chart is drawn as wide as the room it is given.
 *
 * How a look arranges a page is a sheet of its own (`src/styles/forms`), which `scripts/learn/show.ts` lays over these
 * pages. Two parts are other elements in another arrangement, the navigation across the window and the leading days as a
 * line: a second copy wears those, and only the two parts are taken from it.
 *
 * The copy wears a made-up brand, since a product in a brand's look says its name and its mark in another way than
 * Meridian does. The brand's own values are cut out of the stylesheet: `scripts/learn/show.ts` puts another's in their place.
 */
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { launch, type Page } from '../../scripts/lib/chrome.ts';
import { PAYLOAD_EXCLUDE } from './build-payload.ts';

const ROOT = path.resolve(import.meta.dirname, '../..'), OUT = path.join(ROOT, 'cli/specimen'), SHEET = path.join(import.meta.dirname, 'specimen/sheet.tsx');
/** The name the copy's product has. It stands in the pages as `{{name}}`. */
const NAME = 'Case Desk';
export type Shot = { file: string; route: string; width: number; height: number };
export const PAGES: Shot[] = [
  { file: 'home', route: '/', width: 1440, height: 900 },
  { file: 'list', route: '/customers', width: 1440, height: 900 },
  { file: 'record', route: '/customers/northwind-labs', width: 1440, height: 900 },
  { file: 'sign-in', route: '/sign-in', width: 1440, height: 900 },
  { file: 'home-phone', route: '/', width: 390, height: 844 },
  { file: 'sheet', route: '/specimen', width: 1232, height: 900 },
  { file: 'sheet-phone', route: '/specimen', width: 358, height: 844 },
];

/** The sizes a look may start from: a folder each. */
export const SIZES = ['compact', 'comfortable', 'roomy'] as const;

/** The files the captured pages are drawn from. The token files are not among them: every value is the brand's. */
export function sources(): string[] {
  const all = execFileSync('git', ['ls-files', '-c', '-o', '--exclude-standard', '-z', 'src/components', 'src/views', 'src/styles', 'src/system/fixtures', 'app/(dashboard)', 'app/sign-in', 'app/globals.css', 'cli/scripts/specimen'], { cwd: ROOT }).toString('utf8').split('\0');
  return [...new Set(all)].filter((f) => /\.(?:tsx?|css|json)$/.test(f) && !/(?:^|\/)preview\.tsx$|^src\/styles\/(?:tokens\.css|look\.ts|face\.ts)$/.test(f) && fs.existsSync(path.join(ROOT, f))).sort();
}
export function digest(): string {
  const h = crypto.createHash('sha256');
  for (const f of sources()) h.update(f).update('\0').update(fs.readFileSync(path.join(ROOT, f))).update('\0');
  return h.digest('hex').slice(0, 16);
}

// ---- the copy ------------------------------------------------------------------------------------------------------

/** Marks around the brand's values in the built stylesheet, so that they can be cut out whole. */
const [FROM, TO] = ['.specimen-tokens-from{--at:0}', '.specimen-tokens-to{--at:1}'], MARKED = /\.specimen-tokens-from\s*\{[^}]*\}[^]*\.specimen-tokens-to\s*\{[^}]*\}/;

/** What the two copies wear: the engine's own arrangement, and the one whose parts are other elements. */
const OWN = { shell: 'side', hold: 'cards', scale: 'even', trend: 'pen' }, OTHER = { ...OWN, shell: 'top', trend: 'line' };
async function build(dir: string, arrange: Record<string, string>): Promise<void> {
  // What a project is made of, and nothing more.
  const list = (args: string[]) => execFileSync('git', ['ls-files', '-z', ...args], { cwd: ROOT }).toString('utf8').split('\0').filter(Boolean);
  for (const f of new Set([...list(['-c']), ...list(['-o', '--exclude-standard'])])) {
    // Tailwind reads documents for class names too, and an old changelog names some that are gone.
    if (PAYLOAD_EXCLUDE.test(f) || f.endsWith('.md') || !fs.lstatSync(path.join(ROOT, f), { throwIfNoEntry: false })?.isFile()) continue;
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  }
  fs.cpSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), { recursive: true, verbatimSymlinks: true, mode: fs.constants.COPYFILE_FICLONE });

  const { writeSystem } = await import('../../scripts/learn/system.ts'), { designSystem } = await import('../../scripts/learn/values.ts');
  const brand = path.join(dir, 'out/neutral'), { system } = designSystem([], { brand: 'Neutral', light: { ground: '#F6F6F7', pigment: '#3A4A5E' }, both: { 'radius-control': 8, 'radius-mark': 4, ...arrange } });
  // The widest of the faces the package holds, so that no word of a chart is too wide for the place it was given.
  Object.assign(system.face, { name: 'Sora', standIn: 'Sora' });
  writeSystem(brand, system);
  fs.writeFileSync(path.join(brand, 'BRAND.md'), '# Neutral\n');
  run(dir, process.execPath, ['scripts/brand.ts', '--name', NAME, '--look', brand]);

  const css = path.join(dir, 'src/styles/tokens.css'), route = path.join(dir, 'app/specimen/page.tsx');
  fs.writeFileSync(css, `${FROM}\n${fs.readFileSync(css, 'utf8')}\n${TO}\n`);
  fs.mkdirSync(path.dirname(route)); fs.copyFileSync(SHEET, route);
  run(dir, process.execPath, ['node_modules/next/dist/bin/next', 'build']);
}
function run(cwd: string, command: string, args: string[]): void {
  try { execFileSync(command, args, { cwd, encoding: 'utf8', stdio: 'pipe', env: quiet() }); } catch (e) {
    const { stdout, stderr } = e as { stdout?: string; stderr?: string };
    throw new Error(`${args.slice(0, 2).join(' ')} failed in the copy:\n${`${stdout ?? ''}${stderr ?? ''}`.slice(-3000)}`);
  }
}
/** The assistant is off, and nothing of this computer's own settings reaches the pages. */
const quiet = (): NodeJS.ProcessEnv => {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(?:ASSISTANT|MERIDIAN|NEXT_PUBLIC)_/.test(k)) delete env[k];
  // The checks read this tree's types: the copy only draws.
  return Object.assign(env, { NEXT_TELEMETRY_DISABLED: '1', MERIDIAN_TYPES_CHECKED: '1' });
};

async function serve(dir: string): Promise<{ base: string; server: ChildProcess }> {
  const port = await new Promise<number>((done) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as net.AddressInfo; s.close(() => done(port)); }); });
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(port), '-H', '127.0.0.1'], { cwd: dir, stdio: 'ignore', env: quiet() }), base = `http://127.0.0.1:${port}`;
  for (let n = 0; n < 120; n++) { if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) return { base, server }; await new Promise((r) => setTimeout(r, 250)); }
  server.kill(); throw new Error('the copy did not start');
}

// ---- the capture ---------------------------------------------------------------------------------------------------

/** Runs in the page: what is drawn, as HTML with nothing in it that loads, runs or leads anywhere. */
const PLAIN = String.raw`((name) => {
  // The thumb of a switch, the line under a tab and the marker of the rail are placed by script, at the widths of the
  // words they stand on. Each says which one it follows, and how far inside or outside it stands, so another face can move it.
  let pair = 0;
  for (const e of document.querySelectorAll('[aria-hidden][style*="translate"]')) {
    const at = e.getBoundingClientRect(), home = e.parentElement; if (!at.width || !home) continue;
    const off = (r) => [at.left - r.left, at.top - r.top, at.width - r.width, at.height - r.height], far = (o) => Math.abs(o[0]) + Math.abs(o[2]) + (e.style.height ? Math.abs(o[1]) + Math.abs(o[3]) : 0);
    const near = [...home.querySelectorAll('button, a')].map((x) => ({ x, off: off(x.getBoundingClientRect()) })).sort((a, b) => far(a.off) - far(b.off))[0];
    if (!near || far(near.off) > 24) continue;
    near.x.setAttribute('data-led', ++pair); e.setAttribute('data-follows', pair + ' ' + near.off.map((n) => Math.round(n * 10) / 10).join(' '));
  }
  const live = [...document.querySelectorAll('input, textarea')].map((e) => e.value), doc = document.documentElement.cloneNode(true);
  [...doc.querySelectorAll('input, textarea')].forEach((e, i) => { if (e.tagName === 'TEXTAREA') e.textContent = live[i]; else if (live[i]) e.setAttribute('value', live[i]); });
  // What a screen reader is given beside a chart is a table of its numbers: the page is a picture here.
  for (const e of doc.querySelectorAll('script, noscript, template, link, meta, title, style, iframe, next-route-announcer, nextjs-portal, table.sr-only, [data-nextjs-toast], svg title')) e.remove();
  const walk = document.createTreeWalker(doc, NodeFilter.SHOW_COMMENT), comments = []; while (walk.nextNode()) comments.push(walk.currentNode); for (const c of comments) c.remove();
  for (const e of doc.querySelectorAll('*')) for (const a of [...e.attributes]) {
    if (/^on|^(?:srcset|ping|action|formaction|autofocus|nonce|integrity|name|for|tabindex|title)$|^aria-(?:controls|describedby|labelledby|details|owns)$/.test(a.name)) e.removeAttribute(a.name);
    else if (/^(?:href|xlink:href)$/.test(a.name) && e.tagName === 'A') e.setAttribute(a.name, '#');
  }
  for (const mark of doc.querySelectorAll('[data-mark-letter]')) {
    const letter = mark.querySelector('span') ?? mark; letter.textContent = '{{initial}}';
    mark.before('{{mark:' + parseFloat(mark.style.width) + '}}'); mark.after('{{/mark}}');
  }
  for (const sign of doc.querySelectorAll('[data-lockup-words] > :first-child')) { sign.before('{{sign}}'); sign.after('{{/sign}}'); }
  for (const [sel, mark] of [['aside[aria-label=Primary]', 'nav'], ['[data-tile-drawing]', 'trend']]) for (const part of doc.querySelectorAll(sel)) { part.before('{{' + mark + '}}'); part.after('{{/' + mark + '}}'); }
  const text = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT); while (text.nextNode()) if (text.currentNode.nodeValue.includes(name)) text.currentNode.nodeValue = text.currentNode.nodeValue.replaceAll(name, '{{name}}');
  for (const e of doc.querySelectorAll('[aria-label*="' + name + '"], [alt*="' + name + '"]')) for (const a of ['aria-label', 'alt']) if (e.hasAttribute(a)) e.setAttribute(a, e.getAttribute(a).replaceAll(name, '{{name}}'));
  for (const a of ['data-theme', 'data-density', 'style', 'class']) doc.removeAttribute(a);
  doc.setAttribute('data-accent', 'brand');
  return doc.outerHTML.replace(/<head>[^]*?<\/head>/, '');
})`;

async function still(page: Page): Promise<void> {
  let last = '';
  for (let n = 0; n < 40; n++) {
    const now = await page.eval<string>('document.body.innerHTML.length + "/" + document.querySelectorAll("svg *").length + "/" + document.querySelectorAll("[data-skeleton]").length');
    if (now === last) return;
    last = now; await new Promise((r) => setTimeout(r, 300));
  }
}
/** The one stylesheet of the build, without its typeface and without the brand's values, whose place is kept. */
async function sheetOf(base: string, hrefs: string[]): Promise<string> {
  const text = (await Promise.all(hrefs.map(async (h) => (await fetch(new URL(h, base))).text()))).join('\n').replace(/@font-face\s*\{[^}]*\}/g, '');
  if (!MARKED.test(text)) throw new Error("the built stylesheet does not hold the marks around the brand's values");
  return text.replace(MARKED, '/*{{tokens}}*/').trim();
}

/** The copy's stylesheet with its values at another size: the built file is changed where it stands, since a build is most of a capture. */
function resize(dir: string, size: string): void {
  const look = path.join(dir, 'tokens/look.tokens.json'), tokens = path.join(dir, 'src/styles/tokens.css'), built = path.join(dir, '.next/static/chunks');
  const file = JSON.parse(fs.readFileSync(look, 'utf8')) as Record<string, Record<string, { $value: unknown }>>;
  Object.values(file).find((g) => g && typeof g === 'object' && 'density' in g)!.density!.$value = size;
  fs.writeFileSync(look, JSON.stringify(file, null, 2)); run(dir, process.execPath, ['scripts/tokens.ts']);
  const css = fs.readFileSync(tokens, 'utf8');
  let done = 0;
  for (const f of fs.readdirSync(built).filter((x) => x.endsWith('.css'))) {
    const at = path.join(built, f), text = fs.readFileSync(at, 'utf8');
    if (!MARKED.test(text)) continue;
    fs.writeFileSync(at, text.replace(MARKED, () => `${FROM}\n${css}\n${TO}`)); done++;
  }
  if (done !== 1) throw new Error(`the values stand in ${done} built stylesheets, and one was expected`);
}

async function capture(base: string, size: string, sheets: Set<string>): Promise<Map<string, string>> {
  const files = new Map<string, string>(), queue = [...PAGES];
  await Promise.all([0, 1, 2].map(async () => { const page = await launch(); try {
    // A person who chose the small size has it before the first paint; the other two are what everybody starts from.
    if (size === 'compact') await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `for (const k of ['${NAME.toLowerCase().replaceAll(' ', '-')}.preferences']) localStorage.setItem(k, '{"density":"compact"}')` });
    for (let p = queue.shift(); p; p = queue.shift()) {
      await page.open(base + p.route, { width: p.width, height: p.height, theme: 'light', wait: 1500 });
      if (page.status() !== 200) throw new Error(`${p.route} answered ${page.status()}`);
      await still(page);
      for (const h of await page.eval<string[]>('[...document.querySelectorAll("link[rel=stylesheet]")].map((l) => l.getAttribute("href"))')) sheets.add(h);
      files.set(`${p.file}.html`, `${await page.eval<string>(`${PLAIN}(${JSON.stringify(NAME)})`)}\n`);
      if (process.env.SPECIMEN_SHOTS) await page.shot(path.join(process.env.SPECIMEN_SHOTS, `${size}-${p.file}.png`), { full: p.route === '/specimen' });
    }
  } finally { page.close(); } }));
  return files;
}
/** The one part between its marks. */
const partOf = (html: string, mark: string) => new RegExp(`\\{\\{${mark}\\}\\}([^]*?)\\{\\{/${mark}\\}\\}`).exec(html)?.[1] ?? null;
async function captureAll(base: string, dir: string, other: string): Promise<void> {
  const sheets = new Set<string>(), files = new Map<string, string>();
  for (const [name, html] of await capture(other, 'comfortable', new Set())) for (const mark of name === 'home-phone.html' ? [] : ['nav', 'trend']) { const part = partOf(html, mark); if (part) files.set(`other/${mark}-${name}`, `${part}\n`); }
  if (files.size !== 4) throw new Error(`the other arrangement gave ${[...files.keys()].join(', ')}: a navigation for three pages and one line were expected`);
  for (const size of SIZES) { resize(dir, size); for (const [name, text] of [...await capture(base, size, sheets)].sort()) files.set(`${size}/${name}`, text); }
  files.set('style.css', `${await sheetOf(base, [...sheets])}\n`);
  for (const [name, text] of files) for (const m of text.matchAll(/(?:url\(|@import|\b(?:src|href)=)\s*["']?([^"')\s>]*)/g)) if (!/^(?:#|data:|$)/.test(m[1]!)) throw new Error(`${name} would load ${m[1]}`);
  files.set('made-from.json', `${JSON.stringify({ digest: digest() }, null, 1)}\n`);
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const [name, text] of files) { fs.mkdirSync(path.dirname(path.join(OUT, name)), { recursive: true }); fs.writeFileSync(path.join(OUT, name), text); }
  console.log(`cli/specimen: ${files.size} files, ${([...files.values()].reduce((n, t) => n + t.length, 0) / 1e6).toFixed(1)} MB`);
}

if (import.meta.main) {
  if (process.argv.includes('--check')) {
    const was = (JSON.parse(fs.readFileSync(path.join(OUT, 'made-from.json'), 'utf8')) as { digest: string }).digest, now = digest();
    console.log(was === now ? 'specimen: up to date' : 'specimen: the pages have changed since they were captured. Run node cli/scripts/specimen.ts, look at one brand with learn show, and commit cli/specimen/.');
    process.exitCode = was === now ? 0 : 1;
  } else {
    // SPECIMEN_COPY names a copy to keep: it is built where it has no build, and captured again where it has one.
    const given = process.env.SPECIMEN_COPY, at = given ?? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-specimen-')));
    const servers: ChildProcess[] = [], ready = async (name: string, arrange: Record<string, string>) => {
      const dir = path.join(at, name);
      if (!fs.existsSync(path.join(dir, '.next/BUILD_ID'))) await build(dir, arrange);
      const { base, server } = await serve(dir); servers.push(server);
      return { dir, base };
    };
    try {
      const own = await ready('own', OWN), other = await ready('other', OTHER);
      await captureAll(own.base, own.dir, other.base);
    } finally { for (const server of servers) server.kill(); if (!given) fs.rmSync(at, { recursive: true, force: true }); }
  }
}
