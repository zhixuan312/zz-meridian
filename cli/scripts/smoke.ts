/**
 * The consumer's path, end to end, from the packed tarball: what CI runs before publishing.
 *
 *   node cli/scripts/smoke.ts [--tarball cli/zz-meridian-0.5.0.tgz] [--adopt] [--create] [--update [--origins N]] [--update-all] [--keep]
 *                             [--created-release | --created-t2 | --created-report | --created-rest]
 *
 * With no section flag the adopt section runs. --adopt names it explicitly, so it can run beside the others.
 * adopt: into a copy of cli/test/fixture-next-app (a create-next-app project with its own button, utils and data
 * layer), committed to git as a team's would be. The team's files must come out unchanged, the tests must pass under
 * the team's own eslint config, and next build must succeed.
 * --create: a new dashboard from the tarball, then its test:t1 and its next build: what a person who creates a dashboard
 * does first. --created-release runs its test:release instead (the after-release `created` job passes it no longer: it runs
 * --created-rest), --created-t2 its test:t2, and --created-report only the shipped reporting, and --created-rest (the
 * after-release `created` job) its test:t1, its next build and then its rest sweep
 * (`browser.ts --depth fn --built --only rest`).
 * `node cli/scripts/consumer.ts` packs this working tree and runs this file against that tarball.
 * --verify runs the adopted project's own pnpm test:t2 as well: test:t2 measures Tier 2 only, so the timed browser
 * suites report the browser not run until the project says where its presses go, and a scratch copy that sets
 * noLiveApi: true runs them.
 * --keep leaves the fixture projects in the temporary folder for inspection; without it they are removed, pass, fail, error or interrupt.
 * Both sections also check the agent context: adopt keeps AGENTS.md's bytes and adds one managed block and the brief;
 * create writes the block and the brief and keeps the assistant's tracing of docs/brief.md. Both fresh manifests hold
 * only the files Meridian manages.
 *
 * --update and --update-all need registry access. The adopted fixture is a project adopted with a published package,
 * then given what a team's project carries (a card edit, a kept skill file and token file, a brief, an extra doc, a team
 * page fix) and committed. The running tarball is then its update target.
 * --update [--origins N]: the N newest releases before this one (default 1; the release's consumer job passes 3), read
 * from the registry, each adopted and created. Each commits its team's work, dry-runs (which must write nothing),
 * updates, resolves what is reported, finalizes with the tests and the build, and keeps the team's bytes. The window
 * moves with every release and never grows; an origin older than it is updated in steps (references/update.md).
 * --update-all: the updater's own stages on the 0.3.0 adopted fixture, the one origin that always has both a conflict
 * and a migration: the dry-run, a real update with staged base, ours and new, the checks refusing the open session, a
 * resolution written as references/update.md tells an agent, finalize, the keep and logo checks, and the team's bytes.
 * Then the remaining controlled cases, each on its own copy of that fixture: finalize, an interruption and its resume, a failed install, a type error, a check that writes source, abort,
 * a dirty tree, a removal and an addition, and a rebrand followed by an update on both routes. The variant package and
 * the next-patch package exist only in this script's scratch folder; they test the updater and are never releases.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { BEGIN, BRIEF_TEMPLATE, END, managedBlock } from '../src/context.ts';
import { MANAGED_PATH, NEVER_MANAGED, originTestsToDelete } from '../src/ownership.ts';
import { causeLines, writeNestedRun } from './nested-run.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
const HEADINGS = ['## Product', '## Users', '## Data', '## Decisions', '## Glossary'];
const args = process.argv.slice(2);
const opt = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
// The version under test is the tarball's own when one is named (it may be labelled as the next release), else the repository's.
const VERSION: string = JSON.parse(opt('--tarball')
  ? execFileSync('tar', ['-xzOf', path.resolve(opt('--tarball')!), 'package/package.json'], { encoding: 'utf8' })
  : fs.readFileSync(path.join(ROOT, 'cli/package.json'), 'utf8')).version;
// Without --tarball, this version's pack: a tarball left from an earlier pack would be smoked as this one.
const tarball = path.resolve(opt('--tarball') ?? path.join(ROOT, 'cli', `zz-meridian-${VERSION}.tgz`));
if (!fs.existsSync(tarball)) throw new Error(`no tarball at ${tarball}: run npm pack in cli/ first, or pass --tarball`);

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-meridian-smoke-'));
// A brand this computer has learned would be worn by every dashboard created here: the smoke has a store of its own, empty.
process.env.MERIDIAN_HOME = path.join(work, 'meridian-home');
/**
 * An update's finalize runs a bounded scope (docs/testing.md, "An update's finalize time"): the Tier 1 tests affected
 * by the change with the static checks and the type check, a production build, and the route policy and the size checks
 * when the project supplies what they read — nothing of the release's browser sweeps or timed suites. The limits are
 * that work with headroom, one per case:
 * an adopted project has no shipped tests, so its finalize is the static checks, the type check and the build —
 * 0.38.0's finalize ran that scope in 37.0 s on the 4-CPU release runner (its build 13.8 s of it, run 42600180906),
 * and 90 s is the standing limit it was held to, kept rather than loosened.
 * A created project's finalize runs its whole shipped Tier 1 set (the same `test:t1` and `next build` the created suite runs here by default), 340 files and 2338 tests: 33 s plus the type check
 * and the build, about 1.3 min on this Mac, and about 3 min on the 4-CPU runner, where the 496-file set of the template
 * itself took 188 s; 240 s holds that with headroom for the runner's variance. A finalize that grows past these is red
 * here, in `gates`, before every adopter pays for it.
 */
const FINALIZE_LIMIT_MS = 90_000;
const FINALIZE_CREATED_LIMIT_MS = 240_000;
const checkFinalizeTime = (label: string, wall: number, limit: number, detail = '') => check(wall <= limit, `${label}: finalize completes within ${secs(limit)}s (took ${secs(wall)}s)`, detail);
const keep = args.includes('--keep');
// The fixtures are whole installed projects, gigabytes each: they go on every way out, a thrown error and an interrupt
// included, unless --keep asks to look inside them. The log is the record of what failed.
process.on('exit', () => { if (!keep) fs.rmSync(work, { recursive: true, force: true }); });
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => process.exit(sig === 'SIGINT' ? 130 : 143));
let failures = 0;
const check = (ok: boolean, what: string, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { failures++; if (detail) console.log(detail.trim().split('\n').slice(-40).join('\n')); } };
const sh = (cmd: string, a: string[], cwd: string, env: NodeJS.ProcessEnv = process.env) => spawnSync(cmd, a, { cwd, encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024 });
const hash = (f: string) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const count = (text: string, needle: string) => text.split(needle).length - 1;
const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, stdio: 'ignore' });
const commit = (cwd: string, m: string) => {
  git(cwd, '-c', 'user.email=smoke@example.com', '-c', 'user.name=smoke', 'add', '-A');
  // Nothing to commit is not an error: the case that follows reports what it finds.
  try { git(cwd, '-c', 'user.email=smoke@example.com', '-c', 'user.name=smoke', 'commit', '-qm', m); } catch { /* nothing changed */ }
};
/**
 * What git leaves out of a project: local reports and an update in progress, never the manifest, the keep register,
 * the update history or the skills, which the next update and the team's agents read.
 */
function checkIgnored(dir: string, label: string) {
  const temporary = ['out/report.txt', '.meridian/update/9.9.9/MERGE.md', '.meridian/update.lock'];
  const kept = ['.meridian/manifest.json', '.meridian/keep.json', '.meridian/history/9.9.9/x/state.json', '.claude/skills/zz-meridian/SKILL.md', '.agents/skills/zz-meridian/SKILL.md'];
  const ignored = sh('git', ['check-ignore', '--no-index', ...temporary, ...kept], dir).stdout.split('\n').filter(Boolean);
  check(temporary.every((f) => ignored.includes(f)) && !kept.some((f) => ignored.includes(f)), `${label}: git ignores local reports and an update in progress, and keeps the manifest, keep.json, the history and the skills`, ignored.join('\n'));
}
/** Every card's README the template holds: the documentation that travels with a card, in the project and recorded as managed. */
const cardReadmes = (): string[] => (fs.readdirSync(path.join(ROOT, 'src/components'), { recursive: true }) as string[]).filter((f) => /(^|[\\/])README\.md$/.test(f)).map((f) => `src/components/${f.split(path.sep).join('/')}`);
const checkCardReadmes = (route: string, dir: string, manifestFiles: Record<string, string>) => {
  const wanted = cardReadmes();
  const lacking = wanted.filter((f) => !fs.existsSync(path.join(dir, f)) || !(f in manifestFiles));
  check(wanted.length > 0 && lacking.length === 0, `${route}: every card README is in the project and recorded as managed`, lacking.join('\n'));
};
const read = (dir: string, rel: string) => (fs.existsSync(path.join(dir, rel)) ? fs.readFileSync(path.join(dir, rel), 'utf8') : '');
const write = (dir: string, rel: string, text: string) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), text); };
const sections = ['--adopt', '--create', '--update', '--update-all'];

/** Files a fresh manifest may hold: the managed folders, plus Meridian's own loose files and the three shipped logic helpers, by name. */
// The ownership rule itself, not a copy of it: a copy drifted the first time the rule changed (0.29.0's tests became
// managed, and this check called them unmanaged).
const unmanaged = (manifest: { files: Record<string, string> }) => Object.keys(manifest.files).filter((p) => !MANAGED_PATH.test(p) || NEVER_MANAGED(p));

/** The adopted fixture's own pages, which use Tailwind defaults Meridian does not render: adopt restyles them, and so does --update. */
const TEAM_PAGES = ['app/page.tsx', 'app/orders/page.tsx'];

// ── adopt ──────────────────────────────────────────────────────────────────────────────────────────────
if (args.includes('--adopt') || !sections.some((s) => args.includes(s))) {
  const app = path.join(work, 'acme');
  fs.cpSync(path.join(ROOT, 'cli/test/fixture-next-app'), app, { recursive: true });
  git(app, 'init', '-q');
  commit(app, 'the team project');
  const TEAM = ['lib/orders.ts', 'lib/utils.ts', 'components/ui/button.tsx', 'app/orders/page.tsx', 'next.config.ts', 'eslint.config.mjs'];
  const before = Object.fromEntries(TEAM.map((f) => [f, hash(path.join(app, f))]));
  const agentsBefore = fs.readFileSync(path.join(app, 'AGENTS.md'), 'utf8');

  const adopt = sh('npx', ['--yes', '--package', tarball, 'zz-meridian', 'adopt', '--name', 'Acme Ops', '--hex', '#2E6BE4'], app);
  check(adopt.status === 0, 'adopt exits 0', adopt.stdout + adopt.stderr);
  check(/types: passes/.test(adopt.stdout), 'adopt reports that the project type checks', adopt.stdout);
  check(TEAM.every((f) => hash(path.join(app, f)) === before[f]), "the team's own files are unchanged");
  check(fs.existsSync(path.join(app, '.meridian/manifest.json')), 'the manifest is written');
  checkIgnored(app, 'adopt');
  const agentsAfter = fs.readFileSync(path.join(app, 'AGENTS.md'), 'utf8');
  check(count(agentsAfter, BEGIN) === 1 && count(agentsAfter, END) === 1, "Meridian's managed block is in AGENTS.md, once");
  check(agentsAfter.startsWith(agentsBefore), "the team's original AGENTS.md bytes are a prefix of the result");
  const brief = fs.existsSync(path.join(app, 'docs/brief.md')) ? fs.readFileSync(path.join(app, 'docs/brief.md'), 'utf8') : '';
  check(HEADINGS.every((h) => brief.includes(`\n${h}\n`)), 'docs/brief.md has the five headings');
  const adoptManifest = fs.readFileSync(path.join(app, '.meridian/manifest.json'), 'utf8');
  check(!adoptManifest.includes('"AGENTS.md"') && !adoptManifest.includes('"docs/brief.md"'), 'AGENTS.md and docs/brief.md are not recorded as Meridian files');
  const adoptOffenders = unmanaged(JSON.parse(adoptManifest));
  check(JSON.parse(adoptManifest).version === VERSION && adoptOffenders.length === 0, 'the adopt manifest is the running version and holds only managed paths', adoptOffenders.join('\n'));
  check(fs.existsSync(path.join(app, '.agents/skills/zz-meridian/SKILL.md')) && fs.existsSync(path.join(app, '.claude/skills/zz-meridian/SKILL.md')), 'the skill is in .agents and .claude');
  checkCardReadmes('adopt', app, JSON.parse(adoptManifest).files);
  // Before the agent restyles, the only problems are the team's own Tailwind defaults, which Meridian's scales do not
  // render; Meridian's own files are clean. Then the restyle, at its smallest, and the checks pass.
  const first = sh('npm', ['run', 'test:t1'], app);
  const problems = (first.stdout + first.stderr).split('\n').filter((l) => /^(app|src|scripts|tokens)\/\S+:/.test(l));
  check(problems.every((l) => TEAM_PAGES.some((p) => l.startsWith(`${p}:`))), "before the restyle, the checks fault only the team's own pages", problems.join('\n'));
  for (const p of TEAM_PAGES) fs.writeFileSync(path.join(app, p), fs.readFileSync(path.join(app, p), 'utf8').replace(/font-bold/g, 'font-semibold'));
  const tests = sh('npm', ['run', 'test:t1'], app);
  check(tests.status === 0, 'after the restyle, npm run test:t1 passes in the adopted project', tests.stdout + tests.stderr);
  const build = sh('npx', ['next', 'build'], app);
  check(build.status === 0, 'next build passes in the adopted project', build.stdout + build.stderr);
  // The project's own commands: test:t2 measures Tier 2 only — it builds the app and runs the timed browser suites.
  // An adopted project has not said where its presses go, so the browser is reported not run and never passed; a
  // scratch copy that says `noLiveApi` lets the timed suites run, as the skill's step 5 asks a team to.
  if (args.includes('--verify')) {
    const t2 = sh('npm', ['run', 'test:t2'], app);
    check(t2.status === 0, 'test:t2 passes in the adopted project', t2.stdout + t2.stderr);
    check(/kept its own data layer/.test(t2.stdout + t2.stderr), 'test:t2 reports the browser not run until the project says where its presses go', t2.stdout + t2.stderr);
    const safe = path.join(work, 'adopted-safe');
    const cp = sh('cp', ['-R', app, safe], work);
    check(cp.status === 0, 'a scratch copy of the adopted project', cp.stderr);
    fs.rmSync(path.join(safe, '.next'), { recursive: true, force: true });
    write(safe, 'scripts/verify.config.ts', read(safe, 'scripts/verify.config.ts').replace(/\n  refusal,\n\};/, '\n  refusal,\n  noLiveApi: true,\n};'));
    const ran = sh('npm', ['run', 'test:t2'], safe);
    const out = ran.stdout + ran.stderr;
    // The timed suites run, and the navigation has no check to run — the project has not said where its presses go — so
    // it is reported not run with that reason on every run, never as a pass. The line below is what the suite says;
    // the ok line says the same, not "passes the browser sweeps".
    check(ran.status === 0 && !/^not run browser/m.test(out) && /^not run \(declared by the project's configuration\): browser suites \(navigation: /m.test(out) && /no navigation check is configured/.test(out),
      'with noLiveApi, the timed browser suites run and the navigation is reported not run (no navigation check is configured)', out);
  }
  const bad = sh('npx', ['--yes', '--package', tarball, 'zz-meridian', 'adopt', '--allow-dirty', '--name', 'a\\b'], app);
  check(bad.status !== 0 && /backslash/.test(bad.stderr), 'a brand value with a backslash is refused before anything is copied', bad.stderr);
  const again = sh('npx', ['--yes', '--package', tarball, 'zz-meridian', 'adopt'], app);
  // Asserted `0\.\d+\.\d+` before, which no release past 0.x matches (this one is 1.0.0): it is the running version the
  // refusal must name, whatever its major number.
  check(again.status !== 0 && new RegExp(`already on Meridian ${VERSION.replaceAll('.', '\\.')} .*update`).test(again.stderr), 'a second adopt refuses and names update', again.stderr);
}

// ── shared by --update and --update-all ────────────────────────────────────────────────────────────────

const CARD = 'src/components/ui/card/index.tsx';
const KEPT_SKILL = '.agents/skills/zz-meridian/SKILL.md';
const KEPT_TOKEN = 'tokens/density.compact.tokens.json';
const semverLess = (a: string, b: string) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); return (x[0] - y[0] || x[1] - y[1] || x[2] - y[2]) < 0; };
const sha = (f: string) => (fs.existsSync(f) ? `sha256-${hash(f)}` : null);
const secs = (ms: number) => (ms / 1000).toFixed(1);

type Ran = { status: number | null; out: string; err: string; wall: number; log: string };

/** Runs one command of a package and prints its measured time, so a slow stage is visible whatever the verdict. */
function zz(pkg: string, cwd: string, a: string[], label: string, env: Record<string, string> = {}): Ran {
  const t0 = performance.now();
  const r = sh('npx', ['--yes', '--package', pkg, 'zz-meridian', ...a], cwd, { ...process.env, ...env });
  const wall = performance.now() - t0;
  const reported = /^time: (.*)$/m.exec(r.stdout)?.[1];
  console.log(`     time ${label}: wall ${secs(wall)}s${reported ? ` (${reported})` : ''}`);
  // A failed step names its log (`see .meridian/update/<v>/evidence/2-build.log`), and the fixture holding it is removed
  // when the case ends: read it now, so a red run says why the step failed and not only that it did.
  const named = r.status === 0 ? undefined : /see (\S+\.log)/.exec(r.stdout + r.stderr)?.[1];
  return { status: r.status, out: r.stdout, err: r.stderr, wall, log: named ? `${named}:\n${read(cwd, named)}` : '' };
}
/** What a run printed, then the log a failed step named: the detail of a check that expected it to pass. */
const said = (r: Ran) => [r.out, r.err, r.log].join('\n');

/**
 * The migrations `cli/src/migrations.ts` declares since 0.5.0: changes in the team's own files, resolved by editing them.
 * A release that adds a migration adds it here and to `bringReleaseOver`, or the origins before it fail at finalize.
 */
const RELEASE_IDS = ['verify-modes', 'shell-assistant-promise', 'assistant-available-promise', 'clock-now-required', 'cache-components-config', 'connection-boundaries', 'authorized-read', 'scoped-invalidation', 'live-provider', 'authorized-endpoints', 'share-view-context', 'agent-reads-section', 'assistant-view-tools', 'nav-needs', 'agent-reads-own-group', 'refusal-declared', 'managed-exports-removed', 'view-tool-page-explore', 'agent-does-here-section', 'sample-pages-renamed', 'marker-measured-on-observe', 'view-page-matched-as-next', 'journey-moved', 'today-in-timezone', 'no-data-mark', 'table-grid', 'four-layers', 'direct-query-escape', 'app-description', 'live-stream-shutdown', 'missing-routes', 'use-size-callback-ref', 'self-hosted-fonts', 'nav-item-fields', 'workspace-homes-moved', 'env-reset-before-each', 'computed-series-slot', 'proposal-approve-required', 'open-command-moved', 'kept-file-lacks-export', 'explore-filter-type', 'reported-not-blocking', 'test-t2-gate', 'stage-perf-removed', 'offline-install', 'launch-picture', 'tab-icon-logo', 'button-danger-removed', 'records-skeleton-filters-removed', 'key-value-columns-two-removed', 'layout-face-and-ground', 'shell-alerts-in-rail', 'page-lead-removed', 'record-beside-removed', 'tiles-band-draws-no-finding', 'shimmer-class-removed', 'layout-face-module', 'corners-computed', 'main-button-from-pigment'];

/**
 * The migrations a team settles by deciding, with what this smoke decides: it makes no edit for them, so its resolution
 * says so. `reported-not-blocking` leaves it to the team whether lint and types stop its workflow.
 */
const DECIDED: Record<string, string> = { 'reported-not-blocking': 'Changed nothing: lint and types stay reported in this workflow, and stop no job.' };

/** The files of 0.44.1 and before that keep the line under a title: four pages and the loading state beside each. */
const LEAD_FILES = ['(home)', 'business', 'engineering', 'usage'].flatMap((p) => [`app/(dashboard)/${p}/page.tsx`, `app/(dashboard)/${p}/loading.tsx`]);

const filesUnder = (dir: string, rel = ''): string[] => {
  if (!fs.existsSync(path.join(dir, rel))) return [];
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    const p = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? filesUnder(dir, p) : [p];
  });
};

/** The two offline switches 0.42.0 adds to the Next config, beside whatever else experimental holds. */
function addOfflineFlags(t: string): string {
  const hasUse = /\buseOffline\s*:\s*true\b/.test(t);
  const hasStale = /\bstaleTimes\s*:\s*\{[^}]*\bdynamic\s*:\s*300\b[^}]*\bstatic\s*:\s*300\b[^}]*\}/.test(t)
    || /\bstaleTimes\s*:\s*\{[^}]*\bstatic\s*:\s*300\b[^}]*\bdynamic\s*:\s*300\b[^}]*\}/.test(t);
  if (hasUse && hasStale) return t;
  if (!/\bexperimental\s*:\s*\{/.test(t)) {
    const line = `  experimental: {${hasUse ? '' : ' useOffline: true,'}${hasStale ? '' : ' staleTimes: { dynamic: 300, static: 300 }'}},\n`;
    return t.replace(/(\n\s*)\};/, `$1${line}};`);
  }
  let out = t;
  if (!hasUse) out = out.replace(/(\bexperimental\s*:\s*\{)/, '$1\n    useOffline: true,');
  if (!hasStale) out = /\buseOffline\s*:\s*true,/.test(out)
    ? out.replace(/(\buseOffline\s*:\s*true,)/, '$1\n    staleTimes: { dynamic: 300, static: 300 },')
    : out.replace(/(\bexperimental\s*:\s*\{)/, '$1\n    staleTimes: { dynamic: 300, static: 300 },');
  return out;
}

/**
 * What `references/update.md` tells an agent to do for this release's migrations, on a project whose files are the
 * earlier release's.
 * A created project never changed the template's pages, so each affected file comes over from the release as a project
 * created with it holds the file, with the files that arrived with it, the configuration and the tests, and a file the
 * release moved goes. An adopted project's pages are the team's own: the smallest edit the instruction names, here the
 * two flags in its Next config.
 */
function bringReleaseOver(proj: string, route: string, reported: string[] = [], keepConfig = false) {
  // The smallest edit each reported migration's instruction names, in the team's own file. `nav-needs` is 0.13.0's: an item
  // whose line names no `needs` gets `needs: 'public'`, the default that instruction gives, and the project's own
  // `NavItem` type — 0.12.3's declares none — gains the property with the `Need` import that names it. The capture ends at
  // the space before the `}`, so a line's own trailing space is allowed for and the property is appended after the text.
  if (reported.includes('nav-needs')) {
    edit(proj, 'src/app.config.ts', (t) => {
      const typed = t.replace(/^(export type NavItem = \{[^\n]*?)\s*\};$/m, (m, head) => (/\bneeds\s*:/.test(head) ? m : `${head}; needs: Need };`));
      const added = typed.replace(/^(\s*\{[^\n]*\bhref\s*:[^\n]*?)\s*\},$/gm, (m, head) => (/\bneeds\s*:/.test(head) ? m : `${head}, needs: 'public' },`));
      if (!/\bneeds\s*:\s*Need\b/.test(added) || /^import[^\n]*lib\/collection/m.test(added)) return added;
      // At the top, not after the first import: a project's first import is often a multi-line one, and a line inserted
      // inside it is a syntax error the checks report instead of the change this migration is about.
      return `import type { Need } from './lib/collection.ts';\n${added}`;
    });
  }
  // `refusal-declared` is 0.16.0's: the configuration says what a refused address draws, `explain` keeping the no-access
  // page a refused page drew before. A created project's configuration then comes over from the release, which declares it.
  if (reported.includes('refusal-declared')) edit(proj, 'src/app.config.ts', (t) => (/^export const refusal\b/m.test(t) ? t : `${t.trimEnd()}\n\nexport const refusal: 'explain' | 'absent' = 'explain';\n`));
  // `direct-query-escape` is 0.30.0's: the rule reports every `.query(` call and keeps the run passing only where the
  // call's own line states the escape it prints. Every direct read of the template's carried the older comment and no
  // escape, so the smallest edit is that comment rewritten, in each file the migration names — on both routes, because
  // the files are the team's either way.
  if (reported.includes('direct-query-escape')) {
    for (const f of filesUnder(proj).filter((x) => /^(?:app|src\/(?:logic|views|lib))\//.test(x) && /\.tsx?$/.test(x))) {
      edit(proj, f, (t) => (t.includes('.query(') && !t.includes('allow-no-direct-query:')
        ? t.replace(/\/\/ read\(\) cannot serve this: /g, '// allow-no-direct-query: read() cannot serve this — ')
        : t));
    }
  }
  // `app-description` is 0.30.0's: the release's `app/layout.tsx` shows `app.description` where it wrote a sentence of
  // the template's own, and the project's own configuration has no such key. The smallest edit its instruction names is
  // the key itself, beside `name`.
  if (reported.includes('app-description')) {
    edit(proj, 'src/app.config.ts', (t) => (/\bdescription\s*:/.test(t) ? t : t.replace(/^(\s*name\s*:[^\n]*,\s*)$/m, '$1\n  description: \'Traffic, latency, revenue and health for every endpoint.\',')));
  }
  // `live-stream-shutdown` is 0.31.1's: the starter the team keeps never ended its streams on a stop signal. Its
  // instruction brings the release's block over; the smallest edit that does it is the release's file, on both routes.
  if (reported.includes('live-stream-shutdown')) write(proj, 'src/data/live-stream.ts', read(createdRelease(), 'src/data/live-stream.ts'));
  // `missing-routes` is 0.32.0's: the sample's two missing records leave `detailRoutes` for `missingRoutes`. The
  // configuration is the team's; a created project's comes over from the release, which declares them there.
  if (reported.includes('missing-routes')) write(proj, 'scripts/verify.config.ts', read(createdRelease(), 'scripts/verify.config.ts'));
  // `self-hosted-fonts` is 0.34.0's: the faces ship under `src/styles/fonts/`, and a created project's layout still
  // fetched them from Google Fonts. The layout is the team's; a created project's comes over from the release, whose
  // only difference is the two `localFont` calls. An adopted project's faces are its own, and the migration leaves them.
  if (reported.includes('self-hosted-fonts')) write(proj, 'app/layout.tsx', read(createdRelease(), 'app/layout.tsx'));
  // `nav-item-fields` is 0.36.0's: the rail reads `under` and `prefetch` on every item, and the project's own `NavItem`
  // type may lack them. The instruction's edit is the two fields, added to the type where it is missing either.
  if (reported.includes('nav-item-fields')) {
    edit(proj, 'src/app.config.ts', (t) => t.replace(/^(export type NavItem = \{[\s\S]*?)\s*\};$/m, (type, head: string) => (/\bunder\?:/.test(type) && /\bprefetch\?:/.test(type) ? type : `${head.replace(/;?\s*prefetch\?: true|;?\s*under\?: string/g, '')}; prefetch?: true; under?: string };`)));
  }
  // `verify-modes` is 0.5.0's, recurring: a project adopted before that release keeps comments in its verify config that
  // name the removed verify and gate commands, and the file stays the team's. The smallest edit its instruction names is
  // those comments rewritten to the commands that replaced them.
  if (reported.includes('verify-modes')) {
    edit(proj, 'scripts/verify.config.ts', (t) => t
      .replace(/`pnpm\s+verify --extra [^`]+` replaces them for one run\./g, 'The browser suite checks them.')
      .replace(/`pnpm\s+verify`/g, 'the test commands')
      .replace(/`pnpm\s+gate`/g, '`pnpm test:t1`'));
  }
  // `test-t2-gate` and `stage-perf-removed` are 0.41.0's: a workflow that gates on `test:t2` moves that step to
  // `test:release`, and a step that calls `stage perf` is deleted. The team's workflow is its own on both routes.
  const workflows = (): string[] => fs.existsSync(path.join(proj, '.github/workflows'))
    ? fs.readdirSync(path.join(proj, '.github/workflows'), { withFileTypes: true }).filter((e) => e.isFile() && /\.ya?ml$/.test(e.name)).map((e) => `.github/workflows/${e.name}`)
    : [];
  if (reported.includes('test-t2-gate')) {
    for (const f of workflows()) edit(proj, f, (t) => t.replace(/\btest:t2\b/g, 'test:release'));
  }
  if (reported.includes('stage-perf-removed')) {
    for (const f of workflows()) edit(proj, f, (t) => t.split('\n').filter((l) => l.trimStart().startsWith('#') || !/\bstage\s+perf\b/.test(l)).join('\n'));
  }
  // The 0.5.0 migration asks an adopted project to set the two flags. A team that keeps its config is resolving it as
  // it may — an update never switches a project's rendering on to get a green finalize — and finalize then reports the
  // route policy `not run` for it (the origin cases below exercise that; the walking skeleton makes the edit).
  if (route === 'adopt') {
    if (!keepConfig) edit(proj, 'next.config.ts', (t) => t.replace(/\/\* config options here \*\//, 'cacheComponents: true,\n  partialPrefetching: true,'));
    if (reported.includes('offline-install')) {
      const created = createdRelease();
      for (const rel of ['app/manifest.ts', 'app/icons/[icon]/route.tsx', 'app/offline/page.tsx', 'app/offline/kept-list.tsx', 'app/offline/try-again.tsx']) {
        if (!fs.existsSync(path.join(proj, rel))) write(proj, rel, read(created, rel).replace(/(['"])@\//g, '$1@meridian/'));
      }
      if (!keepConfig) edit(proj, 'next.config.ts', addOfflineFlags);
    }
    if (reported.includes('launch-picture')) {
      const created = createdRelease();
      const app = fs.existsSync(path.join(proj, 'src/app/layout.tsx')) && !fs.existsSync(path.join(proj, 'app/layout.tsx')) ? 'src/app' : 'app';
      const route = `${app}/launch/[image]/route.tsx`;
      if (!fs.existsSync(path.join(proj, route))) write(proj, route, read(created, 'app/launch/[image]/route.tsx').replace(/(['"])@\//g, '$1@meridian/'));
      const layout = ['tsx', 'ts', 'jsx', 'js'].map((ext) => `${app}/layout.${ext}`).find((f) => fs.existsSync(path.join(proj, f)));
      if (layout) {
        edit(proj, layout, (t) => {
          let out = t;
          if (!/from ['"]@meridian\/lib\/launch['"]/.test(out)) out = out.replace(/^(import[^\n]*\n)/m, "$1import { startupImages } from '@meridian/lib/launch';\n");
          if (!/\bstartupImage\s*:/.test(out)) {
            out = /\bappleWebApp\s*:\s*\{/.test(out)
              ? out.replace(/(\bappleWebApp\s*:\s*\{)/, '$1 startupImage: startupImages(),')
              : out.replace(/(export const metadata[^=]*=\s*\{)/, "$1\n  appleWebApp: { capable: true, statusBarStyle: 'default', startupImage: startupImages() },");
          }
          if (!/apple-mobile-web-app-capable/.test(out.replace(/\/\/.*$/gm, ''))) {
            out = /\bother\s*:\s*\{/.test(out)
              ? out.replace(/(\bother\s*:\s*\{)/, "$1 'apple-mobile-web-app-capable': 'yes',")
              : out.replace(/(export const metadata[^=]*=\s*\{)/, "$1\n  other: { 'apple-mobile-web-app-capable': 'yes' },");
          }
          return out;
        });
      }
    }
    if (reported.includes('tab-icon-logo')) {
      const created = createdRelease();
      const app = fs.existsSync(path.join(proj, 'src/app/layout.tsx')) && !fs.existsSync(path.join(proj, 'app/layout.tsx')) ? 'src/app' : 'app';
      write(proj, `${app}/icon.ts`, read(created, 'app/icon.ts').replace(/(['"])@\//g, '$1@meridian/'));
    }
    return;
  }
  // Each file as a project created with this release holds it: the template after `create`'s product pass, which has no
  // Atlas, no page specifications and no Atlas entries in its nav or its verify config. This is also the edit of the seven
  // 1.0.0 migrations, whose files are under `app/`, `src/views/` and `src/logic/` (`page-lead-removed`'s are the four
  // pages and their loading states, `LEAD_FILES`; `record-beside-removed`'s are two modules of the logic), and of the two
  // of 1.0.1, whose files are views; an adopted fixture holds none of them.
  const created = createdRelease();
  // The template's console, its data seam, the logic its views read (since 0.28.0 a view imports `@/logic/…`, so a view
  // that came over without the logic beside it named an export its project's logic did not have yet) and the assistant's
  // route-side code (which takes the guard), and the library modules the sample's pages import (the managed ones come over as the
  // update wrote them), and the demo check, `proxy.ts`. A test is replaced only where the project already has it.
  const owned = (f: string) => (f.startsWith('app/') && !f.startsWith('app/system/')) || f.startsWith('src/views/') || f.startsWith('src/data/') || f.startsWith('src/logic/') || f.startsWith('src/system/fixtures/') || f === 'src/system/sample-cells.tsx' || (f.startsWith('src/lib/') && f !== 'src/lib/assistant/prompt.ts') || f === 'proxy.ts';
  const release = new Set(filesUnder(created).filter(owned));
  for (const f of filesUnder(proj).filter(owned)) if (!release.has(f)) fs.rmSync(path.join(proj, f));
  for (const f of release) write(proj, f, read(created, f));
  // `four-layers` is 0.28.0's: the template's figures, its sentences and the alerts the layout reads moved from
  // `src/views/` and `src/data/` into `src/logic/`. The pages that come over above import `@/logic/…`, so the modules
  // the move put there come over beside them, and an own file that still names one where it was has that specifier
  // rewritten — the edit the migration's instruction names.
  if (reported.includes('four-layers')) {
    const moved = filesUnder(created).filter((f) => f.startsWith('src/logic/'));
    for (const f of moved) write(proj, f, read(created, f));
    const names = new Set(moved.map((f) => f.slice('src/logic/'.length).replace(/\.ts$/, '')));
    for (const f of filesUnder(proj).filter((f) => /^(?:app|src|tests)\/.*\.tsx?$/.test(f))) {
      edit(proj, f, (t) => t
        .replace(/(['"])@\/views\/([\w-]+)\1/g, (m: string, q: string, name: string) => (names.has(name) ? `${q}@/logic/${name}${q}` : m))
        .replace(/(['"])@\/data\/alerts\1/g, '$1@/logic/alerts$1'));
    }
  }
  // A created release holds `tests/setup.ts` (managed, which the update wrote) and the team-owned examples. An example the
  // project has comes over from the release; no test is deleted here, the update having removed the managed ones.
  for (const f of filesUnder(path.join(proj, 'tests'))) {
    const rel = `tests/${f}`;
    if (rel !== 'tests/setup.ts' && fs.existsSync(path.join(created, rel))) write(proj, rel, read(created, rel));
  }
  // The configuration names the pages, their features and the facts their titles read, so it comes over with them, the
  // project's own `app` (its name, workspace, accent, zone, currency and user) kept; the verify config names their routes.
  const APP = /^export const app = \{[\s\S]*?^\} as const;$/m;
  const own = APP.exec(read(proj, 'src/app.config.ts'))?.[0];
  const released = read(created, 'src/app.config.ts');
  write(proj, 'src/app.config.ts', own ? released.replace(APP, () => own) : released);
  write(proj, 'scripts/verify.config.ts', read(created, 'scripts/verify.config.ts'));
  // The 0.5.0 flags, added only to a config that lacks them: a project created since already has them.
  edit(proj, 'next.config.ts', (t) => (/\bcacheComponents\s*:/.test(t) ? t : t.replace('reactStrictMode: true,', 'reactStrictMode: true,\n  cacheComponents: true,\n  partialPrefetching: true,')));
  if (reported.includes('offline-install')) edit(proj, 'next.config.ts', addOfflineFlags);
}

/** A project created with the release under test, made once with the origins' name: what this release's `create` writes. */
let createdOnce: string | undefined;
function createdRelease(): string {
  if (!createdOnce) {
    const dir = path.join(work, 'release-created');
    const made = sh('npx', ['--yes', '--package', tarball, 'zz-meridian', 'create', dir, '--name', 'Smoke Ops', '--no-install'], work);
    if (made.status !== 0) throw new Error(`create with the release under test failed: ${made.stdout}${made.stderr}`);
    createdOnce = dir;
  }
  return createdOnce;
}

/**
 * A managed file both sides changed, staged with `base/`, `ours/` and `new/` copies, combined as `MERGE.md` tells a
 * person: the release's `new/` version with the team's change applied again. The smoke's change is a line added at the
 * file's end, so it is what the team's copy holds after the base copy's text. `other` for an item of another kind;
 * `refused`, with the file named, when the team's copy does not begin with that text: it is not combined by guesswork.
 */
function combine(proj: string, session: string, file: string): 'combined' | 'other' | 'refused' {
  const [base, ours, next] = ['base', 'ours', 'new'].map((d) => path.join(proj, session, d, file));
  if (![base!, ours!, next!].every((f) => fs.existsSync(f))) return 'other';
  const [was, team, release] = [base!, ours!, next!].map((f) => fs.readFileSync(f, 'utf8'));
  if (!team!.startsWith(was!)) {
    check(false, `${file}: the team's copy begins with the staged base copy's text, so the two versions can be combined`);
    return 'refused';
  }
  write(proj, file, release! + team!.slice(was!.length));
  return 'combined';
}

/** `references/update.md`: resolve in the project's own file, then one object per item with its reason and the files' current hashes. */
function resolveAll(proj: string, version: string, reason: string, keepConfig = false) {
  const dir = path.join(proj, '.meridian/update', version);
  const stubs = [...read(dir, 'MERGE.md').matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => JSON.parse(m[1]!)).filter((s) => typeof s.id === 'string' && /^(file|migration):/.test(s.id));
  const reported = RELEASE_IDS.filter((id) => stubs.some((s) => s.id === `migration:${id}`));
  if (reported.length > 0) bringReleaseOver(proj, finalManifest(proj).route, reported, keepConfig);
  // Every file item kept the team's version whole before. In this release the kept card lacks `CardHeader`'s `count`,
  // which the release's `DataTable` passes, so that project no longer type-checks: an edited file is combined instead.
  const resolutions = stubs.flatMap((s) => {
    const merged = s.id.startsWith('file:') ? combine(proj, `.meridian/update/${version}`, s.id.slice('file:'.length)) : 'other';
    if (merged === 'refused') return [];
    const migration = s.id.startsWith('migration:') ? s.id.slice('migration:'.length) : null;
    return [{
      id: s.id,
      status: migration !== null && !reported.includes(migration) ? 'not-applicable' : 'resolved',
      reason: merged === 'combined' ? 'Combined the two versions: the release\'s, with our change applied again.'
        : migration !== null && migration in DECIDED ? DECIDED[migration]!
        : migration !== null && reported.includes(migration) ? 'Made the change this release describes, in the project.' : reason,
      // Hashed after the combined file is written.
      files: Object.fromEntries(Object.keys(s.files).map((f) => [f, sha(path.join(proj, f))])),
    }];
  });
  fs.writeFileSync(path.join(dir, 'resolutions.json'), `${JSON.stringify(resolutions, null, 2)}\n`);
  return resolutions;
}

const edit = (dir: string, rel: string, fn: (text: string) => string) => write(dir, rel, fn(read(dir, rel)));
const fixPages = (dir: string) => { for (const p of TEAM_PAGES) edit(dir, p, (t) => t.replace(/font-bold/g, 'font-semibold')); };
const clone = (from: string, name: string) => { const to = path.join(work, name); fs.cpSync(from, to, { recursive: true, verbatimSymlinks: true }); return to; };
const finalManifest = (proj: string) => JSON.parse(read(proj, '.meridian/manifest.json')) as { version: string; route: string; brand: Record<string, string>; files: Record<string, string> };

/** The tarball, unpacked once, for the payload bytes and for building the scratch variants. */
let unpacked: string | undefined;
function unpack(): string {
  if (!unpacked) {
    unpacked = path.join(work, 'unpacked');
    fs.mkdirSync(unpacked);
    execFileSync('tar', ['-xzf', tarball, '-C', unpacked]);
  }
  return path.join(unpacked, 'package');
}

/** A copy of the running package with its payload changed and its version relabelled, packed in scratch. */
function variant(name: string, version: string, change: (payload: string) => void): string {
  const dir = path.join(work, `variant-${name}`);
  fs.cpSync(path.join(unpack(), '..'), dir, { recursive: true });
  const pkgFile = path.join(dir, 'package/package.json');
  fs.writeFileSync(pkgFile, `${JSON.stringify({ ...JSON.parse(fs.readFileSync(pkgFile, 'utf8')), version }, null, 2)}\n`);
  change(path.join(dir, 'package/payload'));
  const packed = sh('npm', ['pack', '--ignore-scripts', '--pack-destination', dir], path.join(dir, 'package'));
  if (packed.status !== 0) throw new Error(`npm pack of the ${name} variant failed: ${packed.stderr}`);
  const out = path.join(work, `variant-${name}.tgz`);
  fs.renameSync(path.join(dir, `zz-meridian-${version}.tgz`), out);
  return out;
}

const published: Record<string, string | null> = {};
/** A published release, packed from the registry once; null, with the failure named, when it cannot be fetched. */
function publishedRelease(version: string): string | null {
  if (!(version in published)) {
    const pack = sh('npm', ['pack', `zz-meridian@${version}`, '--ignore-scripts'], work);
    const file = path.join(work, `zz-meridian-${version}.tgz`);
    const ok = pack.status === 0 && fs.existsSync(file);
    check(ok, `npm pack zz-meridian@${version} fetches the published release`, pack.stdout + pack.stderr);
    published[version] = ok ? file : null;
  }
  return published[version]!;
}

/** The adopted fixture of a published release: adopted, then carrying the team's own work, committed. Built once and cloned per case. */
const adoptedBases: Record<string, string | null> = {};
function adoptedBase(version = '0.3.0'): string | null {
  if (version in adoptedBases) return adoptedBases[version]!;
  const pkg = publishedRelease(version);
  adoptedBases[version] = null;
  if (!pkg) return null;
  const proj = path.join(work, `base-adopted-${version}`);
  fs.cpSync(path.join(ROOT, 'cli/test/fixture-next-app'), proj, { recursive: true });
  git(proj, 'init', '-q');
  commit(proj, 'the team project');
  const adopted = sh('npx', ['--yes', '--package', pkg, 'zz-meridian', 'adopt', '--name', 'Acme Ops', '--hex', '#2E6BE4', '--no-install'], proj);
  check(adopted.status === 0, `adopt with the published ${version} exits 0`, adopted.stdout + adopted.stderr);
  if (adopted.status !== 0) return null;
  commit(proj, `adopt ${version}`);
  // What a team does after adopting: the restyle the checks ask for, a card edit, its own skill and token file kept on
  // purpose (a skill that names no paths, since the checks read every path a skill names), a brief and another doc.
  fixPages(proj);
  edit(proj, CARD, (t) => `${t}// the team edit\n`);
  write(proj, KEPT_SKILL, '---\nname: zz-meridian\ndescription: Our own notes on how this dashboard is built.\n---\n\n# Our dashboard\n\nWe keep our own version of this skill.\n');
  edit(proj, KEPT_TOKEN, (t) => t.replace(/("\$description": ")/, '$1Our edit. '));
  writeTeamDocs(proj);
  write(proj, '.meridian/keep.json', `${JSON.stringify([{ path: KEPT_SKILL, reason: 'Our skill names our own workflow.' }, { path: KEPT_TOKEN, reason: 'Our density note.' }], null, 2)}\n`);
  commit(proj, 'the team work');
  adoptedBases[version] = proj;
  return proj;
}

/** The team's own documents, on either route: a filled-in brief and a doc Meridian never shipped. */
const TEAM_DOCS = ['docs/brief.md', 'docs/runbook.md'];
function writeTeamDocs(proj: string) {
  write(proj, 'docs/brief.md', `# Acme Ops\n\n${HEADINGS.map((h) => `${h}\nFilled in by the team.\n`).join('\n')}`);
  write(proj, 'docs/runbook.md', '# Runbook\n\nThe team keeps this next to the code.\n');
}

/** A finished case's project goes at once, unless --keep: each holds a full install. */
const done = (proj: string) => { if (!keep) fs.rmSync(proj, { recursive: true, force: true }); };

/** Everything the team owns that an update must leave byte for byte. */
const OWNED = [...TEAM_DOCS, 'README.md', 'src/app.config.ts', 'scripts/verify.config.ts', 'lib/orders.ts', 'lib/utils.ts', 'components/ui/button.tsx', 'app/page.tsx', 'app/orders/page.tsx', 'next.config.ts', 'eslint.config.mjs', KEPT_SKILL, KEPT_TOKEN, '.meridian/keep.json'];

type Upgraded = { manifest: string; packageJson: string; agents: string };
let upgraded: Upgraded | undefined;

/** The walking skeleton: the dry-run, a real update, the checks on an open session, the resolution, finalize. */
function mainUpgrade(): Upgraded {
  if (upgraded) return upgraded;
  console.log('\n── update: a published-0.3.0 adopted project');
  const proj = clone(adoptedBase()!, 'update-main');
  // The Phase 0 dry-run assertions that still hold, on the fixture as the team left it.
  const before = projectState(proj);
  const dry = zz(tarball, proj, ['update', '--dry-run'], 'dry-run');
  const verbose = zz(tarball, proj, ['update', '--dry-run', '--verbose'], 'dry-run --verbose');
  const after = projectState(proj);
  const rows = dry.out.split('\n').filter((l) => l.trim() && !/^(migration\s|summary:|outcome:|note:|time:|Next:)/.test(l));
  check(dry.status === 0, 'update --dry-run exits 0', dry.out + dry.err);
  check(rows.length === 1 && rows[0]!.includes(CARD) && /merge required\s*$/.test(rows[0]!), `the only listed path is ${CARD}, merge required`, dry.out + dry.err);
  check(/^summary: 1 conflict\b/m.test(dry.out), 'the summary reads 1 conflict', dry.out);
  check(/^outcome: dry-run/m.test(dry.out), 'the dry-run says nothing was written', dry.out);
  check(verbose.status === 0 && /untouched\s+src\/lib\/cn\.ts/.test(verbose.out), '--verbose lists the untouched src/lib/cn.ts', verbose.out + verbose.err);
  check(/added\s+src\/components\/patterns\/assistant\/launcher\.tsx/.test(verbose.out), '--verbose lists the added src/components/patterns/assistant/launcher.tsx', verbose.out);
  check(before === after, "a dry-run leaves the project's bytes, HEAD and git status unchanged", `${before}\n${after}`);
  console.log(`\n${dry.out.trim()}\n`);

  // The real update.
  const owned = Object.fromEntries(OWNED.map((f) => [f, sha(path.join(proj, f))]));
  const agentsBefore = read(proj, 'AGENTS.md');
  const real = zz(tarball, proj, ['update'], 'update');
  const session = `.meridian/update/${VERSION}`;
  check(real.status === 2, 'a real update exits 2: applied, with work pending', real.out + real.err);
  check(fs.existsSync(path.join(proj, session, 'MERGE.md')) && /^migration\s+\S+\s+pending$/m.test(real.out) && !/ is declared as "[^"]*", a specification Meridian cannot compare/.test(read(proj, `${session}/MERGE.md`)), 'it writes MERGE.md and reports the migrations, and reads every dependency range it holds', real.out + real.err);
  check(['base', 'ours', 'new'].every((d) => fs.existsSync(path.join(proj, session, d, CARD))), `it stages ${CARD} with base, ours and new copies`);
  check(/^migration\s+cache-components-config\b/m.test(real.out), "it reports cache-components-config, the one release migration an adopted project's own files still need", real.out);
  // The 0.41.0 migrations only apply when the running package is at least 0.41.0: a checkout before its version bump packs
  // as the next patch of the old release, and update then has no 0.41.0 migration to report.
  if (!semverLess(VERSION, '0.41.0')) {
    const workflowBefore = read(proj, '.github/workflows/ci.yml');
    const workflowLine = (pattern: RegExp) => workflowBefore.split('\n').findIndex((l) => !l.trimStart().startsWith('#') && pattern.test(l)) + 1;
    const workflowPlaces = [workflowLine(/\btest:t2\b/), workflowLine(/\bstage\s+perf\b/)].map((n) => `.github/workflows/ci.yml:${n}`);
    const mergeBefore = read(proj, `${session}/MERGE.md`);
    check(/^migration\s+test-t2-gate\b/m.test(real.out) && /^migration\s+stage-perf-removed\b/m.test(real.out)
      && workflowPlaces.every((p) => mergeBefore.includes(`\`${p}\``)),
      `the update reports the team workflow's gate and stage perf step by file and line (${workflowPlaces.join(', ')})`, real.out + '\n' + mergeBefore);
  }
  check(/^outcome: migration-required/m.test(real.out) && /^Next: .*update --finalize/m.test(real.out), 'it prints the outcome and the pinned next command', real.out);
  const installSecs = Number(/install (\d+(?:\.\d+)?)s/.exec(real.out)?.[1] ?? 0);
  const initial = real.wall / 1000 - installSecs;
  check(initial <= 60, `the initial report took ${initial.toFixed(1)}s excluding install (limit 60s)`);

  const stagedNew = sha(path.join(proj, session, 'new', CARD));
  const open = sh('node', ['scripts/test-run.ts', 't1'], proj);
  check(open.status !== 0 && (open.stdout + open.stderr).includes(session), 'while the session is unresolved, the project tests fail and name it', open.stdout + open.stderr);
  const beforeFinalize = finalManifest(proj);
  check(beforeFinalize.version === '0.3.0', 'the manifest still records 0.3.0 until finalize');

  // Resolve as MERGE.md says, then finalize. The card was kept as the team's version whole before; see resolveAll.
  const resolutions = resolveAll(proj, VERSION, 'Kept our version; the project works as it is.');
  check(resolutions.some((r) => r.id === `file:${CARD}`), `the resolutions name file:${CARD}`);
  const fin = zz(tarball, proj, ['update', '--finalize'], 'finalize');
  check(fin.status === 0 && /^outcome: complete/m.test(fin.out), 'update --finalize exits 0 and completes', said(fin));
  checkFinalizeTime('the walking skeleton', fin.wall, FINALIZE_LIMIT_MS, said(fin));

  // The manifest.
  const manifest = finalManifest(proj);
  const offenders = unmanaged(manifest);
  check(manifest.version === VERSION, `the manifest is ${VERSION}`);
  check(offenders.length === 0, 'the manifest holds only managed paths', offenders.join('\n'));
  check(stagedNew !== null && manifest.files[CARD] === stagedNew, `the manifest holds the target hash (that of new/) for the staged ${CARD}`);
  check(fs.existsSync(path.join(proj, '.meridian/history', VERSION)) && !fs.existsSync(path.join(proj, session)), 'the session is archived under .meridian/history');

  // The team's bytes.
  // Three team files are edited, each by the migration that names it and by nothing else: next.config.ts gets the two
  // flags, src/app.config.ts gets the `needs` of every item of its nav since 0.13.0 and its `refusal` since 0.16.0, and
  // scripts/verify.config.ts gets the verify-modes rewrite of its comments, the project having been adopted before 0.5.0.
  check(/cacheComponents: true/.test(read(proj, 'next.config.ts')) && /partialPrefetching: true/.test(read(proj, 'next.config.ts')), "the cache-components-config migration's edit is in the adopted project's next.config.ts");
  const navNeeds = resolutions.some((r) => r.id === 'migration:nav-needs' && r.status === 'resolved');
  const navItems = read(proj, 'src/app.config.ts').split('\n').filter((l) => /\bhref\s*:/.test(l));
  check(!navNeeds || (navItems.length > 0 && navItems.every((l) => /\bneeds\s*:/.test(l))), "the nav-needs migration's edit is in the adopted project's src/app.config.ts: every item names its needs", navItems.join('\n'));
  const refusalDeclared = resolutions.some((r) => r.id === 'migration:refusal-declared' && r.status === 'resolved');
  check(!refusalDeclared || /^export const refusal\b/m.test(read(proj, 'src/app.config.ts')), "the refusal-declared migration's edit is in the adopted project's src/app.config.ts: it declares refusal");
  const verifyModes = resolutions.some((r) => r.id === 'migration:verify-modes' && r.status === 'resolved');
  check(!verifyModes || !/\bpnpm (?:verify|gate)\b/.test(read(proj, 'scripts/verify.config.ts')), "the verify-modes migration's edit is in the adopted project's scripts/verify.config.ts: no comment names the removed commands");
  const testT2Gate = resolutions.some((r) => r.id === 'migration:test-t2-gate' && r.status === 'resolved');
  const stagePerf = resolutions.some((r) => r.id === 'migration:stage-perf-removed' && r.status === 'resolved');
  check(!testT2Gate || (/\btest:release\b/.test(read(proj, '.github/workflows/ci.yml')) && !/\btest:t2\b/.test(read(proj, '.github/workflows/ci.yml'))), "the test-t2-gate migration's edit is in the team's workflow: its gate runs test:release");
  check(!stagePerf || !/\bstage\s+perf\b/.test(read(proj, '.github/workflows/ci.yml')), "the stage-perf-removed migration's edit is in the team's workflow: the stage perf step is deleted");
  const migrated = ['next.config.ts', ...(navNeeds || refusalDeclared ? ['src/app.config.ts'] : []), ...(verifyModes ? ['scripts/verify.config.ts'] : []), ...(testT2Gate || stagePerf ? ['.github/workflows/ci.yml'] : [])];
  const changed = OWNED.filter((f) => !migrated.includes(f) && sha(path.join(proj, f)) !== owned[f]);
  check(changed.length === 0, "the brief, the extra doc, README, the team's files and the kept files are unchanged, and the verify config and app config where no migration names them", changed.join('\n'));
  const agentsAfter = read(proj, 'AGENTS.md');
  const begin = agentsAfter.indexOf(BEGIN);
  const end = agentsAfter.indexOf(END);
  check(count(agentsAfter, BEGIN) === 1 && end > begin && agentsAfter.slice(0, begin).trim() === agentsBefore.slice(0, agentsBefore.indexOf('# Built on ZZ Meridian')).trim() && agentsAfter.slice(end + END.length).trim() === '', 'AGENTS.md bytes outside the managed block are unchanged', agentsAfter);

  // The checks after finalize refuse a keep entry for a file Meridian never managed, and a logo that is not a local SVG.
  const keep = read(proj, '.meridian/keep.json');
  const config = read(proj, 'src/app.config.ts');
  write(proj, '.meridian/keep.json', `${JSON.stringify([...JSON.parse(keep), { path: 'src/app.config.ts', reason: 'We never let Meridian touch it.' }], null, 2)}\n`);
  const keepGate = sh('node', ['scripts/test-run.ts', 't1'], proj);
  check(keepGate.status !== 0 && /keep\.json/.test(keepGate.stdout + keepGate.stderr) && /src\/app\.config\.ts/.test(keepGate.stdout + keepGate.stderr), 'a keep entry for a path Meridian never managed fails the checks', keepGate.stdout + keepGate.stderr);
  write(proj, '.meridian/keep.json', keep);
  write(proj, 'src/app.config.ts', config.replace("name: 'Acme Ops',", "name: 'Acme Ops',\n  logo: 'https://x.dev/logo.svg',"));
  const logoGate = sh('node', ['scripts/test-run.ts', 't1'], proj);
  check(logoGate.status !== 0 && /app\.logo/.test(logoGate.stdout + logoGate.stderr), 'an app.logo of https://x.dev/logo.svg fails the checks', logoGate.stdout + logoGate.stderr);
  write(proj, 'src/app.config.ts', config);
  const restored = sh('node', ['scripts/test-run.ts', 't1'], proj);
  check(restored.status === 0 && read(proj, '.meridian/keep.json') === keep && read(proj, 'src/app.config.ts') === config, 'with both restored, the checks pass again', restored.stdout + restored.stderr);

  upgraded = { manifest: read(proj, '.meridian/manifest.json'), packageJson: read(proj, 'package.json'), agents: agentsAfter };
  return upgraded;
}

/**
 * The releases an update is tested from: the `--origins` newest published before this one (1 by default, 3 in the release consumer job),
 * read from the registry, so the window moves with every release and never grows.
 */
function origins(n: number): string[] {
  const r = sh('npm', ['view', 'zz-meridian', 'versions', '--json', '--prefer-online'], work);
  const all = r.status === 0 ? (JSON.parse(r.stdout) as string[]).filter((v) => /^\d+\.\d+\.\d+$/.test(v) && semverLess(v, VERSION)) : [];
  const picked = all.sort((x, y) => (semverLess(x, y) ? 1 : -1)).slice(0, n);
  check(picked.length > 0, `the registry lists the releases to update from (${picked.join(', ')})`, r.stdout + r.stderr);
  return picked;
}

/** A project's bytes, HEAD and git status: what a dry-run must leave as it found them. */
function projectState(proj: string) {
  const h = createHash('sha256');
  const walk = (rel: string) => {
    for (const e of fs.readdirSync(path.join(proj, rel), { withFileTypes: true }).sort((x, y) => (x.name < y.name ? -1 : 1))) {
      if (!rel && e.name === '.git') continue;
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { h.update(`d ${p}\n`); walk(p); }
      else if (e.isSymbolicLink()) h.update(`l ${p} ${fs.readlinkSync(path.join(proj, p))}\n`);
      else h.update(`f ${p} ${hash(path.join(proj, p))}\n`);
    }
  };
  walk('');
  return JSON.stringify({ status: sh('git', ['status', '--porcelain'], proj).stdout, head: sh('git', ['rev-parse', 'HEAD'], proj).stdout.trim(), tree: h.digest('hex') });
}

/**
 * The migrations of 1.0.0 that hold for an untouched project created on 0.44.1. One of the seven, `layout-face-and-ground`,
 * does not: the update replaces that project's untouched layout, so it is asserted where the team changed the layout.
 */
const CREATED_HITS = ['button-danger-removed', 'records-skeleton-filters-removed', 'key-value-columns-two-removed', 'shell-alerts-in-rail', 'page-lead-removed', 'record-beside-removed'];

/** One migration's item in `MERGE.md`, from its heading to the next, or '' when the update did not report it. */
const migrationSection = (merge: string, id: string) => merge.match(new RegExp(`^### migration:${id}\\n([\\s\\S]*?)(?=\\n### |\\n## |(?![\\s\\S]))`, 'm'))?.[0] ?? '';

/**
 * A published origin brought to this release as an agent following references/update.md would: the team's work
 * committed, a dry-run that writes nothing, the update, every reported item resolved, finalize with the Tier 1 checks
 * and the build, and the team's bytes unchanged. Every assertion holds whatever the origin but one, that the newest
 * origin before 1.0.0 is told of the migrations it is owed; what a release's migrations change is tested in
 * tests/cli-migrations.test.ts. resolveAll knows RELEASE_IDS: a release that adds a migration adds
 * it there and to bringReleaseOver, or the origins before it fail at finalize.
 */
function originUpgrade(version: string, route: 'adopt' | 'create', newest: boolean) {
  const label = `${version} ${route === 'adopt' ? 'adopted' : 'created'}`;
  console.log(`\n── update: a published-${label} project`);
  let proj: string;
  let teamOwned: string[];
  if (route === 'adopt') {
    const base = adoptedBase(version);
    if (!base) return;
    proj = clone(base, `update-adopt-${version}`);
    teamOwned = OWNED.filter((f) => f !== 'next.config.ts');
  } else {
    const pkg = publishedRelease(version);
    if (!pkg) return;
    proj = path.join(work, `update-create-${version}`);
    const made = sh('npx', ['--yes', '--package', pkg, 'zz-meridian', 'create', proj, '--name', 'Smoke Ops', '--no-install'], work);
    check(made.status === 0, `create with the published ${version} exits 0`, made.stdout + made.stderr);
    if (made.status !== 0) return;
    commit(proj, `created with ${version}`);
    // A created project's template files stay exactly as the release wrote them: the update alone must bring it to a
    // passing checks. The team's own documents sit beside them.
    writeTeamDocs(proj);
    commit(proj, 'the team work');
    teamOwned = TEAM_DOCS;
  }
  const owned = Object.fromEntries(teamOwned.map((f) => [f, sha(path.join(proj, f))]));
  const files = Object.keys(finalManifest(proj).files);
  // The origin release's own rule, from its manifest: a test it shipped without managing (`tests/examples/`, the team's
  // to rewrite) is not Meridian's, so an update keeps it and only the ones the origin managed are owed.
  const originTests = originTestsToDelete(finalManifest(proj).files);
  const historical = ['src/app.config.ts', 'app/page.tsx'].filter((p) => p in finalManifest(proj).files);

  const before = projectState(proj);
  const dry = zz(tarball, proj, ['update', '--dry-run'], `${label} dry-run`);
  check(dry.status === 0 && /^outcome: dry-run/m.test(dry.out) && projectState(proj) === before, `${label}: the dry-run exits 0 and leaves the project's bytes, HEAD and git status unchanged`, dry.out + dry.err);

  const up = zz(tarball, proj, ['update'], `${label} update`);
  const merge = read(proj, `.meridian/update/${VERSION}/MERGE.md`);
  check(!/ is declared as "[^"]*", a specification Meridian cannot compare/.test(merge), `${label}: the update reads every dependency range the project holds`, merge);
  if (!semverLess(VERSION, '0.43.0')) {
    if (route === 'create') {
      check(!merge.includes('### migration:launch-picture') && !/^migration\s+launch-picture\b/m.test(up.out), `${label}: an untouched created project has no launch-picture item after the update`, up.out + '\n' + merge);
    } else {
      check(merge.includes('### migration:launch-picture') && /^migration\s+launch-picture\b/m.test(up.out), `${label}: an adopted project still has the launch-picture item`, up.out + '\n' + merge);
    }
  }
  // A migration that never fires breaks no build, so the newest origin's report is read for the ones it is owed. Only an
  // origin before 1.0.0 is owed them: from the release after that one the newest origin is 1.0.0, where none fires.
  if (route === 'create' && newest && semverLess(version, '1.0.0')) {
    const missing = CREATED_HITS.filter((id) => !migrationSection(merge, id) || !new RegExp(`^migration\\s+${id}\\b`, 'm').test(up.out));
    check(missing.length === 0, `${label}: the update reports ${CREATED_HITS.join(', ')}`, `${up.out}\nnot reported: ${missing.join(', ')}`);
  }
  // The line under a title stood on the same four pages in every release before 1.0.0 the window can hold, so each created
  // origin's item names all eight files, not only the newest's.
  const keptLead = route === 'create' && semverLess(version, '1.0.0');
  if (keptLead) {
    const paths = /^Paths: .*$/m.exec(migrationSection(merge, 'page-lead-removed'))?.[0] ?? '';
    const unnamed = LEAD_FILES.filter((f) => !paths.includes(`\`${f}\``));
    check(unnamed.length === 0 && new RegExp('^migration\\s+page-lead-removed\\b', 'm').test(up.out), `${label}: the update reports page-lead-removed and names the four pages and their loading states`, `${up.out}\nnot named: ${unnamed.join(', ')}`);
  }
  // Taken where the updater has applied and nothing of the fixture has touched tests/: only `classify`'s deletions can have removed these.
  if (route === 'create' && (up.status === 0 || up.status === 2)) {
    const left = new Set(filesUnder(proj, 'tests'));
    const stale = originTests.filter((f) => left.has(f));
    check(left.has('tests/setup.ts') && stale.length === 0, `${label}: the update deletes the origin's untouched tests and keeps tests/setup.ts`, stale.join('\n'));
  }
  if (up.status === 2) {
    check(/^outcome: migration-required/m.test(up.out) && /^Next: .*update --finalize/m.test(up.out), `${label}: the update applies and stops on what it lists, with the pinned next command`, up.out + up.err);
    resolveAll(proj, VERSION, 'Kept ours; the project works as it is.', true);
    if (keptLead) {
      const left = LEAD_FILES.filter((f) => !fs.existsSync(path.join(proj, f)) || /\bLeadRoom\b|<LoadingPage\b[^]*?\slead\s/.test(read(proj, f)));
      check(left.length === 0, `${label}: page-lead-removed's edit is made on the four pages and their loading states`, left.join('\n'));
    }
    const fin = zz(tarball, proj, ['update', '--finalize'], `${label} finalize`);
    check(fin.status === 0 && /^outcome: complete/m.test(fin.out), `${label}: finalize passes the Tier 1 checks and the build, and completes in ${secs(fin.wall)}s`, said(fin));
    checkFinalizeTime(label, fin.wall, route === 'create' ? FINALIZE_CREATED_LIMIT_MS : FINALIZE_LIMIT_MS, said(fin));
    // The build's checks judge the project, not the release. The adopted fixture keeps its own next.config, so the
    // route policy is not run for it; neither case has a size baseline of its own, so size growth is not judged for
    // either — both are reported, never counted as passed.
    if (route === 'adopt') {
      check(/^not run route policy: the project's next\.config sets no cacheComponents and partialPrefetching/m.test(fin.out), `${label}: finalize reports the route policy not run, the project's config setting neither flag`, said(fin));
    } else {
      check(!/^not run route policy:/m.test(fin.out), `${label}: finalize judges the route policy, the created project's config setting both flags`, said(fin));
    }
    check(/^not run sizes: /m.test(fin.out), `${label}: finalize reports the size check not run, the baseline not being the project's own`, said(fin));
  } else {
    check(up.status === 0 && /^outcome: complete/m.test(up.out), `${label}: with nothing to resolve, the update completes in one command`, said(up));
    if (up.status !== 0) { done(proj); return; }
  }
  const manifest = finalManifest(proj);
  check(manifest.version === VERSION && manifest.route === route && unmanaged(manifest).length === 0, `${label}: the manifest is ${VERSION}, route ${route}, and holds only managed paths`, unmanaged(manifest).join('\n'));
  if (route === 'create') {
    const managedTests = Object.keys(manifest.files).filter((f) => f.startsWith('tests/'));
    check(managedTests.length === 1 && managedTests[0] === 'tests/setup.ts', `${label}: the manifest records tests/setup.ts and no other path under tests/`, managedTests.join('\n'));
  }
  if (route === 'create' && historical.length > 0) {
    check(historical.every((p) => fs.existsSync(path.join(proj, p)) && !(p in manifest.files)) && files.length > Object.keys(manifest.files).length, `${label}: its historical page and config entries stay on disk and leave the manifest`, historical.join('\n'));
  }
  // `src/app.config.ts` and `scripts/verify.config.ts` are the team's, and the migrations that name them are theirs to
  // make in them: `bringReleaseOver` makes those edits when the update reports them, exactly as it makes 0.5.0's edit to
  // `next.config.ts`, which `mainUpgrade`'s own list above excludes for the same reason. The team's workflow file is the
  // same: the 0.41.0 migrations edit its `test:t2` gate and delete its `stage perf` step. Every other team file must be
  // byte-identical.
  const changed = teamOwned.filter((f) => f !== 'src/app.config.ts' && f !== 'scripts/verify.config.ts' && sha(path.join(proj, f)) !== owned[f]);
  check(changed.length === 0, `${label}: the team's own files are unchanged`, changed.join('\n'));
  done(proj);
}

/**
 * A created project whose only change is one a person made to `app/layout.tsx` before the update: the update leaves
 * that file byte for byte, and the launch-picture item names it. The edit also drops any startup-image settings the
 * origin already had, so the item applies whatever the origin; the update must still not write the layout.
 */
function changedLayoutCreate(version: string) {
  const label = `${version} created with a changed layout`;
  console.log(`\n── update: a published-${label}`);
  const pkg = publishedRelease(version);
  if (!pkg) return;
  const proj = path.join(work, `update-create-changed-${version}`);
  const made = sh('npx', ['--yes', '--package', pkg, 'zz-meridian', 'create', proj, '--name', 'Smoke Ops', '--no-install'], work);
  check(made.status === 0, `create with the published ${version} exits 0`, made.stdout + made.stderr);
  if (made.status !== 0) return;
  commit(proj, `created with ${version}`);
  edit(proj, 'app/layout.tsx', (t) => `${t.replace(/\s*startupImage:\s*startupImages\(\),?/, '').trimEnd()}\n// the team keeps its own launch settings\n`);
  const layout = read(proj, 'app/layout.tsx');
  commit(proj, 'the team changed the layout');
  const up = zz(tarball, proj, ['update', '--no-install'], `${label} update`);
  check(read(proj, 'app/layout.tsx') === layout, `${label}: the update leaves the changed app/layout.tsx byte for byte`, said(up));
  const merge = read(proj, `.meridian/update/${VERSION}/MERGE.md`);
  check(!merge.includes('### file:app/layout.tsx'), `${label}: the changed app/layout.tsx is not staged as a conflict`, merge);
  check(migrationSection(merge, 'launch-picture').includes('`app/layout.tsx`'), `${label}: the launch-picture item names app/layout.tsx`, merge);
  // The same file still loads the faces and writes the grounds that 1.0.0 replaced, and the update may not write it.
  if (semverLess(version, '1.0.0')) {
    check(/^Paths: .*`app\/layout\.tsx`/m.test(migrationSection(merge, 'layout-face-and-ground')), `${label}: the layout-face-and-ground item names app/layout.tsx`, merge);
  }
  done(proj);
}

if (args.includes('--update')) {
  // Newest first, so the first is the release just before this one.
  for (const [i, version] of origins(Number(opt('--origins') ?? 1)).entries()) {
    originUpgrade(version, 'adopt', i === 0);
    originUpgrade(version, 'create', i === 0);
    if (!semverLess(VERSION, '0.43.0')) changedLayoutCreate(version);
  }
}

// ── update-all ─────────────────────────────────────────────────────────────────────────────────────────
if (args.includes('--update-all') && adoptedBase()) {
  mainUpgrade();
  const session = `.meridian/update/${VERSION}`;
  /** An update that stops with items pending, resolved (see resolveAll) and finalized. */
  const finish = (proj: string, label: string, pkg = tarball, env: Record<string, string> = {}, version = VERSION, limit = FINALIZE_LIMIT_MS) => {
    resolveAll(proj, version, 'Kept ours; the project works as it is.');
    const fin = zz(pkg, proj, ['update', '--finalize'], `${label} finalize`, env);
    check(fin.status === 0 && /^outcome: complete/m.test(fin.out), `${label}: finalize completes`, said(fin));
    checkFinalizeTime(label, fin.wall, limit, said(fin));
    return fin;
  };

  // Finalize.
  {
    console.log('\n── update-all: finalize on the adopted origin');
    const proj = clone(adoptedBase()!, 'finalize');
    const up = zz(tarball, proj, ['update'], 'finalize update');
    check(up.status === 2, 'finalize: the update stops with work pending', up.out + up.err);
    resolveAll(proj, VERSION, 'Kept ours; the project works as it is.');
    const fin = zz(tarball, proj, ['update', '--finalize'], 'finalize');
    check(fin.status === 0 && /^outcome: complete/m.test(fin.out), 'finalize: finalize completes', said(fin));
    checkFinalizeTime('finalize', fin.wall, FINALIZE_LIMIT_MS, said(fin));
    done(proj);
  }

  // Interruption.
  {
    console.log('\n── update-all: interruption');
    const proj = clone(adoptedBase()!, 'update-interrupt');
    const first = zz(tarball, proj, ['update'], 'update (interrupted)', { ZZ_MERIDIAN_TEST_INTERRUPT_AFTER: '3' });
    check(first.status === 1 && /interrupted after 3 applied operations/.test(first.out), 'ZZ_MERIDIAN_TEST_INTERRUPT_AFTER=3 exits 1 after three operations', first.out + first.err);
    check(!fs.existsSync(path.join(proj, '.meridian/update.lock')) && fs.existsSync(path.join(proj, session, 'state.json')), 'the session is kept and the lock released');
    const resumed = zz(tarball, proj, ['update', '--resume'], 'resume');
    check(resumed.status === 2, '--resume continues and exits 2 with the items to resolve', resumed.out + resumed.err);
    finish(proj, 'interrupted');
    const expected = mainUpgrade();
    check(read(proj, '.meridian/manifest.json') === expected.manifest && read(proj, 'package.json') === expected.packageJson && read(proj, 'AGENTS.md') === expected.agents, 'the resumed update reaches the same manifest, package.json and AGENTS.md as the uninterrupted one');
    done(proj);
  }

  // Install failure.
  {
    console.log('\n── update-all: install failure');
    const proj = clone(adoptedBase()!, 'update-install');
    edit(proj, 'package.json', (t) => { const j = JSON.parse(t); j.dependencies['is-odd'] = '99.99.99'; return `${JSON.stringify(j, null, 2)}\n`; });
    commit(proj, 'a team dependency at a version that does not exist');
    const failed = zz(tarball, proj, ['update'], 'update');
    check(failed.status === 1 && /install/.test(failed.out + failed.err) && /^outcome: failed/m.test(failed.out), 'a team dependency at a nonexistent version fails the install: exit 1', failed.out + failed.err);
    check(fs.existsSync(path.join(proj, session, 'state.json')) && !fs.existsSync(path.join(proj, '.meridian/update.lock')), 'the session is kept');
    edit(proj, 'package.json', (t) => { const j = JSON.parse(t); delete j.dependencies['is-odd']; return `${JSON.stringify(j, null, 2)}\n`; });
    const resumed = zz(tarball, proj, ['update', '--resume'], 'resume');
    check(resumed.status === 2 && /install \d/.test(resumed.out), 'with it fixed, --resume installs and succeeds', resumed.out + resumed.err);
    finish(proj, 'install failure');
    done(proj);
  }

  // Typecheck failure.
  {
    console.log('\n── update-all: type error');
    const proj = clone(adoptedBase()!, 'update-types');
    write(proj, 'lib/broken.ts', "export const total: number = 'not a number';\n");
    commit(proj, 'a team file with a type error');
    const up = zz(tarball, proj, ['update'], 'update');
    check(up.status === 2, 'update applies', up.out + up.err);
    resolveAll(proj, VERSION, 'Kept ours; the project works as it is.');
    const bad = zz(tarball, proj, ['update', '--finalize'], 'finalize (type error)');
    check(bad.status === 1 && /^outcome: failed/m.test(bad.out) && finalManifest(proj).version === '0.3.0', 'a type error in a team file fails finalize: exit 1, manifest not advanced', bad.out + bad.err);
    check(fs.existsSync(path.join(proj, session, 'state.json')), 'the session is kept');
    write(proj, 'lib/broken.ts', 'export const total: number = 1;\n');
    const fin = zz(tarball, proj, ['update', '--finalize'], 'finalize (fixed)');
    check(fin.status === 0 && /^outcome: complete/m.test(fin.out), 'with it fixed, finalize succeeds', said(fin));
    checkFinalizeTime('type error, fixed', fin.wall, FINALIZE_LIMIT_MS, said(fin));
    done(proj);
  }

  // A check that writes source.
  {
    console.log('\n── update-all: a check that writes source');
    const proj = clone(adoptedBase()!, 'update-writes');
    write(proj, 'scripts/check.local.ts', "import fs from 'node:fs';\nfs.appendFileSync('src/app.config.ts', '// written by a check\\n');\n");
    commit(proj, 'a team check that writes source');
    const up = zz(tarball, proj, ['update'], 'update');
    check(up.status === 2, 'update applies', up.out + up.err);
    resolveAll(proj, VERSION, 'Kept ours; the project works as it is.');
    const bad = zz(tarball, proj, ['update', '--finalize'], 'finalize');
    check(bad.status === 1 && (bad.out + bad.err).includes('src/app.config.ts'), 'a check that writes src/app.config.ts fails finalize, naming that path', bad.out + bad.err);
    check(read(proj, 'src/app.config.ts').endsWith('// written by a check\n'), 'the written bytes stay');
    check(finalManifest(proj).version === '0.3.0' && fs.existsSync(path.join(proj, session)), 'the manifest is not advanced and the session is kept');
    done(proj);
  }

  // Abort.
  {
    console.log('\n── update-all: abort');
    const proj = clone(adoptedBase()!, 'update-abort');
    const up = zz(tarball, proj, ['update', '--no-install'], 'update');
    check(up.status === 2, 'update --no-install applies', up.out + up.err);
    const gateFile = read(proj, 'scripts/test-run.ts');
    write(proj, 'scripts/test-run.ts', `${gateFile}// a later edit\n`);
    const refused = zz(tarball, proj, ['update', '--abort'], 'abort after an edit');
    check(refused.status === 1 && (refused.out + refused.err).includes('scripts/test-run.ts') && fs.existsSync(path.join(proj, session, 'backup')), 'an abort after a later edit refuses, names the path and keeps the backups', refused.out + refused.err);
    write(proj, 'scripts/test-run.ts', gateFile);
    const aborted = zz(tarball, proj, ['update', '--abort'], 'abort');
    const diff = sh('git', ['diff', 'HEAD', '--stat'], proj).stdout.trim();
    const status = sh('git', ['status', '--porcelain'], proj).stdout.split('\n').filter((l) => l.trim() && !l.includes('.meridian/history/'));
    check(aborted.status === 0 && /^outcome: aborted/m.test(aborted.out), 'abort exits 0', aborted.out + aborted.err);
    check(diff === '' && status.length === 0, 'git diff HEAD is empty and nothing else changed outside .meridian/history/', `${diff}\n${status.join('\n')}`);
    done(proj);
  }

  // Dirty tree.
  {
    console.log('\n── update-all: dirty tree');
    const proj = clone(adoptedBase()!, 'update-dirty');
    write(proj, 'notes.txt', 'unfinished work\n');
    const refused = zz(tarball, proj, ['update'], 'update');
    check(refused.status === 1 && /uncommitted/.test(refused.err) && !fs.existsSync(path.join(proj, '.meridian/update')), 'a dirty tree refuses and writes nothing', refused.out + refused.err);
    const allowed = zz(tarball, proj, ['update', '--allow-dirty', '--no-install'], 'update --allow-dirty');
    check(allowed.status === 2 && fs.existsSync(path.join(proj, session, 'state.json')) && read(proj, 'notes.txt') === 'unfinished work\n', '--allow-dirty proceeds and leaves the unfinished work alone', allowed.out + allowed.err);
    done(proj);
  }

  // Removal and addition, with a variant of the package built in scratch.
  {
    console.log('\n── update-all: a removal and an addition');
    const REMOVED = 'scripts/vitals.ts';
    const ADDED = 'src/components/ui/smoke-added/index.tsx';
    const added = 'export const smokeAdded = true;\n';
    const pkg = variant('removal', VERSION, (payload) => { fs.rmSync(path.join(payload, REMOVED)); write(payload, ADDED, added); });
    const proj = clone(adoptedBase()!, 'update-variant');
    check(fs.existsSync(path.join(proj, REMOVED)), `the 0.3.0 project manages ${REMOVED}`);
    const up = zz(pkg, proj, ['update', '--no-install', '--verbose'], 'update');
    check(up.status === 2, 'the update from the variant applies', up.out + up.err);
    check(/removed\s+scripts\/vitals\.ts/.test(up.out) && !fs.existsSync(path.join(proj, REMOVED)), `the untouched ${REMOVED} is deleted`, up.out + up.err);
    check(/added\s+src\/components\/ui\/smoke-added\/index\.tsx/.test(up.out) && read(proj, ADDED) === added, `the added ${ADDED} is written`, up.out + up.err);
    done(proj);
  }

  // Rebrand, then update, on both origins.
  {
    const releases = path.join(work, 'releases');
    fs.mkdirSync(releases);
    fs.copyFileSync(tarball, path.join(releases, `zz-meridian-${VERSION}.tgz`));
    // The patch after the running version: a version that is never the project's own, whatever release is being tested.
    // It was a fixed 0.5.1, which every release since 0.5.0 is newer than, so `update` refused it as a downgrade.
    const [major, minor, patch] = VERSION.split('.').map(Number);
    const NEXT = `${major}.${minor}.${patch! + 1}`;
    const nextPackage = variant('next', NEXT, (payload) => fs.appendFileSync(path.join(payload, CARD), `// meridian ${NEXT} test change\n`));
    const env = { ZZ_MERIDIAN_LOCAL_RELEASES: releases };
    const NEW_HEX = '#0E8A5F';
    for (const origin of ['adopt', 'create'] as const) {
      console.log(`\n── update-all: rebrand then update, ${origin} origin`);
      const label = `${origin} origin`;
      let proj: string;
      if (origin === 'adopt') {
        proj = path.join(work, 'rebrand-adopt');
        fs.cpSync(path.join(ROOT, 'cli/test/fixture-next-app'), proj, { recursive: true });
        git(proj, 'init', '-q');
        commit(proj, 'the team project');
        const a = sh('npx', ['--yes', '--package', tarball, 'zz-meridian', 'adopt', '--name', 'Acme Ops', '--hex', '#2E6BE4', '--no-install'], proj);
        check(a.status === 0, `${label}: adopt from the local tarball exits 0`, a.stdout + a.stderr);
        fixPages(proj);
      } else {
        proj = path.join(work, 'rebrand-create');
        const c = sh('npx', ['--yes', '--package', tarball, 'zz-meridian', 'create', proj, '--name', 'Smoke Ops', '--hex', '#2E6BE4', '--no-install'], work);
        check(c.status === 0, `${label}: create from the local tarball exits 0`, c.stdout + c.stderr);
      }
      commit(proj, 'origin');

      const rebranded = zz(tarball, proj, ['brand', '--hex', NEW_HEX], 'brand');
      check(rebranded.status === 0 && finalManifest(proj).brand.hex === NEW_HEX, `${label}: brand --hex exits 0 and the manifest records the new brand`, rebranded.out + rebranded.err);
      commit(proj, 'rebrand');

      edit(proj, CARD, (t) => `${t}// the team edit\n`);
      commit(proj, 'the team edits the card');
      const dry = zz(nextPackage, proj, ['update', '--dry-run'], 'dry-run', env);
      const rows = dry.out.split('\n').filter((l) => l.includes(CARD));
      check(dry.status === 0 && rows.length === 1 && /merge required\s*$/.test(rows[0]!), `${label}: after the committed edit, the dry-run still reports ${CARD}`, dry.out + dry.err);

      const OUTPUT = 'tokens/accent.brand.tokens.json';
      const was = read(proj, OUTPUT);
      check(OUTPUT in finalManifest(proj).files, `${label}: ${OUTPUT} is a recorded brand output`);
      write(proj, OUTPUT, `${was}\n`);
      commit(proj, 'the team edits a brand output');
      const manifestBefore = read(proj, '.meridian/manifest.json');
      const treeBefore = sh('git', ['ls-files', '-s'], proj).stdout + read(proj, 'src/app.config.ts');
      const refused = zz(tarball, proj, ['brand', '--hex', '#8A2F0E'], 'brand (refused)');
      check(refused.status === 1 && refused.err.includes(OUTPUT) && read(proj, '.meridian/manifest.json') === manifestBefore && sh('git', ['status', '--porcelain'], proj).stdout === '' && treeBefore === sh('git', ['ls-files', '-s'], proj).stdout + read(proj, 'src/app.config.ts'), `${label}: an edited brand output makes the rebrand refuse with no change`, refused.out + refused.err);
      write(proj, OUTPUT, was);
      commit(proj, 'revert the brand output edit');

      const up = zz(nextPackage, proj, ['update'], 'update', env);
      check(up.status === 2 && /ZZ_MERIDIAN_LOCAL_RELEASES/.test(up.out), `${label}: the update to the local ${NEXT} package applies, reading ${VERSION} through ZZ_MERIDIAN_LOCAL_RELEASES`, up.out + up.err);
      finish(proj, label, nextPackage, env, NEXT, origin === 'create' ? FINALIZE_CREATED_LIMIT_MS : FINALIZE_LIMIT_MS);
      const manifest = finalManifest(proj);
      check(manifest.version === NEXT && manifest.brand.hex === NEW_HEX && unmanaged(manifest).length === 0, `${label}: the manifest is ${NEXT}, keeps the rebranded brand and holds only managed paths`, JSON.stringify(manifest.brand));
      done(proj);
    }
  }
}

// ── create ─────────────────────────────────────────────────────────────────────────────────────────────
if (args.includes('--create')) {
  const dir = path.join(work, 'smoke-ops');
  // None of the template's own values: a project made in another timezone, currency, accent and signed-in role must pass
  // its own checks as made. The timezone is the case that broke once — a project created with
  // `--timezone Europe/London` shipped failing its first verify, because the shipped tests read money in `app.currency`
  // and dates in `app.timezone` — and the accent is where the contrast gate is asked about a hue the template never
  // shipped, which is the part of `brand.ts` that adjusts a fill until every pair passes.
  const create = sh('npx', ['--yes', '--package', tarball, 'zz-meridian', 'create', dir, '--name', 'Smoke Ops', '--timezone', 'Europe/London', '--currency', 'GBP', '--hex', '#B4508A', '--user', 'Ada Park', '--role', 'Admin'], work);
  check(create.status === 0, 'create exits 0', create.stdout + create.stderr);
  const config = fs.readFileSync(path.join(dir, 'src/app.config.ts'), 'utf8');
  check(config.includes("timezone: 'Europe/London'") && config.includes("currency: 'GBP'") && config.includes("accent: 'brand' as const") && config.includes("user: { name: 'Ada Park', role: 'Admin' }"), 'create wrote the timezone, currency, accent and user it was asked for');
  check(!fs.existsSync(path.join(dir, 'app/system')) && !fs.existsSync(path.join(dir, 'skills')), 'create leaves out the Atlas and the skill source');
  const createdTests = filesUnder(dir, 'tests').filter((f) => f !== 'tests/setup.ts' && !f.startsWith('tests/examples/'));
  check(fs.existsSync(path.join(dir, 'tests/setup.ts')) && createdTests.length === 0, 'create ships tests/setup.ts and the files under tests/examples/ and no other test', createdTests.join('\n'));
  const createdManifestTests = Object.keys(JSON.parse(read(dir, '.meridian/manifest.json')).files).filter((f) => f.startsWith('tests/'));
  check(createdManifestTests.length === 1 && createdManifestTests[0] === 'tests/setup.ts', 'the create manifest records tests/setup.ts and no other path under tests/', createdManifestTests.join('\n'));
  const pm = fs.existsSync(path.join(dir, 'pnpm-lock.yaml')) ? 'pnpm' : 'npm';
  const text = (f: string) => read(dir, f);
  check(text('AGENTS.md').includes(managedBlock(VERSION, pm)) && text('AGENTS.md').includes('# Built on ZZ Meridian'), `AGENTS.md holds the managed block, written for ${pm}`);
  check(text('docs/brief.md') === BRIEF_TEMPLATE, 'docs/brief.md is the template');
  // npm renames a .gitignore inside an installed package to .npmignore: the payload ships it as gitignore.
  check(text('.gitignore') === read(ROOT, '.gitignore') && !fs.existsSync(path.join(dir, '.npmignore')), "the new dashboard has the template's .gitignore, and no .npmignore");
  checkIgnored(dir, 'create');
  check(text('next.config.ts').includes("'/api/assistant': ['./docs/brief.md']"), "next.config.ts still traces docs/brief.md for /api/assistant");
  checkCardReadmes('create', dir, JSON.parse(text('.meridian/manifest.json')).files);
  const createOffenders = unmanaged(JSON.parse(text('.meridian/manifest.json')));
  check(JSON.parse(text('.meridian/manifest.json')).version === VERSION && createOffenders.length === 0, 'the create manifest is the running version and holds only managed paths', createOffenders.join('\n'));
  // A created project's test:t1 and next build by default: its first run is what a person who creates a dashboard does.
  // `--created-release` runs its whole test:release instead, `--created-t2` its test:t2. `--created-report` runs the
  // shipped reporting in this project instead — the step that once read `cli/package.json` and crashed every project's
  // release — in about a second rather than the created dashboard's whole suite.
  if (args.includes('--created-report')) {
    const t = Date.now();
    const report = sh(process.execPath, ['--experimental-strip-types', '-e', `import('./scripts/lib/tier2.ts').then(async (m) => { const r = await m.reportOrWarn({ root: process.cwd(), values: [{ check: 'vitals.lcp', page: '/', unit: 's', value: 1 }], seed: { 'vitals.lcp': 2.5 } }); console.log(r.lines.join('\\n')); if (r.lines.some((l) => l.startsWith('warn tier2: could not report'))) process.exit(1); })`], dir);
    console.log(`     report (created, ${secs(Date.now() - t)}s)`);
    const record = (() => { try { return JSON.parse(read(dir, 'out/perf-record.json')); } catch { return null; } })();
    check(report.status === 0, 'the created project\'s shipped reporting writes its table and record', report.stdout + report.stderr);
    check(record !== null && typeof record.version === 'string' && Array.isArray(record.values) && record.values.length === 1, 'the created report names this project\'s Meridian version', JSON.stringify(record)?.slice(0, 400));
  }
  const createdRest = args.includes('--created-rest');
  let createdOk = true;
  const createdCommands = args.includes('--created-t2') ? ['test:t2'] : args.includes('--created-report') ? [] : args.includes('--created-release') ? ['test:release'] : ['test:t1', 'build'];
  for (const command of createdCommands) {
    const t0 = performance.now();
    const t = sh(pm, ['run', command], dir);
    console.log(`     ${command} (created, ${secs(performance.now() - t0)}s)`);
    // The cause, not the tail: the last 40 lines of stderr hid it in run 42646698631. The whole output goes to out/,
    // which the release consumer job and the after-release created job upload; the verdict and FAIL lines go to the job log.
    if (t.status === 0) check(true, `${pm} run ${command} passes in the new dashboard`);
    else {
      const files = writeNestedRun(path.join(ROOT, 'out'), 'consumer-test-release', t);
      check(false, `${pm} run ${command} passes in the new dashboard`, `the full output is in ${files.map((f) => `out/${f}`).join(' and ')}`);
      // test:t1 and test:t2 end with their own `test:tN:` verdict and mark each failing stage `FAIL <stage>`.
      const stage = [...t.stdout.split('\n'), ...t.stderr.split('\n')].filter((l) => /^test:t[12]: FAIL|^FAIL\s+\S/.test(l));
      console.log([...causeLines(t.stdout, t.stderr), ...stage].filter((l, i, all) => all.indexOf(l) === i).join('\n') || `no ${command} verdict or FAIL line in the output`);
      createdOk = false;
      break;
    }
  }
  // The rest sweep against the build the loop above just made: the sweep a person's first `next build` is judged by.
  if (createdRest && createdOk) {
    const t0 = performance.now();
    const t = sh('node', ['scripts/browser.ts', '--depth', 'fn', '--built', '--only', 'rest'], dir);
    console.log(`     browser.ts --depth fn --built --only rest (created, ${secs(performance.now() - t0)}s)`);
    if (t.status === 0) check(true, 'the rest sweep passes in the new dashboard');
    else {
      const files = writeNestedRun(path.join(ROOT, 'out'), 'consumer-test-rest', t);
      check(false, 'the rest sweep passes in the new dashboard', `the full output is in ${files.map((f) => `out/${f}`).join(' and ')}`);
      console.log([...causeLines(t.stdout, t.stderr)].join('\n') || 'no verdict line in the output');
    }
  }
}

console.log(failures ? `\nsmoke: ${failures} failed${keep ? ` (work kept in ${work})` : ''}` : '\nsmoke: the consumer path works');
process.exit(failures ? 1 : 0);
