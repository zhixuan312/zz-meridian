// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const settings = vi.hoisted(() => ({ name: 'Test', accent: 'meridian' } as {
  name: string;
  accent: string;
  logo?: string;
  icon?: string;
  iconGround?: string;
}));

vi.mock('@/app.config', () => ({ app: settings }));

import Icon, { contentType } from '../app/icon';

const SVG_ONE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#e3b56d"/></svg>';
const SVG_TWO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#10131c"/></svg>';
const SVG_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#666197"/></svg>';

let root = '';
let dir = '';
let logo = '';
let logo2 = '';
let icon = '';
let cwd: ReturnType<typeof vi.spyOn> | undefined;

beforeAll(() => {
  const real = process.cwd();
  root = fs.mkdtempSync(path.join(os.tmpdir(), `zz-tab-icon-${process.pid}-`));
  fs.cpSync(path.join(real, 'tokens'), path.join(root, 'tokens'), { recursive: true });
  const name = `zz-tab-icon-${process.pid}-${Date.now()}`;
  dir = path.join(root, 'public', name);
  fs.mkdirSync(dir, { recursive: true });
  logo = `/${name}/logo.svg`;
  logo2 = `/${name}/logo-2.svg`;
  icon = `/${name}/app-icon.svg`;
  fs.writeFileSync(path.join(dir, 'logo.svg'), SVG_ONE);
  fs.writeFileSync(path.join(dir, 'logo-2.svg'), SVG_TWO);
  fs.writeFileSync(path.join(dir, 'app-icon.svg'), SVG_ICON);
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

async function body(): Promise<string> {
  const res = Icon();
  expect(res.headers.get('content-type')).toBe(contentType);
  expect(contentType).toBe('image/svg+xml');
  return res.text();
}

describe('the browser tab icon', () => {
  it("returns the project's logo drawing and follows it when the logo changes", async () => {
    settings.logo = logo;
    expect(await body()).toBe(SVG_ONE);
    settings.logo = logo2;
    expect(await body()).toBe(SVG_TWO);
  });

  it('draws the neutral mark when logo is unset, even when an app icon is set', async () => {
    settings.icon = icon;
    const svg = await body();
    expect(svg).not.toBe(SVG_ICON);
    expect(svg).toContain('<rect width="24" height="24" rx="6.5" fill="');
    expect(svg).toContain('<circle cx="15.5" cy="8.4" r="2" fill="');
  });

  it('draws the neutral mark when the logo path is invalid or missing', async () => {
    for (const bad of ['https://example.com/logo.svg', 'logo.svg', '/../logo.svg', '/missing.svg']) {
      settings.logo = bad;
      const svg = await body();
      expect(svg, bad).toContain('<rect width="24" height="24" rx="6.5" fill="');
      expect(svg, bad).not.toContain(SVG_ICON);
    }
  });
});
