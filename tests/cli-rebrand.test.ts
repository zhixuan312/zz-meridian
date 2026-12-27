// @vitest-environment node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VERSION, sha256, type BrandDefaults } from '../cli/src/files.ts';
import { brandCommand, brandStatus, mergeBrand, rebrand, type RebrandContext } from '../cli/src/rebrand.ts';

const tmp: string[] = [];
afterEach(() => { for (const d of tmp.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });
const mk = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-rebrand-')); tmp.push(d); return d; };
const put = (root: string, files: Record<string, string>) => {
  for (const [p, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), c); }
};
const git = (root: string, ...a: string[]) => execFileSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...a], { cwd: root, encoding: 'utf8' });
const walk = (dir: string, rel = ''): string[] => fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => {
  const p = rel ? `${rel}/${e.name}` : e.name;
  return e.name === '.git' ? [] : e.isDirectory() ? walk(dir, p) : [p];
});
const snapshot = (root: string) => Object.fromEntries(walk(root).map((p) => [p, fs.readFileSync(path.join(root, p), 'utf8')]));

/** What a replay of this release writes for a brand: the accent decides the resolver and the stylesheet; hex adds a preset file. */
function files(brand: Record<string, string>): Record<string, string> {
  const accent = brand.hex ? 'brand' : brand.accent ?? 'meridian';
  return {
    'tokens/zz-meridian.resolver.json': `{"default":"${accent}"}\n`,
    'src/styles/tokens.css': `--accent: ${accent};\n`,
    ...(brand.hex ? { 'tokens/accent.brand.tokens.json': `{"hex":"${brand.hex}"}\n` } : {}),
    'src/components/ui/a/index.tsx': 'export const a = 1;\n',
  };
}
const replay = (brand: Record<string, string>) => {
  const tree = mk();
  const f = files(brand);
  put(tree, f);
  return { tree, hashes: new Map(Object.entries(f).map(([p, c]) => [p, sha256(c)])), payload: ['tokens/zz-meridian.resolver.json', 'src/styles/tokens.css', 'src/components/ui/a/index.tsx'] };
};
const OLD = { name: 'Acme', accent: 'meridian' };

function project(o: { disk?: Record<string, string>; recorded?: Record<string, string> } = {}) {
  const root = mk();
  const f = files(OLD);
  const recorded = { ...Object.fromEntries(Object.entries(f).map(([p, c]) => [p, sha256(c)])), ...o.recorded };
  put(root, {
    ...f, 'src/components/ui/a/index.tsx': 'export const a = 2; // our edit\n', 'src/app.config.ts': "export const app = { name: 'Acme' };\n",
    '.meridian/manifest.json': JSON.stringify({ version: '0.5.0', route: 'adopt', brand: OLD, files: recorded }, null, 2) + '\n',
    ...o.disk,
  });
  git(root, 'init', '-q');
  git(root, 'add', '-A');
  git(root, 'commit', '-qm', 'the team project');
  return root;
}
function ctx(root: string, over: Partial<RebrandContext> = {}): RebrandContext {
  return {
    root, version: '0.5.0', replay,
    brandConfig: (text, change) => { if (text.includes('UNSUPPORTED')) throw new Error('src/app.config.ts has no accent'); return `${text}// rebranded ${JSON.stringify(change)}\n`; },
    log: () => {}, ...over,
  };
}
const manifest = (root: string) => JSON.parse(fs.readFileSync(path.join(root, '.meridian/manifest.json'), 'utf8'));

describe('mergeBrand', () => {
  it('replaces the whole accent choice and keeps the rest', () => {
    expect(mergeBrand({ name: 'Acme', accent: 'azurite' }, { hex: '#2E6BE4' })).toEqual({ look: 'ours', name: 'Acme', hex: '#2E6BE4' });
    expect(mergeBrand({ name: 'Acme', hex: '#111111' }, { accent: 'azurite' })).toEqual({ look: 'ours', name: 'Acme', accent: 'azurite' });
    expect(mergeBrand({ name: 'Acme', theme: 'dark' }, { name: 'Beta' })).toEqual({ look: 'ours', name: 'Beta', theme: 'dark' });
  });
  it('lets a brand say the accent, the theme and an icon’s ground, unless a flag says them beside it; what was given as a file stays', () => {
    const look = '.meridian/brand/acme-0123456789ab', recorded = { name: 'Acme', theme: 'dark', hex: '#111111', logo: '/logo.svg', 'icon-ground': '#222222' };
    expect(mergeBrand(recorded, { look })).toEqual({ name: 'Acme', logo: '/logo.svg', look });
    expect(mergeBrand(recorded, { look, theme: 'light', accent: 'ink' })).toEqual({ name: 'Acme', theme: 'light', accent: 'ink', logo: '/logo.svg', look });
    expect(mergeBrand({ ...recorded, icon: '/app-icon.svg' }, { look })).toEqual({ name: 'Acme', logo: '/logo.svg', icon: '/app-icon.svg', 'icon-ground': '#222222', look });
    expect(mergeBrand({ ...recorded, look }, { look: 'ours' })).toEqual({ ...recorded, look: 'ours' });
  });
});

describe('rebrand', () => {
  it('reports failed rollback paths and still restores the other changed files', () => {
    const root = project();
    const before = snapshot(root);
    const said: string[] = [];
    const rename = fs.renameSync;
    let failedWrite = false;
    const spy = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      if (to === path.join(root, '.meridian/manifest.json') && !failedWrite) {
        failedWrite = true;
        throw new Error('manifest write refused');
      }
      if (failedWrite && to === path.join(root, 'src/styles/tokens.css')) throw new Error('stylesheet restore refused');
      return rename(from, to);
    });
    try {
      expect(rebrand(ctx(root, { log: (line) => said.push(line) }), { hex: '#2E6BE4' }, { allowDirty: false })).toBe(1);
    } finally { spy.mockRestore(); }
    expect(said.join('\n')).toContain('src/styles/tokens.css');
    expect(said.join('\n')).toContain('stylesheet restore refused');
    expect(said.join('\n')).not.toContain('Nothing was changed');
    const after = snapshot(root);
    expect(after['src/styles/tokens.css']).not.toBe(before['src/styles/tokens.css']);
    delete after['src/styles/tokens.css'];
    delete before['src/styles/tokens.css'];
    expect(after).toEqual(before);
  });
  it('rewrites the brand outputs and records the brand and its baseline together', () => {
    const root = project();
    expect(rebrand(ctx(root), { hex: '#2E6BE4' }, { allowDirty: false })).toBe(0);
    const m = manifest(root);
    const next = files({ name: 'Acme', hex: '#2E6BE4' });
    expect(m.brand).toEqual({ name: 'Acme', hex: '#2E6BE4', look: 'ours' });
    for (const p of ['tokens/zz-meridian.resolver.json', 'src/styles/tokens.css', 'tokens/accent.brand.tokens.json']) {
      expect(m.files[p], p).toBe(sha256(next[p]));
      expect(fs.readFileSync(path.join(root, p), 'utf8'), p).toBe(next[p]);
    }
    expect(m.files['src/components/ui/a/index.tsx']).toBe(sha256('export const a = 1;\n'));
    expect(fs.readFileSync(path.join(root, 'src/components/ui/a/index.tsx'), 'utf8')).toBe('export const a = 2; // our edit\n');
    expect(fs.readFileSync(path.join(root, 'src/app.config.ts'), 'utf8')).toContain('rebranded');
  });
  it.each([
    ['an edited brand output', { disk: { 'src/styles/tokens.css': '--accent: ours;\n' } }, {}],
    ['an app configuration branding cannot read', { disk: { 'src/app.config.ts': '// UNSUPPORTED\n' } }, {}],
    ['a pending update', { disk: { '.meridian/update/0.5.1/state.json': '{}' } }, {}],
    ['a version other than the manifest\'s', {}, { version: '0.5.1' }],
    ['a manifest the replay does not reproduce', { recorded: { 'src/styles/tokens.css': sha256('something else') } }, {}],
  ] as const)('refuses %s and changes nothing', (_name, o, over) => {
    const root = project(o as never);
    const before = snapshot(root);
    expect(rebrand(ctx(root, over as Partial<RebrandContext>), { hex: '#2E6BE4' }, { allowDirty: false })).toBe(1);
    expect(snapshot(root)).toEqual(before);
  });
  it('does nothing when the brand is already the one asked for', () => {
    const root = project();
    const before = snapshot(root);
    expect(rebrand(ctx(root), { accent: 'meridian' }, { allowDirty: false })).toBe(0);
    expect(snapshot(root)).toEqual(before);
  });
});

/**
 * `adopt` and `create` read the brand flags through `effectiveBrand` and answer what it throws with their own refusal
 * (`adopt.ts:153`, `create.ts:19`). `brand` did not, so a value the branding script refuses left the command as an
 * uncaught Error — a stack trace where the other two print a sentence.
 */
describe('brand with a flag it cannot use', () => {
  it('reports the flag in the command\'s own voice, and touches nothing', () => {
    const root = mk();
    put(root, { 'src/app.config.ts': "name: 'Acme'\n" });
    const before = snapshot(root);
    const said: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((l: unknown) => void said.push(String(l)));
    let code: number | undefined;
    try { code = brandCommand({ root, flags: { theme: 'purple' }, allowDirty: false }); } finally { spy.mockRestore(); }
    expect(code).toBe(1);
    expect(said.join('\n')).toMatch(/zz-meridian brand: --theme must be dark or light/);
    expect(snapshot(root)).toEqual(before);
  });
});


describe('brand with no flag and the copied logo and icon', () => {
  const SVG_LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"><rect width="24" height="12" fill="#E4572E"/></svg>\n';
  const SVG_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#10131c"/></svg>\n';
  const asset = (name: string, content: string) => {
    const d = mk();
    const p = path.join(d, name);
    fs.writeFileSync(p, content);
    return p;
  };
  const status = (root: string) => {
    const lines: string[] = [];
    expect(brandStatus(root, (line) => lines.push(line))).toBe(0);
    return lines.join('\n');
  };

  it('prints the default brand for a fresh config and needs no manifest or clean tree', () => {
    const root = mk();
    put(root, { 'src/app.config.ts': "export const app = {\n  name: 'Acme Ops',\n  accent: 'meridian' as const,\n};\n", 'dirty.txt': 'uncommitted\n' });
    const lines: string[] = [];
    const spy = vi.spyOn(console, 'log').mockImplementation((l: unknown) => void lines.push(String(l)));
    let code: number | undefined;
    try { code = brandCommand({ root, flags: {}, allowDirty: false }); } finally { spy.mockRestore(); }
    expect(code).toBe(0);
    const text = lines.join('\n');
    expect(text).toMatch(/^name: Acme Ops\n {2}change with: --name/m);
    expect(text).toMatch(/^colour: meridian\n {2}change with: --accent /m);
    expect(text).toMatch(/^logo: unset \(the default mark is used\)\n {2}change with: --logo <path to an SVG>/m);
    expect(text).toMatch(/^icon: unset \(drawn from the default mark\)\n {2}change with: --icon <path to a square SVG>/m);
    expect(text).toMatch(/^icon ground: unset \(the accent colour is used\)\n {2}change with: --icon-ground <CSS colour>/m);
    expect(text).toMatch(/^theme: unset \(the system theme is used\)\n {2}change with: --theme dark\|light/m);
  });

  it('prints a fully branded config, reading a custom colour from the manifest', () => {
    const root = mk();
    put(root, {
      'src/app.config.ts': "export const app = {\n  name: 'Acme Ops',\n  accent: 'brand' as const,\n  theme: 'dark',\n  logo: '/logo.svg',\n  icon: '/app-icon.svg',\n  iconGround: '#10131c',\n};\n",
      '.meridian/manifest.json': JSON.stringify({ version: '0.5.0', route: 'create', brand: { name: 'Acme Ops', hex: '#2E6BE4' }, files: {} }, null, 2) + '\n',
    });
    const text = status(root);
    expect(text).toMatch(/^colour: #2E6BE4\n {2}change with: --hex '#2E6BE4'/m);
    expect(text).toMatch(/^logo: \/logo\.svg\n {2}change with: --logo/m);
    expect(text).toMatch(/^icon: \/app-icon\.svg\n {2}change with: --icon/m);
    expect(text).toMatch(/^icon ground: #10131c\n {2}change with: --icon-ground/m);
    expect(text).toMatch(/^theme: dark\n {2}change with: --theme/m);
  });

  it('reads a config edited by hand, with no manifest, and says what an unset icon uses', () => {
    const root = mk();
    put(root, { 'src/app.config.ts': 'export const app = {\n  name: "Hand Co",\n  accent: \'azurite\' as const,\n  logo: "/brand/logo.svg",\n  iconGround: "#222222",\n};\n' });
    const text = status(root);
    expect(text).toContain('name: Hand Co');
    expect(text).toContain('colour: azurite');
    expect(text).toContain('logo: /brand/logo.svg');
    expect(text).toMatch(/icon: unset \(drawn from the logo\)/);
    expect(text).toContain('icon ground: #222222');
    expect(text).toMatch(/theme: unset \(the system theme is used\)/);
  });

  it('refuses a missing logo from the command in one sentence and changes nothing', () => {
    const root = mk();
    put(root, {
      'src/app.config.ts': "export const app = { name: 'Acme' };\n",
      '.meridian/manifest.json': JSON.stringify({ version: VERSION, route: 'adopt', brand: OLD, files: {} }, null, 2) + '\n',
    });
    const before = snapshot(root);
    const said: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((l: unknown) => void said.push(String(l)));
    let code: number | undefined;
    try { code = brandCommand({ root, flags: { logo: 'missing.svg' }, allowDirty: true }); } finally { spy.mockRestore(); }
    expect(code).toBe(1);
    expect(said.join('\n')).toBe('zz-meridian brand: --logo "missing.svg" does not exist');
    expect(snapshot(root)).toEqual(before);
  });

  it('copies the logo and icon into public/ and records only project paths in the manifest', () => {
    const root = project({ disk: { 'src/app.config.ts': "export const app = { name: 'Acme', iconGround: '#10131c' };\n" } });
    const logo = asset('logo.svg', SVG_LOGO);
    const icon = asset('icon.svg', SVG_ICON);
    let seen: Record<string, string> | undefined;
    const said: string[] = [];
    const r = rebrand(ctx(root, { brandConfig: (text, change) => { seen = change; return `${text}// branded\n`; }, log: (l) => said.push(l) }), { logo, icon, 'icon-ground': '#10131c' }, { allowDirty: false });
    expect(r).toBe(0);
    expect(fs.readFileSync(path.join(root, 'public/logo.svg'), 'utf8')).toBe(SVG_LOGO);
    expect(fs.readFileSync(path.join(root, 'public/app-icon.svg'), 'utf8')).toBe(SVG_ICON);
    expect(seen?.logo).toBe(logo);
    expect(seen?.icon).toBe(icon);
    const m = manifest(root);
    expect(m.brand).toEqual({ name: 'Acme', accent: 'meridian', logo: '/logo.svg', icon: '/app-icon.svg', 'icon-ground': '#10131c', look: 'ours' });
    expect(Object.keys(m.files).filter((p) => p.startsWith('public/'))).toEqual([]);
    expect(JSON.stringify(m)).not.toContain(logo);
    expect(said.join('\n')).toContain('added public/logo.svg');
    expect(said.join('\n')).toContain('added public/app-icon.svg');
  });

  it('keeps the project iconGround when --icon is given without it', () => {
    const root = project({ disk: { 'src/app.config.ts': "export const app = {\n  name: 'Acme',\n  iconGround: '#10131c',\n};\n" } });
    const icon = asset('icon.svg', SVG_ICON);
    expect(rebrand(ctx(root, { brandConfig: (text) => `${text}// branded\n` }), { icon }, { allowDirty: false })).toBe(0);
    expect(manifest(root).brand['icon-ground']).toBe('#10131c');
    expect(fs.readFileSync(path.join(root, 'public/app-icon.svg'), 'utf8')).toBe(SVG_ICON);
  });

  it('refuses a bad asset or an icon with no ground before touching the tree', () => {
    const root = project();
    const before = snapshot(root);
    const icon = asset('icon.svg', SVG_ICON);
    const wide = asset('wide.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><rect width="64" height="32"/></svg>\n');
    const txt = asset('text.svg', 'not an svg');
    const cases: [Record<string, string>, RegExp][] = [
      [{ logo: path.join(root, 'missing.svg') }, /--logo .* does not exist/],
      [{ logo: txt }, /--logo .* is not an SVG/],
      [{ icon: wide, 'icon-ground': '#10131c' }, /--icon .* is not a square SVG/],
      [{ icon }, /--icon needs --icon-ground, the CSS colour the icon is drawn on/],
    ];
    for (const [change, message] of cases) {
      const said: string[] = [];
      expect(rebrand(ctx(root, { log: (l) => said.push(l) }), change, { allowDirty: false })).toBe(1);
      expect(said.join('\n')).toMatch(message);
      expect(snapshot(root)).toEqual(before);
    }
  });

  it('puts copied logo and icon back, or removes them with an empty public/, when a later write fails', () => {
    for (const existing of [null, SVG_ICON]) {
      const root = project(existing ? { disk: { 'public/logo.svg': existing } } : {});
      const before = snapshot(root);
      const logo = asset('logo.svg', SVG_LOGO);
      const icon = asset('icon.svg', SVG_ICON);
      const rename = fs.renameSync;
      let failed = false;
      const spy = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
        if (!failed && to === path.join(root, '.meridian/manifest.json')) { failed = true; throw new Error('manifest write refused'); }
        return rename(from, to);
      });
      try {
        expect(rebrand(ctx(root), { logo, icon, 'icon-ground': '#10131c' }, { allowDirty: false })).toBe(1);
      } finally { spy.mockRestore(); }
      expect(snapshot(root)).toEqual(before);
      if (!existing) expect(fs.existsSync(path.join(root, 'public'))).toBe(false);
    }
  });

  it('keeps the recorded logo and icon when another part of the brand changes', () => {
    const root = project({
      disk: {
        'public/logo.svg': SVG_LOGO,
        'public/app-icon.svg': SVG_ICON,
      },
    });
    const m = manifest(root);
    m.brand = { ...m.brand, logo: '/logo.svg', icon: '/app-icon.svg', 'icon-ground': '#10131c' };
    fs.writeFileSync(path.join(root, '.meridian/manifest.json'), JSON.stringify(m, null, 2) + '\n');
    git(root, 'add', '-A'); git(root, 'commit', '-qm', 'branded');
    const calls: Record<string, string>[] = [];
    const r = rebrand(ctx(root, { replay: (brand) => { calls.push(brand); return replay(brand); } }), { name: 'Beta Co' }, { allowDirty: false });
    expect(r).toBe(0);
    expect(manifest(root).brand).toMatchObject({ name: 'Beta Co', logo: '/logo.svg', icon: '/app-icon.svg', 'icon-ground': '#10131c' });
    expect(calls.at(-1)).toMatchObject({ logo: '/logo.svg', icon: '/app-icon.svg', 'icon-ground': '#10131c' });
    expect(fs.readFileSync(path.join(root, 'public/logo.svg'), 'utf8')).toBe(SVG_LOGO);
    expect(fs.readFileSync(path.join(root, 'public/app-icon.svg'), 'utf8')).toBe(SVG_ICON);
  });
});


describe('Meridian\'s own logo and icon in a new project', () => {
  const DEFAULT_LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" fill="#666197"/></svg>\n';
  const DEFAULT_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#666197"/></svg>\n';
  const OWN_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#E4572E"/></svg>\n';
  const NEW_LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"><rect width="24" height="12" fill="#E4572E"/></svg>\n';
  const DEFAULTS: BrandDefaults = {
    logo: { path: '/logo.svg', bytes: Buffer.from(DEFAULT_LOGO) },
    icon: { path: '/app-icon.svg', bytes: Buffer.from(DEFAULT_ICON) },
  };
  const DEFAULT_CONFIG = "export const app = {\n  name: 'Acme',\n  accent: 'meridian' as const,\n  logo: '/logo.svg',\n  icon: '/app-icon.svg',\n  iconGround: '#666197',\n};\n";
  const defaultProject = (o: { icon?: string; config?: string } = {}) => project({
    disk: {
      'src/app.config.ts': o.config ?? DEFAULT_CONFIG,
      'public/logo.svg': DEFAULT_LOGO,
      'public/app-icon.svg': o.icon ?? DEFAULT_ICON,
    },
  });
  const asset = (content: string) => {
    const d = mk();
    const p = path.join(d, 'logo.svg');
    fs.writeFileSync(p, content);
    return p;
  };
  const log = () => {
    const lines: string[] = [];
    return { lines, log: (line: string) => lines.push(line) };
  };
  /** The standalone branding script's real edit: update or remove strings in the app config. */
  const editConfig = (text: string, change: Record<string, string>) => {
    let out = text;
    if (change.logo) out = out.replace(/^ {2}logo: '[^']*',\n/m, "  logo: '/logo.svg',\n");
    return out;
  };

  it('says Meridian\'s own (the default) for a logo or icon nobody has changed, with the flags that change them', () => {
    const root = defaultProject();
    const lines: string[] = [];
    expect(brandStatus(root, (line) => lines.push(line), DEFAULTS)).toBe(0);
    const text = lines.join('\n');
    expect(text).toMatch(/^logo: Meridian's own \(the default\)\n {2}change with: --logo <path to an SVG>/m);
    expect(text).toMatch(/^icon: Meridian's own \(the default\)\n {2}change with: --icon <path to a square SVG>/m);
    expect(text).toMatch(/^icon ground: #666197\n {2}change with: --icon-ground/m);
  });

  it('prints a hand-changed icon path or file as the project\'s own, not Meridian\'s default', () => {
    const own = defaultProject({ icon: OWN_ICON });
    let lines: string[] = [];
    brandStatus(own, (line) => lines.push(line), DEFAULTS);
    expect(lines.join('\n')).toMatch(/^icon: \/app-icon\.svg\n/m);
    const changedPath = defaultProject({ config: DEFAULT_CONFIG.replace("icon: '/app-icon.svg'", "icon: '/own.svg'") });
    lines = [];
    brandStatus(changedPath, (line) => lines.push(line), DEFAULTS);
    expect(lines.join('\n')).toMatch(/^icon: \/own\.svg\n/m);
    lines = [];
    brandStatus(changedPath, (line) => lines.push(line), DEFAULTS);
    expect(lines.join('\n')).toMatch(/^logo: Meridian's own \(the default\)/m);
  });

  it('removes Meridian\'s default icon file and fields when --logo is given without --icon', () => {
    const root = defaultProject();
    const logo = asset(NEW_LOGO);
    const out = log();
    const r = rebrand(ctx(root, { defaults: DEFAULTS, brandConfig: editConfig, log: out.log }), { logo }, { allowDirty: false });
    expect(r, out.lines.join('\n')).toBe(0);
    expect(fs.readFileSync(path.join(root, 'public/logo.svg'), 'utf8')).toBe(NEW_LOGO);
    expect(fs.existsSync(path.join(root, 'public/app-icon.svg'))).toBe(false);
    const config = fs.readFileSync(path.join(root, 'src/app.config.ts'), 'utf8');
    expect(config).not.toMatch(/^ {2}icon:/m);
    expect(config).not.toMatch(/^ {2}iconGround:/m);
    expect(config).toContain("logo: '/logo.svg'");
    expect(manifest(root).brand).toEqual({ name: 'Acme', accent: 'meridian', logo: '/logo.svg', look: 'ours' });
    expect(out.lines.join('\n')).toContain('removed public/app-icon.svg');
    expect(out.lines.join('\n')).toContain('updated public/logo.svg');
  });

  it('keeps an explicit new icon ground while removing the default icon and field', () => {
    const root = defaultProject();
    const logo = asset(NEW_LOGO);
    const edit = (text: string, change: Record<string, string>) => editConfig(text, change).replace(/^ {2}iconGround: '[^']*',\n/m, `  iconGround: '${change['icon-ground']}',\n`);
    const r = rebrand(ctx(root, { defaults: DEFAULTS, brandConfig: edit }), { logo, 'icon-ground': '#10131c' }, { allowDirty: false });
    expect(r).toBe(0);
    expect(fs.existsSync(path.join(root, 'public/app-icon.svg'))).toBe(false);
    const config = fs.readFileSync(path.join(root, 'src/app.config.ts'), 'utf8');
    expect(config).not.toMatch(/^ {2}icon:/m);
    expect(config).toContain("iconGround: '#10131c'");
    expect(manifest(root).brand).toEqual({ name: 'Acme', accent: 'meridian', logo: '/logo.svg', 'icon-ground': '#10131c', look: 'ours' });
  });

  it('keeps an icon of the project\'s own, its file and its config fields', () => {
    const root = defaultProject({ icon: OWN_ICON });
    const logo = asset(NEW_LOGO);
    const out = log();
    const r = rebrand(ctx(root, { defaults: DEFAULTS, brandConfig: editConfig, log: out.log }), { logo }, { allowDirty: false });
    expect(r, out.lines.join('\n')).toBe(0);
    expect(fs.readFileSync(path.join(root, 'public/app-icon.svg'), 'utf8')).toBe(OWN_ICON);
    const config = fs.readFileSync(path.join(root, 'src/app.config.ts'), 'utf8');
    expect(config).toContain("icon: '/app-icon.svg'");
    expect(config).toContain("iconGround: '#666197'");
    expect(out.lines.join('\n')).not.toContain('removed public/app-icon.svg');
  });

  it('puts the removed default icon, new logo and config fields back when a later write fails', () => {
    const root = defaultProject();
    const before = snapshot(root);
    const logo = asset(NEW_LOGO);
    const rename = fs.renameSync;
    let failed = false;
    const spy = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      if (!failed && to === path.join(root, '.meridian/manifest.json')) { failed = true; throw new Error('manifest write refused'); }
      return rename(from, to);
    });
    try {
      expect(rebrand(ctx(root, { defaults: DEFAULTS, brandConfig: editConfig }), { logo }, { allowDirty: false })).toBe(1);
    } finally { spy.mockRestore(); }
    expect(snapshot(root)).toEqual(before);
  });
});
