// @vitest-environment node
// Named deep-* so the payload leaves it out: it runs the real browser suites against the fixture server in scripts/fixtures/deep.
// One case per manifest entry (scripts/fixtures/deep/expected.json), read at run time, so an edit to the manifest can never
// silently drop a case. Each suite adds its own `describe` below by calling `casesFor(suite, command, timeout)`.
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// One rail for the server, the README and this runner: a route the rail leaves out is "not one of the rail routes".
import { NAV_HOMES, NAV_RAIL } from '../scripts/fixtures/deep/pages.ts';
import { browserGate, capacityFrom } from '../scripts/lib/pool.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
/** Every child a case starts opens one browser; the gate keeps all cases together under the run's one ceiling. */
const browserGateForRun = browserGate(capacityFrom(process.env.VERIFY_BROWSERS, os.availableParallelism()));

type Entry = { page: string; suite: string; outcome: 'fail' | 'pass' | 'reported' | 'note' | 'measured' | 'clear'; line?: string; args?: string[] };
const MANIFEST: Entry[] = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/fixtures/deep/expected.json'), 'utf8'));

let server: ChildProcess;
let url = '';

beforeAll(async () => {
  server = spawn(process.execPath, ['scripts/fixtures/deep/server.ts'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] });
  url = await new Promise<string>((resolve, reject) => {
    server.on('error', reject);
    server.stdout!.on('data', (d) => { const m = String(d).match(/listening on (\S+)/); if (m) resolve(m[1]); });
  });
}, 60_000);

afterAll(() => { server?.kill(); });

/**
 * The real entry point for one manifest entry, run as a child process under a timeout. `args` turns an entry's page and
 * the server's url into the command line after `node`; the result is the exit code and everything the suite printed.
 */
function runSuite(args: string[], timeout: number) {
  return new Promise<{ code: number | null; timedOut: boolean; out: string }>((resolve) => {
    const child = spawn(process.execPath, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let timedOut = false;
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeout);
    child.on('error', (e) => { clearTimeout(timer); resolve({ code: null, timedOut, out: out + String(e) }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, timedOut, out }); });
  });
}

/** One browser per child: hold a place under the run's ceiling while the child runs. */
const runSuiteInCeiling = (args: string[], timeout: number) => browserGateForRun(() => runSuite(args, timeout));

/**
 * One `it` per manifest entry of `suite` (Vitest runs up to its own concurrency, the gate holds the browsers to the
 * run's ceiling); asserts the entry's outcome (exit code) and its line.
 *
 * `retriesReadiness` is for a suite whose subject is a measurement: a page that never readied inside `PATIENCE` is machine
 * speed, not the verdict the case is about, so a run whose only problem is `never-ready` is retried once. A fixture that
 * is wrong fails every run, which is why the planted `never-ready` cases (`/nav-retake`, `/nav-solo-unoffered`) still fail.
 */
function casesFor(suite: string, command: (page: string, base: string) => string[], timeout: number, retriesReadiness = false) {
  const entries = MANIFEST.filter((e) => e.suite === suite);
  it(`the manifest has cases for ${suite}`, () => { expect(entries.length).toBeGreaterThan(0); });
  for (const e of entries) {
    it.concurrent(`${e.page}${e.args ? ` ${e.args.join(' ')}` : ''}: ${e.outcome}${e.line ? ` (${e.line})` : ''}`, async () => {
      const args = [...command(e.page, url), ...(e.args ?? [])];
      let r = await runSuiteInCeiling(args, timeout);
      if (retriesReadiness && r.code === 1 && /never-ready/.test(r.out) && !/control-dead|did not answer|not-there/.test(r.out)) {
        const again = await runSuiteInCeiling(args, timeout);
        console.log(`retried once: a page that never readied is the machine's speed, not this case's verdict\n${r.out}`);
        r = again;
      }
      expect(r.timedOut, `timed out after ${timeout} ms\n${r.out}`).toBe(false);
      // `clear`: the suite ran and its line is not printed, whatever else the page did. A twin of a timed rule holds only
      // its own rule, since the cases run side by side and a floor they do not plant measures the machine.
      if (e.outcome === 'clear') { expect([0, 1], r.out).toContain(r.code); expect(r.out).not.toContain(e.line); return; }
      if (e.outcome === 'measured') expect([0, 1], r.out).toContain(r.code);
      // `reported`: the suite found it and said so, and the run stayed green because the tiers rule makes that finding
      // Tier 2. Both halves are the case: a planted defect the audit stopped printing would be a blind suite, and one it
      // printed while reddening the run would be a gate that fails on the look of a page.
      else if (e.outcome === 'reported') { expect(r.code, r.out).toBe(0); expect(r.out, 'the suite reports it').toContain('reported '); }
      else expect(r.code, r.out).toBe(e.outcome === 'fail' ? 1 : 0);
      if (e.line) expect(r.out).toContain(e.line);
      // Vitals exits 1 when a page misses a floor, which these cases do not decide; what they decide is what was tapped.
      if (e.outcome === 'measured') {
        const taps = Number(r.out.match(/taps: (\d+)/)?.[1] ?? 0);
        expect(taps, `no control was tapped\n${r.out}`).toBeGreaterThan(0);
      }
    }, timeout * 5 + 10_000);
  }
}

describe('audit', () => {
  // Six widths in two themes per page, with Chrome started once per run.
  casesFor('audit', (page, base) => ['scripts/audit.ts', '--base', base, '--routes', page], 180_000);
});

describe('presses', () => {
  // Every control pressed at 1440px with a mouse and at 390px by touch, with Chrome started once per run.
  casesFor('presses', (page, base) => ['scripts/interactions.ts', '--base', base, '--routes', page], 120_000);
});

describe('keyboard', () => {
  // Real Tab presses forward through every stop, then Shift+Tab back through them.
  casesFor('keyboard', (page, base) => ['scripts/keyboard.ts', '--base', base, '--routes', page], 120_000);
});

// The rail and the homes the three navigate blocks share. The page added last sits at the end of the rail, so every other page
// starts where it did. The two homes of a workspace of one destination sit after /nav-home for the same reason.
const navigate = (config: string, timing: string[]) => (page: string, base: string) => ['scripts/navigate.ts', '--base', base, '--config', config, '--rail', NAV_RAIL, '--homes', NAV_HOMES, ...timing, '--routes', page];

describe('perf-live', () => {
  // perf's three conditions on two devices (six combinations) between live pages that listen for online events only once
  // hydrated, so the after-live journey has a live page to start from. What the case asserts is what scripts/perf.ts decides
  // about its fixture, per combination: the healthy page passes, and the page whose control is dead fails every combination
  // with `control-dead` and the press's diagnostic record.
  //
  // The judgement is a sample allowance, not the case sampling alone (#147). perf itself keeps its meaning (every sample
  // counts, a sample that never gets ready fails its combination), so the case is what tolerates load: a combination passes
  // when it is not FAIL in one of at most ALLOWANCE runs of perf. Measured on #147: one combination of 6 failed on one sample
  // of 2 on a loaded CI runner (`control-dead`), and one of 20 samples at the phone rate x1.6 failed `never-ready` (10 s) while
  // the other 19 took 2 ms, so a single load failure is rare and does not repeat; a fixture that is wrong fails every run. More
  // samples in one run would not help: perf fails a combination on any one of them. The dead page needs no allowance, since
  // load cannot make a dead control work.
  const ALLOWANCE = 3;
  const ATTEMPT_TIMEOUT = 240_000;
  const command = (page: string) => ['scripts/perf.ts', '--base', url, '--config', 'scripts/fixtures/deep/config-live.ts', '--rail', '/live-late-a,/live-late-b,/live-late-dead', '--routes', page, '--samples', '2'];
  const COMBINATIONS = ['desktop', 'phone'].flatMap((d) => ['warm', 'cold', 'afterLive'].map((c) => `${d} ${c}`));
  /** The status perf printed for each combination of `page`, from its result lines. */
  const statuses = (out: string, page: string): Map<string, { status: string; line: string }> => {
    const found = new Map<string, { status: string; line: string }>();
    for (const line of out.split('\n')) {
      const m = line.match(/^(ok|warn|FAIL)\s+(\S+) (desktop|phone) (warm|cold|afterLive) shell /);
      if (m && m[2] === page) found.set(`${m[3]} ${m[4]}`, { status: m[1], line });
    }
    return found;
  };

  const entries = MANIFEST.filter((e) => e.suite === 'perf-live');
  it('the manifest has cases for perf-live', () => { expect(entries.length).toBeGreaterThan(0); });
  for (const e of entries.filter((x) => x.outcome === 'pass')) {
    it.concurrent(`${e.page}: every combination passes within ${ALLOWANCE} runs`, async () => {
      const passed = new Set<string>();
      const record: string[] = [];
      for (let run = 1; run <= ALLOWANCE && passed.size < COMBINATIONS.length; run++) {
        const r = await runSuiteInCeiling(command(e.page), ATTEMPT_TIMEOUT);
        record.push(`--- run ${run}: exit ${r.code}${r.timedOut ? ', timed out' : ''}\n${r.out}`);
        if (r.timedOut) continue;
        // A run that is neither green nor red (not run, no Chrome) is not load, whatever else it printed.
        expect([0, 1], record.join('\n')).toContain(r.code);
        const seen = statuses(r.out, e.page);
        expect([...seen.keys()].sort(), `a combination is missing\n${record.join('\n')}`).toEqual([...COMBINATIONS].sort());
        for (const [combination, v] of seen) if (v.status !== 'FAIL') passed.add(combination);
      }
      const failing = COMBINATIONS.filter((c) => !passed.has(c));
      expect(failing, `failed in all ${ALLOWANCE} runs\n${record.join('\n')}`).toEqual([]);
      if (e.line) expect(record.join('\n')).toContain(e.line);
    }, ALLOWANCE * ATTEMPT_TIMEOUT * 5 + 10_000);
  }
  for (const e of entries.filter((x) => x.outcome === 'fail')) {
    it.concurrent(`${e.page}: every combination fails with control-dead and says what the press saw`, async () => {
      const r = await runSuiteInCeiling(command(e.page), ATTEMPT_TIMEOUT);
      expect(r.timedOut, `timed out after ${ATTEMPT_TIMEOUT} ms\n${r.out}`).toBe(false);
      expect(r.code, r.out).toBe(1);
      if (e.line) expect(r.out).toContain(e.line);
      const seen = statuses(r.out, e.page);
      expect([...seen.keys()].sort(), r.out).toEqual([...COMBINATIONS].sort());
      for (const [combination, v] of seen) {
        expect(v.status, `${combination}\n${r.out}`).toBe('FAIL');
        // The diagnostic record of #147: the click reached the page, the readyState at the press, the element at the press point.
        expect(v.line, combination).toContain('click reached the page: yes; readyState at the press: complete; element at the press point: button#toggle');
      }
    }, ATTEMPT_TIMEOUT * 5 + 10_000);
  }
});

describe('navigate', () => {
  // The readiness journey on desktop and phone, with the fixture's own mappings, rail and workspace homes, and the default
  // timing. A note passes and prints its line.
  casesFor('navigate', navigate('scripts/fixtures/deep/config.ts', []), 180_000);
});

describe('navigate-timing-off', () => {
  // The same journeys under 1 ms budgets with `--timing off`: no time is compared, so only a wrong result, a control that
  // is not there or a control that does nothing fails.
  casesFor('navigate-timing-off', navigate('scripts/fixtures/deep/config-tight.ts', ['--timing', 'off']), 180_000);
});

describe('navigate-timing-on', () => {
  // The same budgets with `--timing on`: the page that works is over its 1 ms budget. A run whose only problem is a page
  // that never readied in `PATIENCE` is retried once: this case is about the budget's verdict, and a loaded machine is not.
  casesFor('navigate-timing-on', navigate('scripts/fixtures/deep/config-tight.ts', ['--timing', 'on']), 180_000, true);
});

describe('vitals', () => {
  // The phone profile, one page: the taps it measures must reach a control inside an open root. A case reads the line and the
  // taps, not the floors, so a page that misses one (/deep-shifts) passes on the line it plants.
  casesFor('vitals', (page, base) => ['scripts/vitals.ts', '--base', base, '--routes', page], 120_000);
});
