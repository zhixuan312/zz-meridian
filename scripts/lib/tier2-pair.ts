/**
 * The same-runner Tier 2 comparison for `.github/workflows/after-release.yml`: resolve the ref and its baseline, build
 * each tree with this workflow commit's measuring scripts, measure each tree in alternating passes, take the medians and
 * write the ref's record. `resolve`, `build`, `measure` and `report` are the workflow's subcommands; `defaultBaselineTag`,
 * `releaseValues` and `releaseMedian` are the rules they keep. The timed depth runs through `scripts/browser.ts` without
 * navigation, so navigation is neither measured nor in the table.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bin } from './bin.ts';
import { clearParts, medianValues, readParts, reportOrWarn, type Value } from './tier2.ts';
import { perfTestFiles } from './tier2-compare.ts';
import { seedValues } from './tier2-seed.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const VERSION_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;

/** The after-release table leaves out navigation timings: measured on identical code they moved by more than its threshold. */
export function releaseValues(values: Value[]): Value[] {
  return values.filter((v) => !v.check.startsWith('nav.'));
}

/** The median of each check and page across the passes, leaving navigation timings out of the after-release table. */
export function releaseMedian(passes: Value[][]): Value[] {
  return releaseValues(medianValues(passes));
}

type VersionTag = { tag: string; version: string; parts: number[] };
const versionTag = (tag: string): VersionTag | null => {
  const m = VERSION_TAG.exec(tag);
  return m ? { tag, version: `${m[1]}.${m[2]}.${m[3]}`, parts: [Number(m[1]), Number(m[2]), Number(m[3])] } : null;
};
const compareParts = (a: number[], b: number[]): number => {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return 0;
};
const compareVersions = (a: string, b: string): number => {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  return compareParts(pa, pb);
};
const sortedVersionTags = (tags: string[]): VersionTag[] => {
  const seen = new Map<string, VersionTag>();
  for (const tag of tags) {
    const parsed = versionTag(tag);
    if (parsed && !seen.has(parsed.version)) seen.set(parsed.version, parsed);
  }
  return [...seen.values()].sort((a, b) => compareParts(a.parts, b.parts));
};
const highestVersionTag = (tags: string[]): VersionTag | null => sortedVersionTags(tags).at(-1) ?? null;

/**
 * The baseline tag for a ref. `version` is the release version at the ref commit when a release tag points at it, and
 * null for a commit with no Release. A release takes the highest release tag before it; a commit with no Release takes
 * the newest release tag.
 */
export function defaultBaselineTag({ version, mergedTags }: { version: string | null; mergedTags: string[] }): string | null {
  const tags = sortedVersionTags(mergedTags);
  if (version === null) return tags.at(-1)?.tag ?? null;
  return tags.filter((t) => compareVersions(t.version, version) < 0).at(-1)?.tag ?? null;
}

const git = (args: string[], cwd = ROOT): { ok: boolean; out: string } => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout ?? '').trim() };
};

/** Release tags merged into the commit (reachable from it), by semver only. */
function mergedVersionTags(commit: string, cwd: string): string[] {
  const r = git(['tag', '--merged', commit, '--list', 'v*'], cwd);
  return r.ok ? r.out.split('\n').filter(Boolean).filter((t) => VERSION_TAG.test(t)) : [];
}

/** Release tags whose commit is this commit, annotated or lightweight. */
function versionTagsAt(commit: string, cwd: string): string[] {
  const r = git(['for-each-ref', '--format=%(refname:short) %(objectname) %(*objectname)', 'refs/tags/v*'], cwd);
  if (!r.ok) return [];
  return r.out.split('\n').filter(Boolean).flatMap((line) => {
    const [name, object = '', peeled = ''] = line.split(' ');
    return name && VERSION_TAG.test(name) && (object === commit || peeled === commit) ? [name] : [];
  });
}

export type Resolution = {
  refCommit: string;
  refSha7: string;
  refVersion: string | null;
  baselineCommit: string;
  baselineSha7: string;
  baselineLabel: string;
  baselineTag: string | null;
  baselineGiven: boolean;
  sameCommit: boolean;
  haveBaseline: boolean;
};

/** Resolves the ref and its baseline tag or commit in a checkout holding the tags and history. */
export function resolvePair({ ref, baseline, cwd = ROOT }: { ref: string; baseline?: string; cwd?: string }): Resolution {
  const refText = (ref ?? '').trim();
  if (!refText) throw new Error('ref is empty');
  const refResolved = git(['rev-parse', '-q', '--verify', `${refText}^{commit}`], cwd);
  if (!refResolved.ok || !refResolved.out) throw new Error(`ref ${refText} does not resolve to a commit`);
  const refCommit = refResolved.out;
  const refSha7 = refCommit.slice(0, 7);
  const atRef = versionTagsAt(refCommit, cwd);
  const refVersion = atRef.length ? highestVersionTag(atRef)?.version ?? null : null;
  const merged = mergedVersionTags(refCommit, cwd);
  const givenText = (baseline ?? '').trim();
  const baselineGiven = givenText !== '';
  let baselineCommit = '';
  let baselineTag: string | null = null;
  if (baselineGiven) {
    const resolved = git(['rev-parse', '-q', '--verify', `${givenText}^{commit}`], cwd);
    if (!resolved.ok || !resolved.out) throw new Error(`baseline ${givenText} does not resolve to a commit`);
    baselineCommit = resolved.out;
    const parsed = versionTag(givenText);
    baselineTag = parsed && versionTagsAt(baselineCommit, cwd).includes(givenText) ? givenText : null;
  } else {
    baselineTag = defaultBaselineTag({ version: refVersion, mergedTags: merged });
    if (baselineTag) {
      const resolved = git(['rev-parse', '-q', '--verify', `${baselineTag}^{commit}`], cwd);
      if (!resolved.ok || !resolved.out) throw new Error(`default baseline ${baselineTag} does not resolve to a commit`);
      baselineCommit = resolved.out;
    }
  }
  const haveBaseline = baselineCommit !== '';
  const baselineSha7 = haveBaseline ? baselineCommit.slice(0, 7) : '';
  let baselineLabel = '';
  if (haveBaseline) {
    const tag = baselineTag && versionTagsAt(baselineCommit, cwd).includes(baselineTag) ? baselineTag : highestVersionTag(versionTagsAt(baselineCommit, cwd))?.tag ?? null;
    const parsed = tag ? versionTag(tag) : null;
    baselineLabel = parsed ? `release ${parsed.version}` : `commit ${baselineSha7}`;
  }
  return {
    refCommit, refSha7, refVersion,
    baselineCommit, baselineSha7, baselineLabel, baselineTag, baselineGiven,
    sameCommit: haveBaseline && baselineCommit === refCommit,
    haveBaseline,
  };
}

/** Runs a command in a tree, printing what it printed; returns its exit status. */
function runInTree(command: string, args: string[], env?: NodeJS.ProcessEnv): number {
  const r = spawnSync(command, args, { cwd: ROOT, env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  return r.status ?? 1;
}

/** Builds this tree's production app; a failed build is reported, never a failure of the tier2 job. */
function buildTree(): void {
  const status = runInTree(bin('next'), ['build'], { ...process.env, MERIDIAN_TYPES_CHECKED: '1' });
  if (status !== 0) console.log('warn tier2: the production build failed, so no value was measured');
}

/**
 * The timed depth through `scripts/browser.ts`, without navigation: every timed suite the browser's plan holds. The
 * browser prints its recorded values on the closing `browser: {...}` line and clears the parts; a run that left no line
 * falls back to the parts.
 */
function measureTimedSuites(): Value[] {
  const r = spawnSync(process.execPath, ['scripts/browser.ts', '--depth', 'timed', '--built', '--no-navigation'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  const line = /^browser: (.*)$/m.exec(r.stdout ?? '');
  try {
    const state = line ? JSON.parse(line[1]) as { tier2?: Value[] } : null;
    if (state?.tier2) return state.tier2;
  } catch { /* the line was not JSON: read what the parts hold */ }
  return readParts(ROOT).flatMap((p) => p.values);
}

/** One measured pass of this tree: performance tests, then the timed depth without navigation, recorded values. */
function measurePass(outFile: string): void {
  let values: Value[] = [];
  try {
    clearParts(ROOT);
    const perf = perfTestFiles(ROOT);
    if (perf.length) runInTree(bin('vitest'), ['run', ...perf, '--passWithNoTests', '--reporter=default']);
    values = releaseValues(measureTimedSuites());
  } catch (e) {
    console.log(`warn tier2-pass: ${(e as Error).message}`);
    values = releaseValues(readParts(ROOT).flatMap((p) => p.values));
  }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, `${JSON.stringify(values, null, 1)}\n`);
  console.log(`tier 2 pass: ${values.length} values`);
}

function readPass(file: string): Value[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
    return Array.isArray(parsed) ? parsed as Value[] : [];
  } catch { return []; }
}

async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  const opt = (name: string): string | undefined => {
    const at = rest.indexOf(name);
    return at >= 0 ? rest[at + 1] : undefined;
  };
  if (command === 'resolve') {
    try {
      const result = resolvePair({ ref: process.env.REF ?? '', baseline: process.env.BASELINE ?? '' });
      const lines = [
        `REF_COMMIT=${result.refCommit}`,
        `REF_SHA7=${result.refSha7}`,
        `BASELINE_COMMIT=${result.baselineCommit}`,
        `BASELINE_SHA7=${result.baselineSha7}`,
        `BASELINE_LABEL=${result.baselineLabel}`,
        `BASELINE_TAG=${result.baselineTag ?? ''}`,
        `BASELINE_GIVEN=${result.baselineGiven ? 'yes' : 'no'}`,
        `HAVE_BASELINE=${result.haveBaseline ? 'yes' : 'no'}`,
      ];
      if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, lines.join('\n') + '\n');
      console.log(`tier 2 pair: ref ${result.refSha7}${result.refVersion ? ` (release ${result.refVersion})` : ''}; baseline ${result.haveBaseline ? `${result.baselineLabel} (${result.baselineSha7})` : 'seed (no release before this ref has a tag)'}${result.sameCommit ? '; baseline and ref are the same commit' : ''}`);
      return 0;
    } catch (e) {
      console.error(`tier2-pair: ${(e as Error).message}`);
      return 1;
    }
  }
  if (command === 'build') {
    buildTree();
    return 0;
  }
  if (command === 'measure') {
    const out = opt('--out');
    if (!out) { console.error('tier2-pair: measure takes --out <file>'); return 1; }
    measurePass(path.resolve(out));
    return 0;
  }
  if (command === 'report') {
    const dir = opt('--passes');
    if (!dir) { console.error('tier2-pair: report takes --passes <dir>'); return 1; }
    const baselinePasses = [1, 2, 3].map((i) => readPass(path.join(dir, `baseline-${i}.json`)));
    const refPasses = [1, 2, 3].map((i) => readPass(path.join(dir, `ref-${i}.json`)));
    const baselineMedian = releaseMedian(baselinePasses);
    const refMedian = releaseMedian(refPasses);
    const baselineCommit = opt('--baseline-commit') ?? '';
    const baselineLabel = opt('--baseline-label') ?? '';
    if (!refMedian.length) { console.log('tier 2: no value was measured'); return 0; }
    const seed = await seedValues(ROOT);
    const baseline = baselineCommit ? { values: baselineMedian, label: baselineLabel || `commit ${baselineCommit.slice(0, 7)}`, commit: baselineCommit } : null;
    const { lines } = await reportOrWarn({ root: ROOT, values: refMedian, seed, baseline });
    for (const line of lines) console.log(line);
    return 0;
  }
  console.error(`tier2-pair: unknown command "${command ?? ''}"; expected resolve, build, measure or report`);
  return 1;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
