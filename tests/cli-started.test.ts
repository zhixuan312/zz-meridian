// @vitest-environment node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { sha256 } from '../cli/src/files.ts';
import { abort, resume, start, type Context, type Release } from '../cli/src/session.ts';
import { classifyStarted } from '../cli/src/started.ts';
import { parseJournal } from '../cli/src/update-session.ts';

const tmp: string[] = [];
afterEach(() => { for (const d of tmp.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });
const mk = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-started-')); tmp.push(d); return d; };
const put = (root: string, files: Record<string, string>) => {
  for (const [p, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), c); }
};
const read = (root: string, p: string) => fs.readFileSync(path.join(root, p), 'utf8');
const has = (root: string, p: string) => fs.existsSync(path.join(root, p));
const git = (root: string, ...a: string[]) => execFileSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...a], { cwd: root, encoding: 'utf8' });
const session = (root: string, version = '0.44.0') => path.join(root, '.meridian/update', version);
const state = (root: string, version = '0.44.0') => parseJournal(read(session(root, version), 'state.json'));
const manifest = (root: string) => JSON.parse(read(root, '.meridian/manifest.json')) as { version: string; route: string; brand: Record<string, string>; files: Record<string, string> };

function release(version: string, files: Record<string, string>): Release {
  const tree = mk();
  put(tree, files);
  return { version, payload: Object.keys(files).sort(), tree, hashes: new Map(Object.entries(files).map(([p, c]) => [p, sha256(c)])), agents: null, changelog: '', pkg: {} };
}

const OLD_LAYOUT = "export const metadata = { title: 'Acme' };\n";
const NEW_LAYOUT = "import { startupImages } from '@/lib/launch';\nexport const metadata = { appleWebApp: { startupImage: startupImages() }, other: { 'apple-mobile-web-app-capable': 'yes' } };\n";
const OLD_EMBED = 'export default function Embed() { return null; }\n';
const NEW_EMBED = 'export default function Embed() { return <div>new</div>; }\n';
const LAUNCH_ROUTE = 'export const runtime = "nodejs";\n';
const OFFLINE = {
  'app/manifest.ts': 'export default function manifest() { return {}; }\n',
  'app/icons/[icon]/route.tsx': 'export const runtime = "nodejs";\n',
  'app/offline/page.tsx': 'export default function Page() { return null; }\n',
  'app/offline/kept-list.tsx': 'export function KeptList() { return null; }\n',
  'app/offline/try-again.tsx': 'export function TryAgain() { return null; }\n',
};
const OLD = {
  'app/embed/layout.tsx': OLD_EMBED,
  'app/layout.tsx': OLD_LAYOUT,
  ...OFFLINE,
};
const NEW = {
  'app/embed/layout.tsx': NEW_EMBED,
  'app/layout.tsx': NEW_LAYOUT,
  'app/launch/[image]/route.tsx': LAUNCH_ROUTE,
  ...OFFLINE,
};
const NEWER = {
  ...NEW,
  'app/layout.tsx': NEW_LAYOUT.replace("title: 'Acme'", "title: 'Acme next'").replace("{ appleWebApp", "{ title: 'Acme next', appleWebApp"),
  'app/embed/layout.tsx': NEW_EMBED.replace('new', 'newer'),
};

/** A project `create` made: its manifest names no started file, and its disk holds what the recorded release wrote. */
function created(version: string, disk: Record<string, string>, brand: Record<string, string> = { name: 'Acme', hex: '#123456', logo: '/logo.svg' }, extra: Record<string, string> = {}) {
  const root = mk();
  put(root, {
    ...disk,
    'package.json': '{\n  "name": "team-app"\n}\n',
    'tsconfig.json': '{\n  "compilerOptions": { "incremental": true, "paths": { "@/*": ["./src/*"] } }\n}\n',
    '.gitignore': 'node_modules\n.env.local\n',
    '.meridian/manifest.json': `${JSON.stringify({ version, route: 'create', brand, files: {} }, null, 2)}\n`,
    ...extra,
  });
  git(root, 'init', '-q');
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', `created with ${version}`);
  return root;
}

function ctx(root: string, o: { base: Release; target: Release; interruptAfter?: number; run?: Context['run'] }) {
  const lines: string[] = [];
  const c: Context = {
    root,
    version: o.target.version,
    targetIntegrity: 'sha512-test',
    source: () => o.base,
    target: () => o.target,
    run: o.run ?? (() => ({ status: 0, output: '' })),
    log: (line) => lines.push(line),
    interruptAfter: o.interruptAfter,
  };
  return { c, lines };
}

const OPTS = { dryRun: false, allowDirty: true, install: true, verbose: false };
const MERGE = (root: string, version = '0.44.0') => read(root, `.meridian/history/${version}/${fs.readdirSync(path.join(root, `.meridian/history/${version}`))[0]}/MERGE.md`);

describe('classifyStarted', () => {
  const A = `sha256-${'a'.repeat(64)}` as const;
  const B = `sha256-${'b'.repeat(64)}` as const;
  const C = `sha256-${'c'.repeat(64)}` as const;
  it.each([
    [{ recorded: A, target: B, disk: A }, 'untouched', 'write'],
    [{ recorded: A, target: A, disk: A }, 'untouched', 'leave'],
    [{ recorded: A, target: B, disk: A, kept: true }, 'kept', 'leave'],
    [{ recorded: null, target: B, disk: null }, 'added', 'write'],
    [{ recorded: null, target: B, disk: B }, 'added', 'leave'],
    [{ recorded: null, target: B, disk: C }, 'kept', 'leave'],
    [{ recorded: A, target: B, disk: null }, 'team-preserved', 'leave'],
    [{ recorded: A, target: B, disk: C }, 'kept', 'leave'],
    [{ recorded: A, target: A, disk: C }, 'kept', 'leave'],
    [{ recorded: A, target: B, disk: B }, 'edited', 'leave'],
    [{ recorded: A, target: null, disk: A }, 'untouched', 'leave'],
    [{ recorded: A, target: null, disk: C }, 'team-preserved', 'leave'],
  ] as const)('%o → %s/%s', (input, disposition, action) => {
    expect(classifyStarted(input)).toEqual({ disposition, action });
  });
  it('refuses a malformed hash', () => expect(() => classifyStarted({ recorded: 'x' as never, target: B, disk: A })).toThrow());
});

describe('started files on update', () => {
  it('replaces an untouched started file, adds one the new release ships, names both, and leaves them out of the manifest', () => {
    const root = created('0.42.2', OLD);
    const { c, lines } = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW) });
    expect(start(c, OPTS)).toBe(0);
    expect(read(root, 'app/layout.tsx')).toBe(NEW_LAYOUT);
    expect(read(root, 'app/embed/layout.tsx')).toBe(NEW_EMBED);
    expect(read(root, 'app/launch/[image]/route.tsx')).toBe(LAUNCH_ROUTE);
    const m = manifest(root);
    expect(m.version).toBe('0.44.0');
    expect(Object.keys(m.files).filter((p) => p.startsWith('app/'))).toEqual([]);
    const out = lines.join('\n');
    expect(out).toMatch(/replaced\s+app\/layout\.tsx\s+with the new release's copy/);
    expect(out).toMatch(/added\s+app\/launch\/\[image\]\/route\.tsx\s+new from this release/);
    const merge = MERGE(root);
    expect(merge).toContain('replaced/write');
    expect(merge).toMatch(/replaced\s+write\s+app\/layout\.tsx/);
    expect(merge).not.toContain('migration:launch-picture');
  }, 60_000);

  it('leaves a started file the team changed when the release did not change it, silently', () => {
    const team = `${OLD_EMBED}// the team edit\n`;
    const root = created('0.42.2', { ...OLD, 'app/embed/layout.tsx': team });
    const target = { ...NEW, 'app/embed/layout.tsx': OLD_EMBED };
    const { c, lines } = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', target) });
    expect(start(c, { ...OPTS, install: false })).toBe(2);
    expect(read(root, 'app/embed/layout.tsx')).toBe(team);
    expect(state(root).operations.find((x) => x.path === 'app/embed/layout.tsx')).toMatchObject({ disposition: 'kept', action: 'leave' });
    const out = lines.join('\n');
    expect(out).toMatch(/^summary: 0 conflicts/m);
    expect(out).not.toContain('app/embed/layout.tsx');
    expect(out).not.toContain('yours; this release changed its own copy');
    const merge = read(session(root), 'MERGE.md');
    expect(merge).not.toContain('### file:app/embed/layout.tsx');
    expect(merge).not.toContain('yours; this release changed its own copy');
    expect(merge).not.toContain('## Kept started files');
    expect(has(session(root), 'base/app/embed/layout.tsx')).toBe(false);
    expect(has(session(root), 'ours/app/embed/layout.tsx')).toBe(false);
    const again = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', target) });
    expect(resume(again.c, { install: true, verbose: false })).toBe(0);
    expect(read(root, 'app/embed/layout.tsx')).toBe(team);
  }, 60_000);

  it('leaves a started file both sides changed, prints one information line, and finalizes without it', () => {
    const team = `${OLD_EMBED}// the team edit\n`;
    const root = created('0.42.2', { ...OLD, 'app/embed/layout.tsx': team });
    const { c, lines } = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW) });
    expect(start(c, { ...OPTS, install: false })).toBe(2);
    expect(read(root, 'app/embed/layout.tsx')).toBe(team);
    expect(state(root).operations.find((x) => x.path === 'app/embed/layout.tsx')).toMatchObject({ disposition: 'kept', action: 'leave' });
    const out = lines.join('\n');
    expect(out).toContain('kept  app/embed/layout.tsx  yours; this release changed its own copy');
    expect(out.match(/yours; this release changed its own copy/g)).toHaveLength(1);
    expect(out).toMatch(/^summary: 0 conflicts/m);
    const merge = read(session(root), 'MERGE.md');
    expect(merge).toContain('kept  app/embed/layout.tsx  yours; this release changed its own copy');
    expect(merge).not.toContain('### file:app/embed/layout.tsx');
    expect(has(session(root), 'base/app/embed/layout.tsx')).toBe(false);
    expect(has(session(root), 'ours/app/embed/layout.tsx')).toBe(false);
    const again = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW) });
    expect(resume(again.c, { install: true, verbose: false })).toBe(0);
    expect(read(root, 'app/embed/layout.tsx')).toBe(team);
    expect(manifest(root).version).toBe('0.44.0');
    expect(MERGE(root)).toContain('kept  app/embed/layout.tsx  yours; this release changed its own copy');
  }, 60_000);

  it('leaves the team\'s own file where the new release adds a started file, prints one information line, and finalizes without it', () => {
    const ours = '// the team already keeps a launch route here\nexport default function GET() { return null; }\n';
    const root = created('0.42.2', { ...OLD, 'app/launch/[image]/route.tsx': ours });
    const { c, lines } = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW) });
    expect(start(c, { ...OPTS, install: false })).toBe(2);
    expect(read(root, 'app/launch/[image]/route.tsx')).toBe(ours);
    expect(state(root).operations.find((x) => x.path === 'app/launch/[image]/route.tsx')).toMatchObject({ disposition: 'kept', action: 'leave' });
    const out = lines.join('\n');
    expect(out).toContain('kept  app/launch/[image]/route.tsx  yours; this release changed its own copy');
    expect(out.match(/yours; this release changed its own copy/g)).toHaveLength(1);
    expect(out).toMatch(/^summary: 0 conflicts/m);
    const merge = read(session(root), 'MERGE.md');
    expect(merge).toContain('kept  app/launch/[image]/route.tsx  yours; this release changed its own copy');
    expect(merge).not.toContain('### file:app/launch/[image]/route.tsx');
    expect(has(session(root), 'base/app/launch/[image]/route.tsx')).toBe(false);
    expect(has(session(root), 'ours/app/launch/[image]/route.tsx')).toBe(false);
    const again = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW) });
    expect(resume(again.c, { install: true, verbose: false })).toBe(0);
    expect(read(root, 'app/launch/[image]/route.tsx')).toBe(ours);
    expect(manifest(root).version).toBe('0.44.0');
    expect(MERGE(root)).toContain('kept  app/launch/[image]/route.tsx  yours; this release changed its own copy');
  }, 60_000);

  it('leaves absent a started file the team deleted, without asking or recording a keep entry', () => {
    const root = created('0.42.2', OLD);
    fs.rmSync(path.join(root, 'app/embed/layout.tsx'));
    git(root, 'add', '-A');
    git(root, 'commit', '-qm', 'the team deleted the embed layout');
    const { c, lines } = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW) });
    expect(start(c, OPTS)).toBe(0);
    expect(has(root, 'app/embed/layout.tsx')).toBe(false);
    expect(read(root, 'app/launch/[image]/route.tsx')).toBe(LAUNCH_ROUTE);
    expect(has(root, '.meridian/keep.json')).toBe(false);
    expect(MERGE(root)).not.toContain('### file:app/embed/layout.tsx');
    expect(lines.join('\n')).not.toMatch(/edited\s+app\/embed\/layout\.tsx/);
  }, 60_000);

  it('leaves a kept started file as it is and accepts its keep entry', () => {
    const root = created('0.42.2', OLD);
    const keep = [{ path: 'app/embed/layout.tsx', reason: 'Our own embed shell.' }];
    fs.writeFileSync(path.join(root, '.meridian/keep.json'), `${JSON.stringify(keep, null, 2)}\n`);
    git(root, 'add', '-A');
    git(root, 'commit', '-qm', 'keep our embed layout');
    const { c } = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW) });
    expect(start(c, OPTS)).toBe(0);
    expect(read(root, 'app/layout.tsx')).toBe(NEW_LAYOUT);
    expect(read(root, 'app/embed/layout.tsx')).toBe(OLD_EMBED);
    const archived = fs.readdirSync(path.join(root, '.meridian/history/0.44.0'))[0];
    const ops = parseJournal(read(root, `.meridian/history/0.44.0/${archived}/state.json`)).operations;
    expect(ops.find((x) => x.path === 'app/embed/layout.tsx')).toMatchObject({ disposition: 'kept', action: 'leave' });
    expect(JSON.parse(read(root, '.meridian/keep.json'))).toEqual(keep);
  }, 60_000);

  it('writes nothing under app/ in an adopted project, which still gets the launch-picture item', () => {
    const root = created('0.42.2', OLD);
    const m = manifest(root);
    fs.writeFileSync(path.join(root, '.meridian/manifest.json'), `${JSON.stringify({ ...m, route: 'adopt' }, null, 2)}\n`);
    git(root, 'add', '-A');
    git(root, 'commit', '-qm', 'adopted');
    const { c } = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW) });
    expect(start(c, { ...OPTS, install: false })).toBe(2);
    expect(read(root, 'app/layout.tsx')).toBe(OLD_LAYOUT);
    expect(has(root, 'app/launch/[image]/route.tsx')).toBe(false);
    expect(read(session(root), 'MERGE.md')).toContain('### migration:launch-picture');
  }, 60_000);

  it('writes no started file under app/ when the project keeps its app under src/app, and launch-picture asks as today', () => {
    const root = created('0.42.2', {
      'src/app/layout.tsx': OLD_LAYOUT,
      'src/app/page.tsx': 'export default function Page() { return null; }\n',
    });
    const { c, lines } = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW) });
    expect(start(c, { ...OPTS, install: false })).toBe(2);
    expect(has(root, 'app')).toBe(false);
    expect(has(root, 'app/layout.tsx')).toBe(false);
    expect(has(root, 'app/launch/[image]/route.tsx')).toBe(false);
    expect(read(root, 'src/app/layout.tsx')).toBe(OLD_LAYOUT);
    expect(state(root).operations.filter((x) => x.path.startsWith('app/'))).toEqual([]);
    expect(lines.join('\n')).not.toMatch(/^(?:replaced|added)\s+app\//m);
    const merge = read(session(root), 'MERGE.md');
    const launch = merge.match(/^### migration:launch-picture\n([\s\S]*?)(?=\n### |\n## |(?![\s\S]))/m)?.[0] ?? '';
    expect(launch).toContain('src/app/layout.tsx');
    expect(launch).toContain('src/app/launch/[image]/route.tsx');
  }, 60_000);

  it('replaces untouched started files on two updates in a row', () => {
    const root = created('0.42.2', OLD);
    expect(start(ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW) }).c, OPTS)).toBe(0);
    expect(read(root, 'app/layout.tsx')).toBe(NEW_LAYOUT);
    expect(manifest(root).version).toBe('0.44.0');
    const second = ctx(root, { base: release('0.44.0', NEW), target: release('0.46.0', NEWER) });
    expect(start(second.c, OPTS)).toBe(0);
    expect(read(root, 'app/layout.tsx')).toBe(NEWER['app/layout.tsx']);
    expect(read(root, 'app/embed/layout.tsx')).toBe(NEWER['app/embed/layout.tsx']);
    expect(manifest(root).version).toBe('0.46.0');
    expect(Object.keys(manifest(root).files).filter((p) => p.startsWith('app/'))).toEqual([]);
  }, 60_000);

  it('aborts a started file write and an added started file like any other write', () => {
    const root = created('0.42.2', OLD);
    const { c } = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW) });
    expect(start(c, { ...OPTS, install: false })).toBe(2);
    expect(read(root, 'app/layout.tsx')).toBe(NEW_LAYOUT);
    expect(has(root, 'app/launch/[image]/route.tsx')).toBe(true);
    expect(abort(ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW) }).c)).toBe(0);
    expect(read(root, 'app/layout.tsx')).toBe(OLD_LAYOUT);
    expect(read(root, 'app/embed/layout.tsx')).toBe(OLD_EMBED);
    expect(has(root, 'app/launch/[image]/route.tsx')).toBe(false);
    expect(manifest(root).version).toBe('0.42.2');
    expect(has(root, session(root))).toBe(false);
  }, 60_000);

  it('resumes an interrupted apply of started files and finishes them', () => {
    const root = created('0.42.2', OLD);
    const first = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW), interruptAfter: 1 });
    expect(start(first.c, OPTS)).toBe(1);
    expect(state(root).operations.filter((x) => x.applied)).toHaveLength(1);
    expect(read(root, 'app/embed/layout.tsx')).toBe(NEW_EMBED);
    expect(read(root, 'app/layout.tsx')).toBe(OLD_LAYOUT);
    const again = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW) });
    expect(resume(again.c, { install: true, verbose: false })).toBe(0);
    expect(read(root, 'app/layout.tsx')).toBe(NEW_LAYOUT);
    expect(read(root, 'app/embed/layout.tsx')).toBe(NEW_EMBED);
    expect(read(root, 'app/launch/[image]/route.tsx')).toBe(LAUNCH_ROUTE);
    expect(manifest(root).version).toBe('0.44.0');
  }, 60_000);

  it('leaves the changed layout byte for byte and names it in launch-picture, while adding the untouched route', () => {
    const team = `${OLD_LAYOUT}// the team keeps its own launch settings\n`;
    const root = created('0.42.2', { ...OLD, 'app/layout.tsx': team });
    const { c, lines } = ctx(root, { base: release('0.42.2', OLD), target: release('0.44.0', NEW) });
    expect(start(c, { ...OPTS, install: false })).toBe(2);
    expect(read(root, 'app/layout.tsx')).toBe(team);
    expect(read(root, 'app/launch/[image]/route.tsx')).toBe(LAUNCH_ROUTE);
    expect(state(root).operations.find((x) => x.path === 'app/layout.tsx')).toMatchObject({ disposition: 'kept', action: 'leave' });
    expect(lines.join('\n')).toContain('kept  app/layout.tsx  yours; this release changed its own copy');
    const merge = read(session(root), 'MERGE.md');
    expect(merge).not.toContain('### file:app/layout.tsx');
    expect(merge).toContain('kept  app/layout.tsx  yours; this release changed its own copy');
    const launch = merge.match(/^### migration:launch-picture\n([\s\S]*?)(?=\n### |\n## |(?![\s\S]))/m)?.[0] ?? '';
    expect(launch).toContain('Paths: `app/layout.tsx`');
    expect(launch).not.toMatch(/Paths:.*app\/launch/);
  }, 60_000);

  it('judges tab-icon-logo on the replaced icon, and names the icon when the team changed it', () => {
    const oldIcon = "import { accentColours } from '@/lib/app-icon';\nexport default function Icon() { return accentColours; }\n";
    const newIcon = "import { accentColours, projectLogo } from '@/lib/app-icon';\nexport default function Icon() { return projectLogo() ?? accentColours; }\n";
    const files = (icon: string, layout: string) => ({ ...OLD, 'app/icon.ts': icon, 'app/layout.tsx': layout, 'app/launch/[image]/route.tsx': LAUNCH_ROUTE });
    const target = { ...NEW, 'app/icon.ts': newIcon };

    const untouched = created('0.42.2', files(oldIcon, OLD_LAYOUT));
    expect(start(ctx(untouched, { base: release('0.42.2', files(oldIcon, OLD_LAYOUT)), target: release('0.44.0', target) }).c, OPTS)).toBe(0);
    expect(read(untouched, 'app/icon.ts')).toBe(newIcon);
    expect(MERGE(untouched)).not.toContain('migration:tab-icon-logo');

    const teamIcon = `${oldIcon}// the team edit\n`;
    const changed = created('0.42.2', files(teamIcon, OLD_LAYOUT));
    const run = ctx(changed, { base: release('0.42.2', files(oldIcon, OLD_LAYOUT)), target: release('0.44.0', target) });
    expect(start(run.c, { ...OPTS, install: false })).toBe(2);
    expect(read(changed, 'app/icon.ts')).toBe(teamIcon);
    expect(state(changed).operations.find((x) => x.path === 'app/icon.ts')).toMatchObject({ disposition: 'kept', action: 'leave' });
    expect(run.lines.join('\n')).toContain('kept  app/icon.ts  yours; this release changed its own copy');
    const merge = read(session(changed), 'MERGE.md');
    expect(merge).not.toContain('### file:app/icon.ts');
    expect(merge).toContain('kept  app/icon.ts  yours; this release changed its own copy');
    const tab = merge.match(/^### migration:tab-icon-logo\n([\s\S]*?)(?=\n### |\n## |(?![\s\S]))/m)?.[0] ?? '';
    expect(tab).toContain('`app/icon.ts`');
  }, 60_000);

  it('judges offline-install on the offline files the update has just added', () => {
    const old = { 'app/layout.tsx': OLD_LAYOUT, 'app/embed/layout.tsx': OLD_EMBED };
    const root = created('0.41.0', old);
    const { c } = ctx(root, { base: release('0.41.0', old), target: release('0.44.0', NEW) });
    expect(start(c, OPTS)).toBe(0);
    for (const rel of ['app/manifest.ts', 'app/icons/[icon]/route.tsx', 'app/offline/page.tsx', 'app/offline/kept-list.tsx', 'app/offline/try-again.tsx']) expect(read(root, rel), rel).toBe(NEW[rel as keyof typeof NEW]);
    expect(MERGE(root)).not.toContain('migration:offline-install');
    expect(MERGE(root)).not.toContain('migration:launch-picture');
  }, 60_000);

  it('replaces started files with the project\'s own colour and logo, judged on the new bytes', () => {
    const hex = '#A1B2C3';
    const oldLayout = `export const metadata = { title: 'Acme ${hex}' };\n`;
    const newLayout = `import { startupImages } from '@/lib/launch';\nexport const metadata = { title: 'Acme ${hex}', appleWebApp: { startupImage: startupImages() }, other: { 'apple-mobile-web-app-capable': 'yes' } };\n`;
    const oldIcon = "import { accentColours } from '@/lib/app-icon';\nexport default function Icon() { return accentColours; }\n";
    const newIcon = `import { accentColours, projectLogo } from '@/lib/app-icon';\nexport default function Icon() { return projectLogo() ?? accentColours; }\n`;
    const old = { ...OLD, 'app/layout.tsx': oldLayout, 'app/icon.ts': oldIcon };
    const target = { ...NEW, 'app/layout.tsx': newLayout, 'app/icon.ts': newIcon };
    const brand = { name: 'Acme', hex, logo: '/our-logo.svg' };
    const root = created('0.42.2', old, brand);
    const { c } = ctx(root, { base: release('0.42.2', old), target: release('0.44.0', target) });
    expect(start(c, OPTS)).toBe(0);
    expect(read(root, 'app/layout.tsx')).toBe(newLayout);
    expect(read(root, 'app/icon.ts')).toBe(newIcon);
    expect(manifest(root).brand).toEqual({ ...brand, look: 'ours' });
    expect(MERGE(root)).not.toContain('migration:tab-icon-logo');
    expect(MERGE(root)).not.toContain('migration:launch-picture');
  }, 60_000);

  it('leaves the project untouched on a dry-run, even when managed files and the manifest are planned', () => {
    const managed = 'src/components/ui/x/index.tsx';
    const old = { ...OLD, [managed]: 'export const x = 1;\n' };
    const target = { ...NEW, [managed]: 'export const x = 2;\n' };
    const root = created('0.42.2', old);
    const manifestText = `${JSON.stringify({ ...manifest(root), files: { [managed]: sha256(old[managed]) } }, null, 2)}\n`;
    fs.writeFileSync(path.join(root, '.meridian/manifest.json'), manifestText);
    git(root, 'add', '-A');
    git(root, 'commit', '-qm', 'record the managed file');
    const { c } = ctx(root, { base: release('0.42.2', old), target: release('0.44.0', target) });
    expect(start(c, { dryRun: true, allowDirty: false, install: false, verbose: false })).toBe(0);
    expect(read(root, '.meridian/manifest.json')).toBe(manifestText);
    expect(read(root, '.meridian/manifest.json')).not.toContain(sha256(target[managed]));
    expect(read(root, managed)).toBe(old[managed]);
    expect(read(root, 'app/layout.tsx')).toBe(OLD_LAYOUT);
    expect(has(root, 'app/launch/[image]/route.tsx')).toBe(false);
  }, 60_000);

  it('replaces a started file whose only difference is how it names the same import', () => {
    const oldLayout = `import { startupImages } from '@/lib/launch';\nexport const metadata = { appleWebApp: { startupImage: startupImages() }, other: { 'apple-mobile-web-app-capable': 'yes' } };\n`;
    const diskLayout = `import { startupImages } from '../src/lib/launch';\nexport const metadata = { appleWebApp: { startupImage: startupImages() }, other: { 'apple-mobile-web-app-capable': 'yes' } };\n`;
    const newLayout = `${oldLayout.replace('startupImages()', 'startupImages({ all: true })')}`;
    const old = { ...OLD, 'app/layout.tsx': oldLayout };
    const target = { ...NEW, 'app/layout.tsx': newLayout };
    const root = created('0.42.2', { ...old, 'app/layout.tsx': diskLayout });
    const { c } = ctx(root, { base: release('0.42.2', old), target: release('0.44.0', target) });
    expect(start(c, { ...OPTS, install: false })).toBe(2);
    expect(state(root).operations.find((x) => x.path === 'app/layout.tsx')).toMatchObject({ disposition: 'untouched', action: 'write' });
    expect(read(root, 'app/layout.tsx')).toBe(newLayout);
  }, 60_000);
});
