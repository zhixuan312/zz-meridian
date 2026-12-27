/**
 * Migrations a release declares beyond copying files: a change the team must make in code or data that update cannot
 * make for it. A release adds an entry here when it ships such a change. Each `applies` only reads, and only the
 * team's own files: a managed file is Meridian's and arrives with the update.
 */
import fs from 'node:fs';
import path from 'node:path';

import { aliasesOf } from './imports.js';
import { nextConfigFiles, setsPprFlags } from './next-config.js';
import { FIXED, NEVER_MANAGED, parseManifest } from './ownership.js';
import { isNewer } from './update.js';
import { parseKeep, type Migration } from './update-session.js';

export type ReleaseMigration = {
  id: string;
  /** The release that introduced the change. Normally applies when `source < since <= target`. */
  since: string;
  /** Recheck sample/test drift on every actual upgrade at or after `since`, not just when crossing it. */
  recurring?: true;
  /** The project paths the change touches, or null when this project does not need it. */
  applies: (root: string, source: string) => string[] | null;
  summary: string;
  instructions: string;
  checks: string[];
};

// ── Reading the team's files ─────────────────────────────────────────────────────────────────────────

const SOURCE = /\.(?:ts|tsx|js|jsx|mjs|cjs|mts|cts)$/;
const SKIP = new Set(['node_modules', '.next', '.git', '.meridian', 'out', 'coverage']);
const MANAGED_DIRS = ['tokens/', 'src/styles/', 'src/components/', 'scripts/', '.agents/', '.claude/'];
const MANAGED_FILES = new Set(FIXED);

/**
 * The paths a migration reads as Meridian's own; everything else is the team's. Not `update`'s rule (`managedPaths` in
 * ownership.ts), which needs the route and the payload: it also manages a created project's shipped tests and `src/lib/`,
 * and leaves `scripts/verify.config.ts` to the team. A migration that reads one of those decides for itself.
 */
const isTeamOwned = (rel: string) => NEVER_MANAGED(rel) || (!MANAGED_DIRS.some((d) => rel.startsWith(d)) && !MANAGED_FILES.has(rel));

const text = (root: string, rel: string): string | null => {
  try {
    return fs.readFileSync(path.join(root, rel), 'utf8');
  } catch {
    return null;
  }
};

const walk = (root: string, rel: string, out: string[], want: RegExp = SOURCE, owned: (rel: string) => boolean = isTeamOwned) => {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (SKIP.has(e.name)) continue;
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) walk(root, p, out, want, owned);
    else if (e.isFile() && want.test(e.name) && owned(p)) out.push(p);
  }
};

/**
 * Whether a path is the team's in this project: one its manifest does not record, so a team's own component under
 * `src/components/` is read too; without a manifest, the folder rule. A path update never manages is the team's even
 * when an older manifest recorded it, as releases before 0.5.0 recorded `scripts/verify.config.ts` and
 * `src/app.config.ts` on the adopt route.
 */
function ownedIn(root: string): (rel: string) => boolean {
  try {
    const recorded = new Set(Object.keys(JSON.parse(text(root, '.meridian/manifest.json') ?? '').files ?? {}));
    return (p) => NEVER_MANAGED(p) || !recorded.has(p);
  } catch {
    return isTeamOwned;
  }
}

/**
 * The aliases the project's own tsconfig gives its imports (`aliasesOf`): an adopted project reaches Meridian's files as
 * `@meridian/*` and may point `@/*` at its root, a created one points `@/*` at `src/`, the default without a tsconfig.
 */
let aliases = new Map([['@/', 'src/'], ['@meridian/', 'src/']]);
function projectAliases(root: string): Map<string, string> {
  const found = aliasesOf(text(root, 'tsconfig.json'));
  if (!found.has('@/')) found.set('@/', 'src/');
  return found;
}

/** The team's sources while `releaseMigrations` runs: read once for every entry that asks, not once per entry. */
let sources: Map<string, { rel: string; src: string }[]> | null = null;

/** The team's source files under the folders a Next project keeps them in, with their text. */
function teamSources(root: string): { rel: string; src: string }[] {
  aliases = projectAliases(root);
  const kept = sources?.get(root);
  if (kept) return kept;
  const files: string[] = [];
  const owned = ownedIn(root);
  for (const d of ['app', 'pages', 'src', 'tests']) walk(root, d, files, SOURCE, owned);
  const read = files.flatMap((rel) => {
    const src = text(root, rel);
    return src === null ? [] : [{ rel, src }];
  });
  sources?.set(root, read);
  return read;
}

/** The paths of the team's files where `test` holds, or null when none does. */
const matching = (root: string, test: (rel: string, src: string) => boolean): string[] | null => {
  const hits = teamSources(root).filter((f) => test(f.rel, f.src)).map((f) => f.rel);
  return hits.length > 0 ? hits : null;
};

/**
 * The team's GitHub workflow files, with their text.
 *
 * A migration about a CI step has nothing to read in `app`, `pages`, `src` or `tests`, and `SOURCE` reads only script
 * extensions, so a workflow could never be found: `reported-not-blocking` declared an `applies` that matched nothing
 * and so never fired, while the changelog promised an update would report it.
 */
function workflowSources(root: string): { rel: string; src: string }[] {
  const files: string[] = [];
  walk(root, '.github/workflows', files, /\.ya?ml$/);
  return files.flatMap((rel) => {
    const src = text(root, rel);
    return src === null ? [] : [{ rel, src }];
  });
}

/** The paths of the team's workflow files where `test` holds, or null when none does. */
const matchingWorkflows = (root: string, test: (rel: string, src: string) => boolean): string[] | null => {
  const hits = workflowSources(root).filter((f) => test(f.rel, f.src)).map((f) => f.rel);
  return hits.length > 0 ? hits : null;
};

/** Every line of the team's workflow files where `pattern` holds, as `file:line`, or null when none does. */
const workflowLines = (root: string, pattern: RegExp): string[] | null => {
  const hits: string[] = [];
  for (const { rel, src } of workflowSources(root)) {
    src.split('\n').forEach((line, i) => { if (!line.trimStart().startsWith('#') && pattern.test(line)) hits.push(`${rel}:${i + 1}`); });
  }
  return hits.length > 0 ? hits : null;
};

/**
 * The commands 0.39.0 removed, and the two files it retired. `audit` is matched only as `run audit`: pnpm, npm and yarn
 * run their own dependency audit ahead of a script of that name, so a bare `pnpm audit` was never Meridian's. A bare
 * `test` is left to `reconcilePackage`, which reports the script: `npm test` is usually a team's own, and `bun test` is
 * bun's runner. `scripts/audit.ts` and the other helpers still ship; only `gate.ts` and `verify.ts` went.
 */
const REMOVED_COMMAND = /\b(?:pnpm|npm|yarn|bun)\s+(?:run\s+(?:gate|verify|audit|interactions|live|keyboard|vitals|test:all)|(?:gate|verify|interactions|live|keyboard|vitals|test:all))\b|\bscripts\/(?:gate|verify)\.ts\b/;

/** The comment text of a source file: `//` to its line's end, and `/* … *\/`, with strings left out. */
function commentsOf(src: string): string {
  let out = '';
  for (let i = 0; i < src.length;) {
    const past = skipLiteral(src, i);
    if (past === i) { i++; continue; }
    if (src[i] === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) out += `${src.slice(i, past)}\n`;
    i = past;
  }
  return out;
}

/**
 * The team's files that still invoke a command 0.39.0 removed (`gate`, `verify`, `audit`, and the rest) or name a
 * `scripts/` file it retired: a workflow, a shell script, a document, or a comment in the team's own source. A script
 * named for a removed command is left to `reconcilePackage`, which removes it or reports it; a value of another script
 * that still calls one is read here, because the update cannot rewrite what it embeds.
 */
function removedCommandMentions(root: string, markdown: boolean): string[] | null {
  const hits = new Set<string>();
  const pkg = text(root, 'package.json');
  if (pkg !== null && REMOVED_COMMAND.test(pkg)) hits.add('package.json');
  const files: string[] = [];
  walk(root, '.github/workflows', files, /\.ya?ml$/);
  walk(root, '', files, /\.sh$/, ownedIn(root));
  // A document is read only while the update crosses 0.39.0. On later upgrades a dated line ("`pnpm verify` now …") is
  // history the team cannot settle without rewriting it, and a recurring line no team can close is noise.
  if (markdown) walk(root, '', files, /\.md$/, ownedIn(root));
  for (const rel of files) if (REMOVED_COMMAND.test(text(root, rel) ?? '')) hits.add(rel);
  for (const { rel, src } of teamSources(root)) if (REMOVED_COMMAND.test(commentsOf(src))) hits.add(rel);
  const scriptFiles: string[] = [];
  walk(root, 'scripts', scriptFiles, SOURCE, ownedIn(root));
  for (const rel of scriptFiles) if (REMOVED_COMMAND.test(commentsOf(text(root, rel) ?? ''))) hits.add(rel);
  return hits.size > 0 ? [...hits].sort() : null;
}


/** The attributes of one JSX opening tag, by top-level name, each value as written (`{…}`, a string or a bare word). Nested tags inside a prop value are skipped by brace depth. */
function tagAttributes(tag: string): Map<string, string> {
  const out = new Map<string, string>();
  let i = 0;
  while (i < tag.length) {
    while (i < tag.length && /\s/.test(tag[i]!)) i++;
    if (i >= tag.length) break;
    if (tag[i] === '/' && tag[i + 1] === '>') break;
    if (tag.startsWith('{...', i)) {
      let depth = 0;
      let quote: string | null = null;
      for (; i < tag.length; i++) {
        const ch = tag[i]!;
        if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') quote = ch;
        else if (ch === '{') depth++;
        else if (ch === '}' && --depth === 0) { i++; break; }
      }
      continue;
    }
    const start = i;
    while (i < tag.length && /[\w$-]/.test(tag[i]!)) i++;
    const name = tag.slice(start, i);
    if (!name) { i++; continue; }
    while (i < tag.length && /\s/.test(tag[i]!)) i++;
    if (tag[i] !== '=') { out.set(name, ''); continue; }
    i++;
    while (i < tag.length && /\s/.test(tag[i]!)) i++;
    const vstart = i;
    if (tag[i] === '{') {
      let depth = 0;
      let quote: string | null = null;
      for (; i < tag.length; i++) {
        const ch = tag[i]!;
        if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
        if (ch === '"' || ch === "'" || ch === '`') quote = ch;
        else if (ch === '{') depth++;
        else if (ch === '}' && --depth === 0) { i++; break; }
      }
    } else if (tag[i] === '"' || tag[i] === "'") {
      const quote = tag[i++]!;
      while (i < tag.length && tag[i] !== quote) {
        if (tag[i] === '\\') i++;
        i++;
      }
      i++;
    } else {
      while (i < tag.length && !/\s/.test(tag[i]!)) i++;
      if (tag[i - 1] === '/' && tag[i] === '>') i--;
    }
    out.set(name, tag.slice(vstart, i));
  }
  return out;
}

/** Every opening tag `<name …>` in a source file, as the text between the name and its closing `>`. */
function jsxTagTexts(src: string, name: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`<${name}\\b`, 'g');
  for (const m of src.matchAll(re)) {
    let i = m.index! + m[0].length;
    let depth = 0;
    let quote: string | null = null;
    for (; i < src.length; i++) {
      const ch = src[i]!;
      if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = null; continue; }
      if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      else if (ch === '>' && depth === 0) { out.push(src.slice(m.index! + m[0].length, i)); break; }
    }
  }
  return out;
}

/** Every opening tag `<name …>` in a source file, as its top-level attributes. */
const jsxTagAttrs = (src: string, name: string): Map<string, string>[] => jsxTagTexts(src, name).map(tagAttributes);

/** Whether the project's Next config sets both offline switches: `useOffline` and five-minute `staleTimes`. */
function setsOfflineFlags(src: string): boolean {
  const stale = /\bstaleTimes\s*:\s*\{[^}]*\bdynamic\s*:\s*300\b[^}]*\bstatic\s*:\s*300\b[^}]*\}/.test(src)
    || /\bstaleTimes\s*:\s*\{[^}]*\bstatic\s*:\s*300\b[^}]*\bdynamic\s*:\s*300\b[^}]*\}/.test(src);
  return /\buseOffline\s*:\s*true\b/.test(src) && stale;
}

/** The auth proxy or middleware files a Next project can keep, under the app folder or `src/`. */
const PROXY_FILES = ['proxy', 'middleware'].flatMap((n) => ['ts', 'tsx', 'js', 'jsx'].flatMap((ext) => [`${n}.${ext}`, `src/${n}.${ext}`]));

/** The app folder the project builds from, for files a migration adds: `app/` or `src/app/`. */
function appDirOf(root: string): string | null {
  for (const dir of APP_DIRS) {
    try { if (fs.statSync(path.join(root, dir)).isDirectory()) return dir; } catch { /* absent */ }
  }
  return null;
}

/** The files the 0.42.0 release adds to a project's app folder: the manifest, the install icons and the offline page. */
const OFFLINE_APP_FILES = ['manifest.ts', 'icons/[icon]/route.tsx', 'offline/page.tsx', 'offline/kept-list.tsx', 'offline/try-again.tsx'];

/** A migration's `applies` for release 0.42.0: the install and offline files a project still has to add, and the shapes the release changed. */
function offlineInstallApplies(root: string): string[] | null {
  const hits = new Set<string>();
  const app = appDirOf(root);
  if (app !== null) {
    for (const rel of OFFLINE_APP_FILES) {
      if (text(root, `${app}/${rel}`) === null) hits.add(`${app}/${rel}`);
    }
  }
  for (const rel of nextConfigFiles(root)) {
    if (!setsOfflineFlags(text(root, rel) ?? '')) hits.add(rel);
  }
  // The dashboard layout passes the phone bar to AppShell; the old drawer and its trigger are gone.
  for (const { rel, src } of teamSources(root)) {
    if (appPath(rel) !== null && /^layout\.tsx?$/.test(base(rel))) {
      if (jsxTagAttrs(src, 'AppShell').some((attrs) => !attrs.has('bar'))) hits.add(rel);
    }
    if (!rel.startsWith('tests/')) {
      if (jsxTagAttrs(src, 'PageFrame').some((attrs) => /\bvariant\s*=\s*(?:"primary"|'primary'|\{\s*["']primary["']\s*\})/.test(attrs.get('actions') ?? ''))) hits.add(rel);
    }
    if (/\bNavTrigger\b|\buseNavDrawer\b|\buse-nav-drawer\b/.test(src)) hits.add(rel);
  }
  for (const rel of PROXY_FILES) {
    const src = text(root, rel);
    if (src === null) continue;
    const gates = /\b(?:NextResponse|Response)\.redirect\s*\(|\bredirect\s*\(/.test(src) && /sign-?in|login|unauthori[sz]ed|session|cookie/i.test(src);
    if (!gates) continue;
    const covers = /\bopenPath\b/.test(src)
      || (/manifest\.webmanifest/.test(src) && /sw\.js/.test(src) && /\/icons\b|icons\//.test(src) && /\/offline\b/.test(src));
    if (!covers) hits.add(rel);
  }
  return hits.size > 0 ? [...hits].sort() : null;
}

/** The files the 0.43.0 release adds to a project's app folder: the launch pictures route. */
const LAUNCH_APP_FILES = ['launch/[image]/route.tsx'];

/** A migration's `applies` for release 0.43.0: the launch route and the root layout's startup images. */
function launchPictureApplies(root: string): string[] | null {
  const hits = new Set<string>();
  const app = appDirOf(root);
  if (app !== null) {
    for (const rel of LAUNCH_APP_FILES) {
      if (text(root, `${app}/${rel}`) === null) hits.add(`${app}/${rel}`);
    }
    for (const ext of ['tsx', 'ts', 'jsx', 'js']) {
      const src = text(root, `${app}/layout.${ext}`);
      if (src === null) continue;
      const live = uncommented(src);
      if (!/\bstartupImage\s*:/.test(live) || !/apple-mobile-web-app-capable/.test(live)) hits.add(`${app}/layout.${ext}`);
    }
  }
  return hits.size > 0 ? [...hits].sort() : null;
}

/** A kept 0.42.x `app/icon.ts`: it draws the accent mark through `accentColours` and never reads `projectLogo`. */
function tabIconApplies(root: string): string[] | null {
  const hits = appFiles(root, 'icon.ts')
    .filter(({ src }) => {
      const live = uncommented(src);
      return /\baccentColours\b/.test(live) && !/\bprojectLogo\b/.test(live);
    })
    .map(({ rel }) => rel);
  return hits.length > 0 ? hits.sort() : null;
}

const APP_DIRS = ['app', 'src/app'];
/** The route's path within either supported App Router folder, or null outside one. */
const appPath = (rel: string): string | null => rel.startsWith('app/') ? rel.slice(4) : rel.startsWith('src/app/') ? rel.slice(8) : null;
const appFiles = (root: string, rel: string): { rel: string; src: string }[] => APP_DIRS.flatMap((dir) => {
  const file = `${dir}/${rel}`;
  const src = text(root, file);
  return src === null ? [] : [{ rel: file, src }];
});
const base = (rel: string) => rel.slice(rel.lastIndexOf('/') + 1);
const isPageOrLayout = (rel: string) => appPath(rel) !== null && /^(?:page|layout)\.tsx?$/.test(base(rel));
const isActionsFile = (rel: string) => /^actions\.tsx?$/.test(base(rel));
const isServerFile = (src: string) => /^\s*(['"])use server\1/m.test(src);

/** The tag `<name …>` bodies in a file, with `=>` inside an attribute not ending the tag. */
const tags = (src: string, name: string): string[] => [...src.matchAll(new RegExp(`<${name}\\b((?:=>|[^>])*)>`, 'g'))].map((m) => m[1]!);

/** How many top-level arguments each call of `fn(` in a file passes; a definition (`function fn(`) is not a call. */
function callArity(src: string, fn: string): number[] {
  const out: number[] = [];
  for (const m of src.matchAll(new RegExp(`(?<![\\w.$])${fn}\\(`, 'g'))) {
    if (/function\s+$/.test(src.slice(0, m.index))) continue;
    let depth = 0;
    let args = 0;
    let seen = false;
    for (let i = m.index + m[0].length; i < src.length; i++) {
      const c = src[i]!;
      if (c === '(' || c === '[' || c === '{') depth++;
      else if (c === ')' || c === ']' || c === '}') {
        if (depth === 0) break;
        depth--;
      } else if (c === ',' && depth === 0) {
        args++;
        seen = false;
        continue;
      }
      if (!/\s/.test(c)) seen = true;
    }
    out.push(args + (seen ? 1 : 0));
  }
  return out;
}

/** Where an import of the team's file `rel` points, as a project path with no extension; null for a package. */
const resolvedImport = (rel: string, spec: string): string | null => {
  const bare = spec.replace(/\.[mc]?[jt]sx?$/, '');
  if (bare.startsWith('.')) return path.posix.join(path.posix.dirname(rel), bare);
  for (const [alias, dir] of aliases) if (bare.startsWith(alias)) return path.posix.normalize(dir + bare.slice(alias.length));
  return null;
};

const esc = (name: string) => name.replace(/\$/g, '\\$');
/**
 * Whether a file reads `.current` off the ref the hook `hook` (`useSize`, or the name it was imported as) returns: off
 * the call itself, by the name a declaration destructures it to, or off the tuple kept whole. A name is not followed
 * into its own component, so a file that also calls another ref by that name is listed: a line to look at, not an edit.
 */
function readsSizeRefCurrent(src: string, hook: string): boolean {
  const h = esc(hook);
  const current = (lead: string) => new RegExp(`(?<![\\w$.])${lead}\\s*\\??\\.\\s*current\\b`).test(src);
  if (current(`${h}\\s*(?:<[^>]*>)?\\s*\\(\\s*\\)\\s*\\[\\s*0\\s*\\]`)) return true;
  // A destructuring's first name, its pattern's brackets matched, so defaults and a file without semicolons are read too.
  for (const m of src.matchAll(/\b(?:const|let|var)\s*\[\s*([\w$]+)/g)) if (assignsFrom(src, closeOf(src, m.index! + m[0].indexOf('[')) + 1, h) && current(esc(m[1]!))) return true;
  for (const m of src.matchAll(new RegExp(`\\b(?:const|let|var)\\s+([\\w$]+)\\s*=\\s*${h}\\b`, 'g'))) if (current(`${esc(m[1]!)}\\s*\\[\\s*0\\s*\\]`)) return true;
  return false;
}

/**
 * Whether the declaration whose pattern ends at `i` takes its value from a call of `h`: past a type annotation, whose
 * brackets, strings and comments are passed over since a type literal separates its fields with semicolons, to the `=`
 * that assigns it.
 */
function assignsFrom(src: string, i: number, h: string): boolean {
  if (/^\s*:/.test(src.slice(i))) {
    for (i = src.indexOf(':', i) + 1; i < src.length && !(src[i] === '=' && !'>='.includes(src[i + 1]!));) {
      const past = skipLiteral(src, i);
      if (past !== i) { i = past; continue; }
      if (src[i] === ';' || src[i] === ')' || src[i] === ']' || src[i] === '}') return false;
      i = '{(['.includes(src[i]!) ? closeOf(src, i) + 1 : i + 1;
    }
  }
  return new RegExp(`^\\s*=\\s*${h}\\b`).test(src.slice(i));
}

/** Each import of a file of the team's: the module it resolves to, the names it takes and its namespace, if it has one. */
function importsOf(rel: string, src: string): { from: string; names: string[]; locals: string[]; namespace: string | null }[] {
  const out: { from: string; names: string[]; locals: string[]; namespace: string | null }[] = [];
  for (const m of src.matchAll(/^\s*import\s+(?:type\s+)?([^'"]*?)\s+from\s+(['"])([^'"]+)\2/gm)) {
    const from = resolvedImport(rel, m[3]!);
    if (from === null) continue;
    // Each name as the module exports it, and in `locals` as the file calls it (`useSize as useBox`).
    const bound = (/\{([^}]*)\}/.exec(m[1]!)?.[1] ?? '').split(',').map((s) => s.trim().replace(/^type\s+/, '').split(/\s+as\s+/)).filter((b) => b[0]);
    out.push({ from, names: bound.map((b) => b[0]!), locals: bound.map((b) => b[1] ?? b[0]!), namespace: /\*\s*as\s+([\w$]+)/.exec(m[1]!)?.[1] ?? null });
  }
  return out;
}

/**
 * The index just past the string, template or comment that starts at `i`, or `i` when none does. A regular expression is
 * not told from a division here: a view tool's object holds none whose brackets or quotes do not balance.
 */
function skipLiteral(src: string, i: number): number {
  const c = src[i], next = src[i + 1];
  if (c === '/' && next === '/') { const e = src.indexOf('\n', i); return e < 0 ? src.length : e; }
  if (c === '/' && next === '*') { const e = src.indexOf('*/', i + 2); return e < 0 ? src.length : e + 2; }
  if (c === "'" || c === '"') {
    let j = i + 1;
    while (j < src.length && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
    return j + 1;
  }
  if (c === '`') {
    let j = i + 1;
    while (j < src.length && src[j] !== '`') {
      if (src[j] === '\\') j += 2;
      else if (src[j] === '$' && src[j + 1] === '{') j = closeOf(src, j + 1) + 1;
      else j++;
    }
    return j + 1;
  }
  return i;
}

/** The index of the bracket that closes the `{`, `(` or `[` at `open`, passing over strings and comments. */
function closeOf(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length;) {
    const past = skipLiteral(src, i);
    if (past !== i) { i = past; continue; }
    const c = src[i]!;
    if ('{(['.includes(c)) depth++;
    else if ('})]'.includes(c) && --depth === 0) return i;
    i++;
  }
  return src.length;
}

/**
 * Each `defineViewTool({ … })` call of a file, as the keys of its object's own level, each with its value when that is a
 * string and null otherwise; a key inside a nested object, call or function body, such as an input's `page`, is not
 * the tool's. An object that spreads another has the key `...`, since what it spreads cannot be read here.
 */
function viewToolCalls(src: string): Map<string, string | null>[] {
  const out: Map<string, string | null>[] = [];
  const call = /defineViewTool\s*(?:<[^>]*>)?\s*\(\s*\{/y;
  const key = /(?:async\s+)?([A-Za-z_$][\w$]*)(?:\s*:\s*(['"])((?:\\.|(?!\2)[^\\\n])*)\2)?/y;
  for (let i = 0; i < src.length;) {
    const past = skipLiteral(src, i);
    if (past !== i) { i = past; continue; }
    call.lastIndex = i;
    const m = call.exec(src);
    if (!m || /[\w$.]/.test(src[i - 1] ?? '')) { i++; continue; }
    const open = i + m[0].length - 1;
    const close = closeOf(src, open);
    const keys = new Map<string, string | null>();
    let prev = '{';
    for (let k = open + 1; k < close;) {
      const lit = skipLiteral(src, k);
      if (lit !== k) { k = lit; continue; }
      const c = src[k]!;
      if (/\s/.test(c)) { k++; continue; }
      if (prev === '{' || prev === ',') {
        if (src.startsWith('...', k)) keys.set('...', null);
        key.lastIndex = k;
        const found = key.exec(src);
        if (found && !keys.has(found[1]!)) keys.set(found[1]!, found[3] ?? null);
      }
      if ('{(['.includes(c)) { k = closeOf(src, k) + 1; prev = '}'; continue; }
      prev = c;
      k++;
    }
    out.push(keys);
    i = close + 1;
  }
  return out;
}

/** What a file calls `name` as it imports it from `module`, or null when it does not. */
const localName = (rel: string, src: string, module: string, name: string): string | null => {
  for (const { from, names, locals } of importsOf(rel, src)) if (from === module && names.includes(name)) return locals[names.indexOf(name)]!;
  return null;
};

/** The team's files that import `name` from `module` and give a tag of it attributes where `test` holds. */
const tagsGiven = (root: string, module: string, name: string, test: (attrs: Map<string, string>) => boolean): string[] | null =>
  matching(root, (rel, src) => {
    const local = localName(rel, src, module, name);
    return local !== null && jsxTagAttrs(src, local).some(test);
  });

/**
 * A read of the two colours the destructive button was drawn in, which left the look with it: as a custom property, or in
 * the name of a colour utility. The utilities are listed so that a name of the team's own that only ends alike
 * (`notify-on-critical`) is not one, and a custom property that is only set here is not read here.
 */
const READS_DANGER_COLOUR = /(?<![\w-])(?:--(?:color-)?|(?:bg|text|border(?:-(?:[trblxyse]|bs|be))?|divide|outline|ring(?:-offset)?|inset-ring|(?:inset-|drop-|text-)?shadow|fill|stroke|decoration|accent|caret|placeholder|from|via|to)-)(?:critical-fill|on-critical)(?![\w-])(?!\s*:)/;

/** The team's own stylesheets under `app/` and `src/`, with their comments blanked. */
function teamSheets(root: string): { rel: string; css: string }[] {
  const sheets: string[] = [];
  const owned = ownedIn(root);
  for (const dir of ['app', 'src']) walk(root, dir, sheets, /\.(?:css|scss|sass)$/, owned);
  return sheets.map((rel) => ({ rel, css: (text(root, rel) ?? '').replace(/\/\*[\s\S]*?\*\//g, ' ') }));
}

/** Every string and template of a file that is code, not a comment, each as written between its quotes, with the code before it. */
function stringsOf(src: string): { value: string; before: string }[] {
  const out: { value: string; before: string }[] = [];
  for (let i = 0; i < src.length;) {
    const past = skipLiteral(src, i);
    if (past === i) { i++; continue; }
    if (src[i] !== '/') out.push({ value: src.slice(i + 1, past - 1), before: src.slice(Math.max(0, i - 60), i) });
    i = past;
  }
  return out;
}

/**
 * Whether a file writes the class `name`, as a whole word of a string: a `className`, over several lines too, or a string
 * a class list is made of. The name of a module, and the value of an attribute that is not a class, are not one. A word
 * in any other string is taken for the class: a line to look at, not an edit.
 */
function writesClass(src: string, name: string): boolean {
  const word = new RegExp(`(?:^|[\\s'"\`])${name}(?=$|[\\s'"\`$])`);
  if (!src.includes(name)) return false;
  const live = uncommented(src);
  // The key of a class list's object needs no quotes where the class is one word: `cn({ shimmer: loading })`.
  if ([...live.matchAll(/\b(?:cn|clsx|cx|classNames)\(/g)].some((m) => new RegExp(`[{,]\\s*${name}\\s*:`).test(live.slice(m.index, closeOf(live, m.index + m[0].length - 1) + 1)))) return true;
  if (!word.test(src)) return false;
  if ([...live.matchAll(/\bclass(?:Name)?\s*=\s*(["'])([^"']*)\1/g)].some((m) => word.test(m[2]!))) return true;
  return stringsOf(live).some(({ value, before }) => word.test(value)
    && !/\b(?:from|import|require)\s*\(?\s*$/.test(before)
    && !/(?:^|\s)(?![\w:-]*class)[\w:-]+=\{?$/i.test(before));
}

/** The team's files that draw a `danger` button, write its class, or read either of its two colours in a script or a stylesheet of their own. */
function dangerButtonOrColour(root: string): string[] | null {
  const hits = new Set([
    ...tagsGiven(root, 'src/components/ui/button', 'Button', (attrs) => /(['"`])danger\1/.test(attrs.get('variant') ?? '')) ?? [],
    ...matching(root, (_, src) => READS_DANGER_COLOUR.test(uncommented(src)) || writesClass(src, 'btn-danger')) ?? [],
    ...teamSheets(root).filter(({ css }) => READS_DANGER_COLOUR.test(css)).map(({ rel }) => rel),
  ]);
  return hits.size > 0 ? [...hits].sort() : null;
}

/**
 * The team's files that draw a band of tiles (`<Row split="tiles">`, or the records template's `summary`, which is one)
 * and, in the same file, a tile with a `finding` or with `points`, neither of which a band draws. A tile given its props
 * by a spread counts where the file names one of the two. A compact tile is left out: it never drew a finding, and a band
 * keeps its shape. A tile made in one file and put in a band by another is not seen.
 */
const tilesBandLosesParts = (root: string): string[] | null =>
  matching(root, (rel, src) => {
    const live = uncommented(src);
    const row = localName(rel, live, 'src/components/base/shell', 'Row');
    const tile = localName(rel, live, 'src/components/patterns/metric-tile', 'MetricTile');
    const records = localName(rel, live, 'src/components/templates/records', 'Records');
    const band = (row !== null && jsxTagAttrs(live, row).some((attrs) => /(['"`])tiles\1/.test(attrs.get('split') ?? '')))
      || (records !== null && jsxTagAttrs(live, records).some((attrs) => attrs.has('summary')));
    if (!band || tile === null) return false;
    const spread = /\b(?:finding|points)\s*[:,}]/.test(live) && jsxTagTexts(live, tile).some(spreadsProps);
    return spread || jsxTagAttrs(live, tile).some((attrs) => (attrs.has('finding') || attrs.has('points')) && !/(['"`])compact\1/.test(attrs.get('size') ?? ''));
  });

/** The team's files that import the room of the line under a page's title, or keep it in a loading state with `lead`. */
const pageLeadKept = (root: string): string[] | null =>
  matching(root, (rel, src) => {
    const live = uncommented(src);
    const from = 'src/components/patterns/page-loading';
    // The name is asked for first: `export * from` the module hands the room on, but breaks nothing where nobody names it.
    if (/\bLeadRoom\b/.test(live) && readsRemovedExport(rel, live, from, ['LeadRoom'])) return true;
    const loading = localName(rel, live, from, 'LoadingPage');
    return loading !== null && jsxTagAttrs(live, loading).some((attrs) => attrs.has('lead'));
  });

/** `src` with every string and template blanked to spaces, so a word inside one is not read as code. */
function unquoted(src: string): string {
  let out = '';
  for (let i = 0; i < src.length;) {
    const past = skipLiteral(src, i);
    if (past === i) { out += src[i++]; continue; }
    out += src.slice(i, past).replace(/[^\n]/g, ' ');
    i = past;
  }
  return out;
}

/** The team's files that still pass `beside` to `record`, the option `src/lib/facts.ts` no longer has. */
const recordBesideKept = (root: string): string[] | null =>
  matching(root, (rel, src) => {
    if (!/\bbeside\b/.test(src)) return false;
    const live = uncommented(src);
    const taken = importsOf(rel, live).filter(({ from }) => from === 'src/lib/facts');
    const calls = taken.flatMap(({ names, locals, namespace }) => [
      ...(names.includes('record') ? [esc(locals[names.indexOf('record')]!)] : []),
      ...(namespace ? [`${esc(namespace)}\\.record`] : []),
    ]);
    return calls.some((name) => [...live.matchAll(new RegExp(`(?<![\\w.$])${name}\\(`, 'g'))].some((m) => {
      const open = m.index + m[0].length - 1;
      return /\bbeside\b\s*[:,}]/.test(unquoted(live.slice(open, closeOf(live, open) + 1)));
    }));
  });

/** Whether a file calls one of these fonts' functions with one of the tokens' two typeface variables as its own `variable`. */
function handsFace(live: string, functions: string[]): boolean {
  return functions.some((face) => [...live.matchAll(new RegExp(`(?<![\\w$.])${esc(face)}\\s*\\(`, 'g'))].some((call) => {
    const open = call.index! + call[0].length - 1;
    return /\bvariable\s*:\s*(['"`])--font-face-(?:sans|mono)\1/.test(live.slice(open, closeOf(live, open)));
  }));
}
/** The functions a file imports from Google Fonts, by the names it calls them. */
const googleFaces = (live: string): string[] => [...live.matchAll(/\bimport\s*\{([^}]*)\}\s*from\s*['"]next\/font\/google['"]/g)].flatMap((m) => m[1]!.split(',').map((x) => x.trim().split(/\s+as\s+/).pop()!)).filter(Boolean);

/**
 * Whether a layout still says what 1.0.0 replaced: a face file the update removes, a face from Google Fonts in one of the
 * tokens' two variables (the face's own `variable`, not a mention elsewhere), or one of the old grounds by hand.
 */
function keepsOldFaceOrGround(src: string): boolean {
  const live = uncommented(src);
  if (/\bGeist(?:Mono)?-Variable\.woff2\b/.test(live) || /#(?:EDF0F8|090A0F)\b/i.test(live)) return true;
  return handsFace(live, googleFaces(live));
}

/** The folder of the two font files 1.0.0 removes, and the end of a path to either. */
const FONTS = 'src/styles/fonts/';
const REMOVED_FACE = /\/Geist(?:Mono)?-Variable\.woff2$/;

/**
 * The team's files that load a face the update removes: a layout by any mention of it, and any other script or stylesheet
 * by a string or a `url()` that is a path to it. A copy of the file the team keeps in a folder of its own is not removed,
 * so a path that leads to one is not this migration's.
 */
function oldFaceOrGround(root: string): string[] | null {
  const removed = (rel: string, spec: string) => {
    if (!REMOVED_FACE.test(spec)) return false;
    const to = path.posix.join(path.posix.dirname(rel), spec);
    return to.startsWith(FONTS) || (/(?:^|\/)styles\/fonts\/[^/]+$/.test(spec) && !fs.existsSync(path.join(root, to)));
  };
  const hits = new Set([
    ...matching(root, (rel, src) => (appPath(rel) !== null && /^layout\.[jt]sx?$/.test(base(rel)) && keepsOldFaceOrGround(src))
      || stringsOf(src).some(({ value }) => removed(rel, value))) ?? [],
    ...teamSheets(root).filter(({ rel, css }) => [...css.matchAll(/\burl\(\s*['"]?([^'")]+?)['"]?\s*\)/g)].some((m) => removed(rel, m[1]!))).map(({ rel }) => rel),
  ]);
  return hits.size > 0 ? [...hits].sort() : null;
}

/** The release's own face file, which a brand that is worn takes away with the look it belongs to. */
const SHIPPED_FACE = /(?:^|\/)styles\/fonts\/Sora-Variable\.woff2$/;

/**
 * 1.10.0: the team's files that hand the tokens a typeface themselves, or load the release's file by its path. The look
 * says its typeface in `src/styles/face.ts` since, and that module is what changes when a project wears a brand.
 */
function faceLoadedByHand(root: string): string[] | null {
  const hits = new Set([
    ...matching(root, (rel, src) => {
      if (rel.startsWith('tests/')) return false;
      const live = uncommented(src), local = /\bimport\s+([\w$]+)\s+from\s*['"]next\/font\/local['"]/.exec(live)?.[1];
      return handsFace(live, [...(local ? [local] : []), ...googleFaces(live)]) || stringsOf(src).some(({ value }) => SHIPPED_FACE.test(value));
    }) ?? [],
    ...teamSheets(root).filter(({ css }) => [...css.matchAll(/\burl\(\s*['"]?([^'")]+?)['"]?\s*\)/g)].some((m) => SHIPPED_FACE.test(m[1]!))).map(({ rel }) => rel),
  ]);
  return hits.size > 0 ? [...hits].sort() : null;
}

/** The team's stylesheets where `test` holds; the copy `adopt` keeps of a stylesheet it replaced is read by nothing. */
const sheetsWhere = (root: string, test: (css: string) => boolean): string[] | null => {
  const hits = teamSheets(root).filter(({ rel, css }) => !/\.before\.\w+$/.test(rel) && test(css)).map(({ rel }) => rel);
  return hits.length > 0 ? hits : null;
};

/** Whether an opening tag's text spreads props into the tag itself; a spread inside an attribute's value is not one. */
function spreadsProps(tag: string): boolean {
  for (let i = 0; i < tag.length;) {
    const past = skipLiteral(tag, i);
    if (past !== i) { i = past; continue; }
    if (tag[i] !== '{') { i++; continue; }
    if (!/=\s*$/.test(tag.slice(0, i)) && /^\{\s*\.\.\./.test(tag.slice(i))) return true;
    i = closeOf(tag, i) + 1;
  }
  return false;
}

/** The team's files that render the shell with the top bar's `tools` and no `alerts`, wherever they stand; a test of theirs is not a page. */
const shellWithoutAlerts = (root: string): string[] | null =>
  matching(root, (rel, src) => {
    if (rel.startsWith('tests/') || /\.(?:test|spec)\.[jt]sx?$/.test(rel)) return false;
    const live = uncommented(src);
    const shell = localName(rel, live, 'src/components/base/shell', 'AppShell');
    return shell !== null && jsxTagTexts(live, shell).some((tag) => {
      const attrs = tagAttributes(tag);
      return attrs.has('tools') && !attrs.has('alerts') && !spreadsProps(tag);
    });
  });

// ── The registry ─────────────────────────────────────────────────────────────────────────────────────

const TEST_RELEASE = ['test:release'];
/**
 * The scope an update's finalize validates (docs/testing.md, "An update's finalize"): the Tier 1 tests affected by the
 * change with the static checks and the type check, then a production build. A migration whose edit that scope covers
 * names it, not the release command: an adopter checks a migration's edit, not a release.
 */
const TEST_AND_BUILD = ['test:t1', 'build'];

/**
 * The thirty-eight modules 0.28.0 moved into `src/logic/`, as the path each left and the path it went to: the figures
 * and sentences that were `src/views/`'s, the status list's summary, and the alerts the dashboard layout reads.
 */
const MOVED_TO_LOGIC: readonly [from: string, to: string][] = [
  ['src/data/alerts.ts', 'src/logic/alerts.ts'],
  ['src/components/patterns/status-list/summarise.ts', 'src/logic/summarise.ts'],
  ...['customer-context', 'customer-explore', 'customers-context', 'customers-explore', 'fact-insight',
    'home-context', 'home-explore', 'home-parts', 'key-scopes', 'keys-context', 'keys-explore', 'main-summary',
    'members-context', 'members-explore', 'now-context', 'now-explore', 'now-parts', 'releases-context',
    'releases-explore', 'request-context', 'request-explore', 'requests-context', 'requests-explore',
    'revenue-context', 'revenue-explore', 'revenue-parts', 'services-context', 'services-explore',
    'tests-context', 'tests-explore', 'tickets-context', 'tickets-explore', 'tools', 'usage-context',
    'usage-explore', 'usage-parts',
  ].map((name): [string, string] => [`src/views/${name}.ts`, `src/logic/${name}.ts`]),
];

/** The paths those modules left, without their extension, as an import resolves them. */
const MOVED_FROM = new Set(MOVED_TO_LOGIC.map(([from]) => from.replace(/\.ts$/, '')));

/**
 * The symbols that left a shipped card for the logic layer: `afterStart` was exported by the incident card's own module
 * and `summarise` re-exported by the status list's. Both cards are Meridian's, so the update replaces them and a team
 * file that imported either symbol from the card stops compiling — a break the moved paths alone do not report.
 */
const REMOVED_CARD_EXPORTS: readonly [module: string, symbol: string][] = [
  ['src/components/patterns/incident-card', 'afterStart'],
  ['src/components/patterns/status-list', 'summarise'],
];

/** Each moved module as "the path it left → the path it went to", for the migration's instruction. */
const MOVED_LIST = MOVED_TO_LOGIC.map(([from, to]) => `\`${from}\` → \`${to}\``).join(', ');

/**
 * Whether one of the team's files reads a symbol that left a managed module — by naming it in an import list, through
 * a namespace (`card.afterStart(…)`), or by handing it on with a re-export. `removedExportReaders` below reads the same
 * three shapes for 0.16.0's removals; a symbol is named in all three, and each stops compiling once the module is replaced.
 */
function readsRemovedExport(rel: string, src: string, module: string, symbols: readonly string[]): boolean {
  const escapes = (name: string) => name.replace(/\$/g, '\\$');
  const reading = importsOf(rel, src).some(({ from, names, namespace }) =>
    from === module && (names.some((n) => symbols.includes(n))
      || (namespace !== null && symbols.some((s) => new RegExp(`(?<![\\w$.])${escapes(namespace)}\\.${s}\\b`).test(src)))));
  if (reading) return true;
  for (const m of src.matchAll(/^\s*export\s+(?:type\s+)?(?:\*|\{([^}]*)\})\s*from\s+(['"])([^'"]+)\2/gm)) {
    if (resolvedImport(rel, m[3]!) !== module) continue;
    // `export *` hands on every symbol, the removed one among them.
    if (m[1] === undefined) return true;
    if (m[1].split(',').map((s) => s.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]!).some((n) => symbols.includes(n))) return true;
  }
  return false;
}

/** The team's files that import a moved module from the path it left, or a symbol from a card it no longer lives on. */
const importsAMovedModule = (root: string): string[] | null =>
  matching(root, (rel, src) => importsOf(rel, src).some(({ from }) => MOVED_FROM.has(from))
    || REMOVED_CARD_EXPORTS.some(([module, symbol]) => readsRemovedExport(rel, src, module, [symbol])));

export const RELEASE_MIGRATIONS: ReleaseMigration[] = [
  {
    id: 'launch-picture',
    since: '0.43.0',
    recurring: true,
    applies: launchPictureApplies,
    summary: 'iPhone launch pictures: `app/launch/[image]/route.tsx`, `metadata.appleWebApp.startupImage` and the `apple-mobile-web-app-capable` meta tag in the root layout.',
    instructions: [
      '1. Change `@/lib/install-icon` to `@/lib/app-icon` in a copy of the project\'s `app/manifest.ts` and `app/icons/[icon]/route.tsx` that imports the old module, where the project owns those files.',
      '2. Where the project owns `app/manifest.ts` and `app/icons/[icon]/route.tsx`, take the release\'s `app/manifest.ts` icons and `app/icons/[icon]/route.tsx`, so an installed app can get a new icon.',
      '3. Add the release\'s `app/launch/[image]/route.tsx` under your app folder (`app/` or `src/app/`); the update writes the managed `src/lib/app-icon.ts` and `src/lib/launch.ts` it imports.',
      '4. In `app/layout.tsx`, import `startupImages` from `@/lib/launch` (`@meridian/lib/launch` in an adopted project) and add `startupImage: startupImages()` inside `metadata.appleWebApp`.',
      '5. If the layout has no `appleWebApp` yet, set `appleWebApp: { capable: true, title: app.name, statusBarStyle: \'default\', startupImage: startupImages() }` there.',
      '6. Add `other: { \'apple-mobile-web-app-capable\': \'yes\' }` to `metadata`: Next writes only the generic `mobile-web-app-capable` tag for `appleWebApp.capable`, and iOS shows the startup images only with the Apple-named tag.',
      '7. The layout is the project\'s own, so these lines are yours to add; an updated project keeps the accent its `src/app.config.ts` names.',
    ].join('\n'),
    checks: TEST_AND_BUILD,
  },
  {
    id: 'tab-icon-logo',
    since: '0.43.0',
    applies: tabIconApplies,
    summary: 'The browser tab icon follows `app.logo`: the 0.42.x `app/icon.ts` draws only the accent mark.',
    instructions: 'Copy the release\'s `app/icon.ts` to your app folder (`app/` or `src/app/`), or add `projectLogo` to its import from `@/lib/app-icon` and return `projectLogo()` bytes before drawing the accent mark; in an adopted project the module is `@meridian/lib/app-icon`. The release\'s file serves `app.logo` when it is set, so the browser tab follows the logo. `app/` belongs to the project, so the update leaves the old file; this step is optional, and you can record `not-applicable` to skip it.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'offline-install',
    since: '0.42.0',
    recurring: true,
    applies: offlineInstallApplies,
    summary: 'Offline reading and install: manifest, icons and offline page, two Next switches, the phone bar on AppShell, the auth proxy exceptions, and the shell changes (`AppShell bar`, `PageFrame primary`, `NavTrigger` and the phone drawer removed).',
    instructions: 'Read "Offline reading" in `references/data-layers.md` and the phone guidance in `src/components/base/shell/README.md`. Add the release\'s `app/manifest.ts`, `app/icons/[icon]/route.tsx` and `app/offline/` files (bring `src/lib/kept.ts`, `src/lib/kept-nav.ts`, `src/lib/kept-cookie.ts`, `src/lib/kept-server.ts` and `public/sw.js` with it; the update writes those managed files, and `npx zz-meridian@<target> create <scratch> --no-install` gives the rest): adjust the `@/` imports to your aliases and the relative `tokens/` imports for your app folder (`src/app` is one level deeper). In `next.config.ts` set `experimental: { useOffline: true, staleTimes: { dynamic: 300, static: 300 } }` (both are needed for a kept page to open offline and for a release not to reload an open page). In `app/layout.tsx` add `metadata.manifest = \'/manifest.webmanifest\'`, the `appleWebApp` and `viewportFit: \'cover\'` settings, the `/icons/any-180` apple-touch-icon link, the four `--safe-*` styles and `KeptRuntime` (mount it inside the providers); in `app/(dashboard)/layout.tsx` pass `bar={<WorkspaceBar access={access} />}` to `AppShell` and bring the `phone-bar` pattern and `WorkspaceBar` from the release. The shell no longer exports `NavTrigger` and no longer draws the phone drawer: remove `NavTrigger` and `use-nav-drawer` imports and uses (the phone-bar pattern takes their place). On `PageFrame`, move the page\'s main button from `actions` to `primary`; secondary controls stay in `actions`. In your own auth proxy or middleware, let `/manifest.webmanifest`, `/icons/*`, `/sw.js` and `/offline` through before the sign-in redirect, and keep its sign-out, person-switch and grant-change paths calling `markKeptClear` from `@/lib/kept-server` so kept pages are cleared there too.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'test-t2-gate',
    since: '0.41.0',
    recurring: true,
    applies: (root) => workflowLines(root, /\btest:t2\b/),
    summary: '`pnpm test:t2` measures Tier 2 only, against the last run, and never fails: a workflow that gates on it needs `pnpm test:release`.',
    instructions: 'Read "Test runs" in AGENTS.md. Since 0.41.0 `pnpm test:t2` runs no Tier 1 test and no browser sweep: it measures Tier 2 only (size, contrast, timed suites and `*.perf.test`), compares with the last run, reports, and always exits 0, so a workflow that used it as a gate no longer holds anything. Run `pnpm test:t1` after a change and `pnpm test:release` before you ship. In each workflow line listed, replace the gate step\'s `pnpm test:t2` with `pnpm test:release`, and keep `pnpm test:t1` for a per-change step. The update lists each line by file and line number.',
    checks: [],
  },
  {
    id: 'stage-perf-removed',
    since: '0.41.0',
    recurring: true,
    applies: (root) => workflowLines(root, /\bstage\s+perf\b/),
    summary: 'The 20-sample protocol is removed, with `scripts/perf.ts`, `--depth perf` and `stage perf`.',
    instructions: 'Delete the step that calls `stage perf` (for example `node scripts/test-run.ts stage perf`) from each workflow line listed. The 20-sample protocol is removed, with `scripts/perf.ts`, the `perf` browser depth and the `stage perf` stage; the values the timed suites measure still report. The update lists each line by file and line number.',
    checks: [],
  },
  {
    id: 'reported-not-blocking',
    since: '0.39.5',
    recurring: true,
    applies: (root) => matchingWorkflows(root, (rel, src) => /\btest:(?:t1|t2|release)\b/.test(src)
      && !/\beslint\b|\btsc\b|\btypecheck\b|\bnext build\b/.test(src)),
    summary: '`test:t1`, `test:t2` and `test:release` report lint, type and contrast findings and no longer fail on them.',
    instructions: 'Read "The tiers" in `references/validation.md`. Only Tier 1 fails a run now. Lint and the type check are Tier 3 and the contrast pairs are Tier 2: each of the three test commands prints what they found on its last line as `reported, not failed` and exits 0, so a workflow whose only hold on lint or types was one of those commands no longer holds anything. Add a step of your own where you want them to block — `pnpm exec eslint .` and `pnpm exec tsc --noEmit` — and decide whether it stops the job. Compilation is still Tier 1: `next build` fails on anything that cannot compile, and the test commands build. The same sort reaches the audit: a target under 44px, low contrast, text cut but still visible, a page that scrolls sideways, a heading that skips a level and a card that scrolls on its own are printed under `reported:` and fail nothing, while a page that answered an error, content nobody can see or reach at all, an unnamed control and a focus ring that never appears still fail the run. The closing line names all of it; read it rather than the exit code alone.',
    checks: [],
  },
  {
    id: 'verify-modes',
    since: '0.5.0',
    recurring: true,
    applies: (root, source) => removedCommandMentions(root, isNewer('0.39.0', source)),
    summary: '`pnpm gate`, `pnpm verify` and the other removed commands are replaced by the three test commands.',
    instructions: 'Read "Test runs" in AGENTS.md and "The tiers" in `references/validation.md`. `pnpm gate` and `pnpm verify` with its flags — `--full`, `--timed`, `--perf`, `--quick`, `--no-vitals` and `--extra` — are removed, and so are the `test` script and `scripts/gate.ts` and `scripts/verify.ts`. `scripts/audit.ts`, `scripts/interactions.ts`, `scripts/live.ts`, `scripts/keyboard.ts` and `scripts/vitals.ts` still ship, so a script of your own that runs one still works: it is the commands that wrapped them that went. Run `pnpm test:t1` after a change (the affected Tier 1 tests, the static checks and the type check), `pnpm test:t2` when its figures are wanted (every Tier 2 measurement: sizes, contrast, the `*.perf` tests and the timed browser suites, reported and never failing), and `pnpm test:release` before a release (every Tier 1 and Tier 2 test once, the timed browser suites, lint and the type check). None takes an argument: the command selects the tests. Replace every removed call in the files listed — scripts, workflows, shell files, documents and comments — and read the line each run ends with: it says what ran and what did not. `scripts/verify.config.ts` and `scripts/verify.baseline.json` stay.',
    checks: ['test:t1'],
  },
  {
    id: 'shell-assistant-promise',
    since: '0.5.0',
    applies: (root) => matching(root, (_, src) => tags(src, 'AppShell').some((t) => /\bassistant\s*=/.test(t)) && !/\.then\(|Promise|\buse\(/.test(src)),
    summary: "AppShell's assistant prop is a Promise<boolean>, not a boolean.",
    instructions: 'Read "The shell\'s assistant promise" in references/cache.md. Pass a promise of whether the assistant is configured, such as `connection().then(() => assistantConfig(process.env) !== null)`, and do not await it in the layout. The launcher keeps its place until the promise resolves true.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'assistant-available-promise',
    since: '0.5.0',
    applies: (root) => matching(root, (_, src) => !/\buse\(/.test(src) && callArity(src, 'useAssistantAvailable').length > 0),
    summary: 'useAssistantAvailable() returns a Promise<boolean>, not a boolean.',
    instructions: 'Read "The shell\'s assistant promise" in references/cache.md. Read the hook with `use(useAssistantAvailable())` inside a Suspense boundary that keeps the control\'s space, and render nothing clickable until it is true.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'clock-now-required',
    since: '0.5.0',
    applies: (root) => matching(root, (_, src) => ['Freshness', 'ShellTools', 'AlertsPanel'].some((n) => tags(src, n).some((t) => !/\bnow\s*=/.test(t))) || callArity(src, 'formatRelative').some((n) => n === 1)),
    summary: 'Freshness, ShellTools, AlertsPanel and formatRelative take the data clock explicitly.',
    instructions: 'Read "The clock is the data\'s" in references/cache.md. Pass `now` (the read\'s `observedAt`, or the data\'s clock) to each `<Freshness>`, `<ShellTools>` and `<AlertsPanel>`, and as the second argument of `formatRelative`. None of them reads the browser\'s clock any more.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'cache-components-config',
    since: '0.5.0',
    recurring: true,
    applies: (root) => {
      const lacking = nextConfigFiles(root).filter((f) => !setsPprFlags(text(root, f) ?? ''));
      return lacking.length > 0 ? lacking : null;
    },
    summary: 'next.config sets cacheComponents and partialPrefetching.',
    instructions: 'Read "Turn Cache Components on" in references/cache.md. Add `cacheComponents: true` and `partialPrefetching: true` to the Next config, then make every route static or partial: a page that reads the request or an uncached source streams that part behind its own Suspense boundary.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'connection-boundaries',
    since: '0.5.0',
    applies: (root) => matching(root, (rel, src) => isPageOrLayout(rel) && /\bawait\s+connection\(\)/.test(src)),
    summary: 'A page or layout no longer awaits connection() as a render-per-request switch.',
    instructions: 'Read "Turn Cache Components on" in references/cache.md. Remove `await connection()` from the page or layout. Read request-dependent data inside a Suspense boundary of its own, through `read()` for a collection, so the rest of the route prerenders. A promise such as `connection().then(…)` that the shell resolves behind a boundary stays allowed.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'authorized-read',
    since: '0.5.0',
    applies: (root) => matching(root, (rel, src) => appPath(rel) !== null && /^page\.tsx?$/.test(base(rel)) && /\.query\(/.test(src)),
    summary: 'A page reads a collection through the authorized, cached read(), not by querying it directly.',
    instructions: 'Read "Authorized, scoped reads" in references/cache.md. Replace `collection.query(q)` in the page with `read(name, q)` from `src/data/read.ts`, format any freshness against the returned `observedAt`, and add `src/data/access.ts` and `src/data/read.ts` from the reference, bound to your own sign-in and database predicates.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'scoped-invalidation',
    since: '0.5.0',
    applies: (root) => matching(root, (_, src) => isServerFile(src) && /\.(?:create|update|remove)!?\(/.test(src) && !/\b(?:updateTag|revalidateTag)\(/.test(src)),
    summary: 'A Server Action that writes a collection invalidates that tenant\'s cached reads.',
    instructions: 'Read "Writes authorize, then invalidate" in references/cache.md. After the commit, call `updateTag(collectionTag(scope.tenantId, name))`, and write through `collectionFor(scope, name)`, never a collection bound elsewhere. Authorize the operation and every record it touches first.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'live-provider',
    since: '0.5.0',
    applies: (root) => {
      const out: string[] = [];
      const collections = 'src/data/collections.ts';
      if (text(root, collections) !== null && text(root, 'src/data/live-actions.ts') === null) out.push(collections);
      for (const { rel, src } of appFiles(root, '(dashboard)/layout.tsx')) if (!/\b(?:LiveProvider|ConsoleLive)\b/.test(src)) out.push(rel);
      return out.length > 0 ? out : null;
    },
    summary: 'The console has a live route, a refresh action and a provider.',
    instructions: 'Read "The live starters" and "Refreshing" in references/live.md. Add `app/api/live/route.ts`, `src/data/live-stream.ts`, `src/data/live-actions.ts` and `src/views/console-live.tsx` from the references, wrap the dashboard layout\'s children in the provider, and read "The demo\'s limits" before relying on the stream across processes.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'authorized-endpoints',
    since: '0.5.0',
    applies: (root) => matching(root, (rel, src) => (appPath(rel) === 'api/assistant/route.ts' || (isActionsFile(rel) && isServerFile(src))) && !/\bresolveAccess\(/.test(src)),
    summary: 'The assistant route and every actions file resolve the caller before they act.',
    instructions: 'Read "Writes authorize, then invalidate" and "The assistant route" in references/cache.md. Call `resolveAccess()` first in the route and in each Server Action, answer 401 or an error result when there is no session, and hand the assistant only the collections the caller may read. The route passes a guard that authorizes each approved change again when it runs, so `src/lib/assistant/tools.ts` and `src/lib/assistant/respond.ts` take that guard too: bring them over from the release with the route.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'share-view-context',
    since: '0.9.0',
    applies: (root) => matching(root, (_, src) => callArity(src, 'useShareView').some((n) => n === 2)),
    summary: 'useShareView takes one shared context, not a sentence and an object.',
    instructions: 'Read "Legible" in references/agents.md and "A shared context" in references/customize.md. Build the view\'s context with the fields of `SharedContext` from `src/lib/shared-context.ts` (scope, freshness, each figure with its unit, change and definition, what code finds, what the data cannot say) in a pure function beside the view, and pass it alone: `useShareView(context)`. Both agents read it: an MCP host and the console\'s assistant.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'assistant-view-tools',
    since: '0.10.0',
    applies: (root) => {
      const routes = appFiles(root, 'api/assistant/route.ts');
      const tools = text(root, 'src/lib/assistant/tools.ts');
      const respond = text(root, 'src/lib/assistant/respond.ts');
      if (routes.length === 0 || tools === null || respond === null) return null;
      // The 0.9.0 assistant takes the views and tells the model its limits; one kept from before does neither.
      const stale = [...(/\bViewTool\b/.test(tools) ? [] : ['src/lib/assistant/tools.ts']), ...(/\blimitsOf\b/.test(respond) ? [] : ['src/lib/assistant/respond.ts']), ...routes.filter(({ src }) => !/\bviews\s*:/.test(src)).map(({ rel }) => rel)];
      return stale.length > 0 ? stale : null;
    },
    summary: "The assistant's route-side code predates view tools and its limits.",
    instructions: 'Read "Adding an MCP server later" in example:docs/assistant.md. Bring `src/lib/assistant/tools.ts` and `src/lib/assistant/respond.ts` over from the release: `assistantTools(collections, writer, guard, views)` offers every view in `src/views/tools.ts` as a read-only `view_<name>` tool, `respond` lists what the assistant cannot do or see (`limitsOf`) and passes the views on, and the guard may take a `record`. Then pass `views` from the assistant route to `respond`: the template\'s `viewTools`, an adopted project\'s own view tools (`ViewTool` in `src/lib/shared-context.ts`), or none.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'agent-reads-section',
    since: '0.9.0',
    applies: pagesWithoutAgentReads,
    summary: 'A page under app/(dashboard)/ or app/embed/ says what the agent reads.',
    instructions: 'Read "A page spec" in references/customize.md. Under `## Agents` in the page\'s README.md, add `### What the agent reads`: what the page\'s shared context tells each agent, with a real line of it, and what the MCP App and the console\'s assistant each receive. `scripts/check.ts` requires it.',
    checks: ['test:t1'],
  },
  {
    id: 'nav-needs',
    since: '0.13.0',
    applies: navItemsWithoutNeeds,
    summary: 'Every item in the project\'s `nav` carries a `needs`, so the rail shows only the destinations a person may reach.',
    instructions: 'Read "Decide who may do what" in the Start guide (docs/start-a-dashboard.md). For each item in `src/app.config.ts`\'s `nav`, add `needs: \'public\'` when everyone may open that page, or point it at its feature (`needs: FEATURES.<id>.needs`); the fourth of its four edits covers it, and `scripts/check.ts` fails the project\'s gate, naming the href, on an item without one. `adopt` writes `needs: \'public\'` for a project it sets up from now on. A `NavItem` type of your own declares `needs` too; if every item and the type already carry it, there is nothing to change.',
    checks: ['test:t1'],
  },
  {
    id: 'agent-reads-own-group',
    since: '0.15.0',
    applies: ownGroupPagesWithoutAgentReads,
    summary: 'A page under the route group the project keeps its console in says what the agent reads.',
    instructions: 'The checks asked this of pages under `app/(dashboard)/` only; from 0.15.0 it asks it under whatever route group sits at the top of the app folder. Read "A page spec" in references/customize.md. Under `## Agents` in each page\'s README.md listed here, add `### What the agent reads`: what the page\'s shared context tells each agent, with a real line of it, and what the MCP App and the console assistant do with it. A copy of the rule kept in `scripts/check.local.ts` for the project\'s own group can be deleted.',
    checks: ['test:t1'],
  },
  {
    id: 'refusal-declared',
    since: '0.16.0',
    applies: refusalUndeclared,
    summary: 'The product says what an address a person may not open draws: `refusal` in `src/app.config.ts`.',
    instructions: 'Read "Navigation: `src/app.config.ts`" in references/customize.md. Add `export const refusal: \'explain\' | \'absent\' = \'explain\';` to `src/app.config.ts`, beside `facts`: `explain` keeps the no-access page a refused page draws today, and `absent` answers as an address that names nothing. A project that keeps the sample\'s access seam brings `src/data/access.ts` and `src/data/refusal.ts` over from the release (`gate` reads `refusal`, with `gatedMetadata` and `withheldEntries` beside it, and `gatedLoading` reads it alone), titles each gated page with `export function generateMetadata() { return gatedMetadata(\'<feature>\', { title: \'<its title>\' }); }` in place of a static `metadata`, passes its loading state\'s `name` and `title` through `gatedLoading`, and adds `refusal,` to the config object of `scripts/verify.config.ts`, imported from `../src/app.config.ts`, so `verify --as` expects the page the product chose.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'managed-exports-removed',
    since: '0.16.0',
    // Every upgrade rechecks it: a file that imports an export the module no longer has is still broken, whichever
    // release removed it, and one that reads none reports nothing.
    recurring: true,
    applies: removedExportReaders,
    summary: 'A file of the team\'s imports an export the release removed from a managed module: `deviations`, `largest`, `runs` or `weekendRatio` from `src/lib/insight.ts`, `queryInput` from `src/lib/collection.ts`, or `inBand`, `steady` or `DayService` from `src/lib/facts.ts`.',
    instructions: 'The update brought `src/lib/insight.ts` and `src/lib/collection.ts` without them, so each file listed here fails the type check. A file of the sample\'s comes over from the release: the Overview context is Home\'s, `src/views/home-context.ts` (see `sample-pages-renamed`); the assistant reads through `view_<name>` and `explore_<view>` and has no `query_<name>` tools, so bring `src/lib/assistant/tools.ts` and `src/lib/assistant/respond.ts` over and pass `readable`, every collection the person may read, from the assistant route to `respond` beside `collections` (read "Prepared queries" in references/agents.md); and a shipped test that imports one, such as `tests/shared-context.test.tsx` or `tests/collection.test.ts`, comes over as the release has it. A file of your own that still needs one of the functions writes it in that file, from its 0.15.0 source. `src/lib/facts.ts` no longer exports `inBand`, `steady` or `DayService` either: they rule on a service day, which is the sample\'s business, and the release carries them in `src/logic/service-facts.ts`. A file of the sample\'s comes over from the release with that module; a file of your own imports them from `@/logic/service-facts`, or states the rule in that file itself.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'explore-filter-type',
    since: '0.39.2',
    applies: exploreFiltersWithoutType,
    summary: 'A prepared query filter declares no `type`, which this release requires: the project\'s type check fails with TS2741 in each file that declares a source.',
    instructions: 'Each line names a file of your team\'s and the filters in it that declare no `type`. Add one to each: `type: \'text\'` for a word, a name or an id, `\'number\'` for a figure, `\'date\'` for a calendar day written `YYYY-MM-DD`, and `\'boolean\'` for yes or no. A condition whose value is another type is refused before anything is read, which is what the declaration is for; `\'text\'` is the right default and what the sample\'s own filters take. Read "Prepared queries" in `references/agents.md`, then run the project\'s `test:t1`.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'kept-file-lacks-export',
    since: '0.39.2',
    // Every upgrade rechecks it: a kept file that still lacks an export a managed file imports is still broken, and one
    // that has caught up reports nothing.
    recurring: true,
    applies: keptFilesMissingExport,
    summary: 'A file the team kept does not export a name a managed file of this release imports from it, so the project\'s type check fails on it and no update could make that change for the team.',
    instructions: 'Each line names a file of your team\'s, the name it lacks, and the managed file that imports it. Take the release\'s copy of that file with `npx zz-meridian@<the version you are updating to> create <scratch folder> --no-install` and bring the export over, writing it yourself from that copy when the rest of the file is yours; or, when the file no longer differs from the release\'s in any way you want to keep, remove it from `.meridian/keep.json` and the update writes the release\'s copy. Then run the project\'s `test:t1`, which is what names this in the first place.',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'view-tool-page-explore',
    since: '0.16.0',
    applies: (root) => matching(root, (_, src) => viewToolCalls(src).some((k) => !k.has('...') && !(k.has('page') && k.has('explore')))),
    summary: 'Every view tool names the page it renders and its prepared query: `page` and `explore` on `defineViewTool`.',
    instructions: 'Read "Prepared queries" in references/agents.md. Add to each `defineViewTool` call in the files listed here `page`, the console route of the page the view renders (a rail destination\'s `href` in `nav`, or a detail page\'s route with its segment, such as `/customers/[id]`), and `explore`, its prepared query (`PreparedQuery` in `src/lib/explore.ts`), declared beside the view as the sample\'s are in `src/views/<view>-explore.ts`. `ViewTool` in `src/lib/shared-context.ts` requires both, so a tool without them fails the type check. A project that kept the sample\'s view tools brings `src/views/tools.ts` and the `src/views/*-explore.ts` files over from the release. Once a tool names its page, the checks ask that page\'s specification what the agent does there (`agent-does-here-section`).',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'agent-does-here-section',
    since: '0.16.0',
    applies: viewToolPagesWithoutAgentDoes,
    summary: 'The specification of a page a view tool renders says what the agent does there.',
    instructions: 'Read "Prepared queries" in references/agents.md. Under `## Agents` in the README.md of each page a view tool\'s `page` names, add `### What the agent does here`: a line `Protagonist: <the card\'s name>.`, then at least three questions a person on the page asks that its context does not answer alone, each `- "<question>" — <what the prepared query is asked>`, and mark that card on the page with `data-protagonist="<name>"`. `scripts/check.ts` fails the checks on such a page without the part. While a view tool names no page yet (`view-tool-page-explore`), every console page specification without the part is listed: one that no tool comes to name needs nothing.',
    checks: ['test:t1'],
  },
  {
    id: 'sample-pages-renamed',
    since: '0.16.0',
    applies: renamedSampleFiles,
    summary: 'The project holds the sample\'s pages and views under their 0.15.0 names: Overview is Home, Analytics is Usage at `/usage` and Operations is Services at `/services`.',
    instructions: 'The release renamed them with no redirect, and an update writes none of the team\'s pages, views or tests. Each file listed is one of them or names one: a page or a view, the view tools, `src/app.config.ts`\'s nav and the feature ids it names, the routes of `scripts/verify.config.ts`, or a shipped test that expects them. A project that kept the sample\'s pages as they were brings the release\'s over: `app/(dashboard)/` and `app/embed/`, `src/views/`, `src/data/`, `src/lib/assistant/` beside `prompt.ts`, `src/app.config.ts` with its own `app` kept, and each shipped test as the release has it; a file listed here that the release no longer has is deleted. A project that made the pages its own keeps its own names, makes the changes this release\'s other migrations list in them, and reads "not applicable" for the assistant walk-through\'s steps on Home and Now (`scripts/lib/sample.ts`).',
    checks: TEST_AND_BUILD,
  },
  {
    id: 'marker-measured-on-observe',
    since: '0.16.2',
    applies: railObserverNeverAnswers,
    summary: 'A test mounts the rail over a `ResizeObserver` whose `observe` answers nothing: the rail takes its first measurement from the observer now, where it took one by hand.',
    instructions: 'Bring `tests/rail-marker.test.tsx` over from the release as it has it. Since 0.16.2 `src/components/patterns/rail/index.tsx` reads no offset of its own — a rail mounts inside the tap that opens the phone drawer, and a read there lays the page out inside that tap — so the marker\'s first position is the one `observe` delivers, after the effect that called it. A test whose fake answers `observe` with an empty body expects the marker before any delivery and fails; the release\'s fake answers it with the callback, `observe() { for (const cb of observers) queueMicrotask(cb); }`, and reads the marker after that delivery. A test of your own that mounts the rail changes the same way.',
    checks: ['test:t1'],
  },
  {
    id: 'view-page-matched-as-next',
    since: '0.16.3',
    applies: (root) => {
      const paths = appFiles(root, 'api/assistant/route.ts').filter(({ src }) => /\bfunction onPage\s*\(/.test(src)).map(({ rel }) => rel);
      return paths.length > 0 ? paths : null;
    },
    summary: 'The assistant route finds the view of the page a person is on with `viewAt` from `src/lib/shared-context.ts`, which matches a catch-all `page` as Next.js does.',
    instructions: 'In `app/api/assistant/route.ts`, delete the local `onPage` and find the view with `viewAt` from `@/lib/shared-context` (`@meridian/lib/shared-context` in an adopted project): `const at = viewAt(viewTools, path); const view = at && views.includes(at) ? at : undefined;`, where `views` are the view tools the person may use. `onPage` matched a `[...name]` segment as one segment and a `[[...name]]` never, so a view whose `page` is a catch-all (`/docs/[...path]`) was handed its prepared query at one depth only. `viewAt` matches as Next.js does — `[...name]` one or more segments, `[[...name]]` zero or more — and where two views match one address it takes the one Next.js renders, before asking whether the person may use it, so a less specific view never stands in for the page.',
    checks: ['test:t1'],
  },
  {
    id: 'journey-moved',
    since: '0.16.3',
    applies: (root) => matching(root, (rel, src) => importsOf(rel, src).some(({ from, names, namespace }) => from === 'scripts/navigate' && (namespace !== null || names.some((n) => n !== 'workspaceHomes')))),
    summary: 'The navigation journey moved from `scripts/navigate.ts` to `scripts/lib/journey.ts`, which keeps every source file Meridian ships under 700 lines.',
    instructions: 'Bring `tests/navigate-start.test.ts` and `tests/navigate-menu-start.test.ts` over from the release as it has them. A file of your own that imports the journey — `startFor`, `journeyStart`, `journey`, `phoneBarRoutes`, `prepare`, `Fail` and the types `Device`, `Metric`, `Measured`, `Sample` and `NavConfig` — imports it from `scripts/lib/journey.ts` instead; `scripts/navigate.ts` keeps the command and `workspaceHomes` only. `liveRefresh` and `Condition` are removed with the 20-sample protocol in 0.41.0.',
    checks: ['test:t1'],
  },
  {
    id: 'today-in-timezone',
    since: '0.16.3',
    applies: (root) => matching(root, (rel, src) => (appPath(rel) === 'api/assistant/route.ts' || rel === 'src/data/metrics.ts') && /\bconst today = clock\(\)\.toISOString\(\)\.slice\(0, 10\)|\btoday: clock\(\)\.toISOString\(\)\.slice\(0, 10\)/.test(src)),
    summary: "Today is the day in `app.timezone` wherever a day is cut: `dayOf(clock())` from `src/lib/format-date.ts`, not the UTC date.",
    instructions: "Replace `clock().toISOString().slice(0, 10)` with `dayOf(clock())` (`dayOf` in `src/lib/format-date.ts`) in each file listed: the prepared query's `today` in `app/api/assistant/route.ts`, and `readDays`'s today in `src/data/metrics.ts`. The prompt has told the model today in `app.timezone` all along, while the prepared query and the page cut their periods at the UTC date, so east of UTC after local midnight (west of UTC in the evening) the model's today and its `7d` window's end were a day apart. A day row is kept under its day in `app.timezone`, so a file of your own that compares an instant's day with one — `now.slice(0, 10)`, `at.slice(0, 10)` — asks `dayOf` too. A product whose `app.timezone` is UTC sees no change. A project that kept the sample's views brings `src/views/now-parts.ts`, `src/views/revenue-parts.ts`, `src/views/customer-context.ts`, `src/views/customer.tsx` and `src/views/members.tsx` over from the release.",
    checks: ['test:t1'],
  },
  {
    id: 'no-data-mark',
    since: '0.19.0',
    applies: (root) => matching(root, (rel, src) => importsOf(rel, src).some(({ from }) => from === 'src/components/charts/column-chart') && /\.bg-fill-track['"]\)\)\.not\.toBeNull\(\)/.test(src)),
    summary: 'A Column chart\'s period with no data draws a dashed hairline on the baseline, where it drew a `fill-track` track the height of the scale.',
    instructions: 'Bring `tests/column-chart-no-data.test.tsx` over from the release as it has it. Since 0.19.0 `src/components/charts/column-chart/index.tsx` draws no column for a `null` period: its box has no height, a dashed hairline (`data-no-data-mark`) keeps the slot, and the word stands over it, because the track was the tallest mark on the chart. A test of your own that finds `.bg-fill-track` or `[data-track]` in a no-data column finds `[data-no-data-mark]` instead.',
    checks: ['test:t1'],
  },
  {
    id: 'table-grid',
    since: '0.26.0',
    applies: (root) => matching(root, (rel, src) => importsOf(rel, src).some(({ from }) => from === 'src/components/ui/table' || from === 'src/components/patterns/data-table') && (/@min-\[672px\]:min-w-64/.test(src) || /<TableCell\b[^>]*\bcolSpan\s*=/.test(src))),
    summary: 'A table is a grid since 0.26.0: its spare width sits in the gaps, a `grow` column\'s floor is 160px at every width, and a cell spans no columns.',
    instructions: 'Bring `tests/table-cut-cell.test.tsx` over from the release as it has it. Since 0.26.0 `src/components/ui/table/index.tsx` lays a table out as a grid whose rows are subgrids: every column is as wide as its content, the spare is shared equally between the gaps, and a `grow` column has a 160px floor at every width. Remove tests that pin the old or new utility-class strings rather than repinning them; check truncation, full-value access and the rendered responsive grid. A `TableCell` of your own with a `colSpan` takes one track of the grid, so it draws in the first column only: a row that should run the width of the table, such as an empty state, is drawn outside the table, or as a `DataTable` `empty`.',
    checks: ['test:t1'],
  },
  {
    id: 'four-layers',
    since: '0.28.0',
    applies: importsAMovedModule,
    summary: "The template's figures and sentences moved into `src/logic/`: thirty-eight modules left `src/views/` and `src/data/`.",
    instructions: `Read "The four layers" and "The path an existing product follows" in references/data-layers.md. Thirty-eight modules moved into the logic layer, and each import of one in your own \`src/views/\` producers and pages names the path it left: ${MOVED_LIST}. Rewrite each import to the path the module has now, or move your own module beside the work it does. Two symbols left a card of Meridian's, and both must be rewritten because the update replaces the card: \`afterStart\`, which the incident card exported, is \`@/logic/after-start\`, and \`summarise\`, which the status list re-exported, is \`@/logic/summarise\` (\`@meridian/logic/…\` in an adopted project, where \`@/\` is your own). Every other path your own files name is still there, so a project that imported neither symbol keeps building as it was. The six layer rules stay off until your own \`scripts/check.local.ts\` exports \`fourLayers = true\`; turn them on once your figures have moved, and the checks and the build are what show the work is done.`,
    checks: TEST_RELEASE,
  },
  {
    id: 'env-reset-before-each',
    since: '0.29.0',
    applies: (root) => matching(root, (rel, src) => /\.test\.[cm]?[jt]sx?$/.test(rel) && setsEnvInBeforeAll(src)),
    summary: '`tests/setup.ts` puts `process.env` back before every test, so a value a test file sets in `beforeAll` is gone when its first test runs.',
    instructions: "Since 0.29.0 the shipped `tests/setup.ts` restores the environment before each test, so a stub in one file can no longer reach the file beside it. A test file of your own that sets `process.env` (or calls `vi.stubEnv`) inside `beforeAll` loses the value before its first test, and fails with no reason given. In each file listed, keep the costly start (a fake backend, a server) in `beforeAll` and keep what it returns in a variable, then set the environment from it in a `beforeEach`: `beforeEach(() => { process.env.API_URL = started.base; })`.",
    checks: ['test:t1'],
  },
  {
    id: 'direct-query-escape',
    since: '0.30.0',
    applies: (root) => matching(root, (rel, src) => (appPath(rel) !== null || /^src\/(?:logic|views|lib)\//.test(rel)) && SOURCE.test(rel) && /\.query\s*\(/.test(src.replace(/\/\/[^\n]*/g, '')) && !/allow-no-direct-query:/.test(src)),
    summary: 'A direct `.query(` call is allowed only where the call states its own escape: `// allow-no-direct-query: <why>`, on that line.',
    instructions: 'Since 0.30.0 `node scripts/check.ts` reports every `.query(` call in `app/`, `src/app/`, `src/logic/`, `src/views/` and `src/lib/`, and keeps the run passing only where the call\'s own line carries the escape the check prints — `// allow-no-direct-query: read() cannot serve this — <why>`. Before this release the rule allowed five sites of the template\'s by line number, so a file of your own that read a collection directly passed as long as the call sat on one of those lines; that list is gone, because a comment added above a call moved it off the line and turned a passing project red for no reason. Read every file named above. Where the read has to be direct — a server action reading the record it is about to change, a streamed export, the sign-in resolving a person before an `AccessScope` exists — state the reason on that line in the form the check prints. Everywhere else, read through `read()`, `readAll()` or `aggregate()` from `@/data/read`, which ask the caller\'s grant.',
    checks: ['test:t1'],
  },
  {
    id: 'app-description',
    since: '0.30.0',
    applies: appDescriptionMissing,
    summary: 'The product describes itself in one sentence: `description` in the `app` object of `src/app.config.ts`.',
    instructions: 'The release\'s `app/layout.tsx` shows `app.description` as the document\'s description — the line a search engine and a link preview put under the name — where it used to write a sentence of the template\'s own. `src/app.config.ts` is yours and an update does not touch it, so the key is missing there until you add it. Add `description: \'<one sentence about your product>\',` to the `app` object beside `name`. A project that keeps its own `app/layout.tsx` needs the key all the same, because the layout a project brings over from the release reads it.',
    checks: ['test:t1'],
  },
  {
    id: 'live-stream-shutdown',
    since: '0.31.1',
    applies: liveStreamKeptOnStop,
    summary: 'The live stream ends every open stream when the server is told to stop, so tabs reconnect to the server that replaces it.',
    instructions: '`src/data/live-stream.ts` is yours, so an update does not touch it, and the copy you have never ends a stream. A server told to stop (`next start` on SIGTERM or SIGINT, as a deploy or a restart does) closes its port and waits for its open connections: the old process stays up holding every tab\'s stream while the new one serves the port, so no tab hears a change hint again and every change waits for its next safety poll. Bring the block that begins `Every stream still open` over from the release\'s `src/data/live-stream.ts` (the `open` set, `endLiveStreams` and `endOnShutdown`; `references/update.md` says where the release\'s version of a file is, and "The live starters" in `references/live.md` says what the block does), call `open.delete(close)` first in the stream\'s `close`, and `endOnShutdown(close)` after the stream listens for its abort. A project that serves its stream some other way ends its streams on the signal the same way.',
    checks: ['test:t1'],
  },
  {
    id: 'missing-routes',
    since: '0.32.0',
    applies: detailRoutesWithoutMissing,
    summary: 'A route that answers an error or draws the not-found screen fails every browser suite unless it is declared in missingRoutes.',
    instructions: 'The audit, the presses, the keyboard walk, the vitals and `scripts/shot.ts` now read what a route answered: one that answered an error status or draws the not-found screen (`[data-missing-page]`) was measured as that screen and not as the route, so it fails. In `scripts/verify.config.ts`, which is yours, move every entry of `detailRoutes` that names a record that does not exist (the sample\'s `/requests/req_missing` and `/customers/missing`) into a new `missingRoutes` list; each must be the not-found screen, and one that renders a page fails. A not-found screen of your own carries `data-missing-page` on its root, as `MissingPage` does: inside a streamed shell a missing record has already answered 200.',
    checks: ['test:release'],
  },
  {
    id: 'computed-series-slot',
    since: '0.32.0',
    applies: (root) => matching(root, (rel, src) => SOURCE.test(rel) && importsOf(rel, src).some(({ from }) => SLOT_CHARTS.includes(from)) && computesSlot(src)),
    summary: "A chart's `color` is a palette slot, `SeriesSlot` (1 to 6), where it took any number: a computed one fails the type check.",
    instructions: "Since 0.32.0 `ColumnPart`, a Composition bar's `Part`, `Sparkline` and a Trend chart's series take `color` as a `SeriesSlot`, `1 | 2 | 3 | 4 | 5 | 6` from `src/components/charts/scale.ts`, because a slot past six named a colour no theme defines and drew nothing. A file of your own that computes the slot (`color: i + 1`) fails `tsc` at `--finalize`. In each file listed, type the value as a `SeriesSlot` where it is computed, or fold the parts past the palette into one \"Other\" part, as the Composition bar does past six. A file that already types it so has nothing to change.",
    checks: ['test:t1'],
  },
  {
    id: 'use-size-callback-ref',
    since: '0.33.0',
    applies: (root) => matching(root, (rel, src) => SOURCE.test(rel) && importsOf(rel, src).some(({ from, names, locals }) => from === 'src/components/charts/use-size' && names.includes('useSize') && readsSizeRefCurrent(src, locals[names.indexOf('useSize')]!))),
    summary: '`useSize()` returns a callback ref, so its first value has no `.current`.',
    instructions: "`useSize` (`src/components/charts/use-size.ts`) returns a callback that measures the element it is attached to, whenever it is attached, so a team file that read the element through `.current` of the ref fails the type check. In each file listed, keep the element in a ref of your own and hand the `ref` prop one callback that does both: `const own = useRef<HTMLDivElement | null>(null); const [measure, size] = useSize<HTMLDivElement>(); const ref = useCallback((el: HTMLDivElement | null) => { own.current = el; return measure(el); }, [measure]);`, then read `own.current` where the file read the ref's.",
    checks: TEST_RELEASE,
  },
  {
    id: 'self-hosted-fonts',
    since: '0.34.0',
    applies: (root) => matching(root, (rel, src) => appPath(rel) !== null && SOURCE.test(rel) && /from\s+['"]next\/font\/google['"]/.test(src) && /--font-face-(?:sans|mono)/.test(src)),
    summary: "Meridian's face ships with the release as `src/styles/fonts/Sora-Variable.woff2`: a build loads it from there and fetches nothing from Google Fonts.",
    instructions: "Your `app/layout.tsx` is yours, so an update does not touch it, and yours hands the tokens their faces through `next/font/google`, which `next build` fetches from fonts.googleapis.com: with that host unreachable and no build cache, the build fails (`Build error occurred`). The update has delivered the one face the release ships, `src/styles/fonts/Sora-Variable.woff2`, with its licence. In the layout, replace the `next/font/google` import with `import { face } from '@/styles/face';` (`@meridian/styles/face` in an adopted project), take the sans face's call out and write `className={face.variable}` on the root element. There is no second face: remove the call that filled `--font-face-mono` and its class too. A layout that gives the tokens faces of its own from Google Fonts is the same case: ship the files and load them with `next/font/local`. It is done when the build passes and nothing under `app/` imports `next/font/google` for `--font-face-sans` or `--font-face-mono`.",
    checks: TEST_RELEASE,
  },
  {
    id: 'nav-item-fields',
    since: '0.36.0',
    applies: navItemWithoutFields,
    summary: "The rail reads a navigation item's `under` and `prefetch` directly: the `NavItem` type in `src/app.config.ts` declares both.",
    instructions: "`src/app.config.ts` is yours, so an update does not touch it, and the `NavItem` type in your copy lacks a field the release's rail and trail now read as a property of every item (until 0.36.0 they tested for it first). Add `prefetch?: true; under?: string` to the `NavItem` type, as the release's `src/app.config.ts` declares it: `under` names the `href` of the item a sub page is drawn under, and `prefetch: true` asks the rail to prefetch that item's page in full. Neither changes an item that does not set it. If your type already declares both, in a shape this check does not read whole, there is nothing to change.",
    checks: ['test:t1'],
  },
  {
    id: 'workspace-homes-moved',
    since: '0.36.0',
    applies: (root) => matching(root, (rel, src) => importsOf(rel, src).some(({ from, names, namespace }) => from === 'scripts/navigate' && (namespace !== null || names.includes('workspaceHomes')))),
    summary: '`workspaceHomes` moved from `scripts/navigate.ts` to `scripts/lib/journey.ts` and takes the arguments of the command it serves.',
    instructions: 'In each file listed, import `workspaceHomes` from `scripts/lib/journey.ts` and call it with the arguments of the command that reads `--homes`: `workspaceHomes(process.argv.slice(2))`. `scripts/navigate.ts` keeps the command only, so a namespace import of it no longer carries `workspaceHomes` either.',
    checks: ['test:t1'],
  },
  {
    id: 'proposal-approve-required',
    since: '0.37.0',
    applies: (root) => matching(root, (rel, src) => SOURCE.test(rel) && importsOf(rel, src).some(({ from }) => from === 'src/components/patterns/proposal') && tags(src, 'Proposal').some((t) => !/\bstate\s*=/.test(t) && !/\bonApprove\s*=/.test(t) && !/\{\s*\.\.\./.test(t))),
    summary: 'An uncontrolled `Proposal` requires `onApprove`: without it, Approve claimed Applied for a change nothing ran.',
    instructions: 'Since 0.37.0 `src/components/patterns/proposal/index.tsx` types `onApprove` as required when no `state` is passed, so a `<Proposal>` of your own without either fails `tsc` at `--finalize`. In each file listed, pass the function that runs the change as `onApprove`, or pass `state` and own the card\'s states yourself. A card that only shows a change it cannot run is not a proposal: show it in a Card instead.',
    checks: ['test:t1'],
  },
  {
    id: 'open-command-moved',
    since: '0.37.0',
    applies: (root) => matching(root, (rel, src) => SOURCE.test(rel) && importsOf(rel, src).some(({ from, names }) => from === 'src/components/patterns/command-palette' && names.some((n) => n === 'openCommand' || n === 'usePaletteKey'))),
    summary: '`openCommand` and `usePaletteKey` moved to `src/components/patterns/command-palette/open.ts`, so the palette can be a chunk of its own.',
    instructions: 'Since 0.37.0 the Command palette loads with `next/dynamic` and is in no page\'s first load, so the two things a page needs before it opens, `openCommand` and `usePaletteKey`, live in `src/components/patterns/command-palette/open.ts` and the palette\'s own file no longer exports them. In each file listed, import them from `@/components/patterns/command-palette/open`. Mount the palette the way `src/views/console-chrome.tsx` does, through `dynamic()`, or importing it puts it back in every page\'s first load.',
    checks: ['test:t1'],
  },
  {
    id: 'button-danger-removed',
    since: '1.0.0',
    applies: dangerButtonOrColour,
    summary: "`Button` has no `danger` variant any more: the button that confirms an act that cannot be undone is `primary`, drawn in the pigment. The variant's class, `btn-danger`, and its two colours, `critical-fill` and `on-critical`, left the look with it.",
    instructions: 'Since 1.0.0 `src/components/ui/button/index.tsx` has no `danger` variant, so a `<Button variant="danger">` of your own fails the type check. In each file listed, write `variant="primary"`. An act that cannot be undone is asked in a dialog, and the dialog\'s button that does it is the primary one, drawn in the pigment: where the old button acted on its first press, put that question in front of it. The class `btn-danger` is gone too: an element of yours that writes it itself, such as a link drawn as a button, keeps its size and loses its ground, and no type check or build says so. In each file listed that does, write `btn-primary` in its place; where a stylesheet of your own defines `.btn-danger`, leave it. The variant\'s fill and label, `critical-fill` and `on-critical`, left the look\'s list, the token files and the stylesheets with it: a script or a stylesheet of yours that still reads either, as a custom property (`var(--critical-fill)`) or in a utility (`bg-critical-fill`, `text-on-critical`), stops painting that colour, and no type check or build says so. In each file listed that does, read `pigment` in place of `critical-fill` and `on-pigment` in place of `on-critical`, in the same form (`var(--pigment)`, `bg-pigment`, `text-on-pigment`). The status colours `critical`, `critical-ink` and `critical-tint` stay: leave them where they are. It is done when `test:t1` passes its type check, no `Button` of yours names `danger`, no element is left with a `btn-danger` that nothing defines, and no file of yours reads `critical-fill` or `on-critical`.',
    checks: ['test:t1'],
  },
  {
    id: 'records-skeleton-filters-removed',
    since: '1.0.0',
    applies: (root) => tagsGiven(root, 'src/components/templates/records', 'RecordsSkeleton', (attrs) => attrs.has('filters')),
    summary: "`RecordsSkeleton` no longer takes `filters`: its skeleton has no filter row.",
    instructions: 'Since 1.0.0 `src/components/templates/records/index.tsx` draws no filter row while it loads, so `RecordsSkeleton` has no `filters` prop and passing it fails the type check. In each file listed, remove the `filters` attribute from `RecordsSkeleton`. `TableSkeleton` still takes `filters`: leave it where it is. It is done when `test:t1` passes its type check.',
    checks: ['test:t1'],
  },
  {
    id: 'key-value-columns-two-removed',
    since: '1.0.0',
    applies: (root) => tagsGiven(root, 'src/components/ui/key-value', 'KeyValue', (attrs) => /(?:^\{|[?:])\s*2\s*(?:\}$|:)/.test(attrs.get('columns') ?? '')),
    summary: "`KeyValue` draws one column or three: `columns={2}` is gone.",
    instructions: 'Since 1.0.0 `src/components/ui/key-value/index.tsx` types `columns` as `1 | 3`, so `columns={2}` fails the type check. In each file listed, leave `columns` out for one column, or write `columns={3}` on the `KeyValue` and take the list out of the `CardBody` around it: a three-column list pads itself, so inside a `CardBody` its facts stand a second inset in from the title of the card. It is done when `test:t1` passes its type check and the facts start on the same edge as the title.',
    checks: ['test:t1'],
  },
  {
    id: 'layout-face-and-ground',
    since: '1.0.0',
    applies: oldFaceOrGround,
    summary: "The release ships one face, `src/styles/fonts/Sora-Variable.woff2`, and has a new ground: a file of yours still names an old face or ground.",
    instructions: "The files listed are yours, so an update does not touch them, but the update removes `src/styles/fonts/Geist-Variable.woff2` and `src/styles/fonts/GeistMono-Variable.woff2`: a layout, a module it imports its faces from or a stylesheet that still loads either fails the build, which cannot find the file. The ground changed too, from `#EDF0F8` and `#090A0F`. In each file listed that loads a face, take the calls out and, in the layout, write `import { face } from '@/styles/face';` (`@meridian/styles/face` in an adopted project) with `className={face.variable}` on the root element: `src/styles/face.ts`, which the update delivers, loads the one face as `--font-face-sans`. In a stylesheet, remove the `@font-face` rules of both faces. In the layout, in `viewport.themeColor`, write `groundOf('light')` and `groundOf('dark')` for the two colours, with `import { groundOf } from '@/lib/ground';` (`src/lib/ground.ts`, which the update delivers; `@meridian/lib/ground` in an adopted project). A face of your own from Google Fonts in `--font-face-sans` or `--font-face-mono` is replaced the same way, or shipped as a file and loaded with `next/font/local`. It is done when the build passes and the browser's own bar is the colour of the page.",
    checks: TEST_RELEASE,
  },
  {
    id: 'shell-alerts-in-rail',
    since: '1.0.0',
    applies: shellWithoutAlerts,
    summary: "Under a mouse or trackpad the alerts bell now stands at the foot of the side bar, and your `AppShell` is not handed `alerts`, so no bell is drawn there.",
    instructions: "Since 1.0.0 the shell hides the top bar's tools under a pointer and draws the alerts bell at the foot of the side bar, and only when `AppShell` is handed `alerts`. Each file listed hands it `tools` only, so on a desktop the bell is drawn nowhere. In each file listed, pass `alerts={<ShellAlerts alerts={alerts} rail />}` beside `tools`. `src/views/shell-alerts.tsx` is yours too: give `ShellAlerts` a `rail?: boolean` prop and hand it down to `ShellTools`, through the fallback and the component that reads the alerts, as the release's copy of that file does. No type check, test or build says this is missing: it is done when you have looked at a console page on a desktop with a mouse and the bell is at the foot of the side bar.",
    checks: ['test:t1'],
  },
  {
    id: 'page-lead-removed',
    since: '1.0.0',
    applies: pageLeadKept,
    summary: "A page headed by a sentence draws no line under its title any more, and the room kept for that line is gone: `LeadRoom` is removed and `LoadingPage` no longer takes `lead`.",
    instructions: 'Since 1.0.0 `PageFrame` draws `description` only on a page headed by its name. A page headed by a sentence passes `name` beside it, and a `description` passed there is never drawn, so `src/components/patterns/page-loading/index.tsx` no longer exports `LeadRoom` and its `LoadingPage` has no `lead` prop: a file of yours that still uses either fails the type check. In each page listed, delete the `description` passed beside `name`, the function that computed it and the import of `LeadRoom`, with any other import only that function read. In each loading state listed, delete `lead` from `LoadingPage`. A page headed by its name keeps its `description`. A page of yours that passes `description` beside `name` and never used `LeadRoom` is not listed and still compiles, but its line is no longer drawn: if a person needs what it said, give it a place on the page. A workspace\'s `audience`, which only that line read, is no longer in the type either: it breaks nothing where your `src/app.config.ts` keeps it, and may be deleted with every read of it. It is done when `test:t1` passes its type check.',
    checks: ['test:t1'],
  },
  {
    id: 'record-beside-removed',
    since: '1.0.0',
    applies: recordBesideKept,
    summary: "`record` no longer takes `beside`: the line it returns always ends with the record's figure.",
    instructions: 'Since 1.0.0 `record` in `src/lib/facts.ts` has no `beside` option, so a call of yours that passes it fails the type check. The option left the figure out of the line, for a record stated under the figure it is about; the release\'s pages say such a record in their own words instead. In each file listed, delete `beside` from the call. The line `record` returns then ends with the figure (`The highest 30 days of revenue yet: $1.2M`): where your page draws that line beside the same figure, as a Featured metric\'s `finding` does, write the line in that file, as the release\'s copy of `src/logic/revenue-context.ts` does (`The highest 30 days yet`), and keep `record` for whether there is a record and for its `run`. It is done when `test:t1` passes its type check and no card states one figure twice.',
    checks: ['test:t1'],
  },
  {
    id: 'tiles-band-draws-no-finding',
    since: '1.0.1',
    applies: tilesBandLosesParts,
    summary: 'A band of tiles (`<Row split="tiles">`) draws each tile\'s name, figure and one line: a `finding` or a sparkline (`points`) passed to a `MetricTile` in it is no longer drawn.',
    instructions: 'Since 1.0.0 a band is one card of cells, and a cell is a name, a figure and one line: `src/styles/base.css` hides a tile\'s `finding`, with the control that points at its day, and its sparkline there, at every width. A page of yours that passes either to a `MetricTile` inside `<Row split="tiles">` loses it, and no type check, test or build says so. In each file listed, find the tiles that stand in the band and decide for each what must still be read. Put words that must be read in the tile\'s one line, `note`, which is drawn when the tile has no `delta`, and delete the `finding`; or move the tile out of the band, into a `Row` with any other `split` (`full`, `1/2`, `thirds`, `2/3` or `1/3`), where it is a card of its own and is drawn whole. `points` passed to a tile in a band draws nothing at rest: keep it where the page has a `Meridian` and the figure should follow the day pointed at, and delete it otherwise. A tile of the same file that stands outside the band needs nothing. It is done when you have looked at the page and every warning it used to state is still on it.',
    checks: ['test:t1'],
  },
  {
    id: 'shimmer-class-removed',
    since: '1.0.1',
    applies: (root) => matching(root, (_, src) => writesClass(src, 'shimmer')),
    summary: 'The class `shimmer` is gone: a loading state is still, and an element that writes the class draws nothing.',
    instructions: 'Since 1.0.0 a card or a line that is on its way is drawn still, and `src/styles/motion.css` no longer has the class `shimmer`, which painted a grey band and swept a light over it. An element of yours that writes the class keeps its size and draws nothing, and no type check, test or build says so. In each file listed, draw the loading state from the release\'s parts: a card that is on its way is a still card, `NotYet` from `src/components/patterns/page-loading`, at the height the card will have (`h` under a pointer, `hp` on a phone), and a line inside a card is a `Skeleton` from `src/components/ui/skeleton` with the size the element had. Where a stylesheet of your own defines `.shimmer`, or the word is not a class, there is nothing to change. It is done when no element is left with a `shimmer` that nothing defines.',
    checks: ['test:t1'],
  },
  {
    id: 'layout-face-module',
    since: '1.10.0',
    applies: faceLoadedByHand,
    summary: 'The typeface is part of the look: `src/styles/face.ts` loads it, and a file of yours still loads it by itself.',
    instructions: "Since 1.10.0 the look says its typeface in `src/styles/face.ts`, a managed file that hands it to the tokens as `--font-face-sans`. The files listed hand the tokens a typeface themselves, or load `src/styles/fonts/Sora-Variable.woff2` by its path. Nothing breaks while the project wears Meridian's own look; when it wears a brand (`zz-meridian brand --look`), that file goes with the look it belongs to and the build cannot find it. In the layout, delete the `localFont` or `next/font/google` call that sets `--font-face-sans` and its import, add `import { face } from '@/styles/face';` (`@meridian/styles/face` in an adopted project), and write `className={face.variable}` on `<html>` in place of the class it had. A module of yours that only made that call is deleted. A stylesheet's `@font-face` for that file is removed. A typeface of your own is a choice you may keep: leave the call and answer `not-applicable` with that reason, and know that the look's widths are then measured on another face; to have it in the look, learn your brand with `--font` and wear it. It is done when `test:t1` passes, the build passes and the words are drawn in the same typeface as before.",
    checks: TEST_RELEASE,
  },
  {
    id: 'corners-computed',
    since: '1.10.0',
    applies: (root) => sheetsWhere(root, (css) => /--radius-(?:xs|sm|md|lg|xl)\s*:/.test(css)),
    summary: 'A look says three corners, `--radius-control`, `--radius-card` and `--radius-tag`, and the five sizes `--radius-xs` to `--radius-xl` are worked out from them: a stylesheet of yours still sets one of the five.',
    instructions: 'Since 1.10.0 `--radius-xs`, `--radius-sm`, `--radius-md`, `--radius-lg` and `--radius-xl` are computed, so that a corner always fits the one around it: `--radius-md` is `--radius-control`, `--radius-lg` is `--radius-card`, `--radius-sm` is two pixels under the control, `--radius-xs` is half of it, at most 6px, and `--radius-xl` is one and a half times the card under a finger. A stylesheet that sets one of the five still moves the parts that read that size and leaves the others, so a card and the control in it no longer agree, and no type check, test or build says so. In each file listed, set `--radius-control` where it set `--radius-md`, `--radius-sm` or `--radius-xs`, and `--radius-card` where it set `--radius-lg` or `--radius-xl`; set `--radius-tag` for the corner of a badge. Where the five belong to components of your own that read nothing of Meridian, give them names of their own. It is done when no stylesheet of yours sets one of the five, and you have looked at a card, a field, a button and a dialog.',
    checks: ['test:t1'],
  },
  {
    id: 'main-button-from-pigment',
    since: '1.10.0',
    applies: (root) => sheetsWhere(root, (css) => /--accent-fill\s*:/.test(css) && !/--pigment\s*:/.test(css)),
    summary: 'The main button takes the colour it has under the pointer from `--pigment`: a stylesheet of yours sets `--accent-fill` and leaves `--pigment` as it was.',
    instructions: "Since 1.10.0 a main button is `--pigment`, and under the pointer `--pigment-hover`, which is worked out from it. Before, the fill was `--accent-fill` and the pointer darkened whatever that was. A stylesheet that sets `--accent-fill` alone still colours the button at rest, and under the pointer the button turns to the look's own colour; no type check, test or build says so. In each file listed, set `--pigment` to the colour in the same rules and delete `--accent-fill`, which follows it; `--on-fill` stays the words on the button. The Tile is drawn in `--pigment` too: where it should not take the colour, set `--tile` and `--on-tile`. It is done when a main button keeps its colour, one step darker, under the pointer in both themes.",
    checks: ['test:t1'],
  },
];

/** 0.32.0: a verify configuration that lists detail routes and declares no routes meant to be missing. */
function detailRoutesWithoutMissing(root: string): string[] | null {
  const rel = 'scripts/verify.config.ts';
  const body = text(root, rel);
  return body !== null && /\bdetailRoutes\s*:\s*\[\s*'/.test(body) && !/\bmissingRoutes\s*:/.test(body) ? [rel] : null;
}

/** 0.31.1: a live stream starter that does not end its streams when the server is told to stop. */
function liveStreamKeptOnStop(root: string): string[] | null {
  const rel = 'src/data/live-stream.ts';
  const body = text(root, rel);
  return body !== null && /export function liveStream\b/.test(body) && !/endLiveStreamsOnSignal/.test(body) ? [rel] : null;
}

/** The `app` object of a project's configuration, as `src/app.config.ts` writes it. */
const APP_OBJECT = /^export const app = \{[\s\S]*?^\} as const;$/m;

/** 0.30.0: the release's layout reads `app.description`, and a project's own configuration has no such key. */
function appDescriptionMissing(root: string): string[] | null {
  const rel = 'src/app.config.ts';
  const body = text(root, rel);
  if (body === null) return null;
  const object = APP_OBJECT.exec(body)?.[0];
  return object && !/\bdescription\s*:/.test(object) ? [rel] : null;
}

/** 0.36.0: a configuration whose `NavItem` type lacks the `under` or `prefetch` field the rail reads. */
function navItemWithoutFields(root: string): string[] | null {
  const rel = 'src/app.config.ts';
  const body = text(root, rel);
  const type = body === null ? undefined : navItemType(body);
  // The release's own `NavItem` is the contract's (`src/lib/app-contract.ts`), which declares both fields.
  return type && !/=\s*ContractNavItem\b/.test(type) && !(/\bunder\?:/.test(type) && /\bprefetch\?:/.test(type)) ? [rel] : null;
}

/**
 * A configuration's own `NavItem` as written, comments blanked: its declaration's line, and when that line does not end
 * the statement with a `;`, every line after it that is blank, indented, or opens with a closing bracket or an operator
 * that continues it (`}`, `]`, `)`, `>`, `|`, `&`, `?`, `:`), up to the first that starts at the margin with anything
 * else. The type is read whether it is exported or not: one local to the module still types the items of an exported
 * `NavGroup`, so the rail reads its fields all the same (#103). A declaration inside a comment is not the type unless it
 * is the only one. Undefined when there is none. No type is parsed: a shape this cuts short is reported rather than
 * passed, since a migration line with nothing to do costs a look, and a missed one is the type error with no line it
 * exists to prevent.
 */
function navItemType(body: string): string | undefined {
  const declaration = /^(?:export\s+)?(?:interface|type)\s+NavItem\b/m;
  // A regular expression is not told from a comment here, so one that opens `/*` can blank the type: then the raw text.
  const m = declaration.exec(uncommented(body)) ?? declaration.exec(body);
  if (!m) return undefined;
  const lines = body.slice(m.index).split('\n');
  let n = 1;
  if (!/;\s*$/.test(uncommented(lines[0]!))) while (n < lines.length && /^(?:$|[\s}\])>|&?:])/.test(lines[n]!)) n++;
  return uncommented(lines.slice(0, n).join('\n'));
}

/** `src` with every comment blanked to spaces and its strings kept, so a commented-out field is not read as one. */
function uncommented(src: string): string {
  let out = '';
  for (let i = 0; i < src.length;) {
    const past = skipLiteral(src, i);
    if (past === i) { out += src[i++]; continue; }
    out += src[i] === '/' ? src.slice(i, past).replace(/[^\n]/g, ' ') : src.slice(i, past);
    i = past;
  }
  return out;
}

/**
 * A test of the rail that stands over a fake `ResizeObserver` answering `observe` with nothing (0.16.2). The lookbehind
 * keeps `unobserve() {}` out of it: a fake that answers the callback and also stubs `unobserve` is the release's own
 * shape, and the one thing to bring over.
 */
function railObserverNeverAnswers(root: string): string[] | null {
  return matching(root, (rel, src) => /\.(?:test|spec)\.tsx?$/.test(rel) && /\bRail\b/.test(src) && /\bResizeObserver\b/.test(src) && /(?<![\w$.])observe\s*\(\s*\)\s*\{\s*\}/.test(src));
}

/** The team's files that import an export a release removed from a managed module, by name or through a namespace. */
function removedExportReaders(root: string): string[] | null {
  const removed: Record<string, string[]> = { 'src/lib/insight': ['deviations', 'largest', 'runs', 'weekendRatio'], 'src/lib/collection': ['queryInput'], 'src/lib/facts': ['inBand', 'steady', 'DayService'] };
  return matching(root, (rel, src) => importsOf(rel, src).some(({ from, names, namespace }) => {
    const gone = removed[from] ?? [];
    return names.some((n) => gone.includes(n)) || (namespace !== null && gone.some((g) => new RegExp(`(?<![\\w$.])${namespace.replace(/\$/g, '\\$')}\\.${g}\\b`).test(src)));
  }));
}

/** The names a module exports, as `importsOf` names them: a declaration, or a name in an `export { … }` list. */
function exportedNames(src: string): Set<string> {
  const out = new Set<string>();
  for (const m of src.matchAll(/^[ \t]*export\s+(?:default\s+)?(?:declare\s+)?(?:async\s+)?(?:function|const|let|var|class|type|interface|enum)\s+([\w$]+)/gm)) out.add(m[1]!);
  for (const m of src.matchAll(/^[ \t]*export\s*\{([^}]*)\}/gm)) {
    for (const part of m[1]!.split(',')) {
      const name = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/).at(-1)?.trim();
      if (name) out.add(name);
    }
  }
  return out;
}

/** The index just past the `}` closing the `{` at `open`, or -1 when it never closes; strings and comments are skipped. */
function closeBrace(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const skipped = skipLiteral(src, i);
    if (skipped !== i) { i = skipped - 1; continue; }
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return i + 1;
  }
  return -1;
}

/** Each filter a `filters: { … }` block declares without a `type`, which this release requires of every one. */
function filtersWithoutType(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/\bfilters\s*:\s*\{/g)) {
    const open = m.index! + m[0].length - 1;
    const end = closeBrace(src, open);
    if (end < 0) continue;
    const block = src.slice(open + 1, end - 1);
    for (const f of block.matchAll(/([\w$]+)\s*:\s*\{/g)) {
      const at = f.index! + f[0].length - 1;
      const fEnd = closeBrace(block, at);
      if (fEnd < 0) continue;
      if (!/\btype\s*:/.test(block.slice(at, fEnd))) out.push(f[1]!);
    }
  }
  return out;
}

/**
 * A prepared query filter that declares no `type`. The release requires one on every filter, so a project's type check
 * fails with `TS2741` in each file that declares a source, and nothing else names them.
 */
function exploreFiltersWithoutType(root: string): string[] | null {
  const hits = new Set<string>();
  for (const { rel, src } of teamSources(root)) {
    if (!rel.startsWith('src/')) continue;
    const names = filtersWithoutType(src);
    if (names.length) hits.add(`${rel}: ${names.join(', ')} declare${names.length === 1 ? 's' : ''} no \`type\``);
  }
  return hits.size ? [...hits].sort() : null;
}

/**
 * A managed file that imports a name the project's own kept copy of that file does not export. The managed code arrives
 * with the release; a file the team kept stays as the team wrote it, so a release that starts importing a name from one
 * fails the project's type check with nothing in MERGE.md naming it. 0.39.2's `src/lib/collection.ts` began importing
 * `dayOfValue` from `src/lib/format-date.ts`, which a dashboard had kept.
 */
function keptFilesMissingExport(root: string): string[] | null {
  const rawKeep = text(root, '.meridian/keep.json');
  const rawManifest = text(root, '.meridian/manifest.json');
  if (rawKeep === null || rawManifest === null) return null;
  let kept: { path: string }[];
  let managed: string[];
  try {
    kept = parseKeep(rawKeep);
    managed = Object.keys(parseManifest(rawManifest).files);
  } catch { return null; }
  // `importsOf` names a target without its extension, so a kept file is held by that form and reported by its own path.
  const keptSource = new Map<string, { path: string; src: string }>();
  for (const e of kept) {
    const src = text(root, e.path);
    if (src !== null) keptSource.set(e.path.replace(/\.[mc]?[jt]sx?$/, ''), { path: e.path, src });
  }
  if (!keptSource.size) return null;
  const hits = new Set<string>();
  for (const rel of managed) {
    if (!/\.tsx?$/.test(rel)) continue;
    const src = text(root, rel);
    if (src === null) continue;
    for (const { from, names } of importsOf(rel, src)) {
      const have = keptSource.get(from);
      if (have === undefined) continue;
      const exported = exportedNames(have.src);
      for (const name of names) if (!exported.has(name)) hits.add(`${have.path}: kept, and it exports no \`${name}\`, which \`${rel}\` imports`);
    }
  }
  return hits.size ? [...hits].sort() : null;
}

/**
 * The specifications of the pages the view tools render, as the checks read them from 0.16.0, that lack "What the agent
 * does here". The registry is `src/views/tools.ts`, and a tool may be defined in any module under `src/` it imports, as
 * the checks read them since 0.17.0, so every `src/` module is read. While a tool names no page, the checks cannot tell its
 * page, and neither can this: every console page specification without the part is listed then.
 */
function viewToolPagesWithoutAgentDoes(root: string): string[] | null {
  if (text(root, 'src/views/tools.ts') === null) return null;
  const calls = teamSources(root).filter((f) => f.rel.startsWith('src/')).flatMap((f) => viewToolCalls(f.src)).filter((k) => !k.has('...'));
  if (calls.length === 0) return null;
  const pages = new Set(calls.map((k) => k.get('page')).filter((p): p is string => typeof p === 'string'));
  const unnamed = calls.some((k) => !k.has('page'));
  const app = fs.existsSync(path.join(root, 'app')) ? 'app' : 'src/app';
  const specs: string[] = [];
  walk(root, app, specs, /^README\.md$/);
  const hits = specs.filter((rel) => {
    const rest = rel.slice(app.length + 1);
    if (!/^\([^/)]+\)\//.test(rest)) return false;
    const route = `/${path.posix.dirname(rest).split('/').filter((s) => !/^\(.*\)$/.test(s)).join('/')}`;
    return (unnamed || pages.has(route)) && !/^## Agents$(?:\n(?!## ).*)*\n### What the agent does here$/m.test(text(root, rel) ?? '');
  });
  return hits.length > 0 ? hits : null;
}

/**
 * The sample's pages and views under the names 0.16.0 replaced, and every file of the team's that names one: an import
 * of one of their modules, a feature id or view tool of theirs, the walk-through's surfaces as they were, and the
 * verify config's routes for them. Only a project that still holds one of the sample's old files is read, so a page of
 * a product's own at the same address, or a feature of its own of the same name, is never taken for the sample's. The
 * names are put together from their parts: the repository holds them out of everything but its history.
 */
function renamedSampleFiles(root: string): string[] | null {
  const old = ['overview', 'analytics', 'health'];
  const modules = new Set([...old.flatMap((n) => [`src/views/${n}`, `src/views/${n}-context`]), `src/data/${old[1]}`]);
  const group = `(${old[0]})`;
  const named = new RegExp(`\\b(?:FEATURES\\.|view_)(?:${old.join('|')})\\b`);
  const isOld = (rel: string) => modules.has(rel.replace(/\.[mc]?[jt]sx?$/, '')) || (appPath(rel) !== null && rel.split('/').includes(group));
  const sources = teamSources(root);
  if (!sources.some((f) => isOld(f.rel))) return null;
  const seeds = sources.filter(({ rel, src }) => isOld(rel)
    || importsOf(rel, src).some((i) => modules.has(i.from))
    || named.test(src)
    || (/\bsampleSurfaces\b/.test(src) && new RegExp(`\\b${old[0]}\\s*:|\\.${old[0]}\\b`).test(src))).map((f) => f.rel);
  // A page or an embed view of the sample's goes with its folder: its loading state and its specification name nothing
  // of the old, and are as much the sample's. A file that imports one of the old files, such as a test that renders the
  // page, names it too; a file that only names one, such as the configuration, is not itself the old.
  const oldFiles = new Set(sources.map((f) => f.rel).filter(isOld));
  const pages = sources.filter(({ rel, src }) => appPath(rel) !== null && /^(?:page|view)\.tsx?$/.test(base(rel)) && (isOld(rel) || importsOf(rel, src).some((i) => modules.has(i.from))));
  for (const { rel } of pages) {
    const dir = path.posix.dirname(rel);
    try {
      for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) if (e.isFile()) oldFiles.add(`${dir}/${e.name}`);
    } catch { /* gone since it was read */ }
  }
  const oldPaths = new Set([...oldFiles].map((r) => r.replace(/\.[mc]?[jt]sx?$/, '')));
  const found = new Set([...seeds, ...oldFiles]);
  for (const { rel, src } of sources) if (importsOf(rel, src).some((i) => oldPaths.has(i.from))) found.add(rel);
  const hits = [...found].sort();
  const verifyConfig = 'scripts/verify.config.ts';
  const routes = new RegExp(`'/(?:${old[1]}|${old[2]})'|title:\\s*'(?:Overview|Analytics|Operations)'`);
  if (routes.test(text(root, verifyConfig) ?? '')) hits.push(verifyConfig);
  return hits;
}

/** The project's configuration, when it does not yet say what an address a person may not open draws (0.16.0). */
function refusalUndeclared(root: string): string[] | null {
  const rel = 'src/app.config.ts';
  const body = text(root, rel);
  if (body === null) return null;
  return /^export const refusal\b/m.test(body) ? null : [rel];
}

/** The nav item objects of a nav array, by brace: an object naming an `href` of its own, however many lines it is over. Braces inside a quoted value are not braces. */
function navItemObjects(nav: string): string[] {
  const found: string[] = [];
  const open: number[] = [];
  let quote: string | null = null;
  for (let i = 0; i < nav.length; i++) {
    const ch = nav[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    else if (ch === '{') open.push(i);
    else if (ch === '}') {
      const start = open.pop();
      if (start === undefined) continue;
      const inner = nav.slice(start + 1, i);
      // What is left once the objects inside it are taken out: a group's `href`s are all in its items, so a group has
      // none of its own left and is not an item.
      if (/\bhref\s*:/.test(inner.replace(/\{[^{}]*\}/g, ''))) found.push(inner);
    }
  }
  return found;
}

/** The chart cards whose `color` is a `SeriesSlot` since 0.32.0. */
const SLOT_CHARTS = ['src/components/charts/column-chart', 'src/components/charts/column-chart/grouped', 'src/components/charts/composition-bar', 'src/components/charts/sparkline', 'src/components/charts/trend-chart'];

/**
 * Whether a file computes a chart colour by arithmetic (`color: i + 1`) without typing it `SeriesSlot`: the shape the
 * 0.32.0 narrowing fails. A slot held in a variable typed `number` is not read; a named colour or a literal slot passes.
 */
function computesSlot(src: string): boolean {
  return [...src.matchAll(/\bcolor\s*(?::|=\s*\{)([^,}\n]*)/g)].some((m) => /[-+*%]\s*\d|\d\s*[-+*%]/.test(m[1]!) && !/\bas\s+SeriesSlot\b/.test(m[1]!));
}

/**
 * Whether a test file sets the environment inside a `beforeAll`: the hook's own parentheses, read by their nesting, hold
 * an assignment to `process.env` or a `vi.stubEnv` call. Strings are not told from code; a missed shape is a test
 * that fails at `--finalize`, a false one a line to read.
 */
function setsEnvInBeforeAll(src: string): boolean {
  for (const m of src.matchAll(/\bbeforeAll\s*\(/g)) {
    let depth = 1;
    let i = m.index! + m[0].length;
    for (; i < src.length && depth > 0; i++) depth += src[i] === '(' ? 1 : src[i] === ')' ? -1 : 0;
    if (/\bprocess\.env(?:\.\w+|\[[^\]]+\])\s*=(?!=)|\bvi\.stubEnv\s*\(/.test(src.slice(m.index!, i))) return true;
  }
  return false;
}

/** The project's own nav, with any item still missing the `needs` that 0.13.0 requires of it. */
function navItemsWithoutNeeds(root: string): string[] | null {
  const rel = 'src/app.config.ts';
  const body = text(root, rel);
  if (body === null) return null;
  const nav = /export const nav\b[^=]*=\s*\[([\s\S]*?)\n\];/.exec(body)?.[1];
  if (nav === undefined) return null;
  // The item is the object naming its `href`, read by its braces rather than by its line: a team that spreads an item
  // over its keys put the `needs` two lines below the `href`, and a line-based read reported the migration for a file
  // with none of the old shape left in it. A group is not a destination and carries no `needs`: its own `href`s belong
  // to the items inside it, so an object whose braces hold only other objects is not read. Anything the file does
  // beyond that is the team's own shape, and none of it is read.
  const items = navItemObjects(nav);
  // A project of 0.12.3's vintage also declares `NavItem` itself, without the property: an item that names a `needs` its
  // own type does not have is the type error the checks print next, so the change is not done until the type carries it.
  const type = navItemType(body);
  return items.some((item) => !/\bneeds\s*:/.test(item)) || (type !== undefined && !/\bneeds\s*:/.test(type)) ? [rel] : null;
}

/**
 * The page specifications under a route group of the project's own, at the top of its app folder, that lack the part the
 * checks ask for there from 0.15.0. The template's `(dashboard)` is left out: the rule has covered it since 0.9.0.
 */
function ownGroupPagesWithoutAgentReads(root: string): string[] | null {
  const dirs: string[] = [];
  for (const app of APP_DIRS) {
    try { dirs.push(...fs.readdirSync(path.join(root, app), { withFileTypes: true }).filter((e) => e.isDirectory() && /^\(.+\)$/.test(e.name) && e.name !== '(dashboard)').map((e) => `${app}/${e.name}`)); } catch { /* no such folder */ }
  }
  return specsWithoutAgentReads(root, dirs);
}

/** The page specifications under the console and embed folders that lack the part the 0.9.0 check requires. */
function pagesWithoutAgentReads(root: string): string[] | null {
  return specsWithoutAgentReads(root, APP_DIRS.flatMap((app) => [`${app}/(dashboard)`, `${app}/embed`]));
}

/** The page specifications under `dirs` without `## Agents` and its `### What the agent reads`. */
function specsWithoutAgentReads(root: string, dirs: string[]): string[] | null {
  const files: string[] = [];
  for (const d of dirs) walk(root, d, files, /^README\.md$/);
  const hits = files.filter((rel) => !/^## Agents$(?:\n(?!## ).*)*\n### What the agent reads$/m.test(text(root, rel) ?? ''));
  return hits.length > 0 ? hits : null;
}

/** The registry entries that apply to a project moving from `source` to `target`, as journal migrations. */
export function releaseMigrations(root: string, source: string, target: string): Migration[] {
  if (!isNewer(target, source)) return [];
  const out: Migration[] = [];
  sources = new Map();
  try {
    for (const m of RELEASE_MIGRATIONS) {
      if (isNewer(m.since, target) || (!m.recurring && !isNewer(m.since, source))) continue;
      const paths = m.applies(root, source);
      if (paths) out.push({ id: m.id, summary: m.summary, paths, instructions: m.instructions, checks: m.checks });
    }
  } finally {
    sources = null;
  }
  return out;
}
