// @vitest-environment node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { checkIconGround, configIconGround, configString, hasConfigIconGround, hasDefaultBrandAsset, manifestBrand, resolveBrandAssets } from '../cli/src/files.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const made: string[] = [];
afterAll(() => { for (const d of made.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = (prefix: string) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); made.push(d); return d; };

/** A copy of the template the standalone brand script can edit, with its node_modules linked in. */
function copyOf(): string {
  const c = tmp('zz-brand-assets-');
  for (const d of ['scripts', 'src', 'tokens']) fs.cpSync(path.join(ROOT, d), path.join(c, d), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(c, 'package.json'));
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(c, 'node_modules'));
  return c;
}

const brand = (cwd: string, ...args: string[]) => spawnSync(process.execPath, ['scripts/brand.ts', ...args], { cwd, encoding: 'utf8' });
const SVG_LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"><rect width="24" height="12" fill="#E4572E"/></svg>\n';
const SVG_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#10131c"/><circle cx="32" cy="32" r="16" fill="#fff"/></svg>\n';
const SVG_ICON_2 = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#202020"/></svg>\n';
const read = (root: string, p: string) => fs.readFileSync(path.join(root, p), 'utf8');
const MERIDIAN_LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" fill="#666197"/></svg>\n';
const MERIDIAN_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#666197"/></svg>\n';

/** A copy whose app config and public/ hold a new project's Meridian logo and icon, the way a release's template does. */
function withDefaultBrand(c: string) {
  let config = read(c, 'src/app.config.ts');
  const set = (key: string, value: string) => {
    const re = new RegExp(`^  ${key}: '[^']*',$`, 'm');
    config = re.test(config) ? config.replace(re, `  ${key}: '${value}',`) : config.replace(/(  accent: 'meridian' as const,\n)/, `$1  ${key}: '${value}',\n`);
  };
  set('logo', '/logo.svg');
  set('icon', '/app-icon.svg');
  set('iconGround', '#666197');
  fs.writeFileSync(path.join(c, 'src/app.config.ts'), config);
  fs.mkdirSync(path.join(c, 'public'), { recursive: true });
  fs.writeFileSync(path.join(c, 'public/logo.svg'), MERIDIAN_LOGO);
  fs.writeFileSync(path.join(c, 'public/app-icon.svg'), MERIDIAN_ICON);
}

describe('brand assets in the standalone script', () => {
  it('copies the logo and the square icon, sets their config lines and keeps them across a second icon change', () => {
    const c = copyOf();
    fs.writeFileSync(path.join(c, 'logo.svg'), SVG_LOGO);
    fs.writeFileSync(path.join(c, 'icon.svg'), SVG_ICON);
    fs.writeFileSync(path.join(c, 'icon2.svg'), SVG_ICON_2);
    const r = brand(c, '--existing', '--name', 'Acme Ops', '--logo', 'logo.svg', '--icon', 'icon.svg', '--icon-ground', '#10131c', '--theme', 'dark');
    expect(r.status, r.stderr).toBe(0);
    expect(read(c, 'public/logo.svg')).toBe(SVG_LOGO);
    expect(read(c, 'public/app-icon.svg')).toBe(SVG_ICON);
    const config = read(c, 'src/app.config.ts');
    const lines = config.split('\n').filter((l) => /^ {2}(theme|logo|icon|iconGround):/.test(l));
    expect(lines).toEqual(["  theme: 'dark',", "  logo: '/logo.svg',", "  icon: '/app-icon.svg',", "  iconGround: '#10131c',"]);
    // The project already has an iconGround, so --icon alone is enough and keeps that ground line.
    const again = brand(c, '--existing', '--icon', 'icon2.svg');
    expect(again.status, again.stderr).toBe(0);
    expect(read(c, 'public/app-icon.svg')).toBe(SVG_ICON_2);
    expect(read(c, 'src/app.config.ts')).toContain("  iconGround: '#10131c',");
    // The logo path may be wide; only the icon must be square.
    expect(read(c, 'public/logo.svg')).toBe(SVG_LOGO);
  });

  it('removes Meridian\'s default icon file and fields when a logo is given with the internal drop flag', () => {
    const c = copyOf();
    withDefaultBrand(c);
    fs.writeFileSync(path.join(c, 'my-logo.svg'), SVG_LOGO);
    const r = brand(c, '--existing', '--logo', 'my-logo.svg', '--drop-default-icon');
    expect(r.status, r.stderr).toBe(0);
    expect(read(c, 'public/logo.svg')).toBe(SVG_LOGO);
    expect(fs.existsSync(path.join(c, 'public/app-icon.svg'))).toBe(false);
    const config = read(c, 'src/app.config.ts');
    expect(config).not.toMatch(/^ {2}icon:/m);
    expect(config).not.toMatch(/^ {2}iconGround:/m);
    expect(config).toContain("  logo: '/logo.svg',");
    expect(r.stdout).toContain('removed the default app icon');
  });

  it('keeps an explicit icon ground while dropping the default icon and leaves the icon when the flag is absent', () => {
    const c = copyOf();
    withDefaultBrand(c);
    fs.writeFileSync(path.join(c, 'my-logo.svg'), SVG_LOGO);
    const plain = brand(c, '--existing', '--logo', 'my-logo.svg');
    expect(plain.status, plain.stderr).toBe(0);
    expect(read(c, 'public/app-icon.svg')).toBe(MERIDIAN_ICON);
    expect(read(c, 'src/app.config.ts')).toContain("  icon: '/app-icon.svg',");
    const r = brand(c, '--existing', '--logo', 'my-logo.svg', '--drop-default-icon', '--icon-ground', '#10131c');
    expect(r.status, r.stderr).toBe(0);
    expect(fs.existsSync(path.join(c, 'public/app-icon.svg'))).toBe(false);
    const config = read(c, 'src/app.config.ts');
    expect(config).not.toMatch(/^ {2}icon:/m);
    expect(config).toContain("  iconGround: '#10131c',");
  });

  it('refuses a missing file, a non-SVG, a non-square icon and an icon with no ground before writing anything', () => {
    const c = copyOf();
    // A project that has no iconGround yet: the template starts with one, so remove it for the icon-ground refusal.
    fs.writeFileSync(path.join(c, 'src/app.config.ts'), read(c, 'src/app.config.ts').replace(/^  iconGround: .*\n/m, ''));
    fs.writeFileSync(path.join(c, 'not-svg.txt'), 'hello');
    fs.writeFileSync(path.join(c, 'wide.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><rect width="64" height="32"/></svg>');
    fs.writeFileSync(path.join(c, 'icon.svg'), SVG_ICON);
    const before = read(c, 'src/app.config.ts');
    const cases: [string[], RegExp][] = [
      [['--logo', 'missing.svg'], /--logo "missing\.svg" does not exist/],
      [['--logo', 'not-svg.txt'], /--logo "not-svg\.txt" is not an SVG/],
      [['--icon', 'wide.svg', '--icon-ground', '#10131c'], /--icon "wide\.svg" is not a square SVG/],
      [['--icon', 'icon.svg'], /--icon needs --icon-ground, the CSS colour the icon is drawn on/],
      [['--icon-ground', ''], /--icon-ground needs a CSS colour/],
    ];
    for (const [args, message] of cases) {
      const r = brand(c, '--existing', '--name', 'Unchanged', ...args);
      expect(r.status, args.join(' ')).not.toBe(0);
      expect(r.stderr).toMatch(message);
      expect(read(c, 'src/app.config.ts')).toBe(before);
      expect(fs.existsSync(path.join(c, 'public'))).toBe(false);
    }
  });
});

describe('brand helpers', () => {
  it('records project-relative asset paths in the manifest', () => {
    expect(manifestBrand({ name: 'Acme', logo: '/tmp/logo.svg', icon: '/tmp/icon.svg', 'icon-ground': '#10131c' }))
      .toEqual({ name: 'Acme', logo: '/logo.svg', icon: '/app-icon.svg', 'icon-ground': '#10131c' });
  });

  it('resolves paths from the folder the command runs in and checks SVG and square icon', () => {
    const c = tmp('zz-brand-helpers-');
    fs.writeFileSync(path.join(c, 'logo.svg'), SVG_LOGO);
    fs.writeFileSync(path.join(c, 'icon.svg'), SVG_ICON);
    fs.writeFileSync(path.join(c, 'wide.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="32"></svg>');
    fs.writeFileSync(path.join(c, 'text.svg'), 'not svg');
    expect(resolveBrandAssets({ logo: 'logo.svg', icon: 'icon.svg' }, c)).toEqual({ logo: path.join(c, 'logo.svg'), icon: path.join(c, 'icon.svg') });
    expect(() => resolveBrandAssets({ logo: 'logo.svg' }, c)).not.toThrow();
    expect(() => resolveBrandAssets({ icon: 'logo.svg' }, c)).toThrow(/not a square SVG/);
    expect(() => resolveBrandAssets({ icon: 'text.svg' }, c)).toThrow(/not an SVG/);
    expect(() => resolveBrandAssets({ icon: 'nope.svg' }, c)).toThrow(/does not exist/);
    expect(() => checkIconGround({ icon: 'icon.svg' }, false)).toThrow(/CSS colour the icon is drawn on/);
    expect(() => checkIconGround({ icon: 'icon.svg', 'icon-ground': '#000' }, false)).not.toThrow();
    expect(() => checkIconGround({ icon: 'icon.svg' }, true)).not.toThrow();
  });

  it('reads a real config string, and matches Meridian\'s default asset only by its path and bytes', () => {
    const c = tmp('zz-brand-defaults-');
    fs.mkdirSync(path.join(c, 'public'));
    fs.writeFileSync(path.join(c, 'public/logo.svg'), MERIDIAN_LOGO);
    const config = "export const app = {\n  // logo: '/commented.svg',\n  logo: '/logo.svg',\n  icon: \"/app-icon.svg\",\n};\n";
    expect(configString(config, 'logo')).toBe('/logo.svg');
    expect(configString(config, 'icon')).toBe('/app-icon.svg');
    expect(configString("  // logo: '/commented.svg',\n", 'logo')).toBeNull();
    const defaults = { logo: { path: '/logo.svg', bytes: Buffer.from(MERIDIAN_LOGO) }, icon: null };
    expect(hasDefaultBrandAsset(c, config, defaults, 'logo')).toBe(true);
    expect(hasDefaultBrandAsset(c, config.replace("'/logo.svg'", "'/own.svg'"), defaults, 'logo')).toBe(false);
    expect(hasDefaultBrandAsset(c, config, { ...defaults, logo: null }, 'logo')).toBe(false);
    fs.writeFileSync(path.join(c, 'public/logo.svg'), MERIDIAN_ICON);
    expect(hasDefaultBrandAsset(c, config, defaults, 'logo')).toBe(false);
  });

  it('reads only a real iconGround key from an app config, never the template comment', () => {
    expect(hasConfigIconGround("  //   iconGround: '#10131c'    the colour\n")).toBe(false);
    expect(hasConfigIconGround("  iconGround: '#10131c',\n")).toBe(true);
    expect(configIconGround("  iconGround: '#10131c',\n")).toBe('#10131c');
    expect(configIconGround("  //   iconGround: '#10131c',\n")).toBeNull();
  });
});
