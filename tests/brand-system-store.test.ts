// @vitest-environment node
// The brands a computer has learned (cli/src/store.ts), and what a new project wears when nobody says which. Every run has
// a store of its own: the person's `~/.zz-meridian` is never read.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultName, homeOf, keep, kept, lookOf, nameFault, setDefault } from '../cli/src/store.ts';
import { NEEDED } from '../cli/src/tool.ts';
import { brandFolder, packageCopy, relabelled, said, type Said } from './cli-package-copy.ts';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'zz-store-')));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));
let n = 0;
const dir = (name = 'd') => { const at = path.join(root, `${name}${n++}`); fs.mkdirSync(at); return at; };

describe('the store', () => {
  let home: string;
  beforeEach(() => { home = dir('home'); vi.stubEnv('MERIDIAN_HOME', home); });
  afterEach(() => { vi.unstubAllEnvs(); });

  it('stands in the person’s home until MERIDIAN_HOME moves it', () => {
    expect(homeOf()).toBe(home);
    vi.stubEnv('MERIDIAN_HOME', '');
    expect(homeOf()).toBe(path.join(os.homedir(), '.zz-meridian'));
  });

  it.each(['ours', '', 'Acme', 'a b', '../x', '-x', '.x', 'x'.repeat(41)])('refuses %j as a name', (name) => {
    expect(nameFault(name)).toMatch(/name/);
    expect(() => keep(dir(), name)).toThrow();
    expect(() => setDefault(name)).toThrow();
    expect(kept()).toEqual([]);
  });

  it('keeps a brand by name, whole, without links and dot files, and replaces the one of that name', () => {
    const one = dir('one'), two = dir('two'), secret = path.join(root, 'secret.txt');
    fs.writeFileSync(secret, 'secret');
    fs.writeFileSync(path.join(one, 'brand.json'), '1'); fs.writeFileSync(path.join(one, 'BRAND.md'), 'one');
    fs.mkdirSync(path.join(one, 'evidence')); fs.writeFileSync(path.join(one, 'evidence/a.png'), 'a');
    fs.writeFileSync(path.join(one, '.DS_Store'), 'x'); fs.symlinkSync(secret, path.join(one, 'link.txt'));
    const at = keep(one, 'acme');
    expect(at).toBe(path.join(home, 'brands/acme'));
    expect(fs.readdirSync(at, { recursive: true }).sort()).toEqual(['BRAND.md', 'brand.json', 'evidence', 'evidence/a.png']);
    fs.writeFileSync(path.join(two, 'brand.json'), '2');
    keep(two, 'acme');
    expect(fs.readdirSync(at)).toEqual(['brand.json']);
    // The kept folder itself may be kept again, and nothing of the work is left beside it.
    keep(at, 'acme');
    expect(fs.readFileSync(path.join(at, 'brand.json'), 'utf8')).toBe('2');
    expect(fs.readdirSync(path.join(home, 'brands'))).toEqual(['acme']);
  });

  it('knows one default, which must be a kept one', () => {
    expect(defaultName()).toBeNull();
    expect(() => setDefault('acme')).toThrow('no brand called acme is kept on this computer (none is kept here)');
    keep(dir(), 'acme'); keep(dir(), 'basalt'); setDefault('acme'); setDefault('basalt');
    expect(kept().map((k) => [k.name, k.isDefault])).toEqual([['acme', false], ['basalt', true]]);
    expect(fs.readdirSync(home).sort()).toEqual(['brands', 'default']);
  });

  it('reads --look: a kept name before a folder, a path as a folder, ours, and the default only where it is wanted', () => {
    const cwd = dir('cwd');
    fs.mkdirSync(path.join(cwd, 'acme')); fs.mkdirSync(path.join(cwd, 'My Brand'));
    keep(dir(), 'acme');
    expect(lookOf('acme', { cwd, useDefault: true })).toEqual({ name: 'acme', folder: path.join(home, 'brands/acme'), isDefault: false });
    expect(lookOf('./acme', { cwd, useDefault: true })).toMatchObject({ name: 'acme', folder: path.join(cwd, 'acme') });
    expect(lookOf('My Brand', { cwd, useDefault: true })).toMatchObject({ name: 'my-brand' });
    expect(lookOf('ours', { cwd, useDefault: true })).toBe('ours');
    expect(lookOf(undefined, { cwd, useDefault: true })).toBeNull();
    setDefault('acme');
    expect(lookOf(undefined, { cwd, useDefault: true })).toMatchObject({ name: 'acme', isDefault: true });
    expect(lookOf(undefined, { cwd, useDefault: false })).toBeNull();
    expect(() => lookOf('nobody', { cwd, useDefault: true })).toThrow(/"nobody" is no brand kept on this computer \(kept here: acme\) and no folder in/);
    fs.rmSync(path.join(home, 'brands/acme'), { recursive: true });
    expect(() => lookOf(undefined, { cwd, useDefault: true })).toThrow(/the default brand of this computer is "acme", and .* holds no such brand\. .*--look ours/);
    fs.writeFileSync(path.join(home, 'default'), '../../etc\n');
    expect(() => lookOf(undefined, { cwd, useDefault: true })).toThrow(/holds no such brand/);
  });
});

describe('the scripts the package runs outside a project', () => {
  it('import nothing that is not laid with them', () => {
    const REPO = path.resolve(import.meta.dirname, '..'), seen = new Set<string>(), outside: string[] = [];
    const queue = fs.readdirSync(path.join(REPO, 'scripts/learn'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => path.join('scripts/learn', f));
    for (let f = queue.pop(); f; f = queue.pop()) {
      if (seen.has(f)) continue;
      seen.add(f);
      // Text inside a template literal is not this file's own import, and stands after the last real one.
      for (const [, spec] of fs.readFileSync(path.join(REPO, f), 'utf8').replace(/`(?:\\.|[^`\\])*`/g, '``').matchAll(/(?:^import (?:[^'"]*? from )?|\bimport\()['"]([^'"]+)['"]/gm)) {
        if (spec!.startsWith('node:')) continue;
        const to = path.normalize(path.join(path.dirname(f), spec!));
        if (!spec!.startsWith('.') || !NEEDED.some((d) => to.startsWith(`${d}/`))) outside.push(`${f}: ${spec}`);
        else queue.push(to);
      }
    }
    expect(seen.size).toBeGreaterThan(20);
    expect(outside).toEqual([]);
  });
});

describe('what a new project wears', () => {
  const homes: Record<string, string> = {};
  const env = (home: string) => ({ ...process.env, MERIDIAN_HOME: homes[home]!, PATH: `${path.join(root, 'bin')}${path.delimiter}${process.env.PATH}`, ZZ_MERIDIAN_LOCAL_RELEASES: path.join(root, 'releases') });
  const made: Record<string, Said & { at: string }> = {};
  let updated: Said, updatedAt: string;
  const manifest = (at: string) => JSON.parse(fs.readFileSync(path.join(at, '.meridian/manifest.json'), 'utf8'));

  beforeAll(async () => {
    const pkg = packageCopy(dir('pkg'), '1.10.0'), cli = path.join(pkg, 'dist/cli.js');
    for (const home of ['set', 'broken', 'lost', 'none']) homes[home] = dir(`home-${home}`);
    const under = (home: string, does: () => void) => { vi.stubEnv('MERIDIAN_HOME', homes[home]!); does(); vi.unstubAllEnvs(); };
    const good = brandFolder(dir('good')), bad = brandFolder(dir('bad'), (s) => { s.light.ink = { value: null, from: 'derived', why: 'nobody said' }; });
    under('set', () => { keep(good, 'gadget'); setDefault('gadget'); });
    under('broken', () => { keep(bad, 'gadget'); setDefault('gadget'); });
    under('lost', () => { keep(good, 'gadget'); setDefault('gadget'); fs.rmSync(path.join(homes.lost!, 'brands/gadget'), { recursive: true }); });

    // A release from before looks: it holds no reader of brands, and its manifests say nothing of one.
    const before = relabelled(pkg, dir('before'), '1.9.0');
    fs.rmSync(path.join(before, 'payload/scripts/learn'), { recursive: true });
    fs.mkdirSync(path.join(root, 'bin')); fs.mkdirSync(path.join(root, 'releases'));
    fs.symlinkSync(before, path.join(root, 'releases/package'));
    await said('tar', ['-czhf', 'zz-meridian-1.9.0.tgz', 'package'], path.join(root, 'releases'));
    // The registry, for a version nobody published.
    fs.writeFileSync(path.join(root, 'bin/npm'), '#!/bin/sh\necho "npm error code E404" >&2\nexit 1\n', { mode: 0o755 });

    const create = async (key: string, home: string, ...flags: string[]) => { const at = path.join(root, `made-${key}`); made[key] = { at, ...await said(process.execPath, [cli, 'create', at, '--name', 'Acme', '--no-install', ...flags], root, env(home)) }; };
    await Promise.all([create('default', 'set'), create('ours', 'set', '--look', 'ours'), create('broken', 'broken'), create('lost', 'lost'), create('none', 'none')]);
    updatedAt = path.join(root, 'older');
    const first = await said(process.execPath, [path.join(before, 'dist/cli.js'), 'create', updatedAt, '--name', 'Acme', '--no-install'], root, env('none'));
    if (first.code) throw new Error(first.out);
    const m = manifest(updatedAt); delete m.brand.look;
    fs.writeFileSync(path.join(updatedAt, '.meridian/manifest.json'), `${JSON.stringify(m, null, 2)}\n`);
    updated = await said(process.execPath, [cli, 'update', '--allow-dirty', '--no-install', '--verbose'], updatedAt, env('set'));
  }, 120_000);

  it('is the default of the computer, unasked, and the run says so', () => {
    expect(made.default!.code, made.default!.out).toBe(0);
    expect(made.default!.out).toMatch(/look: gadget, the default brand of this computer \(--look ours is Meridian's own\), kept in \.meridian\/brand\/gadget-[0-9a-f]{12}/);
    expect(manifest(made.default!.at).brand.look).toMatch(/^\.meridian\/brand\/gadget-[0-9a-f]{12}$/);
    expect(fs.readFileSync(path.join(made.default!.at, 'src/styles/tokens.css'), 'utf8')).toContain('--ground:#FBF7EF;');
  });
  it('is Meridian’s own with --look ours, and where no default was set', () => {
    for (const key of ['ours', 'none']) {
      expect(made[key]!.code, made[key]!.out).toBe(0);
      expect(made[key]!.out).toContain("look: Meridian's own");
      expect(manifest(made[key]!.at).brand).toEqual({ name: 'Acme', look: 'ours' });
      expect(fs.existsSync(path.join(made[key]!.at, '.meridian/brand'))).toBe(false);
    }
    expect(manifest(made.ours!.at).files).toEqual(manifest(made.none!.at).files);
  });
  it('is nothing at all where the default is broken or gone: the run stops with the reason and writes nothing', () => {
    for (const key of ['broken', 'lost']) { expect(made[key]!.code).toBe(1); expect(fs.existsSync(made[key]!.at)).toBe(false); }
    expect(made.broken!.out).toMatch(/the default brand of this computer, gadget, cannot be worn, and nothing was written:[\s\S]*light ink: is unset: nobody said[\s\S]*--look ours/);
    expect(made.lost!.out).toMatch(/the default brand of this computer is "gadget", and .* holds no such brand/);
  });
  it('never reaches a project that is updated on that computer, and the project says from then on that it wears ours', () => {
    expect(updated.code, updated.out).toBe(2);
    expect(updated.out).toContain('summary: 0 conflicts');
    const { targetManifest } = JSON.parse(fs.readFileSync(path.join(updatedAt, '.meridian/update/1.10.0/state.json'), 'utf8'));
    expect(targetManifest.brand).toEqual({ name: 'Acme', look: 'ours' });
    expect(targetManifest.files).toEqual(manifest(made.none!.at).files);
    expect(fs.existsSync(path.join(updatedAt, '.meridian/brand'))).toBe(false);
  });
});
