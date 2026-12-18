// Plans the permitted edits to package.json and AGENTS.md during `update`. Pure: no I/O, nothing thrown;
// every case it may not settle becomes a Migration.
import { builtinModules } from 'node:module';
import { upsertManagedBlock } from './context.js';
import type { Compared, Migration, Phase, Resolution } from './update-session.js';

/** The dev dependencies and scripts adopt adds to a project, and `update` reconciles. */
export const TOOLCHAIN = ['typescript', '@types/node', '@types/react', '@types/react-dom', 'tailwindcss', '@tailwindcss/postcss', 'eslint', 'eslint-config-next', 'vitest', '@vitejs/plugin-react', 'jsdom', '@testing-library/react', '@testing-library/dom', '@testing-library/jest-dom'];
export const MERIDIAN_SCRIPTS = ['typecheck', 'test:t1', 'test:t2', 'test:release', 'tokens', 'check', 'contrast', 'brand', 'shot'];

export type Template = { dependencies?: Record<string, string>; devDependencies?: Record<string, string>; scripts?: Record<string, string> };
export type Need = { runtime: string[]; dev: string[]; scripts: string[] };
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * `x.y.z`, `^x.y.z`, `~x.y.z` or `>=x.y.z` as its operator and minimum, where a missing minor or patch is 0 (`^24` is
 * 24.0.0, `~5.9` is 5.9.0). A bare partial version is the range npm reads it as: `16` is `^16.0.0`, `16.4` is
 * `~16.4.0`. Null for anything else.
 */
function range(spec: unknown): { op: '' | '^' | '~' | '>='; v: [number, number, number] } | null {
  const m = typeof spec === 'string' ? /^(\^|~|>=)?(\d+)(?:\.(\d+)(?:\.(\d+))?)?(?:-[\w.]+)?$/.exec(spec.trim()) : null;
  if (!m) return null;
  const op = (m[1] ?? (m[3] === undefined ? '^' : m[4] === undefined ? '~' : '')) as '' | '^' | '~' | '>=';
  return { op, v: [Number(m[2]), Number(m[3] ?? 0), Number(m[4] ?? 0)] };
}
const minimum = (spec: unknown) => range(spec)?.v ?? null;
const compare = (a: number[], b: number[]) => a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!;

/** Compare supported dependency floors; null means the specification needs a person's judgment. */
export function compareMinimum(have: unknown, want: unknown): number | null {
  const a = minimum(have), b = minimum(want);
  return a && b ? compare(a, b) : null;
}

/** Whether `version` satisfies a specification `range` reads. A specification it cannot read is not judged. */
export function satisfies(spec: string, version: string): boolean {
  const want = range(spec);
  const have = /^(\d+)\.(\d+)\.(\d+)/.exec(version);
  if (!want || !have) return true;
  const v = [Number(have[1]), Number(have[2]), Number(have[3])];
  const [M, m, p] = want.v;
  if (want.op === '') return compare(v, want.v) === 0;
  if (compare(v, want.v) < 0) return false;
  if (want.op === '>=') return true;
  if (want.op === '~') return compare(v, [M, m + 1, 0]) < 0;
  return compare(v, M > 0 ? [M + 1, 0, 0] : m > 0 ? [0, m + 1, 0] : [0, 0, p + 1]) < 0;
}

const valueOf = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v) ?? String(v));
const file = (id: string, summary: string, instructions: string, path: string, extra: { compared?: Compared; broken?: boolean } = {}): Migration => ({ id, summary, paths: [path], instructions, checks: [], ...extra });

export type AnsweredSession = { id: string; phase: Phase; migrations: Migration[]; resolutions: Resolution[] };

/**
 * Whether the most recent completed session holding this item answered it with the same two values. A session that is
 * not complete or carries no two values (every one before 0.43.0) answers nothing; an item that says something is
 * broken is always raised.
 */
export function alreadyAnswered(history: readonly AnsweredSession[], item: Migration): boolean {
  if (item.broken || !item.compared) return false;
  const holding = history
    .filter((s) => s.phase === 'complete' && s.migrations.some((m) => m.id === item.id))
    .sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
  const last = holding[0];
  if (!last) return false;
  const prior = last.migrations.find((m) => m.id === item.id)!;
  if (!prior.compared) return false;
  if (prior.compared.project !== item.compared.project || prior.compared.release !== item.compared.release) return false;
  return last.resolutions.some((r) => r.id === `migration:${item.id}`);
}

/**
 * Add or reconcile the declared dependencies and scripts of a team's package.json at the target template's specification.
 * `base` is the template of the release the project came from: an entry still exactly as that release wrote it is
 * Meridian's own, so it follows the target even across a major; one the team changed stays theirs.
 */
export function reconcilePackage(teamText: string, template: Template, need: Need, base?: Template, shipped?: ReadonlySet<string>): { text: string | null; changes: string[]; migrations: Migration[] } {
  const unreadable = (why: string) => ({
    text: null,
    changes: [],
    migrations: [file('package-json', `package.json could not be reconciled: ${why}`, `Meridian did not touch package.json because ${why}. Add the dependencies and scripts the target template declares by hand, keeping any comments or nonstandard syntax, then run the project's \`test:t1\`.`, 'package.json')],
  });
  let pkg: unknown;
  try {
    pkg = JSON.parse(teamText);
  } catch {
    return unreadable('it is not plain JSON (comments or other syntax cannot be rewritten safely)');
  }
  if (!isObj(pkg)) return unreadable('its top level is not an object');

  const changes: string[] = [];
  const migrations: Migration[] = [];
  const written = (name: string, have: unknown) => base !== undefined && (base.dependencies?.[name] === have || base.devDependencies?.[name] === have);
  const section = (key: string): Obj | null => {
    if (pkg[key] === undefined) return null;
    return isObj(pkg[key]) ? (pkg[key] as Obj) : null;
  };
  for (const key of ['dependencies', 'devDependencies', 'scripts']) {
    if (pkg[key] !== undefined && !isObj(pkg[key])) return unreadable(`"${key}" is not an object`);
  }

  const wanted: Array<[string, 'dependencies' | 'devDependencies']> = [
    ...need.runtime.map((n) => [n, 'dependencies'] as [string, 'dependencies']),
    ...need.dev.map((n) => [n, 'devDependencies'] as [string, 'devDependencies']),
  ];
  const additions: Record<'dependencies' | 'devDependencies', Record<string, string>> = { dependencies: {}, devDependencies: {} };

  for (const [name, target] of wanted) {
    const spec = template[target]?.[name];
    if (spec === undefined) continue;
    const holder = (['dependencies', 'devDependencies'] as const).map((k) => section(k)).find((s) => s && s[name] !== undefined) ?? null;
    if (!holder) {
      additions[target][name] = spec;
      changes.push(`added ${name} ${spec}`);
      continue;
    }
    const have = holder[name];
    const haveMin = minimum(have);
    const wantMin = minimum(spec);
    const compared = { project: valueOf(have), release: spec };
    const dep = (summary: string, how: string, extra: { compared?: Compared; broken?: boolean } = {}) => migrations.push(file(`dependency:${name}`, summary, how, 'package.json', extra));
    if (!haveMin || !wantMin) {
      dep(`${name} is declared as ${JSON.stringify(have)}, a specification Meridian cannot compare`, `Meridian ${target === 'dependencies' ? 'needs' : 'tests with'} ${name} ${spec}. Replace the nonstandard requirement ${JSON.stringify(have)} with one that is at least ${spec}, or confirm in writing that your pinned source is compatible, then run the project's \`test:t1\`.`, { compared });
      continue;
    }
    const order = compare(haveMin, wantMin);
    if (order === 0) continue;
    if (order > 0) {
      dep(`${name} ${have} is newer than the tested ${spec}`, `Meridian is tested against ${name} ${spec}; your ${have} is newer and was left as it is. Run the project's \`test:release\`, which builds with it, and read the ${name} release notes for breaking changes before relying on it.`, { compared });
    } else if (haveMin[0] !== wantMin[0] && !written(name, have)) {
      dep(`${name} ${have} is an older major than the tested ${spec}`, `Meridian is tested against ${name} ${spec}; your ${have} is a lower major and is incompatible. Follow the ${name} upgrade guide to reach ${spec}, then run the project's \`test:t1\`.`, { compared, broken: true });
    } else {
      // An older entry of the same major is compatible, and an entry Meridian wrote is Meridian's: raised where it is.
      // A lower major the team chose is theirs to upgrade, above.
      holder[name] = spec;
      changes.push(`raised ${name} from ${have} to ${spec}`);
    }
  }

  const overrideSources: Array<[string, Obj | null]> = [
    ['overrides', section('overrides')],
    ['resolutions', section('resolutions')],
    ['pnpm.overrides', isObj(pkg.pnpm) && isObj(pkg.pnpm.overrides) ? pkg.pnpm.overrides : null],
  ];
  for (const name of new Set([...need.runtime, ...need.dev])) {
    const release = template.dependencies?.[name] ?? template.devDependencies?.[name] ?? null;
    for (const [where, src] of overrideSources) {
      if (!src) continue;
      const key = Object.keys(src).find((k) => k === name || k.startsWith(`${name}@`));
      if (key === undefined) continue;
      migrations.push(file(`dependency-override:${name}`, `${where} overrides ${name}`, `Your ${where} entry for ${name} replaces the version Meridian is tested with. Remove it or confirm it still satisfies the target's tested requirement, then run the project's \`test:t1\`.`, 'package.json', { compared: { project: valueOf(src[key]), release } }));
      break;
    }
  }

  const scripts = section('scripts');
  const addedScripts: Record<string, string> = {};
  for (const name of need.scripts) {
    const want = template.scripts?.[name];
    if (want === undefined) continue;
    const have = scripts?.[name];
    if (have === undefined) {
      addedScripts[name] = want;
      changes.push(`added script ${name}`);
    } else if (have !== want && base?.scripts?.[name] === have) {
      scripts![name] = want;
      changes.push(`updated script ${name}`);
    } else if (have !== want) {
      migrations.push(file(`script:${name}`, `script "${name}" differs from Meridian's`, `Your "${name}" script is ${JSON.stringify(have)} and was kept; Meridian's is ${JSON.stringify(want)}. Merge the two so the project's \`test:t1\` can call it, or leave yours if it already does the same work.`, 'package.json', { compared: { project: valueOf(have), release: want } }));
    }
  }

  // A script the base release wrote and this release no longer ships. One still exactly as the base wrote it, and naming
  // a file under `scripts/` that the update retires, is Meridian's alone: it is removed, since the file it calls is gone.
  // One the team changed is theirs to settle. One that names no file of Meridian's (`test` ran `vitest run`) still works,
  // so it stays and is named for its decision rather than silently taken away.
  for (const [name, was] of Object.entries(base?.scripts ?? {})) {
    if (template.scripts?.[name] !== undefined) continue;
    const have = scripts?.[name];
    if (typeof have !== 'string') continue;
    const called = /(?:^|\s)node\s+(scripts\/[^\s"']+\.ts)(?:\s|$)/.exec(have)?.[1];
    if (have === was && called !== undefined && shipped !== undefined && !shipped.has(called)) {
      delete scripts![name];
      changes.push(`removed script ${name}`);
    } else if (have === was) {
      migrations.push(file(`script:${name}`, `script "${name}" is no longer part of Meridian's toolchain`, `Your "${name}" script is ${JSON.stringify(have)}, exactly what the previous release wrote, and this release no longer adds or maintains it. It was kept because the command it runs still exists. Move the work to \`test:t1\`, \`test:t2\` or \`test:release\` where it belongs, or leave it if it does the same work. The release removed \`gate\`, \`verify\`, \`audit\`, \`interactions\`, \`live\`, \`keyboard\` and \`vitals\`.`, 'package.json', { compared: { project: have, release: null } }));
    } else {
      const lost = called !== undefined && shipped !== undefined && !shipped.has(called) ? called : null;
      migrations.push(file(
        `script:${name}`,
        lost ? `script "${name}" calls ${lost}, a file this release removed` : `script "${name}" is no longer part of Meridian's toolchain`,
        lost
          ? `Your "${name}" script is ${JSON.stringify(have)} and was kept, but it calls ${lost}, which the update removes: point it at the test command that replaced it (\`test:t1\`, \`test:t2\`, \`test:release\`) or your own script, then run the project's \`test:t1\`.`
          : `Your "${name}" script is ${JSON.stringify(have)} and was kept; Meridian no longer adds or maintains it, and the command it runs still exists. Move the work to \`test:t1\`, \`test:t2\` or \`test:release\` where it belongs, or leave it if it does the same work.`,
        'package.json',
        { compared: { project: have, release: null }, ...(lost ? { broken: true } : {}) },
      ));
    }
  }

  if (changes.length === 0) return { text: null, changes, migrations };

  for (const key of ['dependencies', 'devDependencies'] as const) {
    if (Object.keys(additions[key]).length) pkg[key] = { ...(section(key) ?? {}), ...additions[key] };
  }
  if (Object.keys(addedScripts).length) pkg.scripts = { ...(scripts ?? {}), ...addedScripts };

  const indent = /^[ \t]+(?=")/m.exec(teamText)?.[0] ?? 2;
  const eol = teamText.includes('\r\n') ? '\r\n' : '\n';
  const out = JSON.stringify(pkg, null, indent).replace(/\n/g, eol) + eol;
  return { text: out, changes, migrations };
}

/** The framework the template is tested on: needed whether or not a distributed module imports it. */
export const FRAMEWORK = ['next', 'react', 'react-dom'];

/**
 * What a target release needs in a team's package.json: the packages its distributed modules import plus the framework,
 * Meridian's toolchain and its scripts, each only where the template declares it.
 */
export function needOf(template: Template, sources: ReadonlyMap<string, string>): Need {
  const declared = (n: string) => template.dependencies?.[n] !== undefined;
  return {
    runtime: [...new Set([...externalPackages(sources), ...FRAMEWORK])].filter(declared).sort(),
    dev: TOOLCHAIN.filter((n) => template.devDependencies?.[n] !== undefined),
    scripts: MERIDIAN_SCRIPTS.filter((n) => template.scripts?.[n] !== undefined),
  };
}

const BUILTINS = new Set(builtinModules);
const IMPORTS = [
  /\b(?:import|export)\s[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g,
  /\bimport\s*['"]([^'"]+)['"]/g,
  /\bimport\s*\(\s*['"]([^'"]+)['"]/g,
];

/** The package names that the `.ts` and `.tsx` files import, sorted. */
export function externalPackages(files: ReadonlyMap<string, string>): string[] {
  const found = new Set<string>();
  for (const [name, text] of files) {
    if (!/\.tsx?$/.test(name)) continue;
    for (const re of IMPORTS) {
      for (const m of text.matchAll(re)) {
        const spec = m[1]!;
        if (spec.startsWith('.') || spec.startsWith('/') || spec.startsWith('node:') || spec.startsWith('@/') || spec.startsWith('@meridian/')) continue;
        const parts = spec.split('/');
        const pkg = spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]!;
        if (pkg && !BUILTINS.has(pkg) && !BUILTINS.has(pkg.split('/')[0]!)) found.add(pkg);
      }
    }
  }
  return [...found].sort();
}

/** The `AGENTS.md` text the base release's own replay wrote, from its Meridian heading to the end. */
export function legacySection(baseAgents: string | null, route: 'adopt' | 'create'): string | undefined {
  if (baseAgents === null) return undefined;
  const heading = route === 'adopt' ? '# Built on ZZ Meridian' : '# Working in this dashboard';
  const m = new RegExp(`^${heading}\\s*$`, 'm').exec(baseAgents);
  return m ? baseAgents.slice(m.index).trimEnd() : undefined;
}

/** Plan the `AGENTS.md` edit: only the managed block or the exact legacy section changes; a missing file stays missing. */
export function planAgents(text: string | null, block: string, legacy?: string): { text: string | null; migration: Migration | null } {
  if (text === null) return { text: null, migration: null };
  try {
    const next = upsertManagedBlock(text, block, legacy);
    return { text: next === text ? null : next, migration: null };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { text: null, migration: file('agents-md', 'AGENTS.md could not be updated safely', `AGENTS.md was not written. ${reason} Then make the managed block current by hand or run update again.`, 'AGENTS.md') };
  }
}
