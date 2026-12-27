/**
 * The file work every command shares: where the payload is, reading and writing inside one project without ever
 * leaving it, hashing for the manifest, and running a tool without a shell.
 */
import { createHash } from 'node:crypto';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseJsonc } from './jsonc.ts';
export { parseJsonc, jsoncExtras } from './jsonc.ts';

/** The template snapshot this package carries, extracted from the release commit by `git archive` (cli/scripts/build-payload.ts). */
export const PAYLOAD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'payload');

export const VERSION: string = JSON.parse(fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8')).version;

/**
 * npm renames a `.gitignore` inside an installed package to `.npmignore`, so the payload carries the template's as
 * `gitignore`. `shippedPath` is the name a project path ships under; `projectPath` reads one back, and also reads a
 * `.gitignore` as itself, which is how releases before 0.6.1 carry it.
 */
export const shippedPath = (rel: string) => (rel === '.gitignore' ? 'gitignore' : rel);
export const projectPath = (rel: string) => (rel === 'gitignore' ? '.gitignore' : rel);

/**
 * The message a checkout gets when it asks for the payload and nobody has built it. `cli/payload/` is a build output, so
 * a fresh clone has none, and without this the failure was a bare `ENOENT` on whichever file the reader wanted first, or
 * — worse — an empty list, which a test read as "the template has no skill files".
 */
const NOT_BUILT = 'cli/payload/ has not been built: run `node cli/scripts/build-payload.ts` (or `--worktree` to build what the working tree holds) and run this again.';

/** A payload file's bytes, by its project path. */
export function payloadBytes(rel: string): Buffer {
  if (!fs.existsSync(PAYLOAD)) throw new Error(NOT_BUILT);
  const abs = path.join(PAYLOAD, shippedPath(rel));
  if (!fs.existsSync(abs)) throw new Error(`${rel} is not in cli/payload/, which was built before that file was added or left it out: run \`node cli/scripts/build-payload.ts\` again.`);
  return fs.readFileSync(abs);
}

/** Every file under a payload folder, as project paths. Symbolic links are never followed. */
export function payloadFiles(dir = ''): string[] {
  if (!fs.existsSync(PAYLOAD)) throw new Error(NOT_BUILT);
  const out: string[] = [];
  const walk = (rel: string) => {
    for (const e of fs.readdirSync(path.join(PAYLOAD, rel), { withFileTypes: true })) {
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) out.push(projectPath(p));
    }
  };
  if (fs.existsSync(path.join(PAYLOAD, dir))) walk(dir);
  return out.sort();
}

export const readPayload = (rel: string) => payloadBytes(rel).toString('utf8');

/**
 * A path inside `root`; anything that would resolve outside it is refused: `..`, an absolute path, or a symbolic link
 * on the way (a linked folder or file could carry a write somewhere else).
 */
export function inside(root: string, rel: string): string {
  const abs = path.resolve(root, rel);
  if (abs !== root && !abs.startsWith(root + path.sep)) throw new Error(`refusing to touch ${rel}: it is outside ${root}`);
  for (let p = abs; p !== root && p.startsWith(root + path.sep); p = path.dirname(p)) {
    if (fs.lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`refusing to touch ${rel}: ${path.relative(root, p)} is a symbolic link`);
  }
  return abs;
}

export function writeIn(root: string, rel: string, content: string | Buffer) {
  const abs = inside(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
}

export const sha256 = (content: string | Buffer) => `sha256-${createHash('sha256').update(content).digest('hex')}`;

/** What a quiet command may print and still be read whole: past Node's 1 MiB default the child is killed, and a long test run reads as exit 1. */
const OUTPUT = 256 * 1024 * 1024;

/**
 * A command with its arguments, without a shell, so nothing in a name or a path is ever interpreted. The one exception
 * is a Windows .cmd shim (npm, pnpm, tsc), which Node runs only through a shell: those calls pass fixed arguments
 * only, never a brand flag or a path the person typed; node itself (the brand script) never goes through a shell.
 */
export function run(cmd: string, args: string[], cwd: string, quiet = false, env: NodeJS.ProcessEnv = process.env): SpawnSyncReturns<string> {
  const shim = process.platform === 'win32' && cmd !== process.execPath;
  return spawnSync(shim && cmd.includes(' ') ? `"${cmd}"` : cmd, args, { cwd, env, encoding: 'utf8', stdio: quiet ? 'pipe' : 'inherit', shell: shim, maxBuffer: OUTPUT });
}

/** The package manager a project already uses, from its lockfile; npm when it has none. */
export function packageManager(root: string): 'pnpm' | 'yarn' | 'bun' | 'npm' {
  if (fs.existsSync(path.join(root, 'pnpm-lock.yaml'))) return 'pnpm';
  if (fs.existsSync(path.join(root, 'yarn.lock'))) return 'yarn';
  if (fs.existsSync(path.join(root, 'bun.lock')) || fs.existsSync(path.join(root, 'bun.lockb'))) return 'bun';
  return 'npm';
}

/**
 * The install that follows Meridian's own edit to package.json. pnpm freezes the lockfile where `CI` is set and refuses
 * the edit it was run to take in, so it is asked to write the lockfile; the other managers write it as they are.
 */
export const installArgs = (pm: ReturnType<typeof packageManager>): string[] => (pm === 'pnpm' ? ['install', '--no-frozen-lockfile'] : ['install']);

/** A tool in the project's node_modules, run as `node <its script>`: no shell and no .cmd shim on any platform. */
export function runInstalled(root: string, entry: string, args: string[], quiet = true): SpawnSyncReturns<string> {
  return spawnSync(process.execPath, [path.join(root, 'node_modules', entry), ...args], { cwd: root, encoding: 'utf8', stdio: quiet ? 'pipe' : 'inherit', maxBuffer: OUTPUT });
}

export const hasCommand = (cmd: string) => spawnSync(cmd, ['--version'], { stdio: 'ignore', shell: process.platform === 'win32' }).status === 0;

/** A file containing JSON with comments and trailing commas. */
export function readJsonc(file: string): any {
  return parseJsonc(fs.readFileSync(file, 'utf8'));
}

/**
 * Meridian's own `@/` imports, made relative to the file. An adopting project may map `@/` somewhere else, or already
 * have a `components/ui/button`; a relative import can never resolve to the team's file instead of Meridian's.
 */
export function relativeImports(rel: string, source: string): string {
  // A literal specifier only: a template string such as `import('@/${dir}')` is code that builds a path, not an import.
  return source.replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])@\/([\w./()[\]-]+)\2/g, (_m, lead: string, q: string, spec: string) => {
    let to = path.posix.relative(path.posix.dirname(rel), `src/${spec}`);
    if (!to.startsWith('.')) to = `./${to}`;
    return `${lead}${q}${to}${q}`;
  });
}

/** The manifest a later `update` reads: what was copied, at which version, with which brand. */
export type Manifest = {
  version: string;
  route: 'adopt' | 'create';
  brand: Record<string, string>;
  files: Record<string, string>;
};

/**
 * The manifest file as every writer writes it: paths sorted by code unit (never the machine's collation), two-space
 * indent, a final newline. Finalize tells an interrupted rename by comparing the file with this, byte for byte.
 */
export function manifestText(m: Manifest): string {
  const files = Object.fromEntries(Object.entries(m.files).sort(([a], [b]) => (a < b ? -1 : 1)));
  return `${JSON.stringify({ ...m, files }, null, 2)}\n`;
}

export function writeManifest(root: string, m: Manifest) {
  writeIn(root, '.meridian/manifest.json', manifestText(m));
}

/**
 * Where the skill goes: the folders each agent reads in a repository, Codex (`.agents`) and Claude Code (`.claude`), and
 * the file in the payload each is written from. The same list is what `adopt` checks before it writes anything, so a
 * team's own copy is never overwritten behind their back.
 */
export function skillPaths(): { rel: string; payload: string }[] {
  const files = payloadFiles('skills/zz-meridian');
  if (!files.includes('skills/zz-meridian/SKILL.md')) throw new Error('skills/zz-meridian/SKILL.md is not in cli/payload/: rebuild the payload or reinstall a complete package before installing the skill.');
  return ['.agents/skills/zz-meridian', '.claude/skills/zz-meridian'].flatMap((base) =>
    files.map((f) => ({ rel: `${base}/${f.slice('skills/zz-meridian/'.length)}`, payload: f })));
}

/** Plan both agent copies without writing, using the same checks for adoption and standalone installation. */
function skillPlan(root: string) {
  const contents = new Map<string, Buffer>();
  return skillPaths().map(({ rel, payload }) => {
    const abs = inside(root, rel);
    let content = contents.get(payload);
    if (!content) {
      content = payloadBytes(payload);
      contents.set(payload, content);
    }
    const existing = fs.lstatSync(abs, { throwIfNoEntry: false });
    if (existing && (!existing.isFile() || !fs.readFileSync(abs).equals(content))) {
      throw new Error(`refusing to overwrite ${rel}: it differs from the packaged skill. Move your copy aside before installing again; no skill files were written.`);
    }
    return { rel, content, exists: Boolean(existing) };
  });
}

/** Refuse every skill conflict before adoption changes any other project files. */
export function checkSkill(root: string): void {
  skillPlan(root);
}

/** Refuse a different existing skill before writing either agent's copy. Identical copies need no write. */
export function installSkill(root: string, record?: Record<string, string>) {
  for (const { rel, content, exists } of skillPlan(root)) {
    if (!exists) writeIn(root, rel, content);
    if (record) record[rel] = sha256(content);
  }
}

/** Brand flags passed through to scripts/brand.ts, in the order it reads them. `look` is recorded as the folder of the project's own copy, or `ours` (look.ts). */
export const BRAND_FLAGS = ['name', 'workspace', 'timezone', 'currency', 'user', 'role', 'theme', 'accent', 'hex', 'hue', 'chroma', 'accent-name', 'logo', 'icon', 'icon-ground', 'look'] as const;
export const brandArgs = (brand: Record<string, string>) => BRAND_FLAGS.flatMap((k) => (brand[k] ? [`--${k}`, brand[k]] : []));

/** The brand a run effectively applied: one accent choice (hex over hue over a preset), flags in order, empty ones dropped. */
export function effectiveBrand(flags: Record<string, string | undefined>): Record<string, string> {
  if (flags.theme && flags.theme !== 'dark' && flags.theme !== 'light') throw new Error(`--theme must be dark or light, got ${JSON.stringify(flags.theme)}`);
  if (flags['icon-ground'] !== undefined && !flags['icon-ground'].trim()) throw new Error('--icon-ground needs a CSS colour');
  const drop = flags.hex ? ['hue', 'chroma', 'accent'] : flags.hue ? ['accent'] : [];
  return Object.fromEntries(BRAND_FLAGS.flatMap((k) => (flags[k] && !drop.includes(k) ? [[k, flags[k]!]] : [])));
}

/** The accents a project can choose, default first, read from the template's resolver (the one place they are listed). */
export function accentNames(): string[] {
  try {
    const r = JSON.parse(readPayload('tokens/zz-meridian.resolver.json'));
    const ids = Object.keys(r?.modifiers?.accent?.contexts ?? {});
    const def = r?.modifiers?.accent?.default;
    if (ids.length) return typeof def === 'string' && ids.includes(def) ? [def, ...ids.filter((id) => id !== def)] : ids;
  } catch { /* the payload is not built in a source checkout; the fallback keeps --help working */ }
  return ['meridian', 'azurite', 'verdigris', 'cobalt-violet', 'ink'];
}

/** The root `<svg>` of a file after its BOM, comments, processing instructions and doctype, or null when it is not SVG. */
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

/** Whether an SVG's own dimensions are square: a square viewBox, or equal numeric width and height. */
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

/** Reads and checks a brand asset before anything is written: a regular SVG, and square for the icon. */
export function brandAsset(flag: 'logo' | 'icon', value: string, cwd: string): { path: string; bytes: Buffer } {
  const abs = path.resolve(cwd, value);
  const st = fs.lstatSync(abs, { throwIfNoEntry: false });
  if (!st) throw new Error(`--${flag} ${JSON.stringify(value)} does not exist`);
  if (!st.isFile()) throw new Error(`--${flag} ${JSON.stringify(value)} is not a regular file`);
  const bytes = fs.readFileSync(abs);
  const text = bytes.toString('utf8');
  if (!svgRoot(text)) throw new Error(`--${flag} ${JSON.stringify(value)} is not an SVG`);
  if (flag === 'icon' && !squareSvg(text)) throw new Error(`--icon ${JSON.stringify(value)} is not a square SVG`);
  return { path: abs, bytes };
}

/** Resolves the asset paths against the folder the command runs in, checking them before any write. */
export function resolveBrandAssets(brand: Record<string, string>, cwd: string): Record<string, string> {
  const out = { ...brand };
  for (const flag of ['logo', 'icon'] as const) if (out[flag]) out[flag] = brandAsset(flag, out[flag]!, cwd).path;
  return out;
}

/** `--icon` needs its ground unless the project already has one. */
export function checkIconGround(brand: Record<string, string>, hasExisting: boolean): void {
  if (brand.icon && !brand['icon-ground'] && !hasExisting) throw new Error('--icon needs --icon-ground, the CSS colour the icon is drawn on');
}

/** One template default brand asset: the app config's project path and the drawing the release ships for it. */
export type BrandDefault = { path: string; bytes: Buffer };
/** The template's own logo and icon, or null where the release has none. */
export type BrandDefaults = { logo: BrandDefault | null; icon: BrandDefault | null };

/** One real string value under a key in an app config, unquoted; null when unset or only a comment. */
export function configString(text: string, key: string): string | null {
  const m = new RegExp(`^[ \\t]*${key}\\s*:\\s*(['"])((?:\\\\.|(?!\\1).)*)\\1`, 'm').exec(text);
  return m ? m[2]!.replace(/\\(['"\\])/g, '$1') : null;
}

/** The template's own logo and icon, read from the running payload: the paths its app config sets and the SVG files it ships. */
export function brandDefaults(): BrandDefaults {
  let config = '';
  try { config = readPayload('src/app.config.ts'); } catch { return { logo: null, icon: null }; }
  const asset = (key: 'logo' | 'icon'): BrandDefault | null => {
    const value = configString(config, key);
    if (!value || !/^\/[^?#]+\.svg$/i.test(value) || value.split('/').includes('..')) return null;
    try { return { path: value, bytes: payloadBytes(`public/${value.slice(1)}`) }; } catch { return null; }
  };
  return { logo: asset('logo'), icon: asset('icon') };
}

/** Whether a project still holds the template's own drawing for `key`: its config path and the file's bytes both match. */
export function hasDefaultBrandAsset(root: string, configText: string, defaults: BrandDefaults, key: 'logo' | 'icon'): boolean {
  const def = defaults[key];
  if (!def || configString(configText, key) !== def.path) return false;
  try {
    const rel = `public/${def.path.replace(/^\/+/, '')}`;
    const abs = inside(root, rel);
    const st = fs.lstatSync(abs, { throwIfNoEntry: false });
    return Boolean(st?.isFile()) && fs.readFileSync(abs).equals(def.bytes);
  } catch { return false; }
}

/** Whether an app configuration declares `iconGround` (a real key, not the template's comment about it). */
export const hasConfigIconGround = (text: string): boolean => /^[ \t]*iconGround\s*:/m.test(text);

/** The `iconGround` value an app configuration declares, unquoted; null when it has none. */
export function configIconGround(text: string): string | null {
  const m = /^[ \t]*iconGround\s*:\s*(['"])((?:\\.|(?!\1).)*)\1/m.exec(text);
  return m ? m[2]!.replace(/\\(['"\\])/g, '$1') : null;
}

/**
 * The brand as the manifest records it: the copied asset paths are the project's own `/logo.svg` and `/app-icon.svg`,
 * never a path on the machine that ran the command. An update or a replay needs only the manifest, not the source files.
 */
export function manifestBrand(brand: Record<string, string>): Record<string, string> {
  const out = { ...brand };
  if (out.logo) out.logo = '/logo.svg';
  if (out.icon) out.icon = '/app-icon.svg';
  return out;
}
