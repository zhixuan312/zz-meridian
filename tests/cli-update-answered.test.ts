// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { sha256 } from '../cli/src/files.ts';
import { abort, finalize, start, type Context, type Release } from '../cli/src/session.ts';
import { parseJournal } from '../cli/src/update-session.ts';

const tmp: string[] = [];
afterEach(() => { for (const d of tmp.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });
const mk = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-answered-')); tmp.push(d); return d; };
const put = (root: string, files: Record<string, string>) => {
  for (const [p, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), c); }
};
const read = (root: string, p: string) => fs.readFileSync(path.join(root, p), 'utf8');

const RELEASE = { 'test:t2': 'node scripts/test-run.ts t2', 'test:release': 'node scripts/test-run.ts release' };
const OURS = { 'test:t2': 'pnpm exec vitest run --tier2', 'test:release': 'pnpm exec vitest run --release' };
const opts = { dryRun: false, allowDirty: true, install: true, verbose: false };

function release(version: string, pkg: Release['pkg']): Release {
  return { version, payload: [], tree: mk(), hashes: new Map(), agents: null, changelog: `# Changelog\n\n## [${version}]\n\n- A test release.\n`, pkg };
}

function project(version: string, scripts: Record<string, string>, devDependencies?: Record<string, string>) {
  const root = mk();
  put(root, {
    '.meridian/manifest.json': JSON.stringify({ version, route: 'create', brand: { name: 'Acme' }, files: {} }, null, 2) + '\n',
    'package.json': JSON.stringify({ name: 'team-app', private: true, ...(devDependencies ? { devDependencies } : {}), scripts }, null, 2) + '\n',
  });
  return root;
}

function ctx(root: string, source: Release, target: Release) {
  const lines: string[] = [];
  const c: Context = { root, version: target.version, targetIntegrity: 'sha512-test', source: () => source, target: () => target, run: () => ({ status: 0, output: '' }), log: (l) => lines.push(l) };
  return { c, lines };
}

const sessionDir = (root: string, version: string) => path.join(root, '.meridian/update', version);
const resolveAll = (root: string, version: string) => {
  const dir = sessionDir(root, version);
  const j = parseJournal(read(dir, 'state.json'));
  const files = { 'package.json': sha256(fs.readFileSync(path.join(root, 'package.json'))) };
  fs.writeFileSync(path.join(dir, 'resolutions.json'), JSON.stringify(j.migrations.map((m) => ({ id: `migration:${m.id}`, status: 'resolved', reason: 'Ours is deliberate.', files }))));
};

/** Runs one update from `from` to `to`, resolves every migration and finalizes it. */
function complete(root: string, source: Release, target: Release) {
  const first = ctx(root, source, target);
  expect(start(first.c, opts), first.lines.join('\n')).toBe(2);
  resolveAll(root, target.version);
  const done = ctx(root, source, target);
  expect(finalize(done.c), done.lines.join('\n')).toBe(0);
}

describe('an update keeps a package.json answer it already has', () => {
  it('stores the item, its two values and its resolution in history; the next update skips it and says so', () => {
    const root = project('0.44.0', OURS);
    const source = release('0.44.0', { scripts: RELEASE });
    const target = release('0.45.0', { scripts: RELEASE });
    const first = ctx(root, source, target);
    expect(start(first.c, opts)).toBe(2);
    expect(first.lines.join('\n')).toContain('migration  script:test:t2  pending');
    expect(first.lines.join('\n')).toContain('migration  script:test:release  pending');

    resolveAll(root, '0.45.0');
    const done = ctx(root, source, target);
    expect(finalize(done.c)).toBe(0);

    const archived = fs.readdirSync(path.join(root, '.meridian/history/0.45.0'))[0]!;
    const history = path.join(root, '.meridian/history/0.45.0', archived);
    const journal = parseJournal(fs.readFileSync(path.join(history, 'state.json'), 'utf8'));
    expect(journal.migrations.find((m) => m.id === 'script:test:t2')!.compared).toEqual({ project: OURS['test:t2'], release: RELEASE['test:t2'] });
    expect(journal.migrations.find((m) => m.id === 'script:test:release')!.compared).toEqual({ project: OURS['test:release'], release: RELEASE['test:release'] });
    expect(JSON.parse(fs.readFileSync(path.join(history, 'resolutions.json'), 'utf8')).map((r: { id: string }) => r.id)).toEqual(['migration:script:test:t2', 'migration:script:test:release']);
    expect(fs.existsSync(path.join(root, '.meridian/keep.json'))).toBe(false);

    const nextSource = release('0.45.0', { scripts: RELEASE });
    const nextTarget = release('0.46.0', { scripts: RELEASE });
    const next = ctx(root, nextSource, nextTarget);
    expect(start(next.c, opts), next.lines.join('\n')).toBe(0);
    expect(next.lines.join('\n')).toContain('Kept as you answered before: script test:t2, script test:release.');
    expect(next.lines.join('\n')).not.toContain('migration  script:test:t2  pending');
    expect(parseJournal(read(root, `.meridian/history/0.46.0/${fs.readdirSync(path.join(root, '.meridian/history/0.46.0'))[0]}/state.json`)).migrations).toEqual([]);
  });

  it('asks again when the project value changed, keeping the one whose values are the same', () => {
    const root = project('0.44.0', OURS);
    complete(root, release('0.44.0', { scripts: RELEASE }), release('0.45.0', { scripts: RELEASE }));
    const pkg = JSON.parse(read(root, 'package.json'));
    pkg.scripts['test:t2'] = 'pnpm exec vitest run --tier2 --changed';
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
    const next = ctx(root, release('0.45.0', { scripts: RELEASE }), release('0.46.0', { scripts: RELEASE }));
    expect(start(next.c, opts)).toBe(2);
    const text = next.lines.join('\n');
    expect(text).toContain('migration  script:test:t2  pending');
    expect(text).not.toContain('migration  script:test:release  pending');
    expect(text).toContain('Kept as you answered before: script test:release.');
  });

  it('asks again when the release value changed', () => {
    const root = project('0.44.0', OURS);
    complete(root, release('0.44.0', { scripts: RELEASE }), release('0.45.0', { scripts: RELEASE }));
    const changed = { ...RELEASE, 'test:t2': 'node scripts/test-run.ts t2 --new' };
    const next = ctx(root, release('0.45.0', { scripts: RELEASE }), release('0.46.0', { scripts: changed }));
    expect(start(next.c, opts)).toBe(2);
    const text = next.lines.join('\n');
    expect(text).toContain('migration  script:test:t2  pending');
    expect(text).toContain('Kept as you answered before: script test:release.');
    expect(text).not.toContain('migration  script:test:release  pending');
  });

  it('asks again after an aborted update answered nothing', () => {
    const root = project('0.44.0', OURS);
    const source = release('0.44.0', { scripts: RELEASE });
    const target = release('0.45.0', { scripts: RELEASE });
    const first = ctx(root, source, target);
    expect(start(first.c, opts)).toBe(2);
    const aborted = ctx(root, source, target);
    expect(abort(aborted.c)).toBe(0);
    const again = ctx(root, source, target);
    expect(start(again.c, opts)).toBe(2);
    expect(again.lines.join('\n')).toContain('migration  script:test:t2  pending');
    expect(again.lines.join('\n')).not.toContain('Kept as you answered before');
  });

  it('asks one last time when the history entry has no two values (before 0.43.0)', () => {
    const root = project('0.44.0', OURS);
    complete(root, release('0.44.0', { scripts: RELEASE }), release('0.45.0', { scripts: RELEASE }));
    const versionDir = path.join(root, '.meridian/history/0.45.0');
    const stateFile = path.join(versionDir, fs.readdirSync(versionDir)[0]!, 'state.json');
    const old = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    for (const m of old.migrations) { delete m.compared; delete m.broken; }
    fs.writeFileSync(stateFile, JSON.stringify(old, null, 2) + '\n');
    const next = ctx(root, release('0.45.0', { scripts: RELEASE }), release('0.46.0', { scripts: RELEASE }));
    expect(start(next.c, opts)).toBe(2);
    expect(next.lines.join('\n')).toContain('migration  script:test:t2  pending');
    expect(next.lines.join('\n')).not.toContain('Kept as you answered before');
  });

  it('always raises an item that says something is broken', () => {
    const root = project('0.44.0', RELEASE, { typescript: '^5.4.0' });
    const pkg = { devDependencies: { typescript: '6.0.3' }, scripts: RELEASE };
    complete(root, release('0.44.0', pkg), release('0.45.0', pkg));
    const next = ctx(root, release('0.45.0', pkg), release('0.46.0', pkg));
    expect(start(next.c, opts)).toBe(2);
    expect(next.lines.join('\n')).toContain('migration  dependency:typescript  pending');
    expect(next.lines.join('\n')).not.toContain('Kept as you answered before');
  });
});
