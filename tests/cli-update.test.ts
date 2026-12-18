// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { formatReport, isNewer, supportsSource } from '../cli/src/update.ts';

const rows = [
  { path: 'src/lib/cn.ts', disposition: 'untouched', action: 'write' },
  { path: 'src/components/ui/button/index.tsx', disposition: 'edited', action: 'stage' },
  { path: 'src/components/ui/card/index.tsx', disposition: 'edited', action: 'leave' },
  { path: 'src/lib/period.ts', disposition: 'local-deletion', action: 'stage' },
  { path: 'src/app.config.ts', disposition: 'team-preserved', action: 'leave' },
  { path: 'src/lib/live.ts', disposition: 'added', action: 'write' },
  { path: 'src/lib/old.ts', disposition: 'removed', action: 'delete' },
] as const;

describe('formatReport', () => {
  it('lists only what needs a decision by default, and aggregates the rest', () => {
    const out = formatReport([...rows], { verbose: false });
    expect(out).toMatch(/edited\s+src\/components\/ui\/button\/index\.tsx\s+merge required/);
    expect(out).toMatch(/local-deletion\s+src\/lib\/period\.ts\s+decide: delete or restore/);
    for (const quiet of ['src/lib/cn.ts', 'src/components/ui/card/index.tsx', 'src/app.config.ts', 'src/lib/live.ts', 'src/lib/old.ts']) expect(out).not.toContain(quiet);
    // The team's edited card already holds the release's bytes: edited, not untouched.
    expect(out).toContain('summary: 2 conflicts · aggregated: untouched 1, edited 1, added 1, removed 1, team-preserved 1');
  });
  it('says "1 conflict" in the singular', () => {
    expect(formatReport([rows[1]], { verbose: false })).toContain('summary: 1 conflict · aggregated: untouched 0, edited 0, added 0, removed 0, team-preserved 0');
  });
  it('lists every path with verbose', () => {
    const out = formatReport([...rows], { verbose: true });
    for (const r of rows) expect(out).toContain(r.path);
  });
  it('names a kept started file the release changed once, for information only, and stays silent otherwise', () => {
    const changed = [{ path: 'app/embed/layout.tsx', disposition: 'kept', action: 'leave', keptChanged: true }] as const;
    for (const verbose of [false, true]) {
      const out = formatReport([...changed], { verbose });
      expect(out).toContain('kept  app/embed/layout.tsx  yours; this release changed its own copy');
      expect(out.match(/yours; this release changed its own copy/g)).toHaveLength(1);
      expect(out).toMatch(/^summary: 0 conflicts/m);
      expect(out).toContain('kept 1');
    }
    const silent = [{ path: 'app/embed/layout.tsx', disposition: 'kept', action: 'leave' }] as const;
    const quiet = formatReport([...silent], { verbose: false });
    expect(quiet).not.toContain('app/embed/layout.tsx');
    expect(quiet).not.toContain('yours; this release changed its own copy');
  });
  it('names a replaced started file and an added one in plain words, with and without verbose', () => {
    const started = [
      { path: 'app/layout.tsx', disposition: 'untouched', action: 'write' },
      { path: 'app/launch/[image]/route.tsx', disposition: 'added', action: 'write' },
      { path: 'app/embed/layout.tsx', disposition: 'edited', action: 'stage' },
    ] as const;
    for (const verbose of [false, true]) {
      const out = formatReport([...started], { verbose });
      expect(out).toMatch(/replaced\s+app\/layout\.tsx\s+with the new release's copy/);
      expect(out).toMatch(/added\s+app\/launch\/\[image\]\/route\.tsx\s+new from this release/);
      expect(out).toContain('replaced 1');
      expect(out).toContain('untouched 0');
      expect(out).toContain('added 1');
    }
    expect(formatReport([...started], { verbose: false })).toMatch(/edited\s+app\/embed\/layout\.tsx\s+merge required/);
  });
});

describe('versions', () => {
  it.each([['0.5.0', '0.3.0', true], ['0.5.0', '0.4.0', true], ['0.5.0', '0.5.0', false], ['0.4.0', '0.5.0', false], ['0.10.0', '0.9.0', true]] as const)('%s over %s is %s', (t, s, want) => {
    expect(isNewer(t, s)).toBe(want);
  });
  it.each([['0.2.0', false], ['0.0.0', false], ['0.3.0', true], ['0.4.0', true], ['1.0.0', true]] as const)('supportsSource(%s) is %s', (v, want) => {
    expect(supportsSource(v)).toBe(want);
  });
});
