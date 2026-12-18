// @vitest-environment node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isCode, isTier2, testsNaming } from '../scripts/test-run.ts';
import { EMPTY_TREE, importSpecifiers, noTestReachesLine, selectTier1, tier1RunMode, wholeTierReason } from '../scripts/lib/selection.ts';

// The import graph knows a module a test imports. It cannot see a script a test execs or a file it reads by path, so the
// tests that name the path are selected too (a change to scripts/brand.ts once left its own consumer unrun).
describe('the tests a changed path selects', () => {
  it('includes a test that names a script it runs, with no import edge', () => {
    expect(testsNaming('scripts/brand.ts')).toContain('tests/cli-brand-atlas-config.test.ts');
  });

  it('includes a test that names the configuration it reads', () => {
    expect(testsNaming('scripts/verify.config.ts')).toContain('tests/cli-navigation-coverage.test.ts');
  });

  it('reads static, re-exported, side-effect, dynamic, required and CSS imports', () => {
    const text = [
      "import a from './a';",
      "import type { B } from './b';",
      "export { c } from './c';",
      "import './side';",
      "const d = import('./d');",
      "const e = require('./e');",
      "@import './f.css';",
      "const s = 'not an import';",
    ].join('\n');
    expect(importSpecifiers(text).sort()).toEqual(['./a', './b', './c', './d', './e', './f.css', './side']);
  });
});

type Fixture = { dir: string; base: string; write(rel: string, text: string): void; remove(rel: string): void };

function fixture(files: Record<string, string>): Fixture {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-selection-'));
  const run = (args: string[]): string => {
    const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout;
  };
  run(['init', '-q']);
  run(['config', 'user.email', 'test@example.com']);
  run(['config', 'user.name', 'Test']);
  const write = (rel: string, text: string): void => {
    const file = path.join(dir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };
  for (const [rel, text] of Object.entries(files)) write(rel, text);
  run(['add', '-A']);
  run(['commit', '-q', '-m', 'base']);
  return { dir, base: run(['rev-parse', 'HEAD']).trim(), write, remove: (rel) => fs.rmSync(path.join(dir, rel)) };
}

const select = (f: Fixture, present: string[], deleted: string[]) =>
  selectTier1({ root: f.dir, ref: f.base, present, deleted, isCode, isTier2: (file) => isTier2(file) });

const TS_CONFIG = JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } });

describe('the whole tier, and what selects narrower', () => {
  it('runs the whole tier for a change to a manifest, lockfile, configuration, test setup or request guard', () => {
    for (const file of [
      'package.json',
      'pnpm-lock.yaml',
      'package-lock.json',
      'tsconfig.json',
      'tsconfig.app.json',
      'vitest.config.ts',
      'vitest.workspace.ts',
      'tests/setup.ts',
      'next.config.ts',
      'postcss.config.mjs',
      'proxy.ts',
    ]) {
      expect(wholeTierReason(file), file).toBe(file);
    }
    for (const file of ['src/lib/format.ts', 'scripts/test-run.ts', 'tests/a.test.ts', 'docs/testing.md']) {
      expect(wholeTierReason(file), file).toBeNull();
    }
  });

  it('runs the whole tier when a named configuration changes or is deleted, and with no baseline at all', () => {
    const f = fixture({ 'src/lib/a.ts': 'export const a = 1;\n' });
    try {
      for (const file of ['package.json', 'pnpm-lock.yaml', 'tsconfig.json', 'vitest.config.ts', 'tests/setup.ts', 'next.config.ts', 'postcss.config.mjs', 'proxy.ts']) {
        const present = select(f, [file], []);
        expect(present.wholeTier, file).toContain(file);
        expect(tier1RunMode(present, false), file).toBe('whole');
        const deleted = select(f, [], [file]);
        expect(deleted.wholeTier, `deleted ${file}`).toContain(file);
        expect(tier1RunMode(deleted, false), `deleted ${file}`).toBe('whole');
      }
      const noBaseline = selectTier1({ root: f.dir, ref: EMPTY_TREE, present: ['src/lib/a.ts'], deleted: [], isCode, isTier2: (file) => isTier2(file) });
      expect(noBaseline.wholeTier).toContain('no baseline');
      expect(tier1RunMode(noBaseline, false)).toBe('whole');
    } finally {
      fs.rmSync(f.dir, { recursive: true, force: true });
    }
  });
});

describe('a deleted source file', () => {
  const files = {
    'tsconfig.json': TS_CONFIG,
    'src/lib/old.ts': 'export const old = 1;\n',
    'src/lib/uses.ts': "import { old } from './old';\nexport const uses = old;\n",
    'src/app/page.tsx': "import { old } from '@/lib/old';\nexport const page = old;\n",
    'src/lib/was.ts': "import { old } from './old';\nexport const was = old;\n",
    'src/lib/feature/index.ts': 'export const feature = 1;\n',
    'src/lib/feature-user.ts': "import { feature } from './feature';\nexport const user = feature;\n",
    'tests/names.test.ts': "// names src/lib/old.ts and src/lib/feature/index.ts\nexport const named = true;\n",
    'tests/imports-old.test.ts': "import { old } from '../src/lib/old';\nexport const tested = old;\n",
  };

  it('selects surviving baseline importers and tests naming it, fails on files that still import it, and ignores deleted importers', () => {
    const f = fixture(files);
    try {
      f.remove('src/lib/old.ts');
      f.remove('src/lib/was.ts');
      f.remove('src/lib/feature/index.ts');
      f.write('src/lib/new-user.ts', "import { old } from './old';\nexport const fresh = old;\n");
      const s = select(f, [], ['src/lib/old.ts', 'src/lib/was.ts', 'src/lib/feature/index.ts']);
      expect(s.wholeTier).toBeNull();
      expect(s.filters).toContain('src/lib/uses.ts');
      expect(s.filters).toContain('src/app/page.tsx');
      expect(s.filters).toContain('src/lib/feature-user.ts');
      expect(s.filters).toContain('tests/names.test.ts');
      expect(s.filters).toContain('tests/imports-old.test.ts');
      expect(s.filters).not.toContain('src/lib/was.ts');
      expect(s.filters).not.toContain('src/lib/old.ts');
      for (const file of ['src/lib/uses.ts', 'src/app/page.tsx', 'tests/imports-old.test.ts', 'src/lib/new-user.ts']) {
        expect(s.failures.some((line) => line.includes(file) && line.includes('src/lib/old.ts')), file).toBe(true);
      }
      expect(s.failures.some((line) => line.includes('src/lib/feature-user.ts') && line.includes('src/lib/feature/index.ts'))).toBe(true);
      expect(s.failures.some((line) => line.includes('src/lib/was.ts'))).toBe(false);
    } finally {
      fs.rmSync(f.dir, { recursive: true, force: true });
    }
  });

  it('selects a surviving baseline importer that no longer imports the deleted file, with no failure', () => {
    const f = fixture({
      'src/lib/old.ts': 'export const old = 1;\n',
      'src/lib/uses.ts': "import { old } from './old';\nexport const uses = old;\n",
    });
    try {
      f.remove('src/lib/old.ts');
      f.write('src/lib/uses.ts', 'export const uses = 1;\n');
      const s = select(f, [], ['src/lib/old.ts']);
      expect(s.filters).toContain('src/lib/uses.ts');
      expect(s.failures).toEqual([]);
      expect(tier1RunMode(s, false)).toBe('related');
    } finally {
      fs.rmSync(f.dir, { recursive: true, force: true });
    }
  });

  it('does not fail when the deleted module was renamed to a .tsx file the import still resolves to', () => {
    const f = fixture({
      'tsconfig.json': TS_CONFIG,
      'src/lib/old.ts': 'export const old = 1;\n',
      'src/lib/uses.ts': "import { old } from './old';\nexport const uses = old;\n",
      'src/app/page.tsx': "import { old } from '@/lib/old';\nexport const page = old;\n",
    });
    try {
      f.remove('src/lib/old.ts');
      f.write('src/lib/old.tsx', 'export const old = 1;\n');
      const s = select(f, ['src/lib/old.tsx'], ['src/lib/old.ts']);
      expect(s.failures).toEqual([]);
      expect(s.filters).toContain('src/lib/uses.ts');
      expect(s.filters).toContain('src/app/page.tsx');
    } finally {
      fs.rmSync(f.dir, { recursive: true, force: true });
    }
  });

  it('does not fail when the deleted module became an index file the import still resolves to', () => {
    const f = fixture({
      'src/lib/mod.ts': 'export const mod = 1;\n',
      'src/lib/uses.ts': "import { mod } from './mod';\nexport const uses = mod;\n",
    });
    try {
      f.remove('src/lib/mod.ts');
      f.write('src/lib/mod/index.ts', 'export const mod = 1;\n');
      const s = select(f, ['src/lib/mod/index.ts'], ['src/lib/mod.ts']);
      expect(s.failures).toEqual([]);
      expect(s.filters).toContain('src/lib/uses.ts');
    } finally {
      fs.rmSync(f.dir, { recursive: true, force: true });
    }
  });

  it('still fails on a dangling import of a deleted module no file replaces', () => {
    const f = fixture({
      'src/lib/old.ts': 'export const old = 1;\n',
      'src/lib/uses.ts': "import { old } from './old';\nexport const uses = old;\n",
    });
    try {
      f.remove('src/lib/old.ts');
      const s = select(f, [], ['src/lib/old.ts']);
      expect(s.failures).toEqual(['`src/lib/uses.ts` still imports the deleted `src/lib/old.ts`']);
    } finally {
      fs.rmSync(f.dir, { recursive: true, force: true });
    }
  });

  it('selects nothing and runs no whole tier for a deleted source no test knows', () => {
    const f = fixture({ 'src/lib/alone.ts': 'export const alone = 1;\n', 'tests/other.test.ts': 'export const other = true;\n' });
    try {
      f.remove('src/lib/alone.ts');
      const s = select(f, [], ['src/lib/alone.ts']);
      expect(s.filters).toEqual([]);
      expect(s.failures).toEqual([]);
      expect(s.wholeTier).toBeNull();
      expect(tier1RunMode(s, false)).toBe('none');
      expect(noTestReachesLine(s.unreached)).toBe('test:t1: no test reaches src/lib/alone.ts');
    } finally {
      fs.rmSync(f.dir, { recursive: true, force: true });
    }
  });
});

describe('a changed source file no test reaches', () => {
  it('runs the tests naming it and goes on instead of running the whole tier', () => {
    const f = fixture({
      'src/lib/lonely.ts': 'export const lonely = 1;\n',
      'src/lib/named.ts': 'export const named = 1;\n',
      'tests/naming.test.ts': "// reads src/lib/named.ts\nexport const reads = true;\n",
    });
    try {
      const s = select(f, ['src/lib/lonely.ts', 'src/lib/named.ts'], []);
      expect(s.wholeTier).toBeNull();
      expect(s.filters).toContain('src/lib/lonely.ts');
      expect(s.filters).toContain('tests/naming.test.ts');
      expect(tier1RunMode(s, false)).toBe('related');
      expect(s.unreached).toEqual(['src/lib/lonely.ts', 'src/lib/named.ts']);
      expect(noTestReachesLine(['src/lib/lonely.ts'])).toBe('test:t1: no test reaches src/lib/lonely.ts');
    } finally {
      fs.rmSync(f.dir, { recursive: true, force: true });
    }
  });
});
