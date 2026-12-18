/**
 * What a change selects for `pnpm test:t1`, read from the working tree and the baseline commit.
 *
 * A document a test reads by name has no import edge, so the tests that name it are selected by `git grep` over
 * `tests/`. A deleted source file selects the files that imported it at the baseline commit, read from git, that still
 * exist, and every test naming it; one of those that still imports it is a Tier 1 failure naming both files. A changed
 * source file no test reaches runs the tests naming its path, and when there are none the run says
 * `no test reaches <files>` and goes on: only a change to a path every test may depend on runs the whole tier.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { importTarget, projectAliases } from './aliases.ts';

/** The empty tree: the base a repository without master and without a green run is compared against, so no baseline exists. */
export const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/** Paths whose change means any test may be affected: the lockfile and dependency manifest, the configurations every
 *  test runs under, the test setup, the Next request guard and the style pipeline. */
const WHOLE = [
  /^package\.json$/,
  /^(?:pnpm-lock\.yaml|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|bun\.lockb?)$/,
  /^tsconfig(?:\.[^/]+)?\.json$/,
  /^vitest\.(?:config|workspace)\.[^/]+$/,
  /^tests\/setup\.ts$/,
  /^next\.config\.[^/]+$/,
  /^postcss\.config\.[^/]+$/,
  /^proxy\.ts$/,
];

/** The path that decides the whole tier runs when changed, or null when the change can be selected narrower. */
export function wholeTierReason(file: string): string | null {
  return WHOLE.some((pattern) => pattern.test(file)) ? file : null;
}

const SOURCE = /\.(?:[cm]?[jt]sx?|css)$/;
const isSource = (file: string): boolean => SOURCE.test(file);
const isTestFile = (file: string): boolean => /\.test\.tsx?$/.test(file);

const git = (root: string, args: string[]): { ok: boolean; out: string } => {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout ?? '').trim() };
};

/** The tests under `tests/` that name a path, read from the tests themselves (a document a guard reads by name has no
 *  import edge). A name no test holds selects none. */
export function testsNamingIn(root: string, file: string): string[] {
  const r = git(root, ['grep', '-lF', '--', file, '--', 'tests']);
  return r.ok ? r.out.split('\n').filter((f) => isTestFile(f) && fs.existsSync(path.join(root, f))) : [];
}

/** Every module specifier a TypeScript, JavaScript or CSS source imports, exports from or requires. */
export function importSpecifiers(text: string): string[] {
  const out = new Set<string>();
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?(?:[^;'"`]*?\bfrom\s*)?['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/g,
  ];
  for (const pattern of patterns) for (const m of text.matchAll(pattern)) out.add(m[1]!);
  return [...out];
}

const EXTENSIONS = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts', '.json', '.css'];
const JS_EXT = /\.(?:jsx?|mjs|cjs)$/;

/** The project paths an import specifier may resolve to, in the order TypeScript tries extensions and index files. */
function resolutionCandidates(from: string, spec: string, aliases: [string, string][]): string[] | null {
  if (!spec.startsWith('.') && !aliases.some(([alias]) => spec.startsWith(alias))) return null;
  const base = importTarget(from, spec, aliases);
  if (base === null) return null;
  const roots = [...new Set([base, base.replace(JS_EXT, '')])];
  const out: string[] = [];
  for (const root of roots) {
    for (const ext of EXTENSIONS) out.push(root + ext);
    for (const ext of EXTENSIONS) out.push(`${root}/index${ext}`);
  }
  return out;
}

/** Whether an import specifier in `from` names `target`, trying the extensions and index files TypeScript resolves. */
export function resolvesTo(from: string, spec: string, aliases: [string, string][], target: string): boolean {
  return resolutionCandidates(from, spec, aliases)?.includes(target) ?? false;
}

/** The file on disk an import specifier actually resolves to now, or null when nothing it can name exists. */
function resolvesOnDisk(root: string, from: string, spec: string, aliases: [string, string][]): string | null {
  for (const candidate of resolutionCandidates(from, spec, aliases) ?? []) {
    try {
      if (fs.statSync(path.join(root, candidate)).isFile()) return candidate;
    } catch { /* absent */ }
  }
  return null;
}

function importers(root: string, entries: [string, string][], targets: string[], aliases: [string, string][]): Map<string, string[]> {
  const found = new Map<string, Set<string>>(targets.map((t) => [t, new Set<string>()]));
  for (const [file, text] of entries) {
    if (targets.includes(file)) continue;
    const specs = importSpecifiers(text);
    for (const target of targets) {
      if (specs.some((spec) => resolvesTo(file, spec, aliases, target))) found.get(target)!.add(file);
    }
  }
  return new Map([...found].map(([target, files]) => [target, [...files].sort()]));
}

function lsTree(root: string, ref: string): string[] {
  const r = spawnSync('git', ['ls-tree', '-r', '--name-only', '-z', ref], { cwd: root, encoding: 'utf8' });
  return r.status === 0 ? (r.stdout ?? '').split('\0').filter(Boolean) : [];
}

function blobs(root: string, ref: string, files: string[]): [string, string][] {
  if (!files.length) return [];
  const input = files.map((file) => `${ref}:${file}\n`).join('');
  const r = spawnSync('git', ['cat-file', '--batch'], { cwd: root, input, maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return [];
  const out: [string, string][] = [];
  const buf = r.stdout;
  let at = 0;
  for (const file of files) {
    const end = buf.indexOf(10, at);
    if (end < 0) break;
    const header = buf.subarray(at, end).toString('utf8');
    at = end + 1;
    if (header.endsWith(' missing')) continue;
    const size = Number(header.split(' ')[2]);
    if (!Number.isFinite(size) || size < 0) break;
    out.push([file, buf.subarray(at, at + size).toString('utf8')]);
    at += size + 1;
  }
  return out;
}

/** Files at the baseline commit that imported each target path, read from git. */
export function importersAtRef(root: string, ref: string, targets: string[], aliases: [string, string][] = projectAliases(root)): Map<string, string[]> {
  const files = lsTree(root, ref).filter(isSource);
  return importers(root, blobs(root, ref, files), targets, aliases);
}

/** Files in the working tree that still import each deleted target path: a specifier that names it and resolves to it
 *  or to no file on disk. A rename to another extension or an index file the specifier resolves to is not an import. */
export function importersOnDisk(root: string, targets: string[], aliases: [string, string][] = projectAliases(root)): Map<string, string[]> {
  const r = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8' });
  const files = r.status === 0 ? [...new Set((r.stdout ?? '').split('\0').filter((f) => f && isSource(f) && fs.existsSync(path.join(root, f)) && fs.statSync(path.join(root, f)).isFile()))].sort() : [];
  const found = new Map<string, Set<string>>(targets.map((t) => [t, new Set<string>()]));
  for (const file of files) {
    if (targets.includes(file)) continue;
    let text: string;
    try { text = fs.readFileSync(path.join(root, file), 'utf8'); } catch { continue; /* unreadable: not an importer we can prove */ }
    for (const spec of importSpecifiers(text)) {
      const existing = resolvesOnDisk(root, file, spec, aliases);
      for (const target of targets) {
        if (!resolvesTo(file, spec, aliases, target)) continue;
        if (existing === null || existing === target) found.get(target)!.add(file);
      }
    }
  }
  return new Map([...found].map(([target, files]) => [target, [...files].sort()]));
}

/** What deleted source files select: surviving baseline importers and tests naming the path, plus any surviving file
 *  that still imports it (a Tier 1 failure naming both). */
export function deletedSourceSelection(root: string, ref: string, deleted: string[]): { filters: string[]; failures: string[] } {
  const targets = deleted.filter(isSource);
  if (!targets.length) return { filters: [], failures: [] };
  const aliases = projectAliases(root);
  const filters = new Set<string>();
  const atRef = ref === EMPTY_TREE ? new Map<string, string[]>() : importersAtRef(root, ref, targets, aliases);
  for (const target of targets) {
    for (const file of atRef.get(target) ?? []) if (fs.existsSync(path.join(root, file))) filters.add(file);
    for (const test of testsNamingIn(root, target)) filters.add(test);
  }
  const failures: string[] = [];
  const now = importersOnDisk(root, targets, aliases);
  for (const target of targets) for (const file of now.get(target) ?? []) failures.push(`\`${file}\` still imports the deleted \`${target}\``);
  return { filters: [...filters].sort(), failures: failures.sort() };
}

export type Tier1Selection = {
  /** Why the whole tier runs, or null when this change can be selected narrower. */
  wholeTier: string | null;
  /** Paths for Vitest's `related`: changed files, tests naming them, and survivors of a deleted source file. */
  filters: string[];
  /** Tier 1 failures for a surviving file that still imports a deleted source file, naming both files. */
  failures: string[];
  /** Changed source files that are named if no selected test reaches them. */
  unreached: string[];
};

/** The Tier 1 selection for a change: whole-tier triggers, `related` filters and deleted-file findings. */
export function selectTier1(input: {
  root: string;
  ref: string;
  present: string[];
  deleted: string[];
  isCode: (file: string) => boolean;
  isTier2: (file: string) => boolean;
}): Tier1Selection {
  const { root, ref, present, deleted, isCode, isTier2 } = input;
  const deletedSources = deleted.filter((f) => isCode(f) && !isTestFile(f));
  const changedSources = present.filter((f) => isCode(f) && !isTestFile(f) && !isTier2(f));
  const filters = new Set<string>();
  for (const file of present) {
    if (isTestFile(file) || isCode(file)) filters.add(file);
    for (const test of testsNamingIn(root, file)) filters.add(test);
  }
  let wholeTier: string | null = null;
  if (ref === EMPTY_TREE) wholeTier = 'no baseline to select from';
  else {
    const deciding = [...present, ...deleted].find((file) => wholeTierReason(file) !== null);
    if (deciding) wholeTier = `${deciding} changes what any test may reach`;
  }
  const gone = deletedSourceSelection(root, ref, deletedSources);
  for (const file of gone.filters) filters.add(file);
  return {
    wholeTier,
    filters: [...filters].sort(),
    failures: gone.failures,
    unreached: [...changedSources, ...deletedSources].sort(),
  };
}

export type Tier1RunMode = 'skip' | 'whole' | 'related' | 'none';

/** Which Vitest run a selection calls for; a changed source no test reaches is `none`, never the whole tier. */
export function tier1RunMode(selection: Pick<Tier1Selection, 'wholeTier' | 'filters'>, skipTests: boolean): Tier1RunMode {
  if (skipTests) return 'skip';
  if (selection.wholeTier) return 'whole';
  return selection.filters.length ? 'related' : 'none';
}

/** The line a run prints for changed source files no selected test reaches. */
export const noTestReachesLine = (files: string[]): string => `test:t1: no test reaches ${files.length ? files.join(', ') : 'the change'}`;
