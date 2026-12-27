// @vitest-environment node
// A brand's folder is worn by `create`, `adopt` and `brand`, a flag beside it wins, and an update keeps it. Each route is
// the package's own command, run as `npx` lays it, with a store that is empty.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { report } from '../scripts/learn/check.ts';
import { readList, type NameList } from '../scripts/learn/system.ts';
import { brandFolder, bytesIn, packageCopy, relabelled, said, type Said } from './cli-package-copy.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'zz-routes-')));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));
const dir = (name: string) => { const at = path.join(root, name); fs.mkdirSync(at, { recursive: true }); return at; };
const env = { ...process.env, MERIDIAN_HOME: path.join(root, 'home'), PATH: `${path.join(root, 'bin')}${path.delimiter}${process.env.PATH}`, ZZ_MERIDIAN_LOCAL_RELEASES: path.join(root, 'releases') };

const read = (at: string, f: string) => fs.readFileSync(path.join(at, f), 'utf8');
const manifest = (at: string): { brand: Record<string, string>; files: Record<string, string> } => JSON.parse(read(at, '.meridian/manifest.json'));
const copies = (at: string) => (fs.existsSync(path.join(at, '.meridian/brand')) ? fs.readdirSync(path.join(at, '.meridian/brand')) : []);
const config = (at: string) => Object.fromEntries([...read(at, 'src/app.config.ts').matchAll(/^ {2}(accent|theme|logo|logoDark|icon|iconGround|name): '([^']*)'/gm)].map((m) => [m[1]!, m[2]!]));
const has = (at: string, f: string) => fs.existsSync(path.join(at, f));

let cli: string, next: string, gadget: string, basalt: string, elder: string, mine: string;
const run = async (which: string, at: string, ...args: string[]): Promise<Said> => {
  const r = await said(process.execPath, [which, ...args], at, env);
  if (r.code !== 0 && !['update'].includes(args[0]!)) throw new Error(`${args.join(' ')} exited with ${r.code}: ${r.out}`);
  return r;
};
const create = async (name: string, ...flags: string[]) => { const at = path.join(root, name); return { at, ...await run(cli, root, 'create', at, '--name', 'Acme', '--no-install', ...flags) }; };
const brand = (at: string, ...flags: string[]) => run(cli, at, 'brand', '--allow-dirty', ...flags);
const git = (at: string, ...args: string[]) => said('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], at);

let worn: Said & { at: string; copy: Record<string, string>; update: Said; dry: Said; after: Said };
let flagged: Said & { at: string; dry: Said; manifest: ReturnType<typeof manifest>; config: Record<string, string>; accents: string[]; logo: string }, adopted: Said & { at: string; dry: Said }, older: Said & { at: string; dry: Said };
let turned: { at: string; ours: ReturnType<typeof manifest>; oursConfig: Record<string, string>; first: ReturnType<typeof manifest>; copy: string[]; second: ReturnType<typeof manifest>; secondCopy: string[]; back: Said; backConfig: Record<string, string>; backManifest: ReturnType<typeof manifest>; files: Record<string, string>; backFiles: Record<string, string> };
let guarded: { refused: Said; font: string; accent: string; left: string[]; branded: Said }, cloned: Said, laid: string[];
let kept: { at: string; config: Record<string, string>; logo: string; manifest: ReturnType<typeof manifest>; out: string }, spoiled: { at: string; brand: Said; update: Said; missing: Said; healed: Said; stopped: Said; before: Record<string, string>; left: Record<string, string> };

beforeAll(async () => {
  const pkg = packageCopy(dir('one'), '1.10.0'), later = relabelled(pkg, dir('two'), '1.10.1');
  cli = path.join(pkg, 'dist/cli.js'); next = path.join(later, 'dist/cli.js');
  // The later release changes a managed file, and its list has a name (here `link`) that an older brand was made without.
  fs.appendFileSync(path.join(later, 'payload/src/styles/motion.css'), '/* changed by the later release */\n');
  const since = (p: string, version: number) => { const f = path.join(p, 'payload/tokens/look.schema.json'), list = JSON.parse(fs.readFileSync(f, 'utf8')); list.version = version; list.names.find((x: { name: string }) => x.name === 'link').since = readList().version + 1; fs.writeFileSync(f, JSON.stringify(list)); };
  since(pkg, readList().version); since(later, readList().version + 1);
  dir('releases'); dir('bin');
  fs.symlinkSync(pkg, path.join(root, 'releases/package'));
  await said('tar', ['-czhf', 'zz-meridian-1.10.0.tgz', 'package'], path.join(root, 'releases'));
  fs.writeFileSync(path.join(root, 'bin/npm'), '#!/bin/sh\necho "npm error code E404" >&2\nexit 1\n', { mode: 0o755 });

  gadget = brandFolder(dir('brands/gadget'));
  basalt = brandFolder(dir('brands/basalt'), (s) => { s.brand = 'Basalt'; s.assets = {}; s.themes = { default: 'light', shown: ['light', 'dark'] }; s.face = { ...s.face, standIn: 'Figtree' }; });
  elder = brandFolder(dir('brands/elder'), (s) => { delete s.light.link; delete s.dark.link; });
  mine = path.join(root, 'mine.svg'); fs.writeFileSync(mine, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12"/></svg>\n');

  // Four lines of work side by side: a shared computer has other things to do.
  await Promise.all([
    (async () => {
      const w = await create('worn', '--look', gadget), copy = bytesIn(path.join(w.at, '.meridian/brand'));
      await git(w.at, 'add', '-A'); await git(w.at, 'commit', '-qm', 'made');
      const dry = await run(next, w.at, 'update', '--dry-run'), update = await run(next, w.at, 'update', '--no-install'), after = { ...await git(w.at, 'status', '--porcelain') };
      worn = { ...w, copy, dry, update, after };
      older = { ...await create('older', '--look', elder), dry: { code: 0, out: '' } };
      older.dry = await run(next, older.at, 'update', '--dry-run');
    })(),
    (async () => {
      const f = await create('flagged', '--look', gadget, '--accent', 'azurite', '--logo', mine, '--theme', 'dark');
      flagged = { ...f, manifest: manifest(f.at), config: config(f.at), accents: fs.readdirSync(path.join(f.at, 'tokens')).filter((x) => x.startsWith('accent.')), logo: read(f.at, 'public/logo.svg'), dry: await run(next, f.at, 'update', '--dry-run') };
      // The project's own logo stays through another look; the colour and the theme are the new brand's.
      const r = await brand(f.at, '--look', basalt);
      kept = { at: f.at, config: config(f.at), logo: read(f.at, 'public/logo.svg'), manifest: manifest(f.at), out: r.out };
    })(),
    (async () => {
      const at = path.join(root, 'team'); fs.cpSync(path.join(ROOT, 'cli/test/fixture-next-app'), at, { recursive: true });
      dir('team/public'); fs.writeFileSync(path.join(at, 'public/logo-dark.svg'), 'the team’s own');
      await git(at, 'init', '-q'); await git(at, 'add', '-A'); await git(at, 'commit', '-qm', 'team');
      const a = await run(cli, at, 'adopt', '--no-install', '--look', basalt);
      adopted = { at, ...a, dry: await run(next, at, 'update', '--dry-run') };
      const s = await create('spoiled', '--look', gadget), file = path.join(s.at, '.meridian/brand', copies(s.at)[0]!, 'BRAND.md');
      fs.appendFileSync(file, 'an edit\n');
      const no = (which: string, ...args: string[]) => said(process.execPath, [which, ...args], s.at, env);
      const [b, u] = await Promise.all([no(cli, 'brand', '--allow-dirty', '--name', 'New'), no(next, 'update', '--dry-run')]);
      fs.rmSync(path.join(s.at, '.meridian/brand'), { recursive: true });
      const missing = await no(next, 'update', '--dry-run');
      const healed = await brand(s.at, '--look', gadget), before = bytesIn(s.at);
      // The manifest is written last: a folder that takes no more files stops the run when everything else is done.
      fs.chmodSync(path.join(s.at, '.meridian'), 0o555);
      const stopped = await no(cli, 'brand', '--allow-dirty', '--look', basalt);
      fs.chmodSync(path.join(s.at, '.meridian'), 0o755);
      spoiled = { at: s.at, brand: b, update: u, missing, healed, stopped, before, left: bytesIn(s.at) };
    })(),
    (async () => {
      // A team that keeps a font, and a file of tokens, under the names a brand's would take.
      const at = path.join(root, 'fonted'), font = 'src/styles/fonts/Figtree.woff2', accent = 'tokens/accent.team.tokens.json'; fs.cpSync(path.join(ROOT, 'cli/test/fixture-next-app'), at, { recursive: true });
      dir('fonted/src/styles/fonts'); dir('fonted/tokens'); fs.writeFileSync(path.join(at, font), 'the team’s own'); fs.writeFileSync(path.join(at, 'tokens/accent.brand.tokens.json'), '{"team":2}'); fs.writeFileSync(path.join(at, accent), '{"team":1}');
      await git(at, 'init', '-q'); await git(at, 'add', '-A'); await git(at, 'commit', '-qm', 'team');
      const refused = await said(process.execPath, [cli, 'adopt', '--no-install', '--look', basalt], at, env), left = (await git(at, 'status', '--porcelain')).out.split('\n').filter(Boolean);
      fs.rmSync(path.join(at, font)); fs.rmSync(path.join(at, 'tokens/accent.brand.tokens.json')); await git(at, 'commit', '-qam', 'moved');
      await run(cli, at, 'adopt', '--no-install', '--look', gadget);
      fs.writeFileSync(path.join(at, font), 'the team’s own');
      guarded = { refused, left, branded: await said(process.execPath, [cli, 'brand', '--allow-dirty', '--look', basalt], at, env), font: read(at, font), accent: read(at, accent) };
      // A clone whose lines end as Windows writes them holds the same brand.
      const c = await create('crlf', '--look', gadget), copy = path.join(c.at, '.meridian/brand', copies(c.at)[0]!);
      for (const f of ['brand.json', 'BRAND.md', 'logo.svg']) fs.writeFileSync(path.join(copy, f), read(copy, f).replaceAll('\n', '\r\n'));
      const windows = path.join(root, 'windows'); fs.cpSync(gadget, windows, { recursive: true }); fs.writeFileSync(path.join(windows, 'BRAND.md'), read(windows, 'BRAND.md').replaceAll('\n', '\r\n'));
      laid = [copies((await create('from-windows', '--look', windows)).at)[0]!.slice(-12), copies(c.at)[0]!.slice(-12)];
      cloned = await said(process.execPath, [cli, 'brand', '--allow-dirty', '--name', 'New'], c.at, env);
    })(),
    (async () => {
      const { at } = await create('turned', '--look', 'ours'), ours = manifest(at), oursConfig = config(at), all = () => ({ ...bytesIn(path.join(at, 'tokens')), ...bytesIn(path.join(at, 'src/styles')), ...bytesIn(path.join(at, 'public')) }), files = all();
      await brand(at, '--look', gadget);
      const first = manifest(at), copy = copies(at);
      await brand(at, '--look', basalt);
      const second = manifest(at), secondCopy = copies(at), back = await brand(at, '--look', 'ours');
      turned = { at, ours, oursConfig, first, copy, second, secondCopy, back, backConfig: config(at), backManifest: manifest(at), files, backFiles: all() };
    })(),
  ]);
}, 240_000);

describe('a created project', () => {
  it('holds its own copy of the brand, without the evidence, and records its folder', () => {
    const [copy] = copies(worn.at);
    expect(copy).toMatch(/^gadget-[0-9a-f]{12}$/);
    expect(Object.keys(worn.copy)).toEqual(['BRAND.md', 'brand.json', 'icon.svg', 'logo-dark.svg', 'logo.svg'].map((f) => `${copy}/${f}`));
    for (const f of ['brand.json', 'logo.svg']) expect(worn.copy[`${copy}/${f}`]).toBe(fs.readFileSync(path.join(gadget, f)).toString('base64'));
    expect(manifest(worn.at).brand).toEqual({ name: 'Acme', look: `.meridian/brand/${copy}` });
  });
  it('wears it: the values, the drawings, the theme and the one accent', () => {
    expect(read(worn.at, 'src/styles/tokens.css')).toContain('--ground:#FBF7EF;');
    expect(config(worn.at)).toEqual({ name: 'Acme', accent: 'brand', theme: 'light', logo: '/logo.svg', logoDark: '/logo-dark.svg', icon: '/app-icon.svg', iconGround: '#0B6B4F' });
    expect(read(worn.at, 'public/logo.svg')).toBe(read(gadget, 'logo.svg'));
    expect(fs.readdirSync(path.join(worn.at, 'tokens')).filter((f) => f.startsWith('accent.'))).toEqual(['accent.brand.tokens.json']);
  });
  it('commits the copy with the project, and passes the project’s own check', async () => {
    expect((await git(worn.at, 'ls-files', '.meridian/brand')).out.trim().split('\n')).toHaveLength(5);
    fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(turned.at, 'node_modules'));
    // The project that was turned twice, worn again: the check reads the card specifications beside a brand's corners.
    await brand(turned.at, '--look', gadget);
    const check = await said(process.execPath, ['scripts/check.ts'], turned.at);
    expect(check.out).toMatch(/^0 problems · /m);
  });
});

describe('an update from the release that made it', () => {
  it('disputes no file the team did not touch, and writes what the release changed', () => {
    expect(worn.dry.out).toContain('summary: 0 conflicts');
    expect(worn.update.out).toContain('summary: 0 conflicts');
    expect(read(worn.at, 'src/styles/motion.css')).toContain('changed by the later release');
  });
  it('leaves the copy identical to the byte, still worn and still recorded', () => {
    expect(bytesIn(path.join(worn.at, '.meridian/brand'))).toEqual(worn.copy);
    expect(read(worn.at, 'src/styles/tokens.css')).toContain('--ground:#FBF7EF;');
    expect(worn.after.out.trimEnd().split('\n').map((l) => l.slice(3))).toEqual(['AGENTS.md', 'src/styles/motion.css', 'tokens/look.schema.json']);
    const { targetManifest } = JSON.parse(read(worn.at, '.meridian/update/1.10.1/state.json'));
    expect(targetManifest.brand).toEqual(manifest(worn.at).brand);
  });
  it('fills a name the release added by its rule, and says which', () => {
    expect(older.dry.out).toContain('summary: 0 conflicts');
    expect(older.dry.out).toMatch(/1 name of the look is newer than this brand, filled by rule:\n {2}link: light \S.*, dark \S.* \(.+\)/);
  });
  it('stops, and names the copy, where it was edited or is gone; the same brand puts it back', () => {
    for (const r of [spoiled.brand, spoiled.update]) { expect(r.code).toBe(1); expect(r.out).toMatch(/\.meridian\/brand\/gadget-[0-9a-f]{12}, the brand this project wears, was edited: .*git checkout.*Nothing was changed/); }
    expect(spoiled.missing.out).toMatch(/the brand this project wears, is missing/);
    expect(bytesIn(path.join(spoiled.at, '.meridian/brand'))).toEqual(worn.copy);
    expect(config(spoiled.at).name).toBe('Acme');
  });
});

describe('a flag beside --look', () => {
  it('wins for what it names, is recorded, and is replayed', () => {
    expect(flagged.manifest.brand).toEqual({ name: 'Acme', theme: 'dark', accent: 'azurite', logo: '/logo.svg', look: expect.stringMatching(/gadget-/) });
    expect(flagged.config).toEqual({ name: 'Acme', accent: 'azurite', theme: 'dark', logo: '/logo.svg', icon: '/app-icon.svg', iconGround: '#0B6B4F' });
    expect(flagged.accents).toEqual(['accent.azurite.tokens.json']);
    expect(flagged.logo).toBe(fs.readFileSync(mine, 'utf8'));
    expect(flagged.dry.out).toContain('summary: 0 conflicts');
  });
  it('gives the project’s own logo a place that another look does not take; its colour and theme go', () => {
    expect(kept.logo).toBe(fs.readFileSync(mine, 'utf8'));
    expect(kept.config).toEqual({ name: 'Acme', accent: 'brand', theme: 'light', logo: '/logo.svg' });
    expect(kept.manifest.brand).toEqual({ name: 'Acme', logo: '/logo.svg', look: expect.stringMatching(/basalt-/) });
    expect(kept.out).toContain('kept your own logo');
    expect(has(kept.at, 'public/app-icon.svg')).toBe(false);
  });
});

describe('an adopted project', () => {
  it('wears the brand it is given, and keeps the drawing that is its own', () => {
    expect(adopted.out).toMatch(/look: basalt, kept in \.meridian\/brand\/basalt-/);
    expect(read(adopted.at, 'src/styles/face.ts')).toContain('Figtree.woff2');
    expect(read(adopted.at, 'public/logo-dark.svg')).toBe('the team’s own');
    expect(config(adopted.at)).toMatchObject({ accent: 'brand', theme: 'light' });
    for (const f of Object.keys(manifest(adopted.at).files)) expect(has(adopted.at, f), f).toBe(true);
    expect(adopted.dry.out).toContain('summary: 0 conflicts');
  });
  it('is told the one line its own layout needs', () => {
    expect(adopted.out).toContain("import { face } from '@meridian/styles/face';");
  });
});

describe('files of the team’s own under the names a brand’s would take', () => {
  it('stop adopt before it writes anything', () => {
    expect(guarded.refused.code).toBe(1);
    expect(guarded.refused.out).toMatch(/nothing was written:\s+tokens\/accent\.brand\.tokens\.json\s+src\/styles\/fonts\/Figtree\.woff2/);
    expect(guarded.left).toEqual([]);
  });
  it('stop brand --look too, and a file of tokens the look never offered stays', () => {
    expect(guarded.branded.code).toBe(1);
    expect(guarded.branded.out).toContain('src/styles/fonts/Figtree.woff2');
    expect([guarded.font, guarded.accent]).toEqual(['the team’s own', '{"team":1}']);
  });
});
it('knows its copy of the brand in a clone whose lines end in CRLF', () => { expect(cloned.out).not.toMatch(/was edited/); expect(cloned.code).toBe(0); });
it('lays the same copy of a brand whose folder was written on Windows', () => { expect(laid[0]).toBe(laid[1]); });

describe('brand --look', () => {
  it('makes of a project what create makes with the same brand, and records the same bytes', () => {
    expect(turned.first.files).toEqual(manifest(worn.at).files);
    expect(turned.copy).toEqual(copies(worn.at));
  });
  it('puts the next copy in and takes the last one out', () => {
    expect(turned.secondCopy).toHaveLength(1);
    expect(turned.secondCopy[0]).toMatch(/^basalt-/);
    expect(turned.second.brand.look).toBe(`.meridian/brand/${turned.secondCopy[0]}`);
  });
  it('puts every file back where a write fails, the copies of both brands among them', () => {
    expect(spoiled.stopped.code).toBe(1);
    expect(spoiled.stopped.out).toMatch(/a write failed \(.*\); every file was put back\. Nothing was changed/);
    expect(spoiled.left).toEqual(spoiled.before);
    expect(copies(spoiled.at)).toHaveLength(1);
  });
  it('ours gives Meridian’s own look back, with every file the release ships for it', () => {
    expect(turned.backConfig).toEqual(turned.oursConfig);
    expect(turned.backManifest).toEqual(turned.ours);
    expect(turned.backFiles).toEqual(turned.files);
    expect(turned.back.out).toMatch(/look=ours/);
    expect(turned.ours.brand).toEqual({ name: 'Acme', look: 'ours' });
  });
});

describe('scripts/learn/check.ts', () => {
  it('says no fault, what an older list lacks and what fills it, or every fault', () => {
    expect(report(gadget)).toEqual({ finished: true, lines: ['no fault'] });
    const list = readList(), newer: NameList = { version: list.version + 1, names: list.names.map((x) => (x.name === 'link' ? { ...x, since: list.version + 1 } : x)) };
    expect(report(elder, newer)).toMatchObject({ finished: true, lines: ['no fault', '1 name of the look is newer than this brand, filled by rule:', expect.stringMatching(/^ {2}link: light .*, dark .* \(.*\)$/)] });
    expect(report(elder)).toEqual({ finished: false, lines: ['light link: is not set', 'dark link: is not set'] });
  });
});
