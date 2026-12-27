/**
 * The browser suites: a production build walked by a real browser, run by `test:t2`, `test:release` and the
 * after-release sweeps.
 *
 *   node scripts/browser.ts --depth fn[,timed] [--only audit|interactions|keyboard|rest] [--built] [--browsers <n>] [--no-navigation]
 *
 * `fn` is the function-only set, run by `test:release` and the after-release sweeps:
 * scripts/navigate.ts with its budgets unjudged, the audit of every page at every width in both themes
 * (scripts/audit.ts), every control pressed and every link followed (scripts/interactions.ts), the whole keyboard path
 * (scripts/keyboard.ts), the assistant walk-through (scripts/assistant.ts), the frame at its boundaries
 * (scripts/frame.ts), the keyboard path at 768, the product's own `browserChecks` and the `personas` of
 * scripts/verify.config.ts. The frame and the path at 768 start from every workspace's home, or from the landing route
 * alone where the product has fewer than two workspaces.
 *
 * `--only` runs one function sweep and is valid only with `fn`: `audit`, `interactions` (every control pressed),
 * `keyboard`, or `rest` (navigation unjudged, the personas, the assistant walk-throughs, the frame and the keyboard path
 * at 768, the product's own checks and the build's sizes). Where the product has an assistant, each of the first three
 * starts the fake LLM and restarts the server with the `ASSISTANT_*` variables, as the full run does, and prints a
 * `server:` line naming that mode; the sweeps not asked for are printed as declared, left to their own jobs. Without
 * `--only`, every sweep runs, in this one process, holding a ceiling of browsers between them: `--browsers <n>`, and one browser per two cores by default, each check
 * weighted by the `browsers` it declares. A check that watches a wall-clock window otherwise judges the machine, not the
 * product — the same page that settles in 12.5 s alone takes 25.4 s beside a dozen browsers.
 *
 * `timed` is what judges a time: the navigation of every rail route with its budgets
 * judged, the live-data checks (scripts/live.ts), the product's own `timedChecks`, the Web Vitals floors
 * (scripts/vitals.ts), whether each part stands where its still card stood (scripts/arrival.ts) and what a change of
 * place, of the assistant and of the period animates (scripts/motion.ts). The motion check needs the assistant on: where
 * no function sweep has started the app that way, the fake LLM and an app of its own are started for it and stopped after
 * it. A quiet machine gives truer figures, nobody waits for one, and each timed figure is reported with
 * the conditions it was taken in and never blocks. It runs last, alone. It is Tier 2: a suite that prints FAIL is listed
 * under `reported` and leaves the run green; a suite that could not run is `not run`, never ok; and a suite whose only
 * unrun steps are about something this product does not have is `n/a`, with the reason.
 *
 * `--no-navigation` leaves the timed navigation out of the run; the other timed suites, the function navigation and the
 * persona checks still run. The after-release Tier 2 comparison asks for the timed depth this way because navigation
 * timings are not in its table.
 *
 * `--built` reuses the production build the caller already made (test:release builds once).
 *
 * The build's sizes (scripts/sizes.ts) run once against the app this run starts, whatever the depth (the `rest` sweep
 * owns them in the fn set, the timed suites beside them elsewhere): first-load bytes of every route and every page's
 * gzipped HTML, each against its budget and baseline. The HTML needs an app serving the
 * build, so it runs here rather than beside the build itself, which starts nothing.
 *
 * The presses and the walk-throughs change data, so nothing runs against a backend that is not proven local: a data URL
 * that resolves to another host, or an adopted project that has not said where its presses go, reports the browser not
 * run with the reason, never passed. Chrome absent is the same. One line per suite (`ok`, `FAIL` or `not run`), then
 * `browser: {...}` with what ran. Exit 0 when every suite that ran passed, 1 when one failed, 2 when nothing failed and
 * something did not run.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';

import { answers, bin, freePort, spawnNext } from './lib/bin.ts';
import { CHROME, launch } from './lib/chrome.ts';
import { fakeModelArgs, fakeModelProblems, type FakeModelStep } from './lib/config-hooks.ts';
import { declaredNotRun, selectSmokeRoutes } from './lib/coverage.ts';
import { browserGone } from './lib/stall.ts';
import { afterSetupStep, FN_SWEEPS, measuredOutcome, navigationPlan, navigationRuns, periodArgs, sweepsFor, TIMED_SUITES, timedOutcome, timedSuites, type FnSweep, type TimedSuite } from './lib/browser-plan.ts';
import { auditFindings } from './lib/audit-findings.ts';
import { capacityFrom, pool } from './lib/pool.ts';
import { workspaceHomes } from './lib/journey.ts';
import { clearParts, readParts } from './lib/tier2.ts';
import { envValues, unsafeDataUrls } from './lib/data-url.ts';
import { APP_DIR, discover, railRoutes } from './lib/routes.ts';
import { sampleSurfaces } from './lib/sample.ts';
import { holdArgs } from './lib/args.ts';
import { motionPeriodRoute } from './lib/team-config.ts';
import verifyConfig from './verify.config.ts';

/** The fields of the team's config the browser suites read, each optional: an older product's config has only some. */
type BrowserConfig = {
  fakeApi?: { script: string; env: string };
  noLiveApi?: true;
  dataUrls?: string[];
  allowRemoteData?: true;
  browserChecks?: (string | { script: string; browsers: number })[];
  timedChecks?: string[];
  navigationChecks?: { path: string }[];
  smokeRoutes?: string[];
  fakeModel?: FakeModelStep[];
  personas?: Record<string, { cookie: { name: string; value: string }; expectedRoutes: readonly string[]; deniedProbe?: Record<string, string>; pressRoutes?: readonly string[] }>;
  refusal?: 'explain' | 'absent';
};
const config = verifyConfig as BrowserConfig;

const ROOT = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
holdArgs('browser', args, ['--depth', '--only', '--built', '--browsers', '--no-navigation']);
const opt = (k: string, d: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] ?? d : d; };
const depth = new Set(opt('--depth', 'fn').split(',').map((s) => s.trim()).filter(Boolean));
const built = args.includes('--built');
/** Whether the timed depth includes navigation: `--no-navigation` leaves it out (the after-release comparison asks for that). */
const navigation = !args.includes('--no-navigation');
const timed = new Set(timedSuites(TIMED_SUITES, { navigation }));
const timedSuite = (s: TimedSuite) => timed.has(s);
/**
 * How many browsers the function sweeps may hold open between them. Each job is weighted by the `browsers` it opens, so
 * the ones that judge a wall-clock window are not competing with browsers this run started.
 */
const browsers = capacityFrom(opt('--browsers', ''), availableParallelism());
const want = (d: string) => depth.has(d);
const onlyAt = args.indexOf('--only');
if (onlyAt >= 0 && !want('fn')) {
  console.error('browser: --only is valid only with --depth fn');
  process.exit(1);
}
let sweeps: Set<FnSweep>;
try { sweeps = sweepsFor(onlyAt >= 0 ? (args[onlyAt + 1]?.startsWith('--') ? '' : args[onlyAt + 1] ?? '') : undefined); }
catch (e) { console.error(`browser: ${(e as Error).message}`); process.exit(1); }
/** Whether this run executes a function sweep: `fn` is asked for, and `--only` (when given) names it. */
const sweep = (s: FnSweep) => want('fn') && sweeps.has(s);
/** What the navigation block runs: `--no-navigation` leaves out the timed navigation only. */
const navRuns = navigationRuns({ rest: sweep('rest'), timed: want('timed'), navigation });

type Status = 'ok' | 'warn' | 'FAIL' | 'not run' | 'n/a';
type Ran = { status: number | null; out: string; err: string; took: number };

const started = Date.now();
const secs = (since: number) => (Date.now() - since) / 1000;
const lines: string[] = [];
const log = (s: string) => { console.log(s); lines.push(s); };
const notRun: string[] = [];
/** What a project left unrun by configuration (no navigation check, no rail behind More on a phone): reported, never holding the marker. */
const declared: string[] = [];
let failed = false;
const ran: string[] = [];
/** The timed suites that printed FAIL: Tier 2, reported and never failing the run. */
const reported: string[] = [];
const notes: string[] = [];
/** What a Tier 2 check ran and found — the audit's small targets, low contrast, heading holes and nested scrollers —
 *  counted so the run's closing line names them, and nothing exits on them. */
const findings: string[] = [];

function phase(status: Status, name: string, took: number | null, detail = ''): void {
  log(`${status.padEnd(7)} ${name}${took === null ? '' : ` (${took.toFixed(1)}s)`}${detail ? ` ${detail}` : ''}`);
}
function beneath(text: string, keep = 60): void {
  for (const l of text.split('\n').filter((l) => l.trim()).slice(-keep)) log(`        ${l}`);
}

// ---- what is safe to run against ----

/**
 * The `.env` files Next loads into the build and the server, in its own order: a later file wins over an earlier one.
 * A line the reader cannot read is named with its file and line, never skipped — see `envValues` for why.
 */
function envFiles(): { values: Record<string, string>; unreadable: string[] } {
  const values: Record<string, string> = {};
  const unreadable: string[] = [];
  for (const f of ['.env', '.env.production', '.env.local', '.env.production.local']) {
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    const read = envValues(fs.readFileSync(p, 'utf8'));
    Object.assign(values, read.values);
    unreadable.push(...read.unreadable.map((n) => `${f}:${n}`));
  }
  return { values, unreadable };
}

/** Why the presses and the walk-throughs cannot run here, or null when they can. Decided before anything starts. */
function unsafeBackend(): { reason: string; fix: string } | null {
  const manifest = path.join(ROOT, '.meridian/manifest.json');
  if (fs.existsSync(manifest) && JSON.parse(fs.readFileSync(manifest, 'utf8')).route === 'adopt' && !config.fakeApi && !config.noLiveApi) {
    return {
      reason: 'no fakeApi or noLiveApi',
      fix: 'this project kept its own data layer: set fakeApi or noLiveApi in scripts/verify.config.ts — fakeApi: { script, env } starts a fake API the browser stage builds and serves the app against, and noLiveApi: true says the pages read and write nothing outside this repository',
    };
  }
  const { values: fromFiles, unreadable } = envFiles();
  // A `.env` line this cannot read is a backend it cannot see: the presses press Delete and Revoke, so it refuses rather
  // than run against a machine nobody has looked at. `allowRemoteData` is the person taking that responsibility.
  if (unreadable.length && !config.allowRemoteData) {
    return {
      reason: `a .env line this gate cannot read: ${unreadable[0]}${unreadable.length > 1 ? ` (+${unreadable.length - 1} more)` : ''}`,
      fix: 'the presses and the walk-throughs must know where the data goes before they run. Write each variable as NAME=value (dotenv\'s own `export NAME=value` is read too), or set allowRemoteData in scripts/verify.config.ts once you have checked that line yourself',
    };
  }
  const named = ['DATABASE_URL', ...(config.dataUrls ?? [])];
  const offenders = unsafeDataUrls(Object.fromEntries(named.map((name) => [name, process.env[name] ?? fromFiles[name] ?? ''])), {
    PGHOST: process.env.PGHOST ?? fromFiles.PGHOST,
    PGHOSTADDR: process.env.PGHOSTADDR ?? fromFiles.PGHOSTADDR,
    PGSERVICE: process.env.PGSERVICE ?? fromFiles.PGSERVICE,
  });
  if (offenders.length && !config.allowRemoteData) {
    return {
      reason: `data URL not proven local: ${offenders.join(', ')}`,
      fix: `a data destination is not proven local (${offenders.join(', ')}): point the data URL at a local backend — an explicit loopback address or an owned local socket, forwarding an owned container to loopback rather than trusting its DNS name`,
    };
  }
  return null;
}

// ---- the processes ----

const children: ChildProcess[] = [];
const suites = new Set<ChildProcess>();
function stop(c: ChildProcess) { try { process.kill(-c.pid!, 'SIGTERM'); } catch { /* already gone */ } }
/** Every child is asked, not killed: each suite ends its own Chrome on SIGTERM. */
function stopAll() { for (const c of children) stop(c); for (const c of suites) c.kill('SIGTERM'); }
process.on('exit', stopAll);
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => process.exit(sig === 'SIGINT' ? 130 : 143));

function run(script: string, extra: string[], env: NodeJS.ProcessEnv = process.env): Promise<Ran> {
  const t = Date.now();
  // Announced before it starts, not only after: a suite that stops making progress leaves its command line as the last
  // line of the log, so where it stalled is visible without attaching to the process.
  console.log(`… ${script}${extra.length ? ` ${extra.join(' ')}` : ''}`);
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, ...extra], { cwd: ROOT, env });
    suites.add(child);
    let out = '';
    let err = '';
    // Streamed as it arrives and captured for the report: a suite that stops making progress is visible in the log at
    // once, instead of the log staying silent until the child finally exits.
    child.stdout.on('data', (d) => { out += d; process.stdout.write(d); });
    child.stderr.on('data', (d) => { err += d; process.stderr.write(d); });
    child.on('close', (status) => { suites.delete(child); resolve({ status, out: out.trim(), err: err.trim(), took: secs(t) }); });
  });
}

function step(name: string, cmd: string, a: string[], env: NodeJS.ProcessEnv = process.env): Ran {
  const t = Date.now();
  const r = spawnSync(cmd, a, { cwd: ROOT, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const status = r.status ?? 1;
  phase(status === 0 ? 'ok' : 'FAIL', name, secs(t));
  if (status !== 0) { beneath((r.stdout ?? '') + (r.stderr ?? '')); failed = true; }
  return { status, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim(), took: secs(t) };
}

/**
 * The built app started on its own port, and whether it answered. `fatal` says whether not starting is the run's
 * failure or the caller's to weigh: the app the sweeps measure is fatal, a second server one check needed is not — and
 * the caller judges that one by `ok`, so a failure already recorded stays recorded.
 */
async function start(env: NodeJS.ProcessEnv, fatal = true): Promise<{ port: number; server: ChildProcess; ok: boolean }> {
  const port = await freePort();
  const server = spawnNext(port, env);
  children.push(server);
  if (!(await answers(port))) {
    if (fatal) {
      phase('FAIL', 'the built app did not start', null);
      failed = true;
    }
    return { port, server, ok: false };
  }
  return { port, server, ok: true };
}

/** What a suite's exit code says: 0 passed, 2 left a case unrun (neither pass nor failure), anything else failed. */
const outcomeOf = (r: Ran): 'ok' | 'FAIL' | 'not run' => (r.status === 0 ? 'ok' : r.status === 2 ? 'not run' : 'FAIL');

function report(name: string, r: Ran): void {
  const status = outcomeOf(r);
  phase(status, name, r.took);
  if (status === 'ok') ran.push(name);
  else if (status === 'FAIL') { failed = true; beneath(`${r.out}\n${r.err}`); }
  else {
    // A suite that stopped because the browser did says why in its own one line, and the closing line carries that reason
    // rather than the suite's name alone: "it did not run" is the verdict, and the reason is what someone acts on.
    const stopped = /^not run: (.+)$/m.exec(r.out)?.[1];
    // A suite left unrun only by the project's own configuration — a rail route with no navigation check, a rail not
    // behind More on a phone — is not waiting on evidence a rerun could bring. It is reported as not run with its reason and
    // does not hold the last-green marker; anything else not run is evidence missing, and does.
    const entries = notRunEntries(r.out);
    if (stopped) notRun.push(`${name} (${stopped})`);
    else if (entries.length && entries.every(declaredNotRun)) declared.push(`${name}: ${entries.join('; ')}`);
    else notRun.push(name);
  }
  if (status === 'ok' && r.out) beneath(r.out, 6);
  // A suite can pass and still have found something: the audit sorts its own findings, and what it reports is counted for
  // the closing line rather than read as an issue of this run's exit.
  findings.push(...auditFindings(r.out));
  notes.push(...relaunchNotes(r.out));
}

/** A timed suite: its verdict goes through `timedOutcome`, so a FAIL is reported with its output and the run stays green. */
function reportTimed(name: string, r: Ran): void {
  if (timedOutcome(outcomeOf(r)) !== 'reported') { report(name, r); return; }
  phase('FAIL', name, r.took);
  reported.push(name);
  beneath(`${r.out}\n${r.err}`);
}

/** A timed suite that could not run: a line of its own and an entry in the closing line, each with the reason. */
function leftUnrun(name: string, took: number | null, why: string): void {
  phase('not run', name, took, `(${why})`);
  notRun.push(`${name} (${why})`);
}

/** The arrival or the motion check, run against `base` and reported as `measuredOutcome` reads it. */
async function measure(script: 'arrival' | 'motion', name: string, base: string): Promise<void> {
  const r = await run(`scripts/${script}.ts`, ['--base', base, ...(script === 'motion' ? periodArgs(motionPeriodRoute) : [])]);
  const { status, reason } = measuredOutcome(script, r, { assistant: hasAssistant, period: motionPeriodRoute !== null, pages: discover() });
  if (status === 'n/a') phase('n/a', name, r.took, `(${reason})`);
  else if (status === 'not run') leftUnrun(name, r.took, reason);
  else reportTimed(name, r);
}

/**
 * The pages a suite measured again on a fresh browser because the one before it stopped painting, as one line. A retry
 * that passes must stay visible: a stall that recurs on every run has to reach the closing line, not sit in the log as a
 * `warn` nobody counts.
 */
function relaunchNotes(out: string): string[] {
  const line = /^navigate: (\{.*\})$/m.exec(out)?.[1];
  if (!line) return [];
  try {
    const list = (JSON.parse(line) as { relaunched?: { route: string; device: string }[] }).relaunched ?? [];
    if (!list.length) return [];
    const where = list.map((r) => `${r.route} ${r.device}`).join(', ');
    return [`the browser stopped drawing frames ${list.length} ${list.length === 1 ? 'time' : 'times'}; relaunched (${where})`];
  } catch { return []; }
}

/** The `notRun` list a suite's own summary printed (`navigate: {...}`), or nothing when it printed none. */
function notRunEntries(out: string): string[] {
  const line = /^navigate: (\{.*\})$/m.exec(out)?.[1];
  if (!line) return [];
  try { return (JSON.parse(line) as { notRun?: string[] }).notRun ?? []; } catch { return []; }
}

function finish(): never {
  stopAll();
  // The Tier 2 values this run's suites recorded, gathered once: the run's table and record (test-run) read them.
  const tier2 = readParts(ROOT).flatMap((p) => p.values);
  clearParts(ROOT);
  const state = { ran, failed, notRun, declared, reported, findings, notes, tier2, seconds: Number(secs(started).toFixed(1)) };
  log(`browser: ${JSON.stringify(state)}`);
  process.exit(failed ? 1 : notRun.length ? 2 : 0);
}

// ---- the sequence ----

const missing: string[] = [];
if (!fs.existsSync(CHROME)) missing.push(`Chrome not found at ${CHROME} (set CHROME)`);
else if (spawnSync(CHROME, ['--version'], { encoding: 'utf8' }).status !== 0) missing.push(`Chrome at ${CHROME} does not run (set CHROME)`);
const unsafe = unsafeBackend();
if (unsafe) missing.push(unsafe.fix);
const fakeSteps = config.fakeModel ?? [];
const stepProblems = fakeModelProblems(fakeSteps);
if (stepProblems.length) missing.push(...stepProblems);

if (missing.length) {
  for (const m of missing) log(`not run browser: ${m}`);
  for (const d of ['fn', 'timed']) if (want(d)) notRun.push(`${d}: ${missing.join('; ')}`);
  finish();
}
if (!depth.size) finish();

if (!built) {
  const build = step('build: next build', bin('next'), ['build'], { ...process.env, MERIDIAN_TYPES_CHECKED: '1' });
  const onwards = afterSetupStep(build.status === 0, 'the build', 'the app cannot open, so nothing else can run');
  if (!onwards.carryOn) { notRun.push(...onwards.notRun); finish(); }
}

// The assistant is off unless configured: blanked, not deleted, because `next start` loads `.env.local` itself and does
// not overwrite a variable that is already set.
const clean: NodeJS.ProcessEnv = { ...process.env };
for (const k of ['ASSISTANT_PROVIDER', 'ASSISTANT_API_KEY', 'ASSISTANT_MODEL', 'ASSISTANT_BASE_URL', ...Object.keys(clean).filter((k) => k.startsWith('ASSISTANT_'))]) clean[k] = '';

let app = clean;
if (config.fakeApi) {
  const api = spawn(process.execPath, [config.fakeApi.script, '--port', '0'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'], detached: true });
  children.push(api);
  const apiUrl = await new Promise<string>((resolve) => {
    let buf = '';
    api.stdout!.on('data', (d) => { buf += String(d); const m = /listening on (\S+)/.exec(buf); if (m) resolve(m[1]); });
    api.on('close', () => resolve(''));
  });
  if (!apiUrl) { phase('FAIL', `the fake API (${config.fakeApi.script}) did not start`, null); failed = true; finish(); }
  app = { ...clean, [config.fakeApi.env]: apiUrl };
  phase('ok', 'the fake API', null, `is serving at ${apiUrl} (${config.fakeApi.env})`);
}

const hasAssistant = fs.existsSync(path.join(ROOT, APP_DIR, 'api/assistant/route.ts'));
const hasLiveSample = sampleSurfaces(ROOT, APP_DIR).members;
const own = (config.browserChecks ?? []).map((c) => (typeof c === 'string' ? { script: c, browsers: 1 } : c));
const ownTimed = config.timedChecks ?? [];
const refusal = config.refusal === 'absent'
  ? { absent: true, selector: '[data-missing-page]', page: 'the missing page' }
  : { absent: false, selector: '[data-no-access]', page: 'NoAccess' };

/** The fake LLM on a port of its own; `url` is empty when it did not start. */
async function startFakeLlm(): Promise<{ url: string; child: ChildProcess }> {
  const child = spawn(process.execPath, ['scripts/fake-llm.ts', '--port', '0', ...fakeModelArgs(fakeSteps)], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'], detached: true });
  children.push(child);
  const url = await new Promise<string>((resolve) => {
    let buf = '';
    child.stdout!.on('data', (d) => { buf += String(d); const m = /fake-llm listening on (\S+)/.exec(buf); if (m) resolve(m[1]); });
    child.on('close', () => resolve(''));
  });
  return { url, child };
}
/** The app's environment with the assistant on, answered by the fake LLM at `llmUrl`. */
const assistantEnv = (llmUrl: string, key: string): NodeJS.ProcessEnv => ({ ...app, ASSISTANT_PROVIDER: 'openai-compatible', ASSISTANT_BASE_URL: llmUrl, ASSISTANT_API_KEY: key, ASSISTANT_MODEL: 'fake' });
/** A distinctive key per run: the walk-through searches everything the browser can get for it. */
const assistantKey = () => `browser-${randomBytes(16).toString('hex')}`;

let server = await start(app);
/** Whether `server` has the assistant on: the function sweeps restart it that way, and the motion check needs it. */
let assistantOn = false;
const up = afterSetupStep(server.ok, 'the app server', 'it did not start');
if (!up.carryOn) { notRun.push(...up.notRun); finish(); }

// The size checks, against the app this run started: first-load bytes from the build's own stats, then every page's
// gzipped HTML through the served response. One call, once, so neither figure is measured twice. Each verdict is its own
// phase, as the check prints it: a FAIL fails the run, and a warning ("growth not configured") is never reported as a
// pass — an adopted project has no HTML baseline until it records one.
// The sizes are part of the `rest` sweep: a run that asks for another sweep alone leaves them out.
if ((!want('fn') && timedSuite('sizes')) || sweep('rest')) {
  const sized = await run('scripts/sizes.ts', ['--base', `http://127.0.0.1:${server.port}`]);
  const verdicts = sized.out.split('\n').flatMap((l) => {
    const m = /^(ok|warn|FAIL|not run)\s+(first-load|html)\s+(.*)$/.exec(l);
    return m ? [{ status: m[1] as Status, name: m[2], detail: m[3] }] : [];
  });
  if (!verdicts.length) { failed = true; phase('FAIL', 'sizes', sized.took, '(printed no verdict)'); beneath(`${sized.out}\n${sized.err}`); }
  for (const v of verdicts) {
    phase(v.status, `sizes: ${v.name}`, sized.took, v.detail);
    if (v.status === 'FAIL') { failed = true; beneath(sized.out.split('\n').filter((l) => l.startsWith('FAIL')).join('\n')); }
    else if (v.status === 'warn') {
      // A figure past its budget, or growth not judged under this Node major: reported with its numbers, never a failure
      // and never a not-run — the check ran and said what it measured (Tier 2, docs/testing.md).
      ran.push(`sizes: ${v.name}`);
    }
    else if (v.status === 'not run') {
      // A size check left unrun because the baseline is the release's, not the project's, is the project's own
      // configuration (declaredNotRun): reported with the reason, and not holding the marker any more than navigation is.
      const entry = `sizes: ${v.name}${v.detail ? ` (${v.detail})` : ''}`;
      (declaredNotRun(v.detail) ? declared : notRun).push(entry);
    }
    else ran.push(`sizes: ${v.name}`);
  }
  if (sized.status !== 0) failed = true;
}
// A failed size check is reported and the run carries on: the sweeps below judge different things, and a red in one must
// not hide the others (docs/testing.md, "a red is fixed… every stage still runs so one red cannot hide another").

// The navigation: every rail route when the config maps them all, else the smoke routes with their data and interaction
// reported not configured. A product mid-adoption has no mappings yet; the smoke is what its own run can prove. The
// function run is read here; the timed one runs last, in the timed block below, so what judges a time runs alone.
let navPlan: { label: string; args: (timing: 'on' | 'off') => string[] } | null = null;
if (navRuns.fn || navRuns.timed) {
  let rail: { routes: string[]; landing: string };
  try { rail = await railRoutes(); } catch (e) { phase('FAIL', 'the rail routes could not be read', null, (e as Error).message); failed = true; finish(); }
  const mapped = new Set((config.navigationChecks ?? []).map((c) => c.path));
  const full = rail.routes.every((r) => mapped.has(r));
  let navRoutes = rail.routes;
  if (!full) {
    try { navRoutes = selectSmokeRoutes({ smokeRoutes: config.smokeRoutes, nav: rail.routes, landing: rail.landing }); }
    catch { navRoutes = rail.routes.slice(0, 3); }
  }
  navPlan = {
    label: full ? 'every rail route' : `the smoke routes ${navRoutes.join(', ')}`,
    args: (timing) => ['--base', `http://127.0.0.1:${server.port}`, '--mode', full ? 'full' : 'default', '--timing', timing, '--routes', navRoutes.join(',')],
  };
  if (navRuns.fn) {
    const nav = await run('scripts/navigate.ts', navPlan.args(navigationPlan('fn').judged ? 'on' : 'off'), app);
    report(`navigation: ${navPlan.label}, its budgets unjudged`, nav);
  }

  // The personas run whatever the navigation found: they read a different thing, and a red in one must not hide the other.

  // --as the personas, each against a fresh server: a persona's presses change the sample's state.
  if (navRuns.personas && config.personas && Object.keys(config.personas).length) {
    let personaPage = await launch();
    // One browser serves every persona. Its connection can die between two of them — on 2026-11-16 a dashboard's release
    // run had this browser sit idle through the whole interactions suite and then answer `Chrome closed the connection` on
    // its first page. That is the browser's failure, not the product's, so the same answer a stalled browser gets: one
    // relaunch, the same step again, and a second death is a counted `not run` — never a stack trace that would take the
    // keyboard walk, the timed suites, the product's own checks and the vitals down with it.
    const withPage = async <T>(work: (page: Awaited<ReturnType<typeof launch>>) => Promise<T>): Promise<T> => {
      try { return await work(personaPage); } catch (e) {
        if (!browserGone(e)) throw e;
        console.log('warn    the browser stopped answering; relaunching it once');
        try { personaPage.close(); } catch { /* already gone */ }
        personaPage = await launch();
        return work(personaPage);
      }
    };
    try {
      for (const name of Object.keys(config.personas)) {
        const persona = config.personas[name];
        const fresh = await start(app);
        const here = `http://127.0.0.1:${fresh.port}`;
        const problems: string[] = [];
        try {
          const railRun = await run('scripts/rail.ts', ['--base', here, '--as', name], app);
          const links = /^rail: (.*)$/m.exec(railRun.out)?.[1];
          if (!links) problems.push(`${name}: the rail suite printed no links (${railRun.out.split('\n').filter(Boolean).slice(-1)[0] ?? 'no output'})`);
          else {
            const shown = JSON.parse(links) as string[];
            const expected = [...persona.expectedRoutes];
            const absent = expected.filter((r) => !shown.includes(r));
            const extra = shown.filter((r) => !expected.includes(r));
            if (absent.length) problems.push(`${name}: the rail is missing ${absent.join(', ')}`);
            if (extra.length) problems.push(`${name}: the rail shows ${extra.join(', ')}, which this persona is not expected to see`);
          }
          const roleRoutes = (persona.pressRoutes ?? persona.expectedRoutes).filter((r) => persona.expectedRoutes.includes(r));
          if (roleRoutes.length) {
            const presses = await run('scripts/interactions.ts', ['--base', here, '--as', name, '--width', '1440', '--routes', roleRoutes.join(',')], app);
            if (presses.status !== 0) problems.push(`${name}: the presses failed on ${roleRoutes.join(', ')} — ${presses.out.split('\n').filter(Boolean).slice(-1)[0] ?? 'no output'}`);
          }
          for (const route of persona.expectedRoutes) {
            await withPage((p) => p.open(here + route, { width: 1440, height: 900, theme: 'dark', cookie: persona.cookie }));
            const denied = await withPage((p) => p.eval<boolean>(`(async () => { await new Promise((r) => setTimeout(r, 400)); return !!document.querySelector(${JSON.stringify(refusal.selector)}); })()`));
            if (denied) problems.push(`${name}: ${route} is expected of this persona, but the page shows ${refusal.page}`);
          }
          const deniedProbe = persona.deniedProbe ?? {};
          for (const route of rail.routes.filter((r) => !persona.expectedRoutes.includes(r))) {
            await withPage((p) => p.open(here + route, { width: 1440, height: 900, theme: 'dark', cookie: persona.cookie }));
            const denied = await withPage((p) => p.eval<boolean>(`(async () => { const end = Date.now() + 5000; while (Date.now() < end) { if (document.querySelector(${JSON.stringify(refusal.selector)})) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`));
            if (!denied) problems.push(`${name}: ${route} should show ${refusal.page} for this persona, and does not`);
            if (refusal.absent && (await withPage((p) => p.eval<boolean>('!!document.querySelector("[data-no-access]")')))) problems.push(`${name}: ${route} shows NoAccess, and the product's refusal is absent`);
            const probe = deniedProbe[route];
            if (probe) {
              const text = await withPage((p) => p.eval<string>('document.body.innerText'));
              if (text.includes(probe)) problems.push(`${name}: ${route} leaked "${probe}"`);
            }
          }
        } finally {
          stop(fresh.server);
        }
        if (problems.length) { failed = true; phase('FAIL', `persona ${name}`, null, problems.join('; ')); }
        else phase('ok', `persona ${name}`, null, `the rail matches its ${persona.expectedRoutes.length} routes`);
      }
    } catch (e) {
      // A browser that died a second time, or any other throw here, is this stage's answer — the personas were not measured
      // — and never the end of the run: what follows (the assistant, the sweeps, the timed suites, the product's checks,
      // the vitals) is reported whether this stage was or not.
      if (browserGone(e)) notRun.push(`the personas (the browser stopped answering twice: ${(e as Error).message.split('\n')[0]})`);
      else { failed = true; phase('FAIL', 'the personas', null, (e as Error).message.split('\n')[0]); }
    } finally {
      try { personaPage.close(); } catch { /* already gone */ }
    }
    // Every persona is read, and every sweep after them: one persona's red is that persona's, and the run reports it with
    // the rest rather than hiding what it has not looked at yet.
  }
}

// The function-only suites that change data: the assistant walk first, alone, then the audit, the presses, the keyboard
// walk and the product's own checks side by side against the one built app. `--only` leaves out the sweeps not named.
if (want('fn')) {
  let here = `http://127.0.0.1:${server.port}`;
  if (hasAssistant) {
    if (sweep('rest')) {
      const off = await run('scripts/assistant.ts', ['--base', here, '--expect', 'off'], app);
      report('assistant absent without its variables', off);
    }

    const { url: llmUrl } = await startFakeLlm();
    if (!llmUrl) {
      // The fake LLM did not start, so the assistant checks cannot run; the sweeps that do not need it still do, and the
      // walk-through is reported not run rather than allowed to hide everything after it.
      phase('FAIL', 'the fake LLM did not start', null);
      failed = true;
      if (sweep('rest')) notRun.push('the assistant walk-through (the fake LLM did not start)');
    } else {
      const key = assistantKey();
      stop(server.server);
      server = await start(assistantEnv(llmUrl, key));
      // The server the remaining sweeps run against did not come back: that is the one thing nothing below can work
      // around. Its own result decides — an earlier FAIL says nothing about whether this restart worked.
      const restarted = afterSetupStep(server.ok, 'the assistant restart', 'the assistant server did not come back');
      if (!restarted.carryOn) { notRun.push(...restarted.notRun); finish(); }
      assistantOn = true;
      here = `http://127.0.0.1:${server.port}`;
      log(`server: assistant on (fake LLM at ${llmUrl}, ASSISTANT_* set) at ${here}`);
      if (sweep('rest')) {
        const on = await run('scripts/assistant.ts', ['--base', here, '--expect', 'on', '--llm', llmUrl, '--key', key], app);
        report('assistant walk-through', on);
      }
    }
  } else {
    log(`server: assistant off (this product has no assistant) at ${here}`);
    if (sweep('rest')) phase('n/a', 'assistant walk-through', null, '(this product has no assistant)');
  }

  // The sweeps this run was not asked for are declared, not run: each belongs to its own job, and none holds the marker.
  for (const s of FN_SWEEPS.filter((s) => !sweeps.has(s))) {
    log(`declared ${s}: left to their own jobs (--only ${[...sweeps].join(',')})`);
    declared.push(`${s}: left to their own jobs`);
  }

  // The frame around a page and the keyboard path through it, from one page of each rail.
  let starts = '';
  if (sweep('rest')) {
    const homes = [...(await workspaceHomes([])).keys()];
    starts = (homes.length > 1 ? homes : [(await railRoutes()).landing]).join(',');
  }

  // Every sweep this run was asked for is started through one pool, weighted by the browsers it opens, so a suite of
  // a dozen checks does not put a dozen browsers on a machine of eight cores and have each of them judge the load.
  const jobs: { name: string; weight: number; start: () => Promise<Ran> }[] = [
    ...(sweep('audit') ? [{ name: 'audit: every page at every width in both themes', weight: 1, start: () => run('scripts/audit.ts', ['--base', here]) }] : []),
    ...(sweep('interactions') ? [{ name: 'every control pressed and every link followed', weight: 1, start: () => run('scripts/interactions.ts', ['--base', here]) }] : []),
    ...(sweep('keyboard') ? [{ name: 'the whole keyboard path', weight: 1, start: () => run('scripts/keyboard.ts', ['--base', here]) }] : []),
    ...(sweep('rest') ? own.map((c) => ({ name: `the product's check ${c.script}`, weight: c.browsers, start: () => run(c.script, ['--base', here], { ...process.env, VERIFY_BROWSERS: String(Math.min(c.browsers, browsers)) }) })) : []),
    ...(sweep('rest') ? [
      { name: 'the frame at its boundaries', weight: 1, start: () => run('scripts/frame.ts', ['--base', here, '--routes', starts]) },
      { name: 'the keyboard path at 768', weight: 1, start: () => run('scripts/keyboard.ts', ['--base', here, '--width', '768', '--routes', starts]) },
    ] : []),
  ];
  if (jobs.length > 1) log(`browsers: ${browsers} at a time across ${jobs.length} checks (${availableParallelism()} cores${args.includes('--browsers') ? ', --browsers' : ''})`);
  const results = await pool(jobs, browsers);
  jobs.forEach((j, i) => report(j.name, results[i]));
  // The timed set runs whatever these found: a red in one judge must not hide the values of the others.
}

// The timed set, last and alone: what judges a time must not share the machine with anything else.
if (want('timed')) {
  const here = `http://127.0.0.1:${server.port}`;
  if (navRuns.timed && navPlan) {
    reportTimed(`navigation: ${navPlan.label}, its budgets judged`, await run('scripts/navigate.ts', navPlan.args(navigationPlan('timed').judged ? 'on' : 'off'), app));
  }
  if (timedSuite('live')) {
    if (hasLiveSample) {
      // A drop server that does not start leaves the live checks unrun: Tier 2, so not run, never a failure of the run —
      // and never a reason to forget a failure another suite already recorded.
      const dropped = await start({ ...app, LIVE_DROP_HINTS: '1' }, false);
      if (!dropped.ok) {
        stop(dropped.server);
        notRun.push('live data (the server for the dropped-hint case did not start)');
      } else {
        const live = await run('scripts/live.ts', ['--base', here, '--drop-base', `http://127.0.0.1:${dropped.port}`], app);
        stop(dropped.server);
        reportTimed('live data: two tabs, a silent stream, a restart, a hidden and an offline tab, a burst', live);
      }
    } else {
      phase('n/a', 'live data', null, '(the sample Members page the live checks drive is not in this product)');
    }
  }
  if (timedSuite('checks')) {
    for (const script of ownTimed) reportTimed(`the product's timed check ${script}`, await run(script, ['--base', here]));
  }
  if (timedSuite('vitals')) {
    reportTimed('LCP, INP, CLS and dropped frames on a mid-range phone', await run('scripts/vitals.ts', ['--base', here]));
  }
  if (timedSuite('arrival')) await measure('arrival', 'arrival: a part stands where its still card stood', here);
  if (timedSuite('motion')) {
    const name = 'motion: a change of place, the assistant opening, a change of period';
    // A product with no assistant is still measured, on the app the run started: its place and its period move too.
    if (assistantOn || !hasAssistant) await measure('motion', name, here);
    else {
      // Tier 2: a fake LLM or an app that does not start leaves the check unrun, never a failure of the run.
      const fake = await startFakeLlm();
      if (!fake.url) leftUnrun(name, null, 'the fake LLM did not start');
      else {
        const on = await start(assistantEnv(fake.url, assistantKey()), false);
        if (on.ok) await measure('motion', name, `http://127.0.0.1:${on.port}`);
        else leftUnrun(name, null, 'the app with the assistant on did not start');
        stop(on.server);
      }
      stop(fake.child);
    }
  }
}

finish();
