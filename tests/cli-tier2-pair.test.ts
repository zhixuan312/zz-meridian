// @vitest-environment node
// The Tier 2 release comparison's rules: which release a ref compares with, and the alternating passes' median.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compare, table, type Value } from '../scripts/lib/tier2.ts';
import { TIMED_SUITES, timedSuites } from '../scripts/lib/browser-plan.ts';
import { defaultBaselineTag, releaseMedian, releaseValues, resolvePair } from '../scripts/lib/tier2-pair.ts';

describe('the default baseline tag', () => {
  it('is the release before the ref for a ref that is a release', () => {
    expect(defaultBaselineTag({ version: '0.41.0', mergedTags: ['v0.41.0', 'v0.40.1', 'v0.40.0', 'v0.39.9'] })).toBe('v0.40.1');
    expect(defaultBaselineTag({ version: '1.0.0', mergedTags: ['v0.9.9', 'v0.10.0'] })).toBe('v0.10.0');
  });

  it('is the newest tag for a commit with no Release', () => {
    expect(defaultBaselineTag({ version: null, mergedTags: ['v0.41.0', 'v0.40.1', 'v0.40.0'] })).toBe('v0.41.0');
    expect(defaultBaselineTag({ version: null, mergedTags: [] })).toBeNull();
  });

  it('is null when no release before the ref has a tag', () => {
    expect(defaultBaselineTag({ version: '0.1.0', mergedTags: ['v0.1.0'] })).toBeNull();
  });
});

describe('resolving a ref and its baseline in a repository', () => {
  it('picks the release before a tag, the newest tag for a commit with no Release, and honours a given baseline', () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-pair-'));
    try {
      const git = (...args: string[]) => {
        const r = spawnSync('git', args, { cwd: base, encoding: 'utf8' });
        expect(r.status, r.stderr).toBe(0);
        return r.stdout.trim();
      };
      git('init', '-q');
      git('config', 'user.email', 'test@example.com');
      git('config', 'user.name', 'Test');
      git('commit', '-q', '--allow-empty', '-m', 'first');
      git('tag', 'v0.40.0');
      git('commit', '-q', '--allow-empty', '-m', 'second');
      git('tag', 'v0.41.0');
      const releaseCommit = git('rev-parse', 'HEAD');
      git('commit', '-q', '--allow-empty', '-m', 'after');
      const later = git('rev-parse', 'HEAD');

      const tagged = resolvePair({ ref: 'v0.41.0', cwd: base });
      expect(tagged.refCommit).toBe(releaseCommit);
      expect(tagged.refVersion).toBe('0.41.0');
      expect(tagged.baselineCommit).toBe(git('rev-parse', 'v0.40.0^{commit}'));
      expect(tagged.baselineLabel).toBe('release 0.40.0');
      expect(tagged.sameCommit).toBe(false);

      const commit = resolvePair({ ref: later, cwd: base });
      expect(commit.refCommit).toBe(later);
      expect(commit.refVersion).toBeNull();
      expect(commit.baselineCommit).toBe(releaseCommit);
      expect(commit.baselineLabel).toBe('release 0.41.0');

      const same = resolvePair({ ref: later, baseline: later, cwd: base });
      expect(same.sameCommit).toBe(true);
      expect(same.baselineLabel).toBe(`commit ${later.slice(0, 7)}`);

      const given = resolvePair({ ref: later, baseline: 'v0.40.0', cwd: base });
      expect(given.baselineCommit).toBe(git('rev-parse', 'v0.40.0^{commit}'));
      expect(given.baselineLabel).toBe('release 0.40.0');
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });
});

describe('the after-release measurement leaves navigation out', () => {
  const nav = (check: string, ms: number): Value => ({ check, page: '/', unit: 'ms', value: ms });
  const other = (check: string, page: string, unit: Value['unit'], value: number): Value => ({ check, page, unit, value });

  it('runs every timed suite except navigation through scripts/browser.ts', () => {
    expect(TIMED_SUITES).toContain('navigation');
    expect(timedSuites(TIMED_SUITES, { navigation: false })).toEqual(['sizes', 'live', 'checks', 'vitals']);
    expect(timedSuites(TIMED_SUITES)).toEqual([...TIMED_SUITES]);
    const pair = fs.readFileSync('scripts/lib/tier2-pair.ts', 'utf8');
    expect(pair).toContain("'scripts/browser.ts'");
    expect(pair).toContain("'--depth', 'timed'");
    expect(pair).toContain("'--no-navigation'");
    expect(pair).not.toMatch(/scripts\/(sizes|live|vitals)\.ts|LIVE_DROP_HINTS|timedChecks/);
  });

  it('includes a timed suite added to the plan without touching tier2-pair', () => {
    const added = [...TIMED_SUITES, 'added-suite'] as const;
    expect(timedSuites(added, { navigation: false })).toEqual(['sizes', 'live', 'checks', 'vitals', 'added-suite']);
    const browser = fs.readFileSync('scripts/browser.ts', 'utf8');
    expect(browser).toContain("'--no-navigation'");
    expect(browser).toContain('timedSuites(TIMED_SUITES, { navigation })');
    expect(browser).toContain("timedSuite('navigation')");
    for (const suite of timedSuites(added, { navigation: false }).filter((s) => s !== 'added-suite')) {
      expect(browser, suite).toContain(`timedSuite('${suite}')`);
    }
  });

  it('drops every navigation timing before the medians and the table', () => {
    const pass = (factor: number): Value[] => [
      nav('nav.shell', 100 * factor), nav('nav.data', 200 * factor), nav('nav.interactive', 300 * factor),
      other('sizes.first-load', '/', 'KiB', 800), other('live.two-tabs', '/members', 'ms', 100 * factor), other('vitals.lcp', '/', 's', 1),
    ];
    expect(releaseValues(pass(1)).map((v) => v.check)).toEqual(['sizes.first-load', 'live.two-tabs', 'vitals.lcp']);
    const baseline = releaseMedian([pass(1), pass(1), pass(1)]);
    const ref = releaseMedian([pass(2), pass(2), pass(2)]);
    expect(ref.map((v) => v.check)).toEqual(['sizes.first-load', 'live.two-tabs', 'vitals.lcp']);
    const { rows, seeded } = compare(baseline, ref, {});
    const lines = table(rows, 'release 0.40.0', seeded).join('\n');
    expect(lines).not.toContain('nav.');
    expect(lines).not.toContain('navigation');
    expect(lines).toContain('sizes.first-load');
    expect(lines).toContain('live.two-tabs');
    expect(lines).toContain('vitals.lcp');
  });
});
