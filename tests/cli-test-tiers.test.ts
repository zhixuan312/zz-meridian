// @vitest-environment node
// The three test commands are the only test entry points, and a test's tier is the file convention alone. This guard
// reads package.json and scripts/test-run.ts, so a fourth command, an old one coming back, or a convention that no longer
// classifies a test file fails here by name. The planted cases prove each check is not vacuous.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isCode, isDeep, isTier2, readLastTier2, slowerSinceLast, tier2ClosingLine, touchesBrowser } from '../scripts/test-run.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };

const COMMANDS = ['test:t1', 'test:t2', 'test:release'];
const REMOVED = ['test', 'gate', 'verify', 'audit', 'interactions', 'live', 'keyboard', 'vitals'];

/** The test commands a package's scripts hold: exactly the three, each pointing at the one runner. */
export function testCommands(scripts: Record<string, string>): string[] {
  return Object.entries(scripts)
    .filter(([name, line]) => name.startsWith('test') || /vitest|scripts\/test-run\.ts/.test(line))
    .map(([name]) => name);
}

describe('the three test commands', () => {
  it('are the only test entry points in package.json', () => {
    expect(testCommands(pkg.scripts).sort()).toEqual([...COMMANDS].sort());
    for (const old of REMOVED) expect(pkg.scripts[old], `${old} is an old entry point`).toBeUndefined();
    for (const name of COMMANDS) expect(pkg.scripts[name]).toBe(`node scripts/test-run.ts ${name.slice('test:'.length)}`);
  });

  it('names no test flag: each command takes no arguments', () => {
    for (const name of COMMANDS) expect(pkg.scripts[name]).not.toMatch(/--/);
  });

  it('fails when a fourth test command is added', () => {
    expect(testCommands({ ...pkg.scripts, 'test:all': 'vitest run' })).toContain('test:all');
  });
});

describe('the tier convention', () => {
  it('puts the perf convention in Tier 2, and every other test in Tier 1', () => {
    expect(isTier2('tests/column-chart.perf.test.tsx')).toBe(true);
    expect(isTier2('tests/column-chart.test.tsx')).toBe(false);
    expect(isTier2('tests/cli-test-tiers.test.ts')).toBe(false);
    // The browser-fixture tests verify a check script's function: Tier 1, run as their own stage by their size.
    expect(isTier2('tests/deep-dom.test.ts')).toBe(false);
    expect(isDeep('tests/deep-dom.test.ts')).toBe(true);
    expect(isDeep('tests/deep-checks.test.ts')).toBe(true);
    expect(isDeep('tests/column-chart.test.tsx')).toBe(false);
  });

  it('treats code changes as needing a selection, and documents as not', () => {
    expect(isCode('src/lib/format.ts')).toBe(true);
    expect(isCode('scripts/test-run.ts')).toBe(true);
    expect(isCode('tests/a.test.ts')).toBe(true);
    expect(isCode('docs/testing.md')).toBe(false);
    expect(isCode('README.md')).toBe(false);
  });

  // Next runs `proxy.ts` before every request: it is the demo's request guard, and a change to it decides what every
  // page and every API route answers. It matched neither `CODE` nor `BROWSER`, so a change to it printed
  // "no test is affected", ran nothing, and advanced the last-green marker over it. `postcss.config.mjs` is the same
  // class: it is what turns a token into a utility the pages are styled with.
  it('counts the request guard and the style pipeline as code, so a change to either runs tests', () => {
    for (const file of ['proxy.ts', 'postcss.config.mjs']) {
      expect(isCode(file), file).toBe(true);
      expect(touchesBrowser(file), file).toBe(true);
    }
  });

  it('collects every test file the convention classifies', () => {
    const files = fs.readdirSync(path.join(ROOT, 'tests'), { recursive: true, withFileTypes: true })
      .filter((d) => d.isFile() && /\.test\.tsx?$/.test(d.name))
      .map((d) => path.relative(ROOT, path.join(d.parentPath, d.name)));
    expect(files.length).toBeGreaterThan(0);
    // The config collects both tiers; the runner's own `--exclude` is what keeps Tier 2 out of `test:t1`.
    expect(read('vitest.config.ts')).toContain("include: ['tests/**/*.test.{ts,tsx}']");
    // There is no `*.perf` file today, and there need not be: `test:t2` measures Tier 2 only and reports, and the
    // browser fixtures are the Tier 1 stage of their own.
    expect(isTier2('tests/example.perf.test.ts')).toBe(true);
    expect(files.filter((f) => isTier2(f)).every((f) => /\.perf\.test\.tsx?$/.test(f))).toBe(true);
    expect(files.some(isDeep)).toBe(true);
  });
});

describe('the Tier 2 measurement and its closing line', () => {
  it('prints one of the four promised closing lines, naming every value slower than the last run', () => {
    expect(tier2ClosingLine({ noChrome: true, firstRun: false, slower: [] })).toBe('test:t2: not measured: no Chrome (set CHROME)');
    expect(tier2ClosingLine({ noChrome: false, firstRun: true, slower: [] })).toBe('test:t2: first run here, nothing to compare with yet');
    expect(tier2ClosingLine({ noChrome: false, firstRun: false, slower: [] })).toBe('test:t2: nothing slower than the last run');
    expect(tier2ClosingLine({ noChrome: false, firstRun: false, slower: ['vitals.lcp /', 'sizes.first-load /orders'] }))
      .toBe('test:t2: 2 values slower than the last run (reported, not failed): vitals.lcp /, sizes.first-load /orders');
  });

  it('compares the same check and page with the previous record, and calls a first run a first run', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-tier2-last-'));
    try {
      expect(readLastTier2(dir)).toBeNull();
      fs.mkdirSync(path.join(dir, 'out'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'out', 'perf-record.json'), JSON.stringify({ values: [{ check: 'vitals.lcp', page: '/', unit: 's', value: 1.5 }] }));
      expect(readLastTier2(dir)).toEqual([{ check: 'vitals.lcp', page: '/', unit: 's', value: 1.5 }]);
      const previous = readLastTier2(dir);
      const now = [
        { check: 'vitals.lcp', page: '/', unit: 's' as const, value: 1.8 },
        { check: 'vitals.lcp', page: '/', unit: 's' as const, value: 1.2 },
        { check: 'vitals.lcp', page: '/orders', unit: 's' as const, value: 9 },
      ];
      expect(slowerSinceLast(now, previous)).toEqual(['vitals.lcp /']);
      expect(slowerSinceLast(now, null)).toEqual([]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

// `docs/testing.md` says the same in prose, and no test pins that wording: a sentence an owner may rewrite is not a
// guarantee, and the standard's behaviour is what this file asserts above — the commands that exist, and the
// convention that classifies each test file.
