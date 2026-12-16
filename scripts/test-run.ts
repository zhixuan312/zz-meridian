/**
 * The three test commands, and the only test commands. Each takes no arguments from the person or the agent; it is the
 * tool that picks the tests.
 *
 *   pnpm test:t1        the Tier 1 tests affected by the changes since the last green run, with the type check and lint
 *   pnpm test:t2        every Tier 2 measurement (size, contrast, the timed suites, `*.perf.test`), reported and never failing
 *   pnpm test:release   every Tier 1 test, including the browser sweeps, then every Tier 2 measurement
 *
 * `node scripts/test-run.ts stage <static|sweep <name>|deep --since <ref> [--part i/n]|tier2>` runs one part of test:release,
 * for a CI job; it shares test:release's step functions. It is not a fourth test command.
 *
 * "Since the last green run" is the marker in out/last-green, which a command writes after a passing run; out/ is
 * gitignored. A missing marker falls back to the diff against master, and a checkout with neither marker nor a diff
 * (master itself, a fresh CI clone) runs the whole tier, because no green run is evidence for it.
 *
 * Selection is the tool's, never a list kept by hand:
 *
 * - Tier 1 is every test under tests/ outside the Tier 2 convention. Vitest's `related` reads the import graph and runs
 *   the tests that reach a changed file; a changed test file is run itself. A document a test reads by name has no
 *   import edge, so the tests that name it are the group it selects (git grep); a change that reaches no test at all, and
 *   a deleted file whose importers can no longer be computed, run the whole tier.
 * - Tier 1's large browser-fixture tests (tests/deep-*) run on their own, never inside the main Vitest run: their size
 *   decides that, not their tier.
 * - The browser function sweeps (scripts/browser.ts --depth fn: every page, control and keyboard stop, the walk-throughs)
 *   are Tier 1 and fail the run. They run where a build and Chrome exist: test:release and the after-release sweep jobs.
 *   test:t1 and test:t2 do not run them. `--only <audit|interactions|keyboard|rest>` runs one sweep by hand.
 * - Tier 2 is the performance convention `*.perf.test.ts(x)`, the sizes, the contrast pairs and the timed browser suites:
 *   on a quiet machine, the timed runs (--depth timed). `pnpm test:t2` measures them only, compares with the last run and
 *   always exits 0. Size values are reported, never a gate.
 * - Only Tier 1 turns a run red. Lint and the type check are Tier 3 and the contrast pairs are Tier 2, so they run, what
 *   they find is named in the closing line as "reported, not failed", and nothing exits on it: `record` in
 *   `scripts/lib/summary.ts` decides, once. The audit's own findings are sorted the same way
 *   (`scripts/lib/audit-findings.ts`). Compilation is still Tier 1: `next build` fails on anything that cannot compile,
 *   and that is the build below, never the type check beside it. `test:t1` runs no deep test and no contrast.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bin } from './lib/bin.ts';
import { GATE_DEPTHS, STAGE_DEPTHS } from './lib/browser-plan.ts';
import { CI_NODE_MAJOR } from './lib/ci-node.ts';
import { deepFiles, deepPart, deepPlan, deepReach } from './lib/deep-inputs.ts';
import { recordMarker } from './lib/marker.ts';
import { clearLastRun, failedFilesOf, readLastRun, retryBaseline, retryNumber, writeLastRun } from './lib/last-run.ts';
import { lintTargets } from './lib/lint.ts';
import { clearParts, readParts, reportOrWarn, type Value } from './lib/tier2.ts';
import { isTier2, perfTestFiles, readLastTier2, slowerSinceLast, tier2ClosingLine } from './lib/tier2-compare.ts';
import { seedValues } from './lib/tier2-seed.ts';
import { record, summaryLine } from './lib/summary.ts';
import { runAuditGate } from './lib/audit-gate.ts';
const ROOT = path.resolve(import.meta.dirname, '..');
const MARKER = path.join(ROOT, 'out', 'last-green');
const REPORT = path.join(ROOT, 'out', 'test-run.json');

export { isTier2, readLastTier2, slowerSinceLast, tier2ClosingLine } from './lib/tier2-compare.ts';

/** The repository's large browser-fixture tests: Tier 1 by what they verify, run on their own by their size. */
const DEEP = /^tests\/deep-[^/]*\.test\.tsx?$/;
export const isDeep = (file: string): boolean => DEEP.test(file);

/**
 * The paths whose change means any test may be affected: a docs-only change is not one of them. `proxy.ts` is Next's
 * request guard — it decides what every page and every API route answers — and `postcss.config.mjs` is the style
 * pipeline. Neither matched here, so a change to either printed "no test is affected", ran nothing, and advanced the
 * last-green marker over it.
 */
const CODE = /^(app|src|scripts|cli|tests|tokens|journeys|proxy\.ts$|postcss\.config\.|next\.config\.|package\.json$|pnpm-lock\.yaml$|tsconfig|vitest\.config|eslint\.config)/;

/** A path that changes what runs: a test is selected for it, or the whole tier falls back to running. */
export const isCode = (file: string): boolean => CODE.test(file);

/** The paths the browser suites walk: a change to what a page draws or a control does needs them. */
const BROWSER = /^(app|src|tokens|journeys|scripts|proxy\.ts$|postcss\.config\.|next\.config\.|package\.json$|pnpm-lock\.yaml$)/;
export const touchesBrowser = (file: string): boolean => BROWSER.test(file);

const isTestFile = (file: string): boolean => /\.test\.tsx?$/.test(file);

const git = (args: string[]): { ok: boolean; out: string } => {
  const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout ?? '').trim() };
};

/** The empty tree: the base a repository without master and without a green run is compared against, so everything counts. */
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/** Where the changes since the last green run begin: the marker's commit, else the merge base with master, else nothing. */
export function baseline(): { ref: string; from: 'the last green run' | 'master' } {
  try {
    const marked = fs.readFileSync(MARKER, 'utf8').trim();
    if (marked && git(['cat-file', '-e', `${marked}^{commit}`]).ok) return { ref: marked, from: 'the last green run' };
  } catch { /* no marker yet */ }
  const master = git(['rev-parse', '--verify', '--quiet', 'master^{commit}']);
  if (master.ok) {
    const base = git(['merge-base', master.out, 'HEAD']);
    if (base.ok) return { ref: base.out, from: 'master' };
  }
  return { ref: EMPTY_TREE, from: 'master' };
}

/** The files whose bytes differ from `base`, committed or not, with the untracked ones; a deleted path stays in the change. */
function changedSince(base: string): { all: string[]; present: string[]; deleted: string[] } {
  // A file the index does not hold is not tracked, whatever `git diff <tree>` says: against a tree it reads such a path
  // as deleted, and the red run's baseline is the working copy's own tree, so every file the run added would come back as
  // a change on the next run, and an unchanged retry could never see an unchanged tree.
  const untrackedNow = git(['ls-files', '--others', '--exclude-standard']).out.split('\n').filter(Boolean);
  const untracked = new Set(untrackedNow);
  const tracked = git(['diff', '--name-only', '--diff-filter=ACDMR', base, '--']).out.split('\n').filter(Boolean).filter((f) => !untracked.has(f));
  // A file `base` already holds is not this run's change, untracked or not.
  const held = new Set(git(['ls-tree', '-r', '--name-only', base]).out.split('\n').filter(Boolean));
  const all = [...new Set([...tracked, ...untrackedNow.filter((f) => !held.has(f))])];
  const present = all.filter((f) => fs.existsSync(path.join(ROOT, f)));
  const deleted = all.filter((f) => !present.includes(f));
  return { all, present, deleted };
}

/**
 * The tree the working copy would commit, computed in a throwaway index so the real one is never touched: the identity of
 * what a run proves, and — when the run is red — the base the next one diffs its fix against.
 */
function workingTree(): string | null {
  const index = git(['rev-parse', '--git-path', 'index']);
  if (!index.ok) return null;
  const copy = path.join(ROOT, 'out', 'index-last-run');
  try { fs.copyFileSync(path.resolve(ROOT, index.out), copy); } catch { return null; }
  const env = { ...process.env, GIT_INDEX_FILE: copy };
  const added = spawnSync('git', ['add', '-A'], { cwd: ROOT, encoding: 'utf8', env });
  const written = spawnSync('git', ['write-tree'], { cwd: ROOT, encoding: 'utf8', env });
  fs.rmSync(copy, { force: true });
  return added.status === 0 && written.status === 0 ? written.stdout.trim() : null;
}

/**
 * The tests that name a changed path, for the paths no import graph can reach (a document a guard reads with fs). The
 * group is read from the tests themselves: a name no test holds selects none, and the document changes nothing.
 */
export function testsNaming(file: string): string[] {
  const r = git(['grep', '-lF', '--', file, '--', 'tests']);
  return r.ok ? r.out.split('\n').filter((f) => isTestFile(f) && fs.existsSync(path.join(ROOT, f))) : [];
}

/** The commit this run read when it started: the one a passing run records, and the one it proves. */
const HEAD_AT_START = git(['rev-parse', 'HEAD']).out;
/** A passing run records the commit it proved, not whichever is current now (`scripts/lib/marker.ts`). */
const recordGreen = () => recordMarker(MARKER, HEAD_AT_START, git(['rev-parse', 'HEAD']).out);

/** Vitest's arguments for a run: `related` limits it to the import graph of `filters`, `run` takes every collected file. */
function vitestArgs(mode: 'related' | 'run', filters: string[], withTier2: boolean): string[] {
  // `vitest related <files>` and `vitest run`: related is the only mode that takes filters.
  const args = mode === 'related' ? ['related', ...filters, '--run'] : ['run'];
  args.push('--passWithNoTests');
  args.push('--reporter=default');
  args.push('--reporter=json', '--outputFile', REPORT);
  // The main run never holds the large browser-fixture suites; they run on their own, one file at a time.
  args.push('--exclude', 'tests/deep-*');
  if (!withTier2) args.push('--exclude', '**/*.perf.test.*');
  args.push('--exclude', '**/node_modules/**');
  return args;
}

/**
 * Runs one check, prints its line, and returns its status. A Tier 2 or Tier 3 check that fails prints `reported`, never
 * `FAIL`: the word says what the run does with it, and `record` is what decides that (`scripts/lib/summary.ts`).
 */
function run(label: string, cmd: string, args: string[], env: NodeJS.ProcessEnv = process.env, tier: 1 | 2 | 3 = 1): number {
  const t = Date.now();
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'inherit', 'inherit'], env });
  const status = r.status ?? 1;
  console.log(`${status === 0 ? 'ok      ' : tier === 1 ? 'FAIL    ' : 'reported'} ${label} (${((Date.now() - t) / 1000).toFixed(1)}s)`);
  return status;
}

/** What the last Vitest run proved, read from its JSON report; null when the report was not written. */
function report(): { files: number; tests: number; failed: string[] } | null {
  try {
    // `testResults` holds one entry per test file; the suite count includes every nested `describe`.
    const j = JSON.parse(fs.readFileSync(REPORT, 'utf8')) as { testResults?: unknown[]; numTotalTests?: number };
    return { files: j.testResults?.length ?? 0, tests: j.numTotalTests ?? 0, failed: failedFilesOf(ROOT, REPORT) };
  } catch { return null; }
}

function vitest(mode: 'related' | 'run', filters: string[], withTier2: boolean, label: string): { status: number; files: number; tests: number; failed: string[] } {
  try { fs.rmSync(REPORT, { force: true }); } catch { /* no stale report */ }
  const status = run(label, bin('vitest'), vitestArgs(mode, filters, withTier2));
  const r = report() ?? { files: 0, tests: 0, failed: [] };
  return { status, ...r };
}

/**
 * The static checks that read the whole tree: cheap enough to run on every tier, and the contract they hold (the tokens,
 * the registry, the card and page specifications, contrast) is affected by almost any change. They take no selection:
 * there is no import graph to narrow them with. Each carries its own tier: a token, registry or specification that is
 * out of date is a contract broken (Tier 1), and contrast is a pair that is hard to read (Tier 2).
 */
function staticChecks(into: { failed: string[]; reported: string[] }, { contrast = true }: { contrast?: boolean } = {}): void {
  const steps: [string, string[], 1 | 2][] = [
    ['tokens are fresh', ['scripts/tokens.ts', '--check'], 1],
    ...(fs.existsSync(path.join(ROOT, 'src', 'system', 'registry.ts')) ? [['the registry is fresh', ['scripts/registry.ts', '--check'], 1] as [string, string[], 1 | 2]] : []),
    ['specifications are consistent', ['scripts/check.ts'], 1],
    ...(fs.existsSync(path.join(ROOT, 'scripts', 'check.local.ts')) ? [["the product's own rules hold", ['scripts/check.local.ts'], 1] as [string, string[], 1 | 2]] : []),
    ...(contrast ? [['contrast holds in every theme and accent', ['scripts/contrast.ts'], 2] as [string, string[], 1 | 2]] : []),
  ];
  // Every step runs: a red in the first must not hide the second (no fail-fast anywhere in these commands).
  for (const [label, [script, ...args], tier] of steps) record(run(label, process.execPath, [script, ...args], process.env, tier), label, tier, into);
}

/** The type check every tier runs: the routes are generated, then TypeScript compiles the tree. Tier 3, so it reports. */
function typecheck(into: { failed: string[]; reported: string[] }): void {
  for (const [label, cmd, args] of [
    ['types: route types', bin('next'), ['typegen']],
    ['types: tsc --noEmit', bin('tsc'), ['--noEmit']],
  ] as [string, string, string[]][]) record(run(label, cmd, args, process.env, 3), label, 3, into);
}

/**
 * The run's Tier 2 report: every value this run recorded against the previous release (and the spread of the last five,
 * once three exist), sorted by change, then the commits since the baseline that reached each page. It is a report — no
 * branch of it fails the run — and it writes `out/perf-record.json` for the next release's baseline.
 */
async function reportTier2(values: Value[]): Promise<string[]> {
  const seed = await seedValues(ROOT);
  // Reporting is not a check: the values and the table are printed, and nothing it meets can fail the run (no project has
  // `cli/`, not every project is a git repository).
  const { lines, flagged } = await reportOrWarn({ root: ROOT, values, seed, previousTag: process.env.PREVIOUS_TAG });
  for (const line of lines) console.log(line);
  return flagged;
}

/** What a local Node major other than CI's leaves unjudged, said before any step runs. */
const ciGaps = (major: number): string[] => major === CI_NODE_MAJOR ? [] : [
  `sizes: html growth is not judged under another major (CI builds on Node ${CI_NODE_MAJOR}, this build used Node ${major})`,
  'everything else — the tests, the type check, lint, the build, the browser suites and the timed runs — is judged',
];


/** The Chrome every browser suite opens (scripts/lib/chrome.ts): `CHROME`, or the platform's usual install. */
const chromeAvailable = (): boolean => {
  const chrome = process.env.CHROME ?? (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : process.platform === 'win32' ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' : '/usr/bin/google-chrome');
  if (!fs.existsSync(chrome)) return false;
  return spawnSync(chrome, ['--version'], { encoding: 'utf8' }).status === 0;
};

/** The large browser-fixture tests cannot run without Chrome; say so, never that they passed. */
function deepTests(label: string, files: string[] = ['tests/deep-']): { status: number; ran: boolean } {
  if (!chromeAvailable()) {
    console.log(`not run ${label}: no Chrome (CHROME is unset and no browser was found)`);
    return { status: 0, ran: false };
  }
  return { status: run(label, bin('vitest'), ['run', ...files, '--no-file-parallelism']), ran: true };
}

const hasDeep = (): boolean => fs.existsSync(path.join(ROOT, 'tests')) && fs.readdirSync(path.join(ROOT, 'tests')).some((f) => f.startsWith('deep-') && /\.test\.tsx?$/.test(f));

/**
 * The browser suites (scripts/browser.ts), at the depths asked for. Its own line per suite is passed through; the JSON
 * line says what ran and what did not, and its exit 2 is a run with something not run, not a failure.
 */
function browser(depth: string, built = false, only?: string): Promise<{ ok: boolean; notRun: string[]; declared: string[]; ran: string[]; reported: string[]; findings: string[]; notes: string[]; tier2: Value[] }> {
  // Streamed as it arrives, not collected and printed when the child exits: a suite that stops making progress must be
  // visible in the log while it is stuck, never only after it finally returns or times out.
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['scripts/browser.ts', '--depth', depth, ...(built ? ['--built'] : []), ...(only ? ['--only', only] : [])], { cwd: ROOT });
    let out = '';
    let rest = '';
    const drain = (text: string) => {
      out += text;
      rest += text;
      let i: number;
      while ((i = rest.indexOf('\n')) >= 0) { console.log(rest.slice(0, i)); rest = rest.slice(i + 1); }
    };
    child.stdout.on('data', (d) => drain(String(d)));
    child.stderr.on('data', (d) => drain(String(d)));
    child.on('close', (status) => {
      if (rest.trim()) console.log(rest);
      const json = /^browser: (.*)$/m.exec(out);
      let state: { ran?: string[]; failed?: boolean; notRun?: string[]; declared?: string[]; reported?: string[]; findings?: string[]; notes?: string[]; tier2?: Value[] } | null = null;
      try { state = json ? JSON.parse(json[1]) : null; } catch { state = null; }
      // A size check that could not measure a page is a Tier 2 value: reported, never a gate. Only a FAIL from any other
      // suite fails the run.
      const failLines = out.split('\n').filter((l) => /^FAIL\s/.test(l));
      const sizeOnly = status === 1 && !!state && failLines.length > 0 && failLines.every((l) => /^FAIL\s+sizes\b/.test(l));
      if (status === 1 && !sizeOnly) {
        console.log(`test: browser suites FAIL (${out.split('\n').filter(Boolean).slice(-1)[0] ?? 'no output'})`);
        resolve({ ok: false, notRun: state?.notRun ?? [], declared: state?.declared ?? [], ran: state?.ran ?? [], reported: state?.reported ?? [], findings: state?.findings ?? [], notes: state?.notes ?? [], tier2: state?.tier2 ?? [] });
        return;
      }
      if (!state) {
        console.log(`test: browser suites FAIL (${out.split('\n').filter(Boolean).slice(-1)[0] ?? 'no output'})`);
        resolve({ ok: false, notRun: [], declared: [], ran: [], reported: [], findings: [], notes: [], tier2: [] });
        return;
      }
      resolve({ ok: true, notRun: state.notRun ?? [], declared: state.declared ?? [], ran: state.ran ?? [], reported: [...(state.reported ?? []), ...(sizeOnly ? ['sizes'] : [])], findings: state.findings ?? [], notes: state.notes ?? [], tier2: state.tier2 ?? [] });
    });
  });
}

/**
 * The steps `test:release` and the stages share, so a stage cannot drift from the release it is a part of. All three are
 * Tier 3 and every one of them reports: a build that does not compile is not a lint finding — the app cannot open, so it
 * fails Tier 1 through `build: next build` instead.
 */
const typeSteps = (): [string, () => number, 1 | 2 | 3][] => [
  ['types: route types', () => run('types: route types', bin('next'), ['typegen'], process.env, 3), 3],
  ['types: tsc --noEmit', () => run('types: tsc --noEmit', bin('tsc'), ['--noEmit'], process.env, 3), 3],
  ['lint: eslint .', () => run('lint: eslint .', bin('eslint'), ['.', '--ignore-pattern', '.meridian/'], process.env, 3), 3],
];

/** A production build; the size checks need the built app served, so they run inside the browser suites. */
const productionBuild = (): number => run('build: next build', bin('next'), ['build'], { ...process.env, MERIDIAN_TYPES_CHECKED: '1' });

/**
 * The route policy after a build. A build without the two flags writes no renderingMode, and the policy presupposes them:
 * the project's configuration, reported as declared (exit 2) and never a failure; any other non-zero is a red.
 */
function routePolicy(declared: string[], failed: string[]): void {
  const policy = run('route policy', process.execPath, ['scripts/route-policy.ts']);
  if (policy === 2) declared.push("route policy (the build writes no renderingMode: the project's next.config sets no cacheComponents and partialPrefetching)");
  else if (policy !== 0) failed.push('the route policy');
}

async function release(): Promise<number> {
  const notRun: string[] = [];
  /** What the project's own configuration left unrun: printed with its reason, and never holding the marker, because a rerun cannot change it. */
  const declared: string[] = [];
  /** Every Tier 1 failure this run met, printed together at the end: a red in one stage must not hide the next. */
  const failed: string[] = [];
  /** What a Tier 2 or Tier 3 check ran and found: named in the closing line, and nothing exits on it. */
  const reported: string[] = [];
  const into = { failed, reported };
  clearParts(ROOT);
  for (const gap of ciGaps(Number(process.versions.node.split('.')[0]))) console.log(`warn test:release: ${gap}`);
  staticChecks(into);
  for (const [label, step, tier] of typeSteps()) record(step(), label, tier, into);

  // Every Tier 1 test file: the performance convention is Tier 2 and is measured below, and this repository's browser
  // fixtures run on their own.
  const t1 = vitest('run', [], false, 'every Tier 1 test file (the browser fixtures and performance tests run on their own)');
  if (t1.status !== 0) failed.push('the test suite');
  if (hasDeep()) {
    const deep = deepTests('Tier 1 browser-fixture tests (tests/deep-*)');
    if (deep.status !== 0) failed.push('the browser-fixture tests');
    if (!deep.ran) notRun.push('browser-fixture tests (tests/deep-*) (no Chrome)');
  }
  // A production build, its routes declared as the policy says. The size checks need the built app served, so they run
  // inside the browser suites below, once, against the app they start.
  if (productionBuild() !== 0) failed.push('the production build');
  routePolicy(declared, failed);
  // The browser suites against that build: the sweeps first, then the timed runs alone on the quiet machine. The parts
  // dir is cleared first, so values the browser-fixture tests recorded into the same out/ are not this run's.
  clearParts(ROOT);
  // Every Tier 2 measurement this command carries: the performance tests record their values into the parts the
  // browser's finish gathers, and the browser's timed suites and sizes record theirs there too.
  runPerfTests(into);
  const browserRun = await browser(GATE_DEPTHS, true);
  if (!browserRun.ok) failed.push('a browser suite');
  notRun.push(...browserRun.notRun.map((s) => `browser suites (${s})`));
  declared.push(...browserRun.declared.map((s) => `browser suites (${s})`));
  // The Postgres code the skill's references hand a team lives outside tests/ and needs services: run it only where the
  // owner supplied them, and say it did not run otherwise, never that it passed.
  const missing = ['MERIDIAN_POSTGRES_URL', 'MERIDIAN_POOLER_URL', 'MERIDIAN_PG'].filter((k) => !process.env[k]);
  const postgresConfig = path.join(ROOT, 'scripts', 'fixtures', 'postgres', 'vitest.config.ts');
  if (fs.existsSync(postgresConfig)) {
    if (missing.length) {
      console.log(`not run Postgres tests: ${missing.join(', ')} is not set`);
      notRun.push(`Postgres tests (${missing.join(', ')} not set)`);
    }
    else if (run('Postgres tests', bin('vitest'), ['run', '--config', postgresConfig]) !== 0) failed.push('the Postgres tests');
  }
  const releaseValues = browserRun.tier2.length ? browserRun.tier2 : perfPartValues();
  const overBudget = [...(await reportTier2(releaseValues)), ...browserRun.reported.map((s) => `browser suites (${s})`)];
  reported.push(...browserRun.findings.map((s) => `audit (${s})`));
  for (const d of declared) console.log(`not run (declared by the project's configuration): ${d}`);
  if (!failed.length && !notRun.length) recordGreen();
  else if (notRun.length) console.log(`test:release: the marker is not advanced, because ${notRun.length} check${notRun.length === 1 ? '' : 's'} did not run`);
  const { line, exit } = summaryLine({ command: 'test:release', failed, notRun, declared, overBudget, reported, files: t1.files, tests: t1.tests });
  console.log(line);
  return exit;
}

/** Runs the `*.perf.test` files as the Tier 2 measurement they are: their result is reported and fails nothing. */
function runPerfTests(into: { failed: string[]; reported: string[] }): string[] {
  const perf = perfTestFiles(ROOT);
  if (!perf.length) return [];
  const label = `performance tests (${perf.length} file${perf.length === 1 ? '' : 's'})`;
  record(run(label, bin('vitest'), ['run', ...perf, '--passWithNoTests', '--reporter=default'], process.env, 2), label, 2, into);
  return perf;
}

/** The values the performance tests recorded into the parts directory this run. */
const perfPartValues = (): Value[] => readParts(ROOT).flatMap((p) => p.values);

/**
 * `pnpm test:t2`: Tier 2 only — contrast, the `*.perf.test` files, the sizes and the timed browser suites — compared
 * with the last run's record and never a gate. It always exits 0 and its last line is one of the four Tier 2 lines.
 */
async function measureTier2(): Promise<number> {
  if (!chromeAvailable()) {
    console.log(tier2ClosingLine({ noChrome: true, firstRun: false, slower: [] }));
    return 0;
  }
  const previous = readLastTier2(ROOT);
  const failed: string[] = [];
  const reported: string[] = [];
  const into = { failed, reported };
  let values: Value[] = [];
  try {
    if (fs.existsSync(path.join(ROOT, 'scripts', 'contrast.ts'))) {
      const label = 'contrast holds in every theme and accent';
      record(run(label, process.execPath, ['scripts/contrast.ts'], process.env, 2), label, 2, into);
    }
    clearParts(ROOT);
    const perf = runPerfTests(into);
    if (productionBuild() !== 0) console.log('warn test:t2: the production build failed, so no browser value was measured');
    const r = await browser(STAGE_DEPTHS.tier2, true);
    for (const s of r.declared) console.log(`not run (declared by the project's configuration): browser suites (${s})`);
    for (const s of r.notRun) console.log(`not run: browser suites (${s})`);
    // Values the perf tests recorded are read by the browser's finish alongside its own; when it ran nothing they are
    // still in the parts, so read them if the browser returned none.
    values = r.tier2.length ? r.tier2 : perf.length ? perfPartValues() : [];
    for (const s of r.findings) console.log(`reported: audit (${s})`);
    for (const s of r.notes) console.log(`reported: browser suites (${s})`);
    const slower = slowerSinceLast(values, previous);
    await reportTier2(values);
    console.log(tier2ClosingLine({ noChrome: false, firstRun: previous === null, slower }));
  } catch (e) {
    console.log(`warn test:t2: ${(e as Error).message}`);
    console.log(tier2ClosingLine({ noChrome: false, firstRun: previous === null, slower: [] }));
  }
  return 0;
}

/** The Tier 1 run: affected Tier 1 tests, static checks, types and lint reported; no deep, contrast, browser or smoke. */
async function affected(): Promise<number> {
  // A red run leaves the tree it proved and the test files it failed. The next run starts from that tree, so a fix runs
  // the failures it answers and the tests its own change reaches — not everything since the last green run.
  const last = readLastRun(ROOT);
  const retry = retryBaseline(last);
  const { ref, from } = retry ?? baseline();
  const { all: changed, present, deleted } = changedSince(ref);
  const where = `${changed.length} changed file${changed.length === 1 ? '' : 's'} since ${from}`;

  // Nothing changed and a green run is recorded: there is nothing to prove again.
  const marker = fs.existsSync(MARKER);
  // A red run of this very tree is not "nothing changed": its failures run once more, and a pass then is reported as a
  // retry and never advances the marker, because a pass with no cause found is flaky (`docs/testing.md`, "Flaky is red").
  const sameTree = retry !== null && changed.length === 0;
  if (!changed.length && marker && !sameTree) {
    console.log('test:t1: nothing changed since the last green run');
    return 0;
  }
  if (sameTree && retryNumber(last) === null) {
    console.log('test:t1: the tree has not changed since the run that failed, and it was retried once already: name the cause from the output, fix it, then run again');
    return 1;
  }
  // The identity of what this run proves; a run that cannot name it records no baseline rather than a wrong one.
  const tree = workingTree();

  /** Every Tier 1 failure this run met, printed together at the end: a red in one stage must not hide the next. */
  const failed: string[] = [];
  /** What a Tier 3 check ran and found: named in the closing line, and nothing exits on it. */
  const reported: string[] = [];
  const into = { failed, reported };
  /** The test files that failed, so a red run can hand the next one its smallest starting set. */
  const failedTests = new Set<string>();
  // A retry of unchanged bytes re-runs what could have been transient and nothing else. When the red run named no test
  // file — a browser fixture — there is no suite to re-run, and the stages below decide for themselves whether they run.
  const retryTests = sameTree ? (last?.failed ?? []) : null;
  const skipTests = retryTests !== null && retryTests.length === 0;
  // The checks that read the whole tree cannot say anything new about bytes they have already read: a retry of an
  // unchanged tree runs its failures, and nothing else (docs/testing.md, "Once per commit"). Contrast is Tier 2 and
  // is left to test:t2.
  if (!sameTree) {
    staticChecks(into, { contrast: false });
    typecheck(into);
  }
  // The same lint test:release runs, over the files this change touches. Tier 3, so it reports.
  const lintFiles = lintTargets(present);
  if (lintFiles.length) record(run(`lint: eslint on ${lintFiles.length} changed file${lintFiles.length === 1 ? '' : 's'}`, bin('eslint'), [...lintFiles, '--ignore-pattern', '.meridian/'], process.env, 3), 'lint: the changed files', 3, into);

  // The selection: every changed test and source file is a filter, and so is every test whose source names the path.
  const filters = new Set<string>();
  for (const f of present) {
    if (isTestFile(f) || isCode(f)) filters.add(f);
    for (const t of testsNaming(f)) filters.add(t);
  }
  // Every file the run before this one failed, whether or not this change reaches it: the failures are the point, and a
  // test the fix does not touch must still be proven.
  for (const f of last?.failed ?? []) if (fs.existsSync(path.join(ROOT, f))) filters.add(f);
  // A deleted source file has no importers to compute: an import graph that cannot see a change is not evidence that
  // nothing needs checking, so the whole tier runs. A deleted test is gone, and has nothing to run.
  const deletedCode = deleted.some((f) => isCode(f) && !isTestFile(f));
  // The paths a Tier 1 test may reach. A Tier 2 performance file is left out: its change is what test:t2 measures.
  const liveCode = [...present, ...deleted.filter((f) => !isTestFile(f))].filter((f) => isCode(f) && !isTier2(f));

  // Only documents no test names changed: no test reads them, and that is a complete answer rather than a reason to run
  // everything.
  if (changed.length && !liveCode.length && !filters.size) {
    recordGreen();
    console.log(`test:t1: no test is affected (${where})`);
    return 0;
  }

  const runRelated = filters.size > 0;
  // The whole tier runs when a deleted source file's importers cannot be computed, or when no selected test reached a
  // changed code file at all. Both are decided below, after the related run reports what it selected.
  let first = skipTests
    ? { status: 0, files: 0, tests: 0, failed: [] as string[] }
    : runRelated
      ? vitest('related', [...filters], false, 'tier 1 tests related to the change')
      : vitest('run', [], false, 'tier 1 tests (nothing identifies a smaller set)');

  if (first.status !== 0) failed.push('the tests affected by the change');
  for (const f of first.failed) failedTests.add(f);

  // A deleted source file, or a code change no test reaches, runs the whole tier: the import graph is not evidence that
  // nothing needs checking. A related run that failed has already said what it could not prove; the whole tier still runs.
  const uncovered = deletedCode || (first.status === 0 && runRelated && first.files === 0 && liveCode.length > 0);
  if (uncovered && runRelated) {
    console.log(`test:t1: ${deletedCode ? 'a deleted source file' : 'no test reaches the changed code'}, so the whole tier runs`);
    first = vitest('run', [], false, 'tier 1 tests (whole tier)');
    if (first.status !== 0) failed.push('a test in the whole tier');
    for (const f of first.failed) failedTests.add(f);
  }

  if (!failed.length && !sameTree) {
    recordGreen();
    // A green run leaves nothing for the next one to retry.
    clearLastRun(ROOT);
  }
  // The retry of an unchanged tree is reported whatever it found: a pass here answers no cause, so it is flaky, not green.
  if (sameTree) console.log(`test:t1: this run is a retry of the tree that failed, not of a fix: ${failed.length ? 'it failed again, so the cause is in its output' : 'it passed, which reports a flaky check and does not advance the marker'}`);
  // A red run hands the next one its failures and the tree they were proven on, so a fix runs the smallest set that proves it.
  if (failed.length) {
    if (tree) writeLastRun(ROOT, { tree, failed: [...failedTests].sort(), retries: sameTree ? retryNumber(last)! : 0 });
    else clearLastRun(ROOT);
  }
  if (!first.files) console.log(`test:t1: no test is affected (${where})`);
  const { line, exit } = summaryLine({ command: 'test:t1', failed, notRun: [], declared: [], overBudget: [], reported, covers: 'every Tier 1 check', ...(first.files ? { files: first.files, tests: first.tests } : {}) });
  console.log(line);
  return exit;
}

/** The stages of `test:release`, one CI job each. */
const STAGES = ['static', 'sweep', 'deep', 'tier2'] as const;
const SWEEPS = ['audit', 'interactions', 'keyboard', 'rest'] as const;

/** A stage's last line and exit: 1 for a failed check, 2 for a check the environment could not run, else 0. */
function stageExit(name: string, failed: string[], notRun: string[], declared: string[], overBudget: string[], reported: string[] = [], counts?: { files: number; tests: number }): number {
  for (const d of declared) console.log(`not run (declared by the project's configuration): ${d}`);
  const { line, exit } = summaryLine({ command: `test:${name}`, failed, notRun, declared, overBudget, reported, covers: 'every check the stage runs', ...(counts ?? {}) });
  console.log(line);
  return exit === 0 && notRun.length ? 2 : exit;
}

/** The static checks, the dependency audit, the type check and lint (reported), every Tier 1 Vitest file, the build and the route policy. */
function stageStatic(): number {
  const into = { failed: [] as string[], reported: [] as string[] };
  const declared: string[] = [];
  staticChecks(into); runAuditGate(into);
  for (const [label, step, tier] of typeSteps()) record(step(), label, tier, into);
  const t1 = vitest('run', [], false, 'every Tier 1 test file (the browser fixtures and performance tests run on their own)');
  if (t1.status !== 0) into.failed.push('the test suite');
  if (productionBuild() !== 0) into.failed.push('the production build');
  routePolicy(declared, into.failed);
  return stageExit('stage static', into.failed, [], declared, [], into.reported, { files: t1.files, tests: t1.tests });
}

/** A production build, then one function sweep against it. */
async function stageSweep(name: string): Promise<number> {
  const failed: string[] = [];
  const declared: string[] = [];
  const notRun: string[] = [];
  if (productionBuild() !== 0) failed.push('the production build');
  clearParts(ROOT);
  const r = await browser('fn', true, name);
  if (!r.ok) failed.push('a browser suite');
  notRun.push(...r.notRun.map((s) => `browser suites (${s})`));
  declared.push(...r.declared.map((s) => `browser suites (${s})`));
  const reported = [
    ...r.reported.map((s) => `browser suites (${s})`),
    ...r.findings.map((s) => `audit (${s})`),
    ...r.notes.map((s) => `browser suites (${s})`),
  ];
  return stageExit(`stage sweep ${name}`, failed, notRun, declared, [], reported);
}

/** The deep tests the changes since `since` reach, optionally one part of them; none reached is a decision, not a skip. */
function stageDeep(since: string, part: { i: number; n: number } | null): number {
  const list = git(['diff', '--name-only', `${since}..HEAD`]);
  if (!list.ok) { console.error(`test-run: --since ${since} does not resolve to a range ending at HEAD`); return 1; }
  const plan = deepPlan(list.out.split('\n').filter(Boolean), deepReach);
  const selected = plan.all ? deepFiles() : plan.files;
  if (!selected.length) {
    console.log(`not run: tests/deep-* (no change since ${since} reaches them)`);
    return 0;
  }
  const files = part ? deepPart(selected, part.i, part.n) : selected;
  if (!files.length) {
    console.log(`deep tests${part ? ` (part ${part.i}/${part.n})` : ''}: none in this part`);
    return 0;
  }
  console.log(`deep tests${part ? ` (part ${part.i}/${part.n})` : ''}: ${files.join(', ')}`);
  const deep = deepTests('Tier 1 browser-fixture tests (tests/deep-*)', files);
  return stageExit('stage deep', deep.status !== 0 ? ['the browser-fixture tests'] : [], deep.ran ? [] : ['browser-fixture tests (tests/deep-*) (no Chrome)'], [], []);
}

/** Contrast, the performance tests, a build, then the timed suites and the size values, recorded. Reports; never fails. */
async function stageTier2(): Promise<number> {
  const failed: string[] = [];
  const reported: string[] = [];
  const into = { failed, reported };
  if (fs.existsSync(path.join(ROOT, 'scripts', 'contrast.ts'))) {
    const label = 'contrast holds in every theme and accent';
    record(run(label, process.execPath, ['scripts/contrast.ts'], process.env, 2), label, 2, into);
  }
  if (productionBuild() !== 0) console.log('warn test:stage tier2: the production build failed, so no value was measured');
  clearParts(ROOT);
  const perf = runPerfTests(into);
  const r = await browser(STAGE_DEPTHS.tier2, true);
  const values = r.tier2.length ? r.tier2 : perf.length ? perfPartValues() : [];
  const overBudget = [...(await reportTier2(values)), ...r.reported.map((s) => `browser suites (${s})`)];
  const findings = [...into.reported, ...r.findings.map((s) => `audit (${s})`), ...r.notes.map((s) => `browser suites (${s})`)];
  // The whole stage is Tier 2: what it finds is reported, never a red, so the job holding it can never fail the release.
  stageExit('stage tier2', [], r.notRun.map((s) => `browser suites (${s})`), r.declared.map((s) => `browser suites (${s})`), overBudget, [...reported, ...findings]);
  return 0;
}

function stageMain(argv: string[]): Promise<number> | number {
  const [name, ...rest] = argv;
  if (!STAGES.includes(name as (typeof STAGES)[number])) {
    console.error(`test-run: unknown stage "${name ?? ''}"; the stages are ${STAGES.join(', ')}`);
    return 1;
  }
  if (name === 'static' || name === 'tier2') {
    if (rest.length) { console.error(`test-run: stage ${name} takes no arguments`); return 1; }
    return name === 'static' ? stageStatic() : stageTier2();
  }
  if (name === 'sweep') {
    if (rest.length !== 1 || !SWEEPS.includes(rest[0] as (typeof SWEEPS)[number])) {
      console.error(`test-run: stage sweep takes one of ${SWEEPS.join(', ')}`);
      return 1;
    }
    return stageSweep(rest[0]!);
  }
  const sinceAt = rest.indexOf('--since');
  const partAt = rest.indexOf('--part');
  const since = sinceAt >= 0 ? rest[sinceAt + 1] : undefined;
  const partText = partAt >= 0 ? rest[partAt + 1] : undefined;
  const part = partText === undefined ? null : /^(\d+)\/(\d+)$/.exec(partText);
  const known = rest.length === (sinceAt >= 0 ? 2 : 0) + (partAt >= 0 ? 2 : 0);
  if (!since || since.startsWith('--') || !known || (partText !== undefined && (!part || Number(part[1]) < 1 || Number(part[1]) > Number(part[2])))) {
    console.error('test-run: stage deep takes --since <ref> and optionally --part i/n (1 <= i <= n)');
    return 1;
  }
  if (!git(['rev-parse', '--verify', '--quiet', `${since}^{commit}`]).ok) {
    console.error(`test-run: --since ${since} does not name a commit`);
    return 1;
  }
  return stageDeep(since, part ? { i: Number(part[1]), n: Number(part[2]) } : null);
}

if (import.meta.main) {
  const tier = process.argv[2];
  const extra = process.argv.slice(3);
  if (tier === 'stage') process.exit(await stageMain(extra));
  if (extra.length || !['t1', 't2', 'release'].includes(tier ?? '')) {
    console.error('test-run: takes one of t1, t2 or release, and nothing else. Use pnpm test:t1, pnpm test:t2 or pnpm test:release.');
    process.exit(1);
  }
  process.exit(tier === 'release' ? await release() : tier === 't2' ? await measureTier2() : await affected());
}
