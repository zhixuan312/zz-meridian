/**
 * Brand a copy of Meridian for a product, in place.
 *
 *   node scripts/brand.ts --name "Atlas Ops" [--workspace "Production"] [--timezone "Europe/London"]
 *                         [--package atlas-ops] [--accent meridian|indigo|cobalt|jade|graphite] [--theme dark|light]
 *                         [--logo logo.svg] [--icon app-icon.svg --icon-ground '#10131c']
 *                         [--currency EUR] [--user "Ada Park" --role Admin]
 *                         [--hex '#E4572E' | --hue 25 --chroma 0.16] [--accent-name brand] [--no-atlas | --product | --existing]
 *
 * --theme records the default theme in the app config; a person can still choose another in Settings.
 * --logo copies an SVG to public/logo.svg and sets `logo: '/logo.svg'`; --icon copies a square SVG to public/app-icon.svg
 * and sets `icon: '/app-icon.svg'`. --icon-ground is the CSS colour the icon is drawn on and is refused without an icon
 * ground already in the app config. Paths are read from the folder the command runs in, before anything is written.
 * A brand accent is recognized from the app config (`accent`), so this script never edits src/lib/preferences.ts.
 * --hex derives the hue and chroma from a brand colour (chroma capped at 0.18; the theme owns lightness).
 * --hue/--chroma add a new accent preset (OKLCH hue in degrees, chroma 0 to 0.24, 0.12 to 0.18 is typical) and make it the default. The contrast
 * gate then runs; where white on the accent fill fails in a theme, the preset gets a lower fill lightness for that
 * theme, a step at a time, until every pair in every theme passes. --no-atlas removes the Design Atlas: its routes, its
 * modules, its nav entries (the footer's link follows them) and its build tracing (the card previews stay: the gate checks them; the markdown packages stay for Prose).
 * --product goes further, for a dashboard that is not the design system: --no-atlas, the card previews and page specs
 * (each card's README stays), docs, decisions, changelog and skill go too (the assistant, its collections and its fake
 * model stay); the components, tokens, scripts and checks stay.
 * --existing is for an existing project that brought Meridian in (route A in the skill): it sets the name, accent and the
 * rest, never renames package.json unless --package is given, and has no Atlas or product branch to run. It never
 * touches AGENTS.md: the CLI writes the managed block there.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parse, rgbToOklab } from '../src/lib/color.ts';
import { holdArgs } from './lib/args.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const argv = process.argv.slice(2);
// A mistyped flag (--hu for --hue) stops the run before anything is written, rather than branding the rest without it.
holdArgs('brand', argv, ['--name', '--workspace', '--timezone', '--package', '--accent', '--theme', '--currency', '--user', '--role', '--hex', '--hue', '--chroma', '--logo', '--icon', '--icon-ground', '--accent-name', '--package-manager', '--no-atlas', '--product', '--existing', '--drop-default-icon']);
const opt = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const has = (k: string) => argv.includes(k);
const file = (p: string) => path.join(ROOT, p);
const read = (p: string) => fs.readFileSync(file(p), 'utf8');
const write = (p: string, s: string) => fs.writeFileSync(file(p), s);
const json = (p: string) => JSON.parse(read(p));
// Check value syntax before any write: another flag is not a value, and backslashes or line breaks cannot enter literals.
for (const [i, a] of argv.entries()) {
  if (!a.startsWith('--') || a === '--no-atlas' || a === '--product' || a === '--existing' || a === '--drop-default-icon') continue;
  const value = argv[i + 1];
  if (value === undefined || value.startsWith('--')) throw new Error(`${a} needs a value`);
  if (/[\r\n\u2028\u2029]/.test(value)) throw new Error(`${a} may not contain a line break`);
  if (a !== '--logo' && a !== '--icon' && value.includes('\\')) throw new Error(`${a} may not contain a backslash`);
}
// The accent id becomes a filename, resolver key and TypeScript literal. Validate it before any configuration write.
const accentName = opt('--accent-name') ?? 'brand';
if (!/^[A-Za-z0-9_-]+$/.test(accentName)) throw new Error('--accent-name uses only letters, numbers, hyphens and underscores');
const done: string[] = [];
const existing = has('--existing');
if (existing && (has('--no-atlas') || has('--product'))) {
  throw new Error('--existing brands a project that brought Meridian in: it has no Atlas to remove, and --product would delete that project\'s own docs, README and decisions');
}

const esc = (value: string) => value.replace(/'/g, "\\'");

// The root <svg> of a file after its BOM, comments, processing instructions and doctype, or null when it is not SVG.
function svgRoot(text: string): { attrs: string } | null {
  let s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (;;) {
    const t = s.replace(/^\s+/, '');
    if (/^<\?[\s\S]*?\?>/.test(t)) { s = t.replace(/^<\?[\s\S]*?\?>/, ''); continue; }
    if (/^<!--[\s\S]*?-->/.test(t)) { s = t.replace(/^<!--[\s\S]*?-->/, ''); continue; }
    const doc = /^<!DOCTYPE(?:[^>\[]|\[[\s\S]*?\])*>/i.exec(t);
    if (doc) { s = t.slice(doc[0].length); continue; }
    s = t;
    break;
  }
  const m = /^<svg(?=[\s/>])([^>]*)>/i.exec(s);
  return m ? { attrs: m[1]! } : null;
}

function svgAttr(attrs: string, name: string): string | undefined {
  const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i');
  const m = re.exec(attrs);
  return m ? (m[1] ?? m[2] ?? m[3]) : undefined;
}

function svgLength(value: string | undefined): number | null {
  if (value === undefined) return null;
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+))(?:px)?\s*$/.exec(value);
  return m ? Number(m[1]) : null;
}

function squareSvg(text: string): boolean {
  const root = svgRoot(text);
  if (!root) return false;
  let square = false;
  const viewBox = svgAttr(root.attrs, 'viewBox');
  if (viewBox !== undefined) {
    const parts = viewBox.trim().split(/[\s,]+/).map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n)) || parts[2]! <= 0 || parts[3]! <= 0 || Math.abs(parts[2]! - parts[3]!) > 1e-6) return false;
    square = true;
  }
  const w = svgLength(svgAttr(root.attrs, 'width'));
  const h = svgLength(svgAttr(root.attrs, 'height'));
  if (w !== null || h !== null) {
    if (w === null || h === null || w <= 0 || h <= 0 || Math.abs(w - h) > 1e-6) return false;
    square = true;
  }
  return square;
}

// Source files are read from the folder the command runs in, and checked before any write.
const assetPath = (p: string) => path.resolve(process.cwd(), p);
function loadAsset(flag: '--logo' | '--icon', value: string): { path: string; bytes: Buffer } {
  const abs = assetPath(value);
  const st = fs.lstatSync(abs, { throwIfNoEntry: false });
  if (!st) throw new Error(`${flag} ${JSON.stringify(value)} does not exist`);
  if (!st.isFile()) throw new Error(`${flag} ${JSON.stringify(value)} is not a regular file`);
  const bytes = fs.readFileSync(abs);
  if (!svgRoot(bytes.toString('utf8'))) throw new Error(`${flag} ${JSON.stringify(value)} is not an SVG`);
  if (flag === '--icon' && !squareSvg(bytes.toString('utf8'))) throw new Error(`--icon ${JSON.stringify(value)} is not a square SVG`);
  return { path: abs, bytes };
}

const logoSrc = opt('--logo');
const iconSrc = opt('--icon');
const iconGround = opt('--icon-ground');
if (iconGround !== undefined && !iconGround.trim()) throw new Error('--icon-ground needs a CSS colour');
const logo = logoSrc !== undefined ? loadAsset('--logo', logoSrc) : null;
const icon = iconSrc !== undefined ? loadAsset('--icon', iconSrc) : null;
const configHasIconGround = (s: string) => /^[ \t]*iconGround\s*:/m.test(s);
if (icon && !iconGround && !configHasIconGround(read('src/app.config.ts'))) {
  throw new Error('--icon needs --icon-ground, the CSS colour the icon is drawn on');
}

function setConfig(key: string, value: string) {
  const s = read('src/app.config.ts');
  const re = new RegExp(`(\\n  ${key}: )'(?:\\\\.|[^'\\\\])*'`);
  if (!re.test(s)) throw new Error(`src/app.config.ts has no "${key}"`);
  write('src/app.config.ts', s.replace(re, (_m, head: string) => `${head}'${esc(value)}'`));
  done.push(`${key} = ${value}`);
}

const OPTIONAL_CONFIG = ['theme', 'logo', 'icon', 'iconGround'] as const;
/** Sets or inserts one optional app config key, keeping accent, theme, logo, icon, iconGround in that order. */
function setOptionalConfig(key: (typeof OPTIONAL_CONFIG)[number], value: string) {
  const s = read('src/app.config.ts');
  const existingLine = new RegExp(`(\\n {2}${key}: )'(?:\\\\.|[^'\\\\])*'`);
  if (existingLine.test(s)) {
    write('src/app.config.ts', s.replace(existingLine, (_m, head: string) => `${head}'${esc(value)}'`));
    return;
  }
  if (new RegExp(`^[ \\t]*${key}\\s*:`, 'm').test(s)) throw new Error(`src/app.config.ts has an "${key}" line this script cannot edit`);
  for (let i = OPTIONAL_CONFIG.indexOf(key) - 1; i >= 0; i--) {
    const prev = OPTIONAL_CONFIG[i]!;
    const m = new RegExp(`^ {2}${prev}: [^\\n]*\\n`, 'm').exec(s);
    if (m) {
      const at = m.index + m[0].length;
      write('src/app.config.ts', s.slice(0, at) + `  ${key}: '${esc(value)}',\n` + s.slice(at));
      return;
    }
  }
  const anchor = /\n {2}accent: [^\n]*\n/.exec(s);
  if (!anchor) throw new Error(`src/app.config.ts has no "accent" line to put ${key} after`);
  const at = anchor.index + anchor[0].length;
  write('src/app.config.ts', s.slice(0, at) + `  ${key}: '${esc(value)}',\n` + s.slice(at));
}

/** Removes one optional app config key written by this script; a hand-edited line it cannot edit is an error. */
function removeOptionalConfig(key: (typeof OPTIONAL_CONFIG)[number]) {
  const s = read('src/app.config.ts');
  const line = new RegExp(`^ {2}${key}: (['"])(?:\\\\.|(?!\\1).)*\\1,?\\n?`, 'm');
  if (line.test(s)) {
    write('src/app.config.ts', s.replace(line, ''));
    done.push(`removed ${key}`);
    return;
  }
  if (new RegExp(`^[ \\t]*${key}\\s*:`, 'm').test(s)) throw new Error(`src/app.config.ts has an "${key}" line this script cannot edit`);
}

const theme = opt('--theme');
if (has('--theme') && theme !== 'dark' && theme !== 'light') throw new Error('--theme is dark or light');
const timezone = opt('--timezone');
if (timezone) {
  try { new Intl.DateTimeFormat('en', { timeZone: timezone }); } catch { throw new Error('--timezone is an IANA timezone, such as UTC or Europe/London'); }
}

const name = opt('--name');
if (name) setConfig('name', name);
const workspace = opt('--workspace');
if (workspace) setConfig('workspace', workspace);
if (timezone) setConfig('timezone', timezone);
const currency = opt('--currency');
if (currency) {
  try { new Intl.NumberFormat('en', { style: 'currency', currency }); } catch { throw new Error('--currency is an ISO 4217 code, such as USD, EUR or GBP'); }
  setConfig('currency', currency.toUpperCase());
}
const user = opt('--user'), role = opt('--role');
if (user || role) {
  const s = read('src/app.config.ts');
  const m = s.match(/user: \{ name: '((?:\\.|[^'\\])*)', role: '((?:\\.|[^'\\])*)' \}/);
  if (!m) throw new Error('src/app.config.ts has no "user"');
  write('src/app.config.ts', s.replace(m[0], () => `user: { name: '${user === undefined ? m[1] : esc(user)}', role: '${role === undefined ? m[2] : esc(role)}' }`));
  done.push(`user = ${user ?? m[1]}, ${role ?? m[2]}`);
}

// An existing project keeps its own package name unless one is asked for.
const pkg = opt('--package') ?? (name && !existing ? name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : undefined);
if (pkg) {
  const p = json('package.json');
  p.name = pkg;
  // An existing project keeps its own version and description; only a new product starts at 0.1.0.
  if (!existing) {
    p.version = '0.1.0';
    p.description = `${name ?? pkg}: a dashboard built on Meridian.`;
  }
  write('package.json', JSON.stringify(p, null, 2) + '\n');
  done.push(`package = ${pkg}`);
}

/** Make an accent the default everywhere: the resolver, the app config, and the CSS. */
function defaultAccent(id: string) {
  const r = json('tokens/zz-meridian.resolver.json');
  if (!r.modifiers.accent.contexts[id]) {
    const ids = Object.keys(r.modifiers.accent.contexts);
    const def = r.modifiers.accent.default;
    const names = typeof def === 'string' && ids.includes(def) ? [def, ...ids.filter((n) => n !== def)] : ids;
    throw new Error(`no accent "${id}"; presets are ${names.join(', ')}`);
  }
  r.modifiers.accent.default = id;
  write('tokens/zz-meridian.resolver.json', JSON.stringify(r, null, 2) + '\n');
  const s = read('src/app.config.ts').replace(/accent: '[^']*' as const/, `accent: '${id}' as const`);
  write('src/app.config.ts', s);
  done.push(`accent = ${id}`);
}

// A preset and a colour are two answers to one question. Silently dropping the preset left the caller believing a
// choice had been applied, so the pair is refused before anything is written.
if (opt('--accent') && (opt('--hex') !== undefined || opt('--hue') !== undefined)) {
  throw new Error('--accent names a preset; --hex and --hue name a colour. Pass one or the other, not both');
}

const hex = opt('--hex');
let hue = opt('--hue'), chroma = opt('--chroma');
if (hex) {
  if (!/^#?[0-9a-f]{6}$/i.test(hex)) throw new Error('--hex is a colour such as #E4572E');
  const [, a, b] = rgbToOklab(parse('#' + hex.replace('#', '')));
  hue = String(Math.round(((Math.atan2(b, a) * 180) / Math.PI + 360) % 360));
  chroma = String(Math.min(0.18, Math.round(Math.hypot(a, b) * 100) / 100));
  done.push(`${hex} is OKLCH hue ${hue}, chroma ${chroma}`);
}
if (hue !== undefined) {
  const h = Number(hue), c = Number(chroma ?? '0.16');
  const id = accentName;
  if (!Number.isFinite(h) || h < 0 || h > 360) throw new Error('--hue is an OKLCH hue in degrees, 0 to 360');
  if (!Number.isFinite(c) || c < 0 || c > 0.24) throw new Error('--chroma is OKLCH chroma, 0 to 0.24 (0.12 to 0.18 is typical)');
  const tokens = {
    $schema: 'https://www.designtokens.org/schemas/2025.10/format.json',
    $description: `Accent preset: ${id}. The product's brand hue.`,
    accent: {
      $description: 'The two numbers a preset owns.',
      'accent-h': { $type: 'number', $value: h, $description: 'Hue, in OKLCH degrees.' },
      'accent-c': { $type: 'number', $value: c, $description: 'Chroma, in OKLCH.' },
    },
    $extensions: { 'dev.zz.meridian': { overrides: { light: {}, dark: {} } as Record<string, Record<string, number>> } },
  };
  const tokenFile = `tokens/accent.${id}.tokens.json`;
  write(tokenFile, JSON.stringify(tokens, null, 2) + '\n');
  const r = json('tokens/zz-meridian.resolver.json');
  r.modifiers.accent.contexts[id] = [{ $ref: `accent.${id}.tokens.json` }];
  write('tokens/zz-meridian.resolver.json', JSON.stringify(r, null, 2) + '\n');
  defaultAccent(id);

  // Hold contrast: lower a theme's fill lightness where white text on it fails, a step at a time. A hue that still fails
  // after the last step stops the command: a brand that ships a failing pair in tokens.css is not a brand that worked.
  // What remains is the last run's: a step that fixed the pair clears it (#0E8A5F passed after one step and was refused
  // with the first step's failure), and the eighth step's tokens are measured too.
  const base = { light: 0.52, dark: 0.56 };
  let remaining: string[] = [];
  for (let step = 0; step <= 8; step++) {
    execFileSync('node', ['scripts/tokens.ts'], { cwd: ROOT, stdio: 'ignore' });
    let out = '';
    let why = '';
    try { out = execFileSync('node', ['scripts/contrast.ts'], { cwd: ROOT, encoding: 'utf8' }); remaining = []; break; }
    catch (e) { out = String((e as { stdout?: unknown }).stdout ?? ''); why = String((e as { stderr?: unknown }).stderr ?? '').trim(); }
    // A run with no summary did not measure anything: its exit code is a crash, and reading its empty output as "no
    // failures" passed a brand nobody had checked.
    if (!/^contrast: .*failures$/m.test(out)) throw new Error(`scripts/contrast.ts did not run to its summary: ${why || out.trim() || 'no output'}`);
    remaining = out.split('\n').filter((l) => l.startsWith('FAIL') && l.includes(` ${id} `));
    if (!remaining.length || step === 8) break;
    const fails = remaining;
    const t = JSON.parse(read(tokenFile));
    for (const theme of ['light', 'dark'] as const) {
      if (!fails.some((l) => l.includes(`FAIL ${theme}`) && /on-accent on accent/.test(l))) continue;
      const o = (t.$extensions['dev.zz.meridian'].overrides[theme] ||= {});
      o['accent-l'] = Math.round(((o['accent-l'] ?? base[theme]) - 0.02) * 100) / 100;
      o['accent-l-hover'] = Math.round((o['accent-l'] - 0.05) * 100) / 100;
    }
    write(tokenFile, JSON.stringify(t, null, 2) + '\n');
  }
  if (remaining.length) throw new Error(`the accent still fails contrast after 8 steps; lower --chroma and run again:\n${remaining.join('\n')}`);
  done.push(`accent ${id}: hue ${h}, chroma ${c}`);

  // A brand hue close to a status hue makes every accent fill read as a state: a jade brand looks like "healthy".
  const status = json('tokens/palette.tokens.json').palette.status as Record<string, { $value: { components: number[] } }>;
  const hues = new Map<string, number>();
  for (const [name, t] of Object.entries(status)) hues.set(name.split('-')[0], hues.get(name.split('-')[0]) ?? t.$value.components[2]);
  for (const [role, sh] of hues) {
    const d = Math.min(Math.abs(h - sh), 360 - Math.abs(h - sh));
    if (d < 20) done.push(`warning: hue ${h} is ${Math.round(d)}° from the ${role} status hue (${sh}); accent fills will read as ${role}. Consider graphite, or a hue at least 20° away, and keep the brand colour in the logo`);
  }
} else {
  const accent = opt('--accent');
  if (accent) defaultAccent(accent);
}
if (theme) {
  setOptionalConfig('theme', theme);
  done.push(`theme = ${theme}`);
}
if (logo) {
  fs.mkdirSync(file('public'), { recursive: true });
  fs.writeFileSync(file('public/logo.svg'), logo.bytes);
  setOptionalConfig('logo', '/logo.svg');
  done.push('logo = /logo.svg');
}
// A new logo replaces Meridian's default icon so the installed icon is drawn from the project's logo.
if (has('--drop-default-icon') && !icon) {
  removeOptionalConfig('icon');
  if (iconGround === undefined) removeOptionalConfig('iconGround');
  fs.rmSync(file('public/app-icon.svg'), { force: true });
  done.push('removed the default app icon');
}
if (icon) {
  fs.mkdirSync(file('public'), { recursive: true });
  fs.writeFileSync(file('public/app-icon.svg'), icon.bytes);
  setOptionalConfig('icon', '/app-icon.svg');
  done.push('icon = /app-icon.svg');
}
if (iconGround !== undefined) {
  setOptionalConfig('iconGround', iconGround);
  done.push(`iconGround = ${iconGround}`);
}

if (has('--no-atlas') || has('--product')) {
  // The routes, and the Atlas-only modules: the card previews keep specimen.tsx, sample-cells.tsx, registry.ts and
  // fixtures/, which the gate still checks.
  fs.rmSync(file('app/system'), { recursive: true, force: true });
  const atlasOnly = ['content.ts', 'hero.tsx', 'markdown.tsx', 'page-stage.tsx', 'atlas-shell.tsx', 'card-stage.tsx', 'preview-loaders.ts', 'preview-loading.tsx', 'strata.tsx', 'token-view.tsx', 'tokens-data.ts'];
  for (const f of atlasOnly) fs.rmSync(file(`src/system/${f}`), { force: true });
  // Nav entries for /system and /system/... exactly (never /systemic), then any group they leave empty.
  let cfg = read('src/app.config.ts').replace(/\n\s*\{ href: '\/system(?:\/[^']*)?'[^}]*\},/g, '');
  cfg = cfg.replace(/\n {2}\{\n(?: {4}label: '[^']*',\n)? {4}items: \[\s*\],\n {2}\},/g, '');
  // The icons only those entries used: an import left behind fails the lint gate.
  cfg = cfg.replace(/import \{([^}]*)\} from 'lucide-react';/, (_m, names: string) => {
    const body = cfg.slice(cfg.indexOf("from 'lucide-react';") + 20);
    const kept = names.split(',').map((n) => n.trim()).filter((n) => n && (n.startsWith('type ') || new RegExp(`\\b${n}\\b`).test(body)));
    return `import {\n  ${kept.join(', ')},\n} from 'lucide-react';`;
  });
  write('src/app.config.ts', cfg);
  // The diagnostic config's mappings and smoke routes for the Atlas, with the comments over them, which a navigation run
  // would report as no route.
  write('scripts/verify.config.ts', read('scripts/verify.config.ts')
    .replace(/(?:\n\s*\/\/[^\n]*)*\n\s*\{ path: '\/system(?:\/[^']*)?'[^\n]*\},/g, '')
    .replace(/,\s*'\/system(?:\/[^']*)?'/g, '')
    // A detailRoutes entry is a bare string; its comment lines go with it, so no line names a route the page no longer has.
    .replace(/(?:\n\s*\/\/[^\n]*)*\n\s*'\/system(?:\/[^']*)?',?/g, ''));
  // Build tracing: only the Atlas's `/system/**` entry goes; the tab icon's and the assistant's brief stay.
  write('next.config.ts', read('next.config.ts').replace(/\/\/ Card specifications[^\n]*/, '// The tab icon reads the tokens, and the assistant reads the brief, at build time.').replace(/'\/system\/\*\*':\s*\[[^\]]*\],\s*/, ''));
  // Route types generated for the removed pages would fail the type check until regenerated.
  for (const d of ['.next/types', '.next/dev/types']) fs.rmSync(file(d), { recursive: true, force: true });
  done.push('the Design Atlas removed: app/system, its modules in src/system, its rail links and with them the footer link, its diagnostic mappings and its build tracing');
}

if (has('--product')) {
  // A product is the dashboard, not the design system: drop what documents and previews the system, keep the parts it
  // is built from (components, tokens, styles, scripts and the gates). The README names the package manager the project
  // installs with: `create` passes the one it chose, so a machine without pnpm is not told to run it.
  const pm = opt('--package-manager') ?? 'pnpm';
  if (!['pnpm', 'npm', 'yarn', 'bun'].includes(pm)) throw new Error('--package-manager must be pnpm, npm, yarn or bun');
  const cmd = (name: string) => (pm === 'npm' ? (name === 'install' ? 'npm install' : `npm run ${name}`) : pm === 'bun' ? `bun run ${name}` : `${pm} ${name}`);
  const walkDirs = (dir: string): string[] => fs.existsSync(file(dir)) ? fs.readdirSync(file(dir), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walkDirs(path.join(dir, e.name)) : [path.join(dir, e.name)]) : [];
  for (const f of walkDirs('src/components')) if (/\/preview\.tsx$/.test(f)) fs.rmSync(file(f));
  for (const f of walkDirs('app')) if (/\/README\.md$/.test(f)) fs.rmSync(file(f));
  // Tests of removed specimens go with them; production components, tokens, styles and checks stay.
  for (const f of ['src/system/specimen.tsx', 'tests/cards-contract.test.tsx', 'tests/specimen-still.test.tsx', 'tests/atlas-product-slice.test.tsx', 'tests/atlas-template-contracts.test.tsx', 'tests/popover-preview.test.tsx', 'tests/banner-preview.test.tsx', 'tests/preview-live-controls.test.tsx', 'src/system/registry.ts', 'CONTRIBUTING.md', 'CHANGELOG.md']) fs.rmSync(file(f), { force: true });
  for (const d of ['docs', 'decisions', 'skills']) fs.rmSync(file(d), { recursive: true, force: true });
  const p = json('package.json');
  delete p.scripts?.registry;
  // The accessibility engine is Meridian's own suite: the contract suite it serves went with the previews above, and a
  // product never gains it, because `adopt` raises only the names in `TOOLCHAIN`. The lockfile records the root's
  // devDependencies too, and a project whose package.json has one fewer than its lockfile fails `pnpm install` wherever
  // CI freezes the lockfile — which is how `create` runs it. The entry is its name, its specifier and its version.
  if (p.devDependencies?.['axe-core'] !== undefined) {
    delete p.devDependencies['axe-core'];
    if (fs.existsSync(file('pnpm-lock.yaml'))) {
      const before = read('pnpm-lock.yaml');
      const after = before.replace(/^ {6}axe-core:\n {8}specifier: [^\n]*\n {8}version: [^\n]*\n/m, '');
      if (after === before) throw new Error('pnpm-lock.yaml records no axe-core devDependency to match package.json: reconcile them and run again');
      write('pnpm-lock.yaml', after);
    }
  }
  write('package.json', JSON.stringify(p, null, 2) + '\n');
  const product = read('src/app.config.ts').match(/name: '([^']*)'/)?.[1] ?? 'Dashboard';
  write('README.md', `# ${product}\n\nA dashboard built on ZZ Meridian (Next.js, React, Tailwind v4, DTCG tokens).\n\n## Run it\n\n\`\`\`sh\n${cmd('install')}\n${cmd('dev')}          # http://localhost:3000\n${cmd('test:t1')}      # the tests affected by the change since the last green run\n${cmd('test:t2')}      # the affected Tier 2 tests too\n${cmd('test:release')} # every Tier 1 and Tier 2 test, with lint and the type check\n\`\`\`\n\n## Where things are\n\n| Path | What |\n|---|---|\n| \`src/app.config.ts\` | Name, workspace, accent, timezone, currency, the signed-in user and the navigation |\n| \`src/data/collections.ts\` | Where pages, actions and the assistant read and change records |\n| \`src/views/\`, \`app/\` | The pages |\n| \`src/components/\` | Meridian's components and patterns |\n| \`tokens/\` | Colour, type, space and motion (run \`${cmd('tokens')}\` after a change) |

## Assistant

The dashboard carries an assistant panel. It is off until \`ASSISTANT_PROVIDER\`, \`ASSISTANT_API_KEY\` and \`ASSISTANT_MODEL\` are set, and \`ASSISTANT_BASE_URL\` too for \`openai-compatible\` (copy \`.env.example\` to \`.env.local\`):

| Variable | What |
|---|---|
| \`ASSISTANT_PROVIDER\` | \`anthropic\` or \`openai-compatible\` |
| \`ASSISTANT_API_KEY\` | The provider's API key; the approval secret is derived from it |
| \`ASSISTANT_MODEL\` | The model id |
| \`ASSISTANT_BASE_URL\` | The endpoint; required for \`openai-compatible\`, optional for \`anthropic\` |

- Collections live in \`src/data/collections.ts\`: replace each \`rows\` with your API and \`clock\` with \`new Date()\`. The assistant reads and proposes changes only through them.
- Add your sign-in check in the dashboard layout (\`app/(dashboard)/layout.tsx\`), in \`app/api/assistant/route.ts\` before the model is reached, and in every server action (each \`actions.ts\`): an action is a public endpoint the layout does not guard.
- \`node scripts/assistant.ts\` runs the assistant off, then on against a fake model (\`scripts/fake-llm.ts\`); \`${cmd('test:t2')}\` runs the same walk-through in its browser sweeps.
`);
  const agents = read('AGENTS.md');
  const cut = agents.indexOf('# Working in Meridian');
  if (cut >= 0) write('AGENTS.md', agents.slice(0, cut));
  done.push('product only: card previews, page specs, docs, decisions, the changelog and the skill removed; README rewritten for the product, AGENTS.md cut at the template\'s own rules');
}

execFileSync('node', ['scripts/tokens.ts'], { cwd: ROOT, stdio: 'ignore' });
// The card registry exists only where the Atlas's previews do: never after --product, never in an existing project.
if (fs.existsSync(file('src/system/registry.ts'))) execFileSync('node', ['scripts/registry.ts'], { cwd: ROOT, stdio: 'ignore' });
console.log(done.length ? 'brand:\n  ' + done.join('\n  ') : 'brand: nothing to change (see the usage at the top of scripts/brand.ts)');
