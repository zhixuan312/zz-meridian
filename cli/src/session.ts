/**
 * The update engine. `start` plans the update from the recorded release to the running one, persists the plan, then
 * applies what is safe: untouched replacements, additions and untouched removals. Everything the team changed is staged
 * with exact base, ours and new copies, and a `MERGE.md` says what to decide. The project is never written before the
 * plan, the report, the copies and the preimages are on disk, and every write is checked against its preimage first.
 */
import fs from 'node:fs';
import path from 'node:path';
import { managedBlock } from './context.js';
import { configString, inside, installArgs, manifestText, packageManager, payloadBytes, run as spawn, sha256 } from './files.js';
import { aliasesOf, canonicalImports } from './imports.js';
import { changedPaths, takeInventory } from './inventory.js';
import { renderMergeReport } from './merge-report.js';
import { releaseMigrations } from './migrations.js';
import { plannedView } from './planned-view.js';
import { wearsBrand } from './look.js';
import { hasPprFlags } from './next-config.js';
import { STARTED, classify, isStartedPath, managedPaths, parseManifest } from './ownership.js';
import { FRAMEWORK, alreadyAnswered, legacySection, needOf, planAgents, reconcilePackage, satisfies, type AnsweredSession } from './reconcile.js';
import { classifyStarted } from './started.js';
import { dirtyNote, formatReport, isNewer, keptChangedByRelease, supportsSource } from './update.js';
import {
  isSafePath, keepProblems, parseJournal, parseKeep, parseResolutions, planHash, unresolved, verifiedRetirements,
  type FileOperation, type FileSide, type Hash, type KeepEntry, type Manifest, type Migration, type Retirement, type UpdateJournal, type ValidationResult,
} from './update-session.js';

export type Release = {
  version: string;
  payload: string[];
  tree: string;
  hashes: Map<string, string>;
  agents: string | null;
  changelog: string;
  pkg: { dependencies?: Record<string, string>; devDependencies?: Record<string, string>; scripts?: Record<string, string> };
};
export type Run = (cmd: string, args: string[], cwd: string) => { status: number; output: string };
export type Context = {
  root: string;
  version: string;
  targetIntegrity: string;
  source: (m: Manifest) => Release;
  target: (m: Manifest) => Release;
  run: Run;
  log: (line: string) => void;
  interruptAfter?: number;
  /** The accent ids the running release ships, when known: an update carries any other accent the project uses as its own. */
  targetAccents?: () => string[];
  /** What the running release fills in a brand that was made for an older list of names, as lines to print; none when it fills nothing. */
  filled?: (look: string) => string[];
};
export type StartOptions = { dryRun: boolean; allowDirty: boolean; install: boolean; verbose: boolean };

/** A cause the update refuses for, before it writes anything. */
class Refusal extends Error {}

const ABSENT: FileSide = { exists: false, hash: null };
const sha = (content: string | Buffer) => sha256(content) as Hash;
const secs = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
const compact = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Anything that must never be copied into a session or planned as an update target. `.env.example` holds no secret: 0.3.0 create recorded it. */
const FORBIDDEN = /(^|\/)(\.git|node_modules)(\/|$)|(^|\/)\.env(?!\.example$)/;

/** Writes through a sibling temporary file and a rename, so a reader never sees half a file. */
export function writeAtomic(abs: string, data: string | Buffer, mode?: number) {
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  // A private, exclusively created sibling directory prevents an existing temporary-path link from redirecting the
  // write outside the project. Keeping it beside the destination also keeps rename on the same filesystem.
  const dir = fs.mkdtempSync(`${abs}.`);
  try {
    const tmp = path.join(dir, 'value');
    fs.writeFileSync(tmp, data, { flag: 'wx' });
    if (mode !== undefined) fs.chmodSync(tmp, mode);
    fs.renameSync(tmp, abs);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Records the deletions this update found in `.meridian/keep.json`, leaving every other entry as the team wrote it, so a
 * later update reads them as kept rather than staging the file again.
 */
function recordKeptDeletions(root: string, added: readonly KeepEntry[]): void {
  if (!added.length) return;
  const file = path.join(root, '.meridian', 'keep.json');
  let keep: KeepEntry[] = [];
  try { keep = parseKeep(fs.readFileSync(file, 'utf8')); } catch { keep = []; }
  const byPath = new Map(keep.map((k) => [k.path, k]));
  for (const k of added) byPath.set(k.path, k);
  const entries = [...byPath.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  writeAtomic(file, `${JSON.stringify(entries, null, 2)}\n`);
}

/**
 * Takes back the kept deletions a session recorded, so an aborted update leaves the register as it found it. Only the
 * exact entries this session wrote are removed: an entry the team wrote itself, even for the same path, stays.
 */
function forgetKeptDeletions(root: string, added: readonly KeepEntry[]): void {
  if (!added.length) return;
  const file = path.join(root, '.meridian', 'keep.json');
  let keep: KeepEntry[];
  try { keep = parseKeep(fs.readFileSync(file, 'utf8')); } catch { return; }
  const mine = new Set(added.map((k) => `${k.path}\u0000${k.reason}`));
  const entries = keep.filter((k) => !mine.has(`${k.path}\u0000${k.reason}`));
  if (entries.length !== keep.length) writeAtomic(file, `${JSON.stringify(entries, null, 2)}\n`);
}

/** What the project holds at `rel`: its hash, or `unsafe` when a symbolic link or a non-file is in the way. */
function probe(root: string, rel: string): { side: FileSide; unsafe: boolean } {
  let abs: string;
  try { abs = inside(root, rel); } catch { return { side: ABSENT, unsafe: true }; }
  const st = fs.lstatSync(abs, { throwIfNoEntry: false });
  if (!st) return { side: ABSENT, unsafe: false };
  if (!st.isFile()) return { side: ABSENT, unsafe: true };
  return { side: { exists: true, hash: sha(fs.readFileSync(abs)) }, unsafe: false };
}

const readText = (root: string, rel: string): string | null => {
  const p = probe(root, rel);
  return p.side.exists ? fs.readFileSync(path.join(root, rel), 'utf8') : null;
};

/** Hue and chroma from a project's own accent token file, as strings for --hue/--chroma. */
function accentColour(root: string, name: string): { hue: string; chroma: string } {
  if (!/^[A-Za-z0-9_-]+$/.test(name)) throw new Refusal(`the project uses accent ${JSON.stringify(name)}, which this release does not ship, and its name is not a valid accent id; nothing was written`);
  const rel = `tokens/accent.${name}.tokens.json`;
  const text = readText(root, rel);
  if (text === null) throw new Refusal(`the project uses accent "${name}", which this release does not ship, and ${rel} is missing, so the colour cannot be carried over; nothing was written`);
  let j: { accent?: Record<string, { $value?: unknown }> };
  try { j = JSON.parse(text); } catch (e) { throw new Refusal(`${rel} is not valid JSON, so accent "${name}" cannot be carried over: ${(e as Error).message}; nothing was written`); }
  const h = j?.accent?.['accent-h']?.$value, c = j?.accent?.['accent-c']?.$value;
  if (typeof h !== 'number' || !Number.isFinite(h) || typeof c !== 'number' || !Number.isFinite(c)) {
    throw new Refusal(`${rel} has no numeric accent-h and accent-c, so accent "${name}" cannot be carried over; nothing was written`);
  }
  return { hue: String(h), chroma: String(c) };
}

/**
 * The brand the running release should be replayed with. An accent the project uses (recorded in the manifest, or named
 * by app.accent) that the running release no longer ships is carried over as the project's own: its hue and chroma come
 * from the project's own token file, under the same name, recorded in the manifest so later updates replay it. The one
 * accent of a brand system the project wears is the brand's, and comes with its folder.
 */
function targetAccentFor(root: string, manifest: Manifest, shipped: string[] | undefined): Record<string, string> {
  if (wearsBrand(manifest.brand.look) && manifest.brand.accent === undefined) return manifest.brand;
  if (!shipped || manifest.brand.hex !== undefined || manifest.brand.hue !== undefined) return manifest.brand;
  const config = readText(root, 'src/app.config.ts');
  const named = config === null ? null : configString(config, 'accent');
  const recorded = manifest.brand.accent;
  const used = named ?? recorded ?? null;
  if (used && !shipped.includes(used)) {
    const { hue, chroma } = accentColour(root, used);
    const brand = { ...manifest.brand };
    delete brand.accent; delete brand.hex; delete brand.hue; delete brand.chroma; delete brand['accent-name'];
    brand.hue = hue;
    brand.chroma = chroma;
    brand['accent-name'] = used;
    return brand;
  }
  // A manifest records an accent the project no longer names, and the release has dropped it: replay without it.
  if (recorded && !shipped.includes(recorded)) {
    const brand = { ...manifest.brand };
    delete brand.accent;
    if (used && shipped.includes(used)) brand.accent = used;
    return brand;
  }
  return manifest.brand;
}

/** The brand the target is replayed with and the next manifest records. A project from before looks wears Meridian's own, and says so from now on. */
const targetBrandFor = (root: string, manifest: Manifest, shipped: string[] | undefined): Record<string, string> => ({ ...targetAccentFor(root, manifest, shipped), look: manifest.brand.look ?? 'ours' });

/**
 * The release that replaced the old presets with the flat ones: `--accent-name` arrived in it, and the default accent
 * is meridian from it, indigo below it. A project on an older release runs that release's CLI, so its default is the
 * older one.
 */
const FLAT_ACCENT_SINCE = '0.43.0';
const defaultAccentOf = (version: string) => (!isNewer(FLAT_ACCENT_SINCE, version) ? 'meridian' : 'indigo');

/**
 * The one command that keeps a project's hue and chroma with the flat rule when its exact button cannot pass contrast.
 * It names the CLI the project's manifest already runs, because `brand` refuses any version but the manifest's: the
 * command has to run on the project as it stands, before the update.
 */
function fixColourCommand(root: string, cliVersion: string, brand: Record<string, string>, fallbackName: string | null): { command: string; renames: boolean } {
  const name = brand['accent-name'] ?? fallbackName ?? 'brand';
  let hue = brand.hue, chroma = brand.chroma;
  if (hue === undefined) {
    try { ({ hue, chroma } = accentColour(root, name)); } catch { return { command: `npx zz-meridian@${cliVersion} brand --accent ${defaultAccentOf(cliVersion)}`, renames: false }; }
  }
  const suffix = name !== 'brand' && !isNewer(FLAT_ACCENT_SINCE, cliVersion) ? ` --accent-name ${name}` : '';
  return { command: `npx zz-meridian@${cliVersion} brand --hue ${hue} --chroma ${chroma ?? '0.16'}${suffix}`, renames: name !== 'brand' && suffix === '' };
}

const sameSide = (a: FileSide, b: FileSide) => a.exists === b.exists && a.hash === b.hash;
const sideOf = (hash: string | null | undefined): FileSide => (hash ? { exists: true, hash: hash as Hash } : ABSENT);

const LOCKFILES = { pnpm: 'pnpm-lock.yaml', yarn: 'yarn.lock', npm: 'package-lock.json', bun: 'bun.lock' } as const;

function lockfileFor(root: string, pm: keyof typeof LOCKFILES): string {
  return pm === 'bun' && fs.existsSync(path.join(root, 'bun.lockb')) && !fs.existsSync(path.join(root, 'bun.lock')) ? 'bun.lockb' : LOCKFILES[pm];
}

const pidAlive = (pid: number) => {
  try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; }
};

/**
 * The session folders under `.meridian/update/`, oldest name first. Only folders: the same folder holds whatever else a
 * person's tools leave there — Finder's `.DS_Store`, an editor's swap file — and one of those read as a session is a
 * version that does not exist. `loadSession` filtered for that and this did not, so a stray file made `update`'s refusal
 * name a session of version `.DS_Store` and prescribe `npx zz-meridian@.DS_Store update --resume`, which then
 * refused, leaving no way forward. One list, read the same way by both. The names are versions, ordered by their
 * numbers: as text, 0.10.0 sorts before 0.9.0.
 */
export function sessionDirs(root: string): string[] {
  const base = path.join(root, '.meridian', 'update');
  if (!fs.existsSync(base)) return [];
  return fs.readdirSync(base).filter((n) => { try { return fs.lstatSync(path.join(base, n)).isDirectory(); } catch { return false; } }).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

/** The phase of the one session folder under `.meridian/update/`, or a note when it cannot be read. */
function sessionState(root: string): { dir: string; phase: string; version: string } | null {
  const base = path.join(root, '.meridian', 'update');
  const [first] = sessionDirs(root);
  if (!first) return null;
  let phase = 'unreadable';
  try { phase = parseJournal(fs.readFileSync(path.join(base, first, 'state.json'), 'utf8')).phase; } catch { /* named as unreadable */ }
  return { dir: `.meridian/update/${first}`, phase, version: first };
}

/** The journals of the sessions that completed, under `.meridian/history/`; one that is not readable is skipped. */
function completedJournals(root: string): UpdateJournal[] {
  const base = path.join(root, '.meridian', 'history');
  const out: UpdateJournal[] = [];
  if (!fs.existsSync(base)) return out;
  for (const v of fs.readdirSync(base)) {
    const dir = path.join(base, v);
    if (!fs.lstatSync(dir).isDirectory()) continue;
    for (const id of fs.readdirSync(dir)) {
      try {
        const j = parseJournal(fs.readFileSync(path.join(dir, id, 'state.json'), 'utf8'));
        if (j.phase === 'complete') out.push(j);
      } catch { /* a history entry that is not a readable journal says nothing */ }
    }
  }
  return out;
}

/** The completed sessions under `.meridian/history/`, with the resolutions they archived; unreadable entries say nothing. */
function completedSessions(root: string): AnsweredSession[] {
  const base = path.join(root, '.meridian', 'history');
  const out: AnsweredSession[] = [];
  if (!fs.existsSync(base)) return out;
  for (const v of fs.readdirSync(base)) {
    const dir = path.join(base, v);
    if (!fs.lstatSync(dir).isDirectory()) continue;
    for (const id of fs.readdirSync(dir)) {
      let journal: ReturnType<typeof parseJournal>;
      try { journal = parseJournal(fs.readFileSync(path.join(dir, id, 'state.json'), 'utf8')); } catch { continue; }
      if (journal.phase !== 'complete') continue;
      let resolutions: AnsweredSession['resolutions'] = [];
      try { resolutions = parseResolutions(fs.readFileSync(path.join(dir, id, 'resolutions.json'), 'utf8')); } catch { /* no readable resolutions answers nothing */ }
      out.push({ id: journal.id, phase: journal.phase, migrations: journal.migrations, resolutions });
    }
  }
  return out;
}

/**
 * What completed sessions left behind: the retirements they recorded, each checked against the manifest that session
 * started from, and the paths they recorded as deleted by the team. Removing such a path's keep entry is how the team
 * brings the file back, so the next update must read its absence as a restore rather than as a fresh deletion.
 */
function historical(root: string): { retired: Retirement[]; deleted: Set<string> } {
  const journals = completedJournals(root);
  return {
    retired: journals.flatMap(verifiedRetirements),
    deleted: new Set(journals.flatMap((j) => j.keptDeletions.map((k) => k.path))),
  };
}

/** The files of the target's managed `.ts` and `.tsx` modules, for the import scan. */
function managedSources(target: Release, managed: ReadonlySet<string>): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of managed) {
    if (!/\.tsx?$/.test(p) || !target.hashes.has(p)) continue;
    out.set(p, fs.readFileSync(inside(target.tree, p), 'utf8'));
  }
  return out;
}

type Plan = { journal: UpdateJournal; texts: Map<string, string>; source: Release; target: Release; packageChanges: string[]; answered: string[]; filled: string[] };

/** Everything the update will do, decided from the recorded release, the running one and the project as it is now. */
function plan(ctx: Context, manifest: Manifest, startedAt: Date): Plan {
  const { root } = ctx;
  let keep: KeepEntry[] = [];
  const keepFile = path.join(root, '.meridian', 'keep.json');
  if (fs.existsSync(keepFile)) {
    try { keep = parseKeep(fs.readFileSync(keepFile, 'utf8')); } catch (e) { throw new Refusal((e as Error).message); }
  }
  const history = historical(root);

  const targetBrand = targetBrandFor(root, manifest, ctx.targetAccents?.());
  const source = ctx.source(manifest);
  let target: Release;
  try {
    target = ctx.target({ ...manifest, brand: targetBrand });
  } catch (e) {
    const message = (e as Error).message ?? String(e);
    const fails = [...message.matchAll(/^FAIL .*$/gm)].map((m) => m[0]);
    // A brand's colours are its folder's: no flag of the command line mends them, and the replay names what fails.
    if (!fails.length || wearsBrand(targetBrand.look)) throw e;
    const fix = fixColourCommand(root, manifest.version, targetBrand, manifest.brand.accent ?? null);
    const rename = fix.renames ? '\nThe command renames the accent to `brand`.' : '';
    throw new Refusal(`the project's own colour cannot pass the contrast gate in ${ctx.version}; nothing was written:\n${fails.join('\n')}\nRun \`${fix.command}\` to keep its hue and chroma with the flat rule, then run update again.${rename}`);
  }
  const baseManaged = managedPaths(source.payload, manifest.route, [...source.hashes.keys()]);
  const targetManaged = managedPaths(target.payload, manifest.route, [...target.hashes.keys()]);

  const drift = Object.entries(manifest.files).filter(([p, h]) => baseManaged.has(p) && source.hashes.get(p) !== h).map(([p]) => p).sort();
  if (drift.length) throw new Refusal(`the recorded files do not match a replay of ${manifest.version}, so nothing can be trusted; nothing was written:\n${drift.map((p) => `  ${p}`).join('\n')}`);

  // A created project that keeps its app under src/app/ has no root layout under app/: writing a started file into
  // app/ would make Next take that folder and ignore src/app/, so no started file is replaced or added there.
  const rootLayout = ['tsx', 'ts', 'jsx', 'js'].some((ext) => fs.existsSync(inside(root, `app/layout.${ext}`)));
  const startedPaths = manifest.route === 'create' && rootLayout
    ? STARTED.filter((p) => source.hashes.has(p) || target.hashes.has(p) || keep.some((k) => k.path === p))
    : [];
  const invalid = keepProblems(keep, { managed: new Set([...baseManaged, ...targetManaged, ...(manifest.route === 'create' ? STARTED : [])]), retired: history.retired });
  if (invalid.length) throw new Refusal(`invalid keep entry; nothing was written:\n${invalid.map((p) => `  ${p}`).join('\n')}`);
  const keptReason = new Map(keep.map((k) => [k.path, k.reason]));

  const paths = [...new Set([...Object.keys(manifest.files), ...targetManaged, ...keep.map((k) => k.path), ...startedPaths])].sort(compact);
  for (const p of paths) if (!isSafePath(p) || FORBIDDEN.test(p)) throw new Refusal(`unsafe path ${JSON.stringify(p)}; nothing was written`);
  const sourcePayload = new Set(source.payload);
  const aliases = aliasesOf(readText(root, 'tsconfig.json'));

  const operations: FileOperation[] = [];
  const retired: Retirement[] = [];
  const keptDeletions: KeepEntry[] = [];
  const targetFiles: Record<string, string> = {};
  for (const p of paths) {
    if (manifest.route === 'create' && isStartedPath(p)) {
      const disk = probe(root, p);
      if (disk.unsafe) throw new Refusal(`${p} is a symbolic link or not a regular file; nothing was written`);
      const recorded = source.hashes.get(p) ?? null;
      const targetHash = target.hashes.get(p) ?? null;
      let diskHash = disk.side.hash;
      if (recorded && diskHash && diskHash !== recorded && /\.(?:tsx?|jsx?|mjs)$/.test(p) && fs.existsSync(inside(source.tree, p))) {
        const ours = readText(root, p);
        const base = fs.readFileSync(inside(source.tree, p), 'utf8');
        if (ours !== null && canonicalImports(p, ours, aliases) === canonicalImports(p, base, aliases)) diskHash = recorded as Hash;
      }
      const { disposition, action } = classifyStarted({ recorded: recorded as Hash | null, target: targetHash as Hash | null, disk: diskHash, kept: keptReason.has(p) });
      operations.push({ path: p, disposition, action, base: sideOf(recorded), ours: disk.side, target: sideOf(targetHash), applied: false, appliedHash: null });
      continue;
    }
    const inBase = baseManaged.has(p);
    const inTarget = targetManaged.has(p);
    const managed = inBase || inTarget;
    const disk = probe(root, p);
    // What the recorded release wrote at this path: the manifest's hash, or — for a project `create` made — the bytes its
    // own `create` wrote. A release is replayed by running `create` with the project's recorded brand, so its hashes hold
    // exactly the files that project received: a file `create` copies and then removes for a product (scripts/brand.ts
    // --product: the Design Atlas and its tests) is in neither, so its absence is never read as a deletion to restore, and
    // it is not added back on every update (issue #146). Read from the payload instead, such a path would look recorded
    // while absent and be staged as a deletion the team never made. The second term is what made 0.29.0's tests
    // unclassifiable: a test that release shipped but did not record (it managed none but `tests/setup.ts` then) had no
    // hash to compare with, so an unedited copy of it collided instead of being replaced, and the update stopped for a
    // decision on a file nobody had touched. A copy the team deleted is read as the recorded file and kept deleted, so
    // removing its keep entry restores it on the next update.
    const recorded = manifest.files[p]
      ?? (manifest.route === 'create' && source.hashes.has(p) ? source.hashes.get(p) : undefined)
      ?? (inBase && !sourcePayload.has(p) ? source.hashes.get(p) : undefined)
      ?? null;
    const targetHash = inTarget ? target.hashes.get(p) ?? null : null;
    // An earlier update recorded this path as deleted and the team has since removed its keep entry: that is the restore
    // the report promised, so the file comes back as an addition rather than being read as deleted once more. A manifest
    // that names it again means the restore already happened, and an absence after that is a new deletion to record.
    const restoring = !Object.hasOwn(manifest.files, p) && !disk.side.exists && !keptReason.has(p) && history.deleted.has(p);
    const before = restoring ? null : recorded;
    if (disk.unsafe && (managed || keptReason.has(p))) throw new Refusal(`${p} is a symbolic link or not a regular file; nothing was written`);
    // A managed module the team only re-styled (its imports named another way, nothing else changed) is untouched: the
    // release's copy replaces it instead of staging a merge nobody needs (issue #16).
    let diskHash = disk.side.hash;
    if (managed && recorded && diskHash && diskHash !== recorded && /\.(?:tsx?|jsx?|mjs)$/.test(p) && fs.existsSync(inside(source.tree, p))) {
      const ours = readText(root, p);
      const base = fs.readFileSync(inside(source.tree, p), 'utf8');
      if (ours !== null && canonicalImports(p, ours, aliases) === canonicalImports(p, base, aliases)) diskHash = recorded as Hash;
    }
    // A managed file the recorded release wrote and the team has removed is a deliberate deletion, not a conflict to
    // re-stage on every update: it is recorded in keep.json as kept deleted, and this update leaves it out (issue #146).
    // The recorded manifest stops naming it too, so removing the entry is read as a restore on the next update, either
    // from the manifest's silence or, for a file no manifest ever named, from the history this update wrote.
    const deletedByTeam = managed && recorded !== null && targetHash !== null && diskHash === null && !keptReason.has(p) && !restoring;
    if (deletedByTeam) {
      const reason = `deleted by the team; found absent at update to ${ctx.version}`;
      keptReason.set(p, reason);
      keptDeletions.push({ path: p, reason });
    } else if (targetHash) targetFiles[p] = targetHash;
    const { disposition, action } = classify({ recorded: before as Hash | null, target: targetHash as Hash | null, disk: diskHash, managed, kept: keptReason.has(p) });
    operations.push({ path: p, disposition, action, base: sideOf(before), ours: disk.side, target: sideOf(targetHash), applied: false, appliedHash: null });
    if (disposition === 'retired-kept') retired.push({ path: p, baselineHash: recorded as Hash, reason: keptReason.get(p)! });
  }

  // The shared files: only the planned edit is ever written, and only to the team's current text.
  const texts = new Map<string, string>();
  const migrations: Migration[] = [];
  const template = target.pkg;
  const need = needOf(template, managedSources(target, targetManaged));
  const shared = (rel: string, text: string | null) => {
    if (text === null) return;
    const ours = probe(root, rel);
    if (ours.unsafe) throw new Refusal(`${rel} is a symbolic link or not a regular file; nothing was written`);
    texts.set(rel, text);
    operations.push({ path: rel, disposition: 'team-preserved', action: 'write', base: ours.side, ours: ours.side, target: sideOf(sha(text)), applied: false, appliedHash: null });
  };
  const pkg = reconcilePackage(readText(root, 'package.json') ?? '', template, need, source.pkg, new Set(target.payload));
  shared('package.json', pkg.text);
  const answeredHistory = completedSessions(root);
  const answered = new Set<string>();
  for (const m of pkg.migrations) {
    if (alreadyAnswered(answeredHistory, m)) answered.add(m.id);
    else migrations.push(m);
  }
  const agents = planAgents(readText(root, 'AGENTS.md'), managedBlock(ctx.version, packageManager(root)), legacySection(source.agents, manifest.route));
  shared('AGENTS.md', agents.text);
  if (agents.migration) migrations.push(agents.migration);
  const viewManifest: Manifest = { ...manifest, files: { ...manifest.files, ...targetFiles } };
  migrations.push(...plannedView(root, operations, texts, target.tree, viewManifest, (view) => releaseMigrations(view, manifest.version, ctx.version)));
  operations.sort((a, b) => compact(a.path, b.path));

  const journal: UpdateJournal = {
    id: startedAt.toISOString().replace(/[-:.]/g, ''),
    sourceVersion: manifest.version,
    targetVersion: ctx.version,
    route: manifest.route,
    originalManifest: manifest,
    targetManifest: { version: ctx.version, route: manifest.route, brand: targetBrand, files: targetFiles },
    targetIntegrity: ctx.targetIntegrity,
    planHash: 'sha256-' as Hash,
    phase: 'prepared',
    operations, migrations, retired, keptDeletions, validation: [], failure: null,
  };
  journal.planHash = planHash(journal);
  const filled = wearsBrand(targetBrand.look) ? ctx.filled?.(targetBrand.look) ?? [] : [];
  return { journal, texts, source, target, packageChanges: pkg.changes, answered: [...answered], filled };
}

/** The staged copies, the new files and the preimages: everything the session folder holds besides state and the report. */
function persistCopies(ctx: Context, session: string, p: Plan) {
  const source = p.source;
  const copy = (folder: string, rel: string, bytes: string | Buffer) => writeAtomic(path.join(session, folder, rel), bytes);
  const checked = (bytes: Buffer, want: Hash | null, what: string) => {
    if (sha(bytes) !== want) throw new Refusal(`${what} does not match its recorded hash; nothing was written`);
    return bytes;
  };
  for (const o of p.journal.operations) {
    const changes = o.action === 'write' || o.action === 'delete';
    if (o.action === 'stage' && o.base.exists) copy('base', o.path, checked(fs.readFileSync(inside(source.tree, o.path)), o.base.hash, `the replayed base ${o.path}`));
    if ((o.action === 'stage' || changes) && o.ours.exists) {
      const bytes = checked(fs.readFileSync(inside(ctx.root, o.path)), o.ours.hash, `${o.path} in the project`);
      if (o.action === 'stage') copy('ours', o.path, bytes);
      if (changes) copy('backup', o.path, bytes);
    }
    if (o.target.exists && (changes || o.action === 'stage' || o.disposition === 'kept')) {
      const text = p.texts.get(o.path);
      copy('new', o.path, text ?? checked(fs.readFileSync(inside(p.target.tree, o.path)), o.target.hash, `the target ${o.path}`));
    }
  }
}

type Outcome = 'dry-run' | 'migration-required' | 'install-pending' | 'ready-to-finalize' | 'failed';
export type ResumeOptions = { install: boolean; verbose: boolean };

const pin = (version: string, flag: string) => `npx zz-meridian@${version} update ${flag}`;

/** The conflict list, the migrations, the timings and, unless `next` is null, the outcome and the next command. */
function report(ctx: Context, j: UpdateJournal, o: { verbose: boolean; keptDeletions: string[]; packageChanges?: string[]; answered?: string[]; filled?: string[] }, outcome: string, times: string, next: string | null) {
  const { log } = ctx;
  for (const line of formatReport(j.operations.map((x) => ({ path: x.path, disposition: x.disposition, action: x.action, keptChanged: keptChangedByRelease(j.route, x) })), { verbose: o.verbose }).split('\n')) {
    if (line.startsWith('summary:')) {
      for (const d of o.keptDeletions) log(`kept deleted     ${d}`);
      for (const x of j.operations.filter((y) => y.disposition === 'retired-kept')) log(`retired-kept     ${x.path}  left in place; the new release removed it`);
      for (const c of o.packageChanges ?? []) log(`note: package.json ${c}`);
      for (const f of o.filled ?? []) log(f);
      for (const m of j.migrations) log(`migration  ${m.id}  pending`);
    }
    log(line);
    if (line.startsWith('summary:') && o.answered?.length) log(`Kept as you answered before: ${o.answered.map((id) => id.replace(':', ' ')).join(', ')}.`);
  }
  log(`time: ${times}`);
  if (next === null) return;
  log(`outcome: ${outcome}${outcome === 'dry-run' ? ' (nothing was written)' : ''}`);
  log(`Next: ${next}`);
}

/** Runs the project's install, records it as the first validation result, and journals the lockfile change it makes. */
function install(ctx: Context, session: string, j: UpdateJournal, pm: keyof typeof LOCKFILES): { ms: number; failure: string | null } {
  const { root } = ctx;
  const lock = lockfileFor(root, pm);
  const prior = j.operations.find((o) => o.path === lock && o.disposition === 'team-preserved' && o.applied);
  const backup = path.join(session, 'backup', lock);
  // The preimage is what the lockfile was before this update's install, and the first run wrote it here before running
  // one. A resumed run that probed the project instead takes whatever a killed install left behind as "ours", and an
  // abort would then put a half-written lockfile back in place of the team's.
  const before = prior ? prior.base : fs.existsSync(backup) ? sideOf(sha(fs.readFileSync(backup))) : probe(root, lock).side;
  if (before.exists && !fs.existsSync(backup)) writeAtomic(backup, fs.readFileSync(inside(root, lock)));
  const t0 = performance.now();
  const r = ctx.run(pm, installArgs(pm), root);
  const ms = performance.now() - t0;
  writeAtomic(path.join(session, 'evidence', '0-install.log'), r.output);
  j.validation = [{ command: `${pm} install`, exitCode: r.status, evidenceFile: 'evidence/0-install.log' }, ...j.validation.filter((v) => !isInstall(v))];
  const after = probe(root, lock).side;
  if (after.exists && !sameSide(before, after)) {
    if (prior) {
      prior.target = after;
      prior.appliedHash = after.hash;
    } else {
      j.operations.push({ path: lock, disposition: 'team-preserved', action: 'write', base: before, ours: before, target: after, applied: true, appliedHash: after.hash });
      j.operations.sort((a, b) => compact(a.path, b.path));
    }
    j.planHash = planHash(j);
  }
  return { ms, failure: r.status === 0 ? null : `${pm} install exited with ${r.status}; see evidence/0-install.log` };
}

const isInstall = (v: ValidationResult) => v.command.endsWith(' install');

/**
 * The managed files that are not the release's bytes and that no keep entry explains, as lines to print; none when
 * there are none. Nothing else reports them between releases, and the next update would meet each as an edit nobody
 * recorded a reason for. A keep register that cannot be read explains nothing, and the checks already say why.
 */
function unrecordedEdits(root: string, manifest: Manifest): string[] {
  let kept = new Set<string>();
  try { kept = new Set(parseKeep(fs.readFileSync(path.join(root, '.meridian', 'keep.json'), 'utf8')).map((k) => k.path)); } catch { /* no register, or one the gate reports */ }
  const edited = Object.entries(manifest.files)
    .filter(([p, hash]) => !kept.has(p) && (!fs.existsSync(path.join(root, p)) || sha256(fs.readFileSync(path.join(root, p))) !== hash))
    .map(([p]) => p)
    .sort();
  if (edited.length === 0) return [];
  return [
    `${edited.length} managed ${edited.length === 1 ? 'file differs' : 'files differ'} from the release and ${edited.length === 1 ? 'is' : 'are'} not in .meridian/keep.json:`,
    ...edited.map((p) => `  ${p}${fs.existsSync(path.join(root, p)) ? '' : ' (missing)'}`),
    'The next update will ask about each. Restore a file to the release, or name it in .meridian/keep.json with the reason it differs.',
  ];
}

export function start(ctx: Context, o: StartOptions): number {
  const { root, log } = ctx;
  const refuse = (cause: string) => { log(`zz-meridian update: ${cause}`); return 1; };
  const lockFile = path.join(root, '.meridian', 'update.lock');
  let locked = false;
  try {
    const t0 = performance.now();
    const manifestFile = path.join(root, '.meridian', 'manifest.json');
    if (!fs.existsSync(manifestFile)) return refuse('no .meridian/manifest.json here; run it in a project that adopted or created Meridian');
    const manifest = parseManifest(fs.readFileSync(manifestFile, 'utf8'));
    for (const p of Object.keys(manifest.files)) if (!isSafePath(p)) return refuse(`manifest path ${JSON.stringify(p)} is not a safe project-relative path`);
    if (!supportsSource(manifest.version)) return refuse(`updates start from 0.3.0; this project is on ${manifest.version}`);
    if (!/^\d+\.\d+\.\d+$/.test(ctx.version)) return refuse(`the running version ${JSON.stringify(ctx.version)} must look like 1.2.3`);
    // Already current is not a refusal: there is nothing to do, and the run that asked has its answer.
    if (manifest.version === ctx.version) {
      log(`zz-meridian update: already at ${ctx.version}; nothing to update`);
      for (const line of unrecordedEdits(root, manifest)) log(line);
      return 0;
    }
    if (!isNewer(ctx.version, manifest.version)) return refuse(`this project is on ${manifest.version}, newer than this package (${ctx.version}); run npx zz-meridian@latest update`);

    const git = spawn('git', ['status', '--porcelain'], root, true);
    const dirty = git.status === 0 ? (git.stdout ?? '').split('\n').filter(Boolean).length : 0;
    if (o.dryRun) {
      if (dirty) { log(dirtyNote(dirty)); }
    } else {
      const active = sessionState(root);
      if (fs.existsSync(lockFile)) {
        let who = 'unreadable';
        try { const l = JSON.parse(fs.readFileSync(lockFile, 'utf8')); who = `pid ${l.pid}, ${pidAlive(l.pid) ? 'running' : 'not running (stale)'}`; } catch { /* named as unreadable */ }
        return refuse(`.meridian/update.lock exists (${who}; session phase: ${active?.phase ?? 'none'}). Another update is running or was killed. Nothing was changed; the lock is never deleted for you. ${active ? `Run npx zz-meridian@${active.version} update --resume to continue it, or --abort.` : 'Remove the lock only after checking no update is running.'}`);
      }
      // A folder with no readable state.json is not a session anyone can resume: a crash between creating the folder and
      // writing it, or anything else a person's tools left there. Refusing alone was a dead end — resume, --finalize and
      // --abort all refused the same folder — so the refusal says what does work, which is removing it by hand.
      if (active?.phase === 'unreadable') return refuse(`${active.dir} holds no readable state.json, so no update session can be resumed, finalized or aborted there. Nothing was changed. Check that no update is running, then remove that folder by hand and run this again`);
      if (active) return refuse(`an update session is already active at ${active.dir} (phase ${active.phase}); run npx zz-meridian@${active.version} update --resume, --finalize or --abort`);
      if (dirty && !o.allowDirty) return refuse(`the git tree has uncommitted changes (${dirty} ${dirty === 1 ? 'path' : 'paths'}); commit them or pass --allow-dirty`);
      try {
        fs.writeFileSync(lockFile, `${JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() })}\n`, { flag: 'wx' });
        locked = true;
      } catch { return refuse('.meridian/update.lock was created by another update meanwhile; nothing was changed'); }
    }

    const startedAt = new Date();
    const p = plan(ctx, manifest, startedAt);
    const planned = performance.now() - t0;
    const j = p.journal;
    const pm = packageManager(root);
    const hashOf = (rel: string) => probe(root, rel).side.hash;
    const staged = j.operations.filter((x) => x.action === 'stage');
    const pending = staged.length + j.migrations.length > 0;
    const sessionRel = `.meridian/update/${j.targetVersion}`;
    const keptDeletions = j.keptDeletions.map((k) => `${k.path}: kept deleted — the team removed this managed file, and this update recorded it in .meridian/keep.json. To bring it back, remove its entry and run the update again.`);

    const print = (outcome: Outcome, times: string, next: string) => report(ctx, j, { verbose: o.verbose, keptDeletions, packageChanges: p.packageChanges, answered: p.answered, filled: p.filled }, outcome, times, next);
    const pinned = (flag: string) => pin(j.targetVersion, flag);

    if (o.dryRun) {
      print('dry-run', `plan ${secs(planned)}`, `${pinned('').trimEnd()} (from a clean git tree)`);
      return 0;
    }

    // Persist the plan: state, report, resolutions, staged copies and preimages. The project is not yet touched.
    const session = inside(root, sessionRel);
    const write = (outcome: Outcome) => writeAtomic(path.join(session, 'MERGE.md'), renderMergeReport({ journal: j, session: sessionRel, outcome, pm, keptDeletions, changelog: p.target.changelog, hashOf, packageChanges: p.packageChanges }));
    const persist = () => writeAtomic(path.join(session, 'state.json'), `${JSON.stringify(j, null, 2)}\n`);
    fs.mkdirSync(session, { recursive: true });
    persist();
    fs.mkdirSync(path.join(session, 'evidence'), { recursive: true });
    writeAtomic(path.join(session, 'resolutions.json'), '[]\n');
    persistCopies(ctx, session, p);
    write(pending ? 'migration-required' : o.install ? 'ready-to-finalize' : 'install-pending');

    // Apply.
    const tApply = performance.now();
    j.phase = 'applying';
    persist();
    let applied = 0;
    let failure: string | null = null;
    try {
      for (const op of j.operations) {
        if (op.action !== 'write' && op.action !== 'delete') continue;
        const now = probe(root, op.path);
        if (now.unsafe || !sameSide(now.side, op.ours)) { failure = `${op.path} changed since the plan was made; nothing was written for it`; break; }
        const abs = inside(root, op.path);
        if (op.action === 'delete') {
          fs.unlinkSync(abs);
          op.appliedHash = null;
        } else {
          const bytes = fs.readFileSync(path.join(session, 'new', op.path));
          if (sha(bytes) !== op.target.hash) { failure = `the staged new/${op.path} does not match the plan; nothing was written for it`; break; }
          writeAtomic(abs, bytes, op.ours.exists ? fs.statSync(abs).mode : undefined);
          op.appliedHash = op.target.hash;
        }
        op.applied = true;
        persist();
        if (++applied === ctx.interruptAfter) {
          log(`note: interrupted after ${applied} applied ${applied === 1 ? 'operation' : 'operations'} (ZZ_MERIDIAN_TEST_INTERRUPT_AFTER); ${pinned('--resume')} continues`);
          return 1;
        }
      }
    } catch (e) {
      failure = (e as Error).message;
    }
    const applyMs = performance.now() - tApply;
    if (failure) return failed(failure, `plan ${secs(planned)} · apply ${secs(applyMs)}`);
    recordKeptDeletions(root, j.keptDeletions);

    // Install, through the project's own package manager; the lockfile it changes is journaled like any other write.
    let installMs = 0;
    let installNote = 'install skipped';
    if (o.install) {
      const r = install(ctx, session, j, pm);
      installMs = r.ms;
      installNote = `install ${secs(installMs)}`;
      if (r.failure) return failed(r.failure, `plan ${secs(planned)} · apply ${secs(applyMs)} · ${installNote}`);
    }

    j.phase = pending ? 'needs-resolution' : 'ready';
    persist();
    const outcome: Outcome = pending ? 'migration-required' : o.install ? 'ready-to-finalize' : 'install-pending';
    write(outcome);
    const times = `plan ${secs(planned)} · apply ${secs(applyMs)} · ${installNote}`;
    if (!pending && o.install) {
      // Nothing is left to decide and the install ran: finalize in this same command.
      report(ctx, j, { verbose: o.verbose, keptDeletions, packageChanges: p.packageChanges, answered: p.answered, filled: p.filled }, outcome, times, null);
      const loaded = loadSession(ctx);
      return typeof loaded === 'string' ? refuse(loaded) : finalizeLoaded(ctx, loaded);
    }
    const next = pending
      ? `resolve the items in ${sessionRel}/MERGE.md, then ${pinned('--finalize')} (or ${pinned('--abort')})`
      : `${pinned('--resume')} to install, then ${pinned('--finalize')} (or ${pinned('--abort')})`;
    print(outcome, times, next);
    return 2;

    function failed(why: string, times: string): number {
      j.phase = 'failed';
      j.failure = why;
      persist();
      write('failed');
      log(`zz-meridian update: ${why}`);
      print('failed', times, `fix the cause, then ${pinned('--resume')} (or ${pinned('--abort')})`);
      return 1;
    }
  } catch (e) {
    return refuse((e as Error).message);
  } finally {
    if (locked) fs.rmSync(lockFile, { force: true });
  }
}

// ── Resume, finalize and abort ───────────────────────────────────────────────────────────────────────

type Loaded = { dir: string; rel: string; journal: UpdateJournal };

const persistJournal = (l: Loaded) => writeAtomic(path.join(l.dir, 'state.json'), `${JSON.stringify(l.journal, null, 2)}\n`);


/**
 * The one session of this project, when it belongs to the running version and package. This is the only check resume,
 * finalize and abort share; a string is the reason to refuse.
 */
function loadSession(ctx: Context): Loaded | string {
  const base = path.join(ctx.root, '.meridian', 'update');
  const names = sessionDirs(ctx.root);
  if (names.length === 0) return 'there is no update session in .meridian/update/; start one with npx zz-meridian@latest update';
  if (names.length > 1) return `.meridian/update/ holds ${names.length} sessions (${names.join(', ')}); finish or abort all but one by hand`;
  const rel = `.meridian/update/${names[0]}`;
  let journal: UpdateJournal;
  try { journal = parseJournal(fs.readFileSync(path.join(base, names[0]!, 'state.json'), 'utf8')); } catch (e) {
    // Nothing here can resume, finalize or abort a folder with no usable journal, so name the one recovery there is.
    return `${rel}/state.json cannot be used: ${(e as Error).message}. No command can resume, finalize or abort this folder; check that no update is running, then remove ${rel} by hand`;
  }
  if (journal.targetVersion !== names[0]) return `${rel}/state.json names target ${journal.targetVersion}, not ${names[0]}`;
  if (journal.targetVersion !== ctx.version || journal.targetIntegrity !== ctx.targetIntegrity) {
    return `this session belongs to zz-meridian@${journal.targetVersion} (package ${journal.targetIntegrity.slice(0, 19)}…), not to the running ${ctx.version} (${ctx.targetIntegrity.slice(0, 19)}…); run it as npx zz-meridian@${journal.targetVersion} update --resume, --finalize or --abort`;
  }
  return { dir: path.join(base, names[0]!), rel, journal };
}

/** Takes `.meridian/update.lock`; a string is the reason it could not. Only resume takes over a lock that is stale. */
function acquire(root: string, takeover: boolean, version: string): string | null {
  const file = path.join(root, '.meridian', 'update.lock');
  if (fs.existsSync(file)) {
    let pid: unknown = null;
    try { pid = JSON.parse(fs.readFileSync(file, 'utf8')).pid; } catch { /* an unreadable lock is stale */ }
    if (typeof pid === 'number' && pidAlive(pid)) return `.meridian/update.lock is held by pid ${pid}, which is running; another update is in progress`;
    if (!takeover) return `.meridian/update.lock was left by an update that is not running (pid ${pid ?? 'unreadable'}); run ${pin(version, '--resume')}, which takes it over after checking the session`;
    fs.rmSync(file, { force: true });
  }
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() })}\n`, { flag: 'wx' });
  } catch { return '.meridian/update.lock was created by another update meanwhile; nothing was changed'; }
  return null;
}

function command(ctx: Context, takeover: boolean, body: (l: Loaded) => number): number {
  let locked = false;
  try {
    const l = loadSession(ctx);
    if (typeof l === 'string') { ctx.log(`zz-meridian update: ${l}`); return 1; }
    const why = acquire(ctx.root, takeover, l.journal.targetVersion);
    if (why) { ctx.log(`zz-meridian update: ${why}`); return 1; }
    locked = true;
    return body(l);
  } catch (e) {
    ctx.log(`zz-meridian update: ${(e as Error).message}`);
    return 1;
  } finally {
    if (locked) fs.rmSync(path.join(ctx.root, '.meridian', 'update.lock'), { force: true });
  }
}

/** Updates the phase, outcome, failure and resolution-stub hashes of `MERGE.md` in place; the rest is left as written. */
function patchReport(l: Loaded, outcome: string, root: string) {
  const file = path.join(l.dir, 'MERGE.md');
  if (!fs.existsSync(file)) return;
  const j = l.journal;
  let text = fs.readFileSync(file, 'utf8')
    .replace(/^- Phase: .*$/m, `- Phase: ${j.phase}`)
    .replace(/^- Outcome: .*$/m, `- Outcome: ${outcome}`)
    .replace(/^## Failure\n\n[\s\S]*?\n\n(?=## )/m, '');
  // The stubs were rendered before apply. After a resume they would carry the hashes from before the update wrote, so a
  // team copying one would be refused for the change the update itself made. Rewrite each stub's files as they are now.
  text = text.replace(/(```json\n)([\s\S]*?)(\n```)/g, (whole, open: string, body: string, close: string) => {
    try {
      const stub = JSON.parse(body) as { id?: unknown; files?: Record<string, unknown> };
      if (typeof stub.id !== 'string' || !stub.files || typeof stub.files !== 'object') return whole;
      for (const p of Object.keys(stub.files)) stub.files[p] = probe(root, p).side.hash;
      return `${open}${JSON.stringify(stub, null, 2)}${close}`;
    } catch { return whole; }
  });
  if (j.failure) text = text.replace(/^## What needs you$/m, () => `## Failure\n\n${j.failure}\n\n## What needs you`);
  writeAtomic(file, text);
}

/** Drops the temporary copies and moves the session to `.meridian/history/<version>/<id>/`. */
function archive(root: string, l: Loaded): string {
  for (const d of ['base', 'ours', 'new', 'backup']) fs.rmSync(path.join(l.dir, d), { recursive: true, force: true });
  const folder = path.join(root, '.meridian', 'history', l.journal.targetVersion);
  fs.mkdirSync(folder, { recursive: true });
  let dest = path.join(folder, l.journal.id);
  for (let n = 1; fs.existsSync(dest); n++) dest = path.join(folder, `${l.journal.id}-${n}`);
  fs.renameSync(l.dir, dest);
  try { fs.rmdirSync(path.join(root, '.meridian', 'update')); } catch { /* other content stays */ }
  return path.relative(root, dest).split(path.sep).join('/');
}

/**
 * The entries the plan added or raised, and the framework, checked against what the install put in `node_modules`: each
 * install satisfies its entry, the framework's as much as any other, since a range the team declares is theirs.
 */
export function dependencyProblems(root: string, session: string, pm: string): string[] {
  const read = (file: string): Record<string, any> | null => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
  const staged = path.join(session, 'new', 'package.json');
  const saved = path.join(session, 'backup', 'package.json');
  const planned = read(fs.existsSync(staged) ? staged : path.join(root, 'package.json'));
  if (!planned) return [];
  const original = read(fs.existsSync(saved) ? saved : path.join(root, 'package.json'));
  const specs = (p: Record<string, any> | null): Record<string, string> => ({ ...p?.devDependencies, ...p?.dependencies });
  const want = specs(planned);
  const had = specs(original);
  const names = Object.keys(want).filter((n) => FRAMEWORK.includes(n) || had[n] !== want[n]).sort();
  const out: string[] = [];
  for (const name of names) {
    const spec = want[name]!;
    const installed = read(path.join(root, 'node_modules', ...name.split('/'), 'package.json'))?.version;
    if (typeof installed !== 'string') { out.push(`${name}: planned ${spec} but it is not installed; run ${pm} install`); continue; }
    if (!satisfies(spec, installed)) out.push(`${name}: the install resolved ${installed}, which is not the planned ${spec}`);
  }
  return out;
}

/** Validates the session in place and, when every check passes on unchanged inputs, completes it. */
function finalizeLoaded(ctx: Context, l: Loaded): number {
  const { root, log } = ctx;
  const j = l.journal;
  const pm = packageManager(root);
  const finalizeCmd = pin(j.targetVersion, '--finalize');
  const stop = (why: string) => { log(`zz-meridian update: ${why}`); return 1; };

  const manifestFile = path.join(root, '.meridian', 'manifest.json');
  const targetText = manifestText(j.targetManifest);
  if (fs.existsSync(manifestFile) && sha(fs.readFileSync(manifestFile)) === sha(targetText)) {
    // An interrupted rename: the baseline is already the target's, so only the archival remains.
    j.phase = 'complete';
    j.failure = null;
    persistJournal(l);
    patchReport(l, 'complete', root);
    log(`note: the target manifest was already in place; archived the session to ${archive(root, l)}`);
    log('outcome: complete');
    return 0;
  }
  if (j.phase === 'prepared' || j.phase === 'applying') return stop(`the update was interrupted before every file was applied; run ${pin(j.targetVersion, '--resume')}`);
  if (j.phase === 'complete' || j.phase === 'aborted') return stop(`the session is ${j.phase}; it does not belong in .meridian/update/`);
  const installed = j.validation.find(isInstall);
  if (!installed) return stop(`the install has not run; run ${pin(j.targetVersion, '--resume')} to install, then ${finalizeCmd}`);
  if (installed.exitCode !== 0) return stop(`the install failed (see ${l.rel}/${installed.evidenceFile}); fix the cause, then run ${pin(j.targetVersion, '--resume')}`);

  // Readiness.
  let resolutions: ReturnType<typeof parseResolutions> = [];
  try { resolutions = parseResolutions(fs.readFileSync(path.join(l.dir, 'resolutions.json'), 'utf8')); } catch (e) {
    log(`pending: ${(e as Error).message}`);
    log(`outcome: needs-resolution`);
    log(`Next: fix ${l.rel}/resolutions.json, then ${finalizeCmd}`);
    return 2;
  }
  const open = unresolved(j, resolutions, (p) => probe(root, p).side.hash);
  if (open.length) {
    for (const line of open) log(`pending: ${line}`);
    log('outcome: needs-resolution');
    log(`Next: resolve the items in ${l.rel}/MERGE.md${open.some((x) => x.includes('never applied')) ? ` (or run ${pin(j.targetVersion, '--resume')})` : ''}, then ${finalizeCmd}`);
    return 2;
  }

  const fail = (why: string, changed: string[] = []) => {
    j.phase = 'failed';
    j.failure = changed.length ? `${why}\nChanged paths:\n${changed.map((p) => `- ${p}`).join('\n')}` : why;
    j.validation = j.validation.filter(isInstall);
    persistJournal(l);
    patchReport(l, 'failed', root);
    log(`zz-meridian update: ${why}`);
    for (const p of changed) log(`  ${p}`);
    log('outcome: failed');
    log(`Next: fix the cause, then ${finalizeCmd} again (or ${pin(j.targetVersion, '--abort')})`);
    return 1;
  };

  const dependencies = dependencyProblems(root, l.dir, pm);
  if (dependencies.length) return fail(`the installed dependencies do not match the plan:\n${dependencies.map((d) => `  ${d}`).join('\n')}`);

  // Validation, in place: the checks run on the live project and may touch only their permitted outputs.
  j.phase = 'validating';
  j.failure = null;
  j.validation = j.validation.filter(isInstall);
  persistJournal(l);
  const paths = j.operations.map((o) => o.path);
  let seen = takeInventory(root, paths);
  if (seen.conflicts.length) return fail('an output path cannot be exempted:', seen.conflicts);
  // The bounded scope (docs/testing.md, "An update's finalize"): the affected Tier 1 tests with the static checks and
  // the type check, then a production build and the checks that read it. `test:release` belongs to the team before its
  // own release, not to every update: on a 4-CPU runner it runs the browser sweeps and the timed suites, an hour.
  //
  // Two of the build's checks judge the project, not the release, so each is reported `not run` with its reason rather
  // than passed or failed when the project cannot supply what it reads:
  // - The route policy presupposes the two flags that make a build write its prerender modes (next-config.ts). A
  //   project that has them off — an adopted app keeps its own config — is told so, and never made to switch
  //   rendering on just to get a green update.
  // - The size growth is judged against `scripts/verify.baseline.json`, a team-owned file: a created project inherits
  //   the release's baseline, and a product with pages of its own would go red on its first update against figures
  //   that are not its. Only a baseline the team recorded (`sizes.ts --write-baseline`, which stamps it) and that
  //   differs from the release's is the project's own.
  const ppr = hasPprFlags(root);
  const sizeBaseline = sizeBaselineOf(root);
  if (!ppr) log('not run route policy: the project\'s next.config sets no cacheComponents and partialPrefetching, which the route policy presupposes (see the cache-components-config item in MERGE.md)');
  if (sizeBaseline === 'absent') log('not run sizes: the project has no scripts/verify.baseline.json; record the project\'s own with node scripts/sizes.ts --write-baseline --base <url>');
  if (sizeBaseline === 'release') log('not run sizes: scripts/verify.baseline.json is the release\'s, not the project\'s; record the project\'s own with node scripts/sizes.ts --write-baseline --base <url>');
  if (sizeBaseline === 'unmarked') log('not run sizes: scripts/verify.baseline.json carries no sizes.ts recording, so it is not known to be the project\'s; record the project\'s own with node scripts/sizes.ts --write-baseline --base <url>');
  const steps: Array<{ name: string; args: string[]; shown: string }> = [
    { name: 'tests', args: ['scripts/test-run.ts', 't1'], shown: 'node scripts/test-run.ts t1' },
    { name: 'build', args: ['node_modules/next/dist/bin/next', 'build'], shown: 'node node_modules/next/dist/bin/next build' },
    ...(ppr ? [{ name: 'route-policy', args: ['scripts/route-policy.ts'], shown: 'node scripts/route-policy.ts' }] : []),
    ...(sizeBaseline === 'own' ? [{ name: 'sizes', args: ['scripts/sizes.ts'], shown: 'node scripts/sizes.ts' }] : []),
  ];
  const ran: string[] = [];
  const took: string[] = [];
  let n = 1;
  for (const step of steps) {
    const t0 = performance.now();
    const r = ctx.run(process.execPath, step.args, root);
    took.push(`${step.name} ${secs(performance.now() - t0)}`);
    const evidence = `evidence/${n++}-${step.name}.log`;
    writeAtomic(path.join(l.dir, evidence), r.output);
    j.validation.push({ command: step.shown, exitCode: r.status, evidenceFile: evidence });
    const after = takeInventory(root, paths);
    if (after.conflicts.length) return fail(`an output path cannot be exempted after ${step.name}:`, after.conflicts);
    const changed = changedPaths(seen, after);
    if (changed.length) {
      return fail(`${step.name} changed protected inputs, so nothing was validated and the current bytes were kept. Review the change and commit it, then finalize again${r.status === 0 ? '' : ` (it also exited with ${r.status}; see ${l.rel}/${evidence})`}`, changed);
    }
    if (r.status !== 0) return fail(`${step.name} exited with ${r.status}; see ${l.rel}/${evidence}`);
    seen = after;
    if (step.name === 'route-policy') ran.push('the route policy');
    if (step.name === 'sizes') ran.push('the size checks');
  }

  writeAtomic(manifestFile, targetText);
  j.phase = 'complete';
  persistJournal(l);
  patchReport(l, 'complete', root);
  const where = archive(root, l);
  log(`time: ${took.join(' · ')}`);
  log('tests: the Tier 1 tests affected by the change and the static checks passed; lint and the type check reported');
  log(`build: ${list(['the production build', ...ran])} passed`);
  log(`archived: ${where}`);
  log('outcome: complete');
  return 0;
}

/** `a`, `a and b`, `a, b and c`: a sentence's list. */
function list(parts: string[]): string {
  return parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * Whether the project's size baseline is its own: `own` when the team recorded it (sizes.ts stamps `recordedBy`) and
 * it differs from the release's, `release` when it is the release's byte for byte, `unmarked` when it differs but
 * carries no recording, `absent` when there is none (docs/testing.md, "An update's finalize").
 */
function sizeBaselineOf(root: string): 'own' | 'release' | 'unmarked' | 'absent' {
  const rel = 'scripts/verify.baseline.json';
  let bytes: Buffer;
  try {
    bytes = fs.readFileSync(path.join(root, rel));
  } catch {
    return 'absent';
  }
  // The running CLI is the target release: `--finalize` never loads it as a Release (`update.ts` refuses), but its own
  // payload is on disk, and the baseline is a team-owned file the payload still ships.
  let released: Buffer | null = null;
  try {
    released = payloadBytes(rel);
  } catch {
    released = null;
  }
  if (released && released.equals(bytes)) return 'release';
  try {
    return (JSON.parse(bytes.toString('utf8')) as { recordedBy?: unknown }).recordedBy === 'sizes.ts' ? 'own' : 'unmarked';
  } catch {
    return 'unmarked';
  }
}

/** Finalizes the session of this project: validates it and, when every check passes, makes the target the baseline. */
export function finalize(ctx: Context): number {
  return command(ctx, false, (l) => finalizeLoaded(ctx, l));
}

/** Continues an interrupted update: applies what is unapplied without touching a later edit, then installs. */
export function resume(ctx: Context, o: ResumeOptions): number {
  return command(ctx, true, (l) => {
    const { root, log } = ctx;
    const j = l.journal;
    if (j.phase === 'complete' || j.phase === 'aborted') return (log(`zz-meridian update: the session is ${j.phase}; ${j.phase === 'complete' ? `run ${pin(j.targetVersion, '--finalize')} to finish archiving it` : 'nothing to resume'}`), 1);
    if (planHash(j) !== j.planHash) return (log('zz-meridian update: the plan was edited (its hash no longer matches state.json); nothing was applied'), 1);

    // Decide every unapplied operation before writing any, so one edited path stops the lot.
    const todo: FileOperation[] = [];
    const stopped: string[] = [];
    for (const op of j.operations) {
      if ((op.action !== 'write' && op.action !== 'delete') || op.applied) continue;
      const now = probe(root, op.path);
      if (now.unsafe) stopped.push(`${op.path}: a symbolic link or not a regular file is in the way`);
      else if (sameSide(now.side, op.ours)) {
        const staged = path.join(l.dir, 'new', op.path);
        if (op.action === 'write' && !(fs.existsSync(staged) && sha(fs.readFileSync(staged)) === op.target.hash)) stopped.push(`${op.path}: the staged new/ copy is missing or does not match the plan`);
        else todo.push(op);
      } else if (sameSide(now.side, op.target)) {
        op.applied = true;
        op.appliedHash = op.target.hash;
      } else stopped.push(`${op.path}: it is neither the recorded original nor the planned result, so it was edited since; nothing was written for it`);
    }
    if (stopped.length) {
      j.phase = 'failed';
      j.failure = `resume stopped; these paths changed since the plan was made:\n${stopped.map((s) => `- ${s}`).join('\n')}`;
      persistJournal(l);
      patchReport(l, 'failed', root);
      log('zz-meridian update: resume stopped; these paths changed since the plan was made, and nothing was written for them:');
      for (const s of stopped) log(`  ${s}`);
      log(`Next: reconcile them by hand, then ${pin(j.targetVersion, '--resume')} (or ${pin(j.targetVersion, '--abort')})`);
      return 1;
    }

    const t0 = performance.now();
    j.phase = 'applying';
    persistJournal(l);
    for (const op of todo) {
      const abs = inside(root, op.path);
      if (op.action === 'delete') {
        fs.unlinkSync(abs);
        op.appliedHash = null;
      } else {
        writeAtomic(abs, fs.readFileSync(path.join(l.dir, 'new', op.path)), op.ours.exists ? fs.statSync(abs).mode : undefined);
        op.appliedHash = op.target.hash;
      }
      op.applied = true;
      persistJournal(l);
    }
    const applyMs = performance.now() - t0;
    recordKeptDeletions(root, j.keptDeletions);

    const pm = packageManager(root);
    const done = j.validation.find(isInstall);
    let installNote = done?.exitCode === 0 ? 'install already ran' : 'install skipped';
    if (o.install && done?.exitCode !== 0) {
      const r = install(ctx, l.dir, j, pm);
      installNote = `install ${secs(r.ms)}`;
      if (r.failure) {
        j.phase = 'failed';
        j.failure = r.failure;
        persistJournal(l);
        patchReport(l, 'failed', root);
        log(`zz-meridian update: ${r.failure}`);
        report(ctx, j, { verbose: o.verbose, keptDeletions: [] }, 'failed', `apply ${secs(applyMs)} · ${installNote}`, `fix the cause, then ${pin(j.targetVersion, '--resume')} (or ${pin(j.targetVersion, '--abort')})`);
        return 1;
      }
    }
    const installed = j.validation.find(isInstall)?.exitCode === 0;
    const pending = j.operations.some((x) => x.action === 'stage') || j.migrations.length > 0;
    j.phase = pending ? 'needs-resolution' : 'ready';
    j.failure = null;
    persistJournal(l);
    const outcome = pending ? 'migration-required' : installed ? 'ready-to-finalize' : 'install-pending';
    patchReport(l, outcome, root);
    const times = `apply ${secs(applyMs)} · ${installNote}`;
    if (!pending && installed) {
      report(ctx, j, { verbose: o.verbose, keptDeletions: [] }, outcome, times, null);
      return finalizeLoaded(ctx, l);
    }
    const next = pending
      ? `resolve the items in ${l.rel}/MERGE.md, then ${pin(j.targetVersion, '--finalize')} (or ${pin(j.targetVersion, '--abort')})`
      : `${pin(j.targetVersion, '--resume')} to install, then ${pin(j.targetVersion, '--finalize')} (or ${pin(j.targetVersion, '--abort')})`;
    report(ctx, j, { verbose: o.verbose, keptDeletions: [] }, outcome, times, next);
    return 2;
  });
}

/** Rolls the update back: only updater preimages and only when no later edit exists on any updater-touched path. */
export function abort(ctx: Context): number {
  return command(ctx, false, (l) => {
    const { root, log } = ctx;
    const j = l.journal;
    if (j.phase === 'complete' || j.phase === 'aborted') return (log(`zz-meridian update: the session is ${j.phase}; there is nothing to abort`), 1);
    const manifestFile = path.join(root, '.meridian', 'manifest.json');
    if (fs.existsSync(manifestFile) && sha(fs.readFileSync(manifestFile)) === sha(manifestText(j.targetManifest))) {
      log(`zz-meridian update: the target manifest is already in place, so the update is complete; run ${pin(j.targetVersion, '--finalize')} to archive it`);
      return 1;
    }

    const restore: FileOperation[] = [];
    const later: string[] = [];
    for (const op of j.operations) {
      if (op.action !== 'write' && op.action !== 'delete') continue;
      const now = probe(root, op.path);
      if (now.unsafe) later.push(op.path);
      else if (sameSide(now.side, op.ours)) continue;
      else if (sameSide(now.side, op.applied ? sideOf(op.appliedHash) : op.target)) restore.push(op);
      else later.push(op.path);
    }
    const unusable = restore.filter((op) => {
      if (!op.ours.exists) return false;
      const b = path.join(l.dir, 'backup', op.path);
      return !(fs.existsSync(b) && sha(fs.readFileSync(b)) === op.ours.hash);
    }).map((op) => op.path);
    if (later.length || unusable.length) {
      log('zz-meridian update: refusing to roll back; nothing was changed and every backup was kept.');
      for (const p of later) log(`  ${p}  edited after the update; backup: ${l.rel}/backup/${p}`);
      for (const p of unusable) log(`  ${p}  its backup is missing or altered, so it cannot be restored`);
      log(`Next: reconcile these paths by hand (the backups are in ${l.rel}/backup/), then ${pin(j.targetVersion, '--abort')} again`);
      return 1;
    }

    const restored = new Set<string>();
    for (const op of restore) {
      const abs = inside(root, op.path);
      if (op.ours.exists) {
        writeAtomic(abs, fs.readFileSync(path.join(l.dir, 'backup', op.path)), fs.existsSync(abs) ? fs.statSync(abs).mode : undefined);
      } else {
        fs.rmSync(abs, { force: true });
        for (let d = path.dirname(abs); d !== root && d.startsWith(root + path.sep); d = path.dirname(d)) {
          try { fs.rmdirSync(d); } catch { break; }
        }
      }
      restored.add(op.path);
    }
    forgetKeptDeletions(root, j.keptDeletions);
    j.phase = 'aborted';
    persistJournal(l);
    patchReport(l, 'aborted', root);
    const where = archive(root, l);
    const pm = packageManager(root);
    log(`restored ${restore.length} ${restore.length === 1 ? 'path' : 'paths'}; the original manifest was never changed`);
    if ([...restored].some((p) => Object.values(LOCKFILES).includes(p as never) || p === 'bun.lockb')) log(`The lockfile was restored; node_modules was not. Run ${pm} install.`);
    log(`archived: ${where}`);
    log('outcome: aborted');
    return 0;
  });
}
