// @vitest-environment node
// Tier 2 is reported, never a gate: a value is judged against its measured baseline (the same-runner comparison after a
// release, or the last run locally) else the seed, the flag names the line, and nothing here fails anything — the exit is
// test:release's, and always 0 for Tier 2.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { summaryLine } from '../scripts/lib/summary.ts';
import { changeText, clearParts, compare, medianValues, readParts, recordPart, RECORD_FILE, reportOrWarn, reportRun, table, writeRecord, type Value } from '../scripts/lib/tier2.ts';

const seed = { 'vitals.frames': 50, 'vitals.lcp': 2.5, 'sizes.first-load': 830 };
const lcp = (s: number): Value => ({ check: 'vitals.lcp', page: '/', unit: 's', value: s });
const nav = (check: string, page: string, ms: number): Value => ({ check, page, unit: 'ms', value: ms });

describe('a Tier 2 value against its baseline', () => {
  it('flags a move past the provisional line and does not flag one under it', () => {
    const flagged = compare([lcp(1.0)], [lcp(1.4)], seed).rows[0]!;
    expect(flagged.flagged).toBe(true);
    expect(flagged.line).toContain('provisional');
    expect(changeText(flagged)).toBe('+40.0%');
    const under = compare([lcp(1.0)], [lcp(1.1)], seed).rows[0]!;
    expect(under.flagged).toBe(false);
    expect(under.improved).toBe(false);
  });

  it('lists a CLS that fell as better, never as a flag, though it moved past the absolute line', () => {
    const row = compare([{ check: 'vitals.cls', page: '/', unit: 'score', value: 0.1 }], [{ check: 'vitals.cls', page: '/', unit: 'score', value: 0 }], seed).rows[0]!;
    expect(row.flagged).toBe(false);
    expect(row.improved).toBe(true);
  });

  it('lists an improvement, and marks a value whose baseline came from the seed', () => {
    expect(compare([lcp(1.0)], [lcp(0.6)], seed).rows[0]!.improved).toBe(true);
    const seeded = compare(null, [{ check: 'vitals.frames', page: '/', unit: 'ms', value: 30 }], seed);
    expect(seeded.seeded).toBe(true);
    expect(seeded.rows[0]!.previous).toBe(50);
    expect(table(seeded.rows, null, seeded.seeded)[0]).toContain("Meridian's seed values, not this project's measurement");
  });

  it('reads a row missing from a measured baseline as new, not as a comparison with the seed', () => {
    const baseline: Value[] = [lcp(1.0)];
    const now: Value[] = [lcp(1.0), { check: 'vitals.frames', page: '/', unit: 'ms', value: 30 }];
    const { rows, seeded } = compare(baseline, now, seed);
    expect(seeded).toBe(false);
    const added = rows.find((r) => r.check === 'vitals.frames')!;
    expect(added.previous).toBeNull();
    expect(added.seeded).toBe(false);
    expect(added.flagged).toBe(false);
    expect(changeText(added)).toBe('new');
    const lines = table(rows, 'release 0.40.1', seeded);
    expect(lines[0]).toBe('tier 2 (reported, never a gate) — baseline: release 0.40.1');
    expect(lines.find((line) => line.includes('vitals.frames'))).toContain(' new');
  });

  it('names a measured baseline in the header and sorts by change, largest rise first', () => {
    const { rows, seeded } = compare([lcp(1.0), { check: 'vitals.inp', page: '/', unit: 'ms', value: 100 }], [lcp(1.01), { check: 'vitals.inp', page: '/', unit: 'ms', value: 300 }], seed);
    expect(seeded).toBe(false);
    const lines = table(rows, 'release 0.40.1', seeded);
    expect(lines[0]).toBe('tier 2 (reported, never a gate) — baseline: release 0.40.1');
    expect(lines[1]).toContain('vitals.inp');
  });

  it('does not flag a move past the line when the passes on both sides overlap', () => {
    const baseline = medianValues([[lcp(0.404)], [lcp(0.208)], [lcp(0.184)]]);
    const now = medianValues([[lcp(0.416)], [lcp(0.192)], [lcp(0.528)]]);
    expect(baseline[0]!.value).toBe(0.208);
    expect(now[0]!.value).toBe(0.416);
    const { rows, seeded } = compare(baseline, now, seed);
    const row = rows[0]!;
    expect(row.flagged).toBe(false);
    expect(row.improved).toBe(false);
    expect(row.overlap).toBe(true);
    const line = table(rows, 'release 0.42.0', seeded).find((l) => l.includes('vitals.lcp'))!;
    expect(line).toMatch(/^ok  /);
    expect(line).toContain('passes overlap');
  });

  it('flags a move past the line when every pass now is above every pass before', () => {
    const baseline = medianValues([[lcp(0.20)], [lcp(0.21)], [lcp(0.20)]]);
    const now = medianValues([[lcp(0.50)], [lcp(0.52)], [lcp(0.51)]]);
    const { rows, seeded } = compare(baseline, now, seed);
    const row = rows[0]!;
    expect(row.flagged).toBe(true);
    expect(row.overlap).toBe(false);
    const line = table(rows, 'release 0.42.0', seeded).find((l) => l.includes('vitals.lcp'))!;
    expect(line).toMatch(/^FLAG /);
    expect(line).not.toContain('passes overlap');
  });

  it('mirrors the pass rule for an improvement: better only when every pass now is below every pass before', () => {
    const before = compare(
      [{ check: 'vitals.lcp', page: '/', unit: 's', value: 0.51, samples: [0.50, 0.52, 0.51] }],
      [{ check: 'vitals.lcp', page: '/', unit: 's', value: 0.20, samples: [0.20, 0.21, 0.20] }],
      seed,
    );
    expect(before.rows[0]!.improved).toBe(true);
    expect(before.rows[0]!.overlap).toBe(false);
    const overlapping = compare(
      [{ check: 'vitals.lcp', page: '/', unit: 's', value: 0.50, samples: [0.40, 0.50, 0.60] }],
      [{ check: 'vitals.lcp', page: '/', unit: 's', value: 0.20, samples: [0.10, 0.20, 0.45] }],
      seed,
    );
    const row = overlapping.rows[0]!;
    expect(row.improved).toBe(false);
    expect(row.flagged).toBe(false);
    expect(row.overlap).toBe(true);
    const line = table(overlapping.rows, 'release 0.42.0', overlapping.seeded).find((l) => l.includes('vitals.lcp'))!;
    expect(line).toMatch(/^ok  /);
    expect(line).toContain('passes overlap');
  });

  it('keeps sizes on the median alone, and keeps two-sided moves without three samples each on the scalar rule', () => {
    const sizeBaseline: Value[] = [{ check: 'sizes.first-load', page: '/', unit: 'KiB', value: 850, samples: [800, 850, 900] }];
    const sizeNow: Value[] = [{ check: 'sizes.first-load', page: '/', unit: 'KiB', value: 920, samples: [880, 920, 960] }];
    const sizeRow = compare(sizeBaseline, sizeNow, seed).rows[0]!;
    expect(sizeRow.flagged).toBe(true);
    expect(sizeRow.overlap).toBe(false);

    const fewBefore = compare(
      [lcp(0.20)].map((v) => ({ ...v, samples: [0.20, 0.21] })),
      [lcp(0.51)].map((v) => ({ ...v, samples: [0.50, 0.52, 0.51] })),
      seed,
    );
    expect(fewBefore.rows[0]!.flagged).toBe(true);
    expect(fewBefore.rows[0]!.overlap).toBe(false);
  });

  it('takes the median of each check and page across the passes that measured it', () => {
    const values = medianValues([
      [...[lcp(1.0)], nav('nav.shell', '/', 100), { check: 'sizes.first-load', page: '/', unit: 'KiB' as const, value: 800 }],
      [...[lcp(1.4)], nav('nav.shell', '/', 300), { check: 'sizes.first-load', page: '/', unit: 'KiB' as const, value: 900 }],
      [...[lcp(1.2)], nav('nav.shell', '/', 200), { check: 'sizes.first-load', page: '/', unit: 'KiB' as const, value: 1000 }],
    ]);
    expect(values.map((v) => [v.check, v.value])).toEqual([
      ['vitals.lcp', 1.2],
      ['nav.shell', 200],
      ['sizes.first-load', 900],
    ]);
  });

});

describe('the last line and the exit', () => {
  it('exits 0 with the warn line when only Tier 2 is over its line', () => {
    const r = summaryLine({ command: 'test:release', failed: [], notRun: [], declared: [], overBudget: ['vitals.lcp / +30%'], files: 10, tests: 20 });
    expect(r.exit).toBe(0);
    expect(r.line).toContain('Tier 2 over budget (reported, not failed): 1 — vitals.lcp / +30%');
  });

  it('exits 1 and names every failure together when a Tier 1 check failed, reporting Tier 2 too', () => {
    const r = summaryLine({ command: 'test:release', failed: ['the test suite', 'the lint check'], notRun: [], declared: [], overBudget: ['sizes.first-load / +7%'] });
    expect(r.exit).toBe(1);
    expect(r.line).toContain('FAIL: 2 checks failed: the test suite, the lint check');
    expect(r.line).toContain('Tier 2 over budget');
  });

  it('claims only what the command covers: test:t1 never says it ran Tier 2', () => {
    const r = summaryLine({ command: 'test:t1', failed: [], notRun: [], declared: [], overBudget: [], covers: 'every Tier 1 check', files: 3, tests: 9 });
    expect(r.exit).toBe(0);
    expect(r.line).toBe('test:t1: every Tier 1 check passed (3 test files, 9 tests)');
    expect(summaryLine({ command: 'test:release', failed: [], notRun: [], declared: [], overBudget: [] }).line).toBe('test:release: every Tier 1 and Tier 2 check passed');
  });

  it('keeps a declared not-run out of the failure count, and the run at 0', () => {
    const r = summaryLine({ command: 'test:t2', failed: [], notRun: [], declared: ['browser suites (navigation: no check)'], overBudget: [] });
    expect(r.exit).toBe(0);
    expect(r.line).toContain("not run by the project's configuration");
  });
});

describe('no stage hides the next', () => {
  it('release() collects failures and has no early return before its summary', () => {
    const runner = fs.readFileSync(path.join(import.meta.dirname, '..', 'scripts', 'test-run.ts'), 'utf8');
    // The function's own body: from its signature to the next top-level `}`.
    const body = /async function release\(\): Promise<number> \{([\s\S]*?)\n\}/.exec(runner)?.[1] ?? '';
    expect(body).not.toMatch(/return 1;/);
    expect(body).toContain('failed.push(');
    expect(body).toContain('summaryLine(');
  });
});

describe('the navigation boundary: function within a fixed patience, time reported', () => {
  it('keeps never-ready on the fixed patience constant and a slow-but-ready route on the reported budget', () => {
    const navigate = fs.readFileSync(path.join(import.meta.dirname, '..', 'scripts', 'navigate.ts'), 'utf8');
    const journey = fs.readFileSync(path.join(import.meta.dirname, '..', 'scripts', 'lib', 'journey.ts'), 'utf8');
    // The never-ready failure is bounded by PATIENCE, a named constant of its own (10 s desktop, 30 s phone), never by
    // a budget value; a slow-but-ready route is a time past a budget, which the run reports.
    expect(journey).toMatch(/const PATIENCE: Record<Device, number> = \{ desktop: 10_000, phone: 30_000 \}/);
    expect(journey).toContain('PATIENCE[device]');
    // A time past its budget goes to the reported list; only a function problem reaches `problems`, which decides FAIL.
    expect(navigate).toMatch(/line\.overBudget\.push/);
    expect(navigate).toMatch(/line\.problems\.push\(/);
  });
});

describe('the table after a deep-fixture run', () => {
  it('holds only this run\'s browser values: the parts are cleared before the browser stage', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tier2-parts-'));
    try {
      recordPart(root, 'navigate', [{ check: 'nav.shell', page: '/members phone', unit: 'ms', value: 196 }]);
      clearParts(root);
      recordPart(root, 'navigate', [{ check: 'nav.shell', page: '/ phone', unit: 'ms', value: 30 }]);
      expect(readParts(root).flatMap((p) => p.values).map((v) => v.page)).toEqual(['/ phone']);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('reporting inside a project, where there is no cli/', () => {
  it('writes the table and the record from a project-shaped directory, version from the manifest, seed on a first run', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tier2-project-'));
    try {
      fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'acme', version: '0.1.0' }));
      fs.mkdirSync(path.join(root, '.meridian'), { recursive: true });
      fs.writeFileSync(path.join(root, '.meridian', 'manifest.json'), JSON.stringify({ version: '0.39.0' }));
      fs.mkdirSync(path.join(root, 'app'), { recursive: true });
      fs.writeFileSync(path.join(root, 'app', 'page.tsx'), 'export default function Page() { return null; }\n');
      execFileSync('git', ['init', '-q'], { cwd: root });
      execFileSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', 'add', '-A'], { cwd: root });
      execFileSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-qm', 'base'], { cwd: root });
      const { lines, flagged } = await reportRun({ root, values: [{ check: 'vitals.lcp', page: '/', unit: 's', value: 1 }], seed });
      expect(lines[0]).toContain("Meridian's seed values, not this project's measurement");
      expect(flagged).toEqual([]);
      expect(JSON.parse(fs.readFileSync(path.join(root, RECORD_FILE), 'utf8'))).toMatchObject({ version: '0.39.0', values: [{ check: 'vitals.lcp', page: '/' }] });
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('compares locally with the last run\'s record, and writes that comparison into the next record', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tier2-project-'));
    try {
      fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version: '0.1.0' }));
      await reportRun({ root, values: [lcp(1.0)], seed });
      const second = await reportRun({ root, values: [lcp(1.4)], seed });
      expect(second.lines[0]).toBe('tier 2 (reported, never a gate) — baseline: last run');
      expect(second.flagged).toEqual(['vitals.lcp /']);
      const record = JSON.parse(fs.readFileSync(path.join(root, RECORD_FILE), 'utf8'));
      expect(record.values[0].value).toBe(1.4);
      expect(record.table[0]).toContain('baseline: last run');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('reports against a measured baseline', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tier2-project-'));
    try {
      fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version: '0.41.0' }));
      const { lines } = await reportRun({
        root,
        values: [nav('nav.shell', '/', 140), lcp(1.0)],
        seed,
        baseline: { values: [nav('nav.shell', '/', 100), lcp(1.0)], label: 'release 0.41.0', commit: 'abc1234' },
      });
      expect(lines[0]).toBe('tier 2 (reported, never a gate) — baseline: release 0.41.0');
      expect(lines.some((l) => l.includes('nav.shell'))).toBe(true);
      const record = JSON.parse(fs.readFileSync(path.join(root, RECORD_FILE), 'utf8'));
      expect(record.table[0]).toContain('baseline: release 0.41.0');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('turns a reporting error into a warn line, never a thrown failure', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tier2-project-'));
    try {
      fs.writeFileSync(path.join(root, 'package.json'), '{}');
      fs.writeFileSync(path.join(root, 'out'), 'not a directory');
      const { lines, flagged } = await reportOrWarn({ root, values: [{ check: 'vitals.lcp', page: '/', unit: 's', value: 1 }], seed });
      expect(flagged).toEqual([]);
      expect(lines[0]).toMatch(/^warn tier2: could not report: /);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('the record and its parts', () => {
  it('writes the record with its shape and reads the parts back in a stable order', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tier2-'));
    try {
      recordPart(root, 'vitals', [lcp(1.0)]);
      recordPart(root, 'sizes', [{ check: 'sizes.first-load', page: '/', unit: 'KiB', value: 700 }]);
      expect(readParts(root).map((p) => p.suite)).toEqual(['sizes', 'vitals']);
      const merged = readParts(root).flatMap((p) => p.values);
      writeRecord(root, { version: '0.39.0', commit: 'abc', date: '2026-11-10', host: 'runner', rate: 3.6, values: merged });
      const record = JSON.parse(fs.readFileSync(path.join(root, RECORD_FILE), 'utf8'));
      expect(record).toMatchObject({ version: '0.39.0', commit: 'abc', host: 'runner', rate: 3.6 });
      expect(record.values).toHaveLength(2);
      expect(record.values[0]).toMatchObject({ check: 'sizes.first-load', page: '/', unit: 'KiB', value: 700 });
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
