// @vitest-environment node
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const settings = vi.hoisted(() => ({ name: 'Test', accent: 'indigo' } as {
  name: string;
  accent: string;
  description?: string;
  logo?: string;
  icon?: string;
  iconGround?: string;
}));

vi.mock('@/app.config', () => ({ app: settings }));

import manifest from '../app/manifest';
import { installIcon } from '../src/lib/install-icon';

let root = '';
let dir = '';
let logo = '';
let logo2 = '';
let icon = '';
let icon2 = '';
let cwd: ReturnType<typeof vi.spyOn> | undefined;

const NAMES = ['any-192', 'maskable-192', 'any-512', 'maskable-512'] as const;

function versions(): Record<string, string> {
  return Object.fromEntries((manifest().icons ?? []).map((entry) => {
    const src = entry.src ?? '';
    const name = src.replace(/^\/icons\//, '').split('?')[0]!;
    return [name, new URL(src, 'https://example.test').searchParams.get('v') ?? ''];
  }));
}

beforeAll(() => {
  const real = process.cwd();
  root = fs.mkdtempSync(path.join(os.tmpdir(), `zz-icon-manifest-${process.pid}-`));
  fs.cpSync(path.join(real, 'tokens'), path.join(root, 'tokens'), { recursive: true });
  const name = `zz-icon-manifest-${process.pid}-${Date.now()}`;
  dir = path.join(root, 'public', name);
  fs.mkdirSync(dir, { recursive: true });
  logo = `/${name}/logo.svg`;
  logo2 = `/${name}/logo-2.svg`;
  icon = `/${name}/app-icon.svg`;
  icon2 = `/${name}/app-icon-2.svg`;
  fs.writeFileSync(path.join(dir, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#e3b56d"/></svg>');
  fs.writeFileSync(path.join(dir, 'logo-2.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#e3b56d"/></svg>');
  fs.writeFileSync(path.join(dir, 'app-icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#5d6499"/></svg>');
  fs.writeFileSync(path.join(dir, 'app-icon-2.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#10131c"/></svg>');
  cwd = vi.spyOn(process, 'cwd').mockReturnValue(root);
});

afterAll(() => {
  cwd?.mockRestore();
  fs.rmSync(root, { recursive: true, force: true });
});

afterEach(() => {
  delete settings.logo;
  delete settings.icon;
  delete settings.iconGround;
});

describe('the manifest icon address version', () => {
  it('is the first 8 hex characters of a SHA-256 over the icon source, ground and drawing size, the same for the same inputs', () => {
    const first = versions();
    const second = versions();
    expect(second).toEqual(first);
    for (const name of NAMES) {
      expect(first[name], name).toMatch(/^[0-9a-f]{8}$/);
      const drawn = installIcon(name)!;
      expect(drawn.version).toBe(first[name]);
      const expected = crypto.createHash('sha256').update(JSON.stringify([drawn.svg, drawn.ground, drawn.inner])).digest('hex').slice(0, 8);
      expect(drawn.version, name).toBe(expected);
      expect(installIcon(name)!.version, name).toBe(drawn.version);
    }
  });

  it('changes when the logo changes', () => {
    const before = versions();
    settings.logo = logo;
    const withLogo = versions();
    settings.logo = logo2;
    const withOther = versions();
    for (const name of NAMES) {
      expect(withLogo[name], name).not.toBe(before[name]);
      expect(withOther[name], name).not.toBe(withLogo[name]);
    }
  });

  it('changes when the icon changes', () => {
    settings.icon = icon;
    const before = versions();
    settings.icon = icon2;
    const after = versions();
    for (const name of NAMES) expect(after[name], name).not.toBe(before[name]);
  });

  it('changes when iconGround changes the picture the icon is drawn on', () => {
    settings.iconGround = '#10131c';
    const dark = versions();
    settings.iconGround = '#223344';
    const other = versions();
    for (const name of NAMES) expect(other[name], name).not.toBe(dark[name]);

    settings.icon = icon;
    settings.iconGround = '#10131c';
    const iconDark = versions();
    settings.iconGround = '#223344';
    const iconOther = versions();
    for (const name of ['maskable-192', 'maskable-512']) expect(iconOther[name], name).not.toBe(iconDark[name]);
    for (const name of ['any-192', 'any-512']) expect(iconOther[name], name).toBe(iconDark[name]);
  });

  it('does not change with the package version', () => {
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'fixture', version: '0.42.1' }));
    const before = versions();
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'fixture', version: '0.43.0' }));
    expect(versions()).toEqual(before);
  });
});
