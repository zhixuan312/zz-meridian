// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { aliasesOf } from '../cli/src/imports.ts';
import { adoptSetOf, classify, isStartedPath, MANAGED_PATH, managedPaths, NEVER_MANAGED, parseManifest, STARTED, startedImportProblems } from '../cli/src/ownership.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

const h = (c: string) => `sha256-${c.repeat(64)}` as const;
const A = h('a'), B = h('b'), C = h('c');
const manifest = (files: Record<string, string>, over: Record<string, unknown> = {}) => JSON.stringify({ version: '0.3.0', route: 'adopt', brand: {}, files, ...over });

describe('parseManifest', () => {
  it('reads a 0.3.0 manifest', () => {
    const m = parseManifest(JSON.stringify({ version: '0.3.0', route: 'adopt', brand: { name: 'Acme Ops' }, files: { 'src/lib/cn.ts': A } }));
    expect(m.version).toBe('0.3.0');
    expect(m.files['src/lib/cn.ts']).toBe(A);
  });
  it.each([
    ['not json', '{'],
    ['bad route', manifest({}, { route: 'copy' })],
    ['bad version', manifest({}, { version: 'latest' })],
    ['bad hash', manifest({ a: 'md5-x' })],
    ['missing files', JSON.stringify({ version: '0.3.0', route: 'adopt', brand: {} })],
    ['a parent path', manifest({ '../etc/passwd': A })],
    ['an absolute path', manifest({ '/etc/passwd': A })],
    ['a backslash path', manifest({ 'src\\lib\\cn.ts': A })],
  ])('refuses %s', (_name, text) => expect(() => parseManifest(text)).toThrow());
});

const payload = [
  'tokens/zz-meridian.resolver.json', 'src/styles/tokens.css', 'src/components/ui/button/index.tsx',
  'src/components/ui/button/README.md', 'src/components/ui/button/preview.tsx', 'scripts/check.ts',
  'scripts/verify.config.ts', 'src/lib/cn.ts', 'src/lib/collection.ts', 'src/lib/kept.ts', 'public/sw.js', 'src/lib/assistant/prompt.ts',
  'src/views/console-chrome.tsx', 'src/views/members.tsx', 'tests/setup.ts', 'app/(dashboard)/page.tsx',
  'src/app.config.ts', 'skills/zz-meridian/SKILL.md', 'docs/brief.md', 'tests/format.test.ts', 'tests/key-value.test.tsx',
];

describe('adoptSetOf', () => {
  it("applies adopt's copy rule to the files the payload has", () => {
    expect(adoptSetOf(payload)).toEqual(['public/sw.js', 'scripts/check.ts', 'src/components/ui/button/README.md', 'src/components/ui/button/index.tsx', 'src/lib/assistant/prompt.ts', 'src/lib/cn.ts', 'src/lib/collection.ts', 'src/lib/kept.ts', 'src/styles/tokens.css', 'src/views/console-chrome.tsx', 'tests/setup.ts', 'tokens/zz-meridian.resolver.json']);
  });
});

describe('managedPaths', () => {
  it('keeps a retired library module managed for the payload that still ships it, so an update removes it', () => {
    const older = [...payload, 'src/lib/install-icon.ts'];
    expect(managedPaths(older, 'create').has('src/lib/install-icon.ts')).toBe(true);
    expect(managedPaths(payload, 'create').has('src/lib/install-icon.ts')).toBe(false);
  });

  // The consumer smoke checks a manifest read from a tarball, which it cannot enumerate, so it asks the rule as a path
  // pattern. That copy drifted the first time the rule changed — 0.29.0's tests became managed and the smoke called every
  // one of them unmanaged, failing the release twice. This holds the two together in the direction that matters: a path
  // the rule manages is never one the smoke would report.
  it('says the same thing as the pattern the consumer smoke checks a manifest with', () => {
    for (const p of managedPaths(payload, 'create')) expect(MANAGED_PATH.test(p) && !NEVER_MANAGED(p), p).toBe(true);
    for (const p of ['src/app.config.ts', 'app/(dashboard)/page.tsx', 'docs/brief.md', 'src/views/members.tsx', 'scripts/verify.config.ts']) expect(MANAGED_PATH.test(p) && !NEVER_MANAGED(p), p).toBe(false);
  });

  it('takes every top-level test the payload holds on the create route, and only tests/setup.ts on adopt', () => {
    const held = [...payload, 'tests/format.test.ts', 'tests/setup.ts'];
    expect(managedPaths(held, 'create').has('tests/format.test.ts')).toBe(true);
    expect(managedPaths(held, 'create').has('tests/setup.ts')).toBe(true);
    expect(managedPaths(held, 'adopt').has('tests/format.test.ts')).toBe(false);
    expect(managedPaths(held, 'adopt').has('tests/setup.ts')).toBe(true);
    // A test the project wrote itself is not in the payload, so it is never managed on either route.
    expect(managedPaths(held, 'create').has('tests/our-own.test.ts')).toBe(false);
  });

  it('manages the same tests on both routes for a payload that ships only tests/setup.ts', () => {
    const lean = ['tests/setup.ts', 'tests/examples/format.test.ts', 'tests/examples/key-value.test.tsx'];
    const tests = (route: 'adopt' | 'create') => [...managedPaths(lean, route)].filter((p) => p.startsWith('tests/')).sort();
    expect(tests('create')).toEqual(['tests/setup.ts']);
    expect(tests('adopt')).toEqual(['tests/setup.ts']);
  });

  it('leaves the template\'s logo and app icon unmanaged, so an update never adds them to a project that has none', () => {
    const branded = [...payload, 'public/logo.svg', 'public/app-icon.svg'];
    for (const route of ['adopt', 'create'] as const) {
      const s = managedPaths(branded, route);
      expect(s.has('public/logo.svg'), route).toBe(false);
      expect(s.has('public/app-icon.svg'), route).toBe(false);
    }
  });

  for (const route of ['adopt', 'create'] as const) {
    it(`gives the canonical managed set for ${route}`, () => {
      const s = managedPaths(payload, route);
      for (const p of ['tokens/zz-meridian.resolver.json', 'src/styles/tokens.css', 'src/components/ui/button/index.tsx', 'src/components/ui/button/README.md', 'scripts/check.ts', 'src/lib/cn.ts', 'src/lib/collection.ts', 'src/lib/kept.ts', 'public/sw.js', 'src/lib/assistant/prompt.ts', 'src/views/console-chrome.tsx', 'tests/setup.ts', '.agents/skills/zz-meridian/SKILL.md', '.claude/skills/zz-meridian/SKILL.md']) expect(s.has(p), p).toBe(true);
      for (const p of ['src/components/ui/button/preview.tsx', 'scripts/verify.config.ts', 'src/views/members.tsx', 'app/(dashboard)/page.tsx', 'src/app.config.ts', 'skills/zz-meridian/SKILL.md', 'docs/brief.md']) expect(s.has(p), p).toBe(false);
    });
  }
});

describe('classify', () => {
  it.each([
    [{ recorded: A, target: B, disk: A, managed: false }, 'team-preserved', 'leave'],
    [{ recorded: A, target: B, disk: A, managed: true }, 'untouched', 'write'],
    [{ recorded: A, target: A, disk: A, managed: true }, 'untouched', 'leave'],
    [{ recorded: A, target: B, disk: B, managed: true }, 'edited', 'leave'],
    [{ recorded: A, target: B, disk: C, managed: true }, 'edited', 'stage'],
    [{ recorded: A, target: A, disk: C, managed: true }, 'edited', 'stage'],
    [{ recorded: A, target: B, disk: null, managed: true }, 'local-deletion', 'stage'],
    [{ recorded: A, target: A, disk: null, managed: true }, 'local-deletion', 'stage'],
    [{ recorded: A, target: null, disk: A, managed: true }, 'removed', 'delete'],
    [{ recorded: A, target: null, disk: C, managed: true }, 'removed', 'stage'],
    [{ recorded: A, target: null, disk: null, managed: true }, 'removed', 'leave'],
    [{ recorded: null, target: B, disk: null, managed: true }, 'added', 'write'],
    [{ recorded: null, target: B, disk: B, managed: true }, 'added', 'leave'],
    [{ recorded: null, target: B, disk: C, managed: true }, 'collision', 'stage'],
  ] as const)('%o → %s/%s', (input, disposition, action) => {
    expect(classify(input)).toEqual({ disposition, action });
  });
  it('refuses a malformed hash', () => expect(() => classify({ recorded: 'x' as never, target: A, disk: A, managed: true })).toThrow());
});

describe('the started shell files', () => {
  const aliases = aliasesOf(fs.readFileSync(path.join(ROOT, 'tsconfig.json'), 'utf8'));

  it('names only the shell files the import rule allows, never a sample page, a view, data, proxy, globals or the config', () => {
    expect(isStartedPath('app/layout.tsx')).toBe(true);
    expect(isStartedPath('app/(dashboard)/page.tsx')).toBe(false);
    expect(isStartedPath('src/app.config.ts')).toBe(false);
    for (const bad of ['app/(dashboard)/page.tsx', 'app/globals.css', 'proxy.ts', 'src/app.config.ts', 'src/views/home.tsx', 'src/data/collections.ts']) expect(STARTED, bad).not.toContain(bad);
  });

  it('proves every listed file in the repository imports only packages, managed modules, app.config, each other and shipped fonts and styles', () => {
    expect(STARTED.length).toBeGreaterThan(0);
    for (const rel of STARTED) {
      const file = path.join(ROOT, rel);
      expect(fs.existsSync(file), rel).toBe(true);
      expect(startedImportProblems(rel, fs.readFileSync(file, 'utf8'), aliases), rel).toEqual([]);
    }
  });

  it.each([
    ['app/(dashboard)/page.tsx', "import { Home } from '@/views/home';\n"],
    ['app/health/route.ts', "import pkg from '../../package.json';\n"],
    ['app/(dashboard)/layout.tsx', "import { orders } from '../data/orders';\n"],
    ['app/layout.tsx', "import { thing } from './anything';\n"],
    ['app/layout.tsx', "import { thing } from '@/logic/team-figures';\n"],
  ])('rejects %s importing %s', (rel, source) => {
    expect(startedImportProblems(rel, source, aliases).length).toBeGreaterThan(0);
  });
});
