// @vitest-environment node
// Named cli-* so the payload leaves it out: it runs the package's own adopt command.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { adopt } from '../cli/src/adopt.ts';

const dirs: string[] = [];
afterAll(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

function nextProject(ownLogo?: Buffer) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-adopt-logo-'));
  dirs.push(root);
  const put = (rel: string, content: string | Buffer) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), content); };
  put('package.json', JSON.stringify({ name: 'acme', dependencies: { next: '16.0.0', react: '19.0.0' } }));
  put('tsconfig.json', JSON.stringify({ compilerOptions: { paths: { '@/*': ['./*'] } } }));
  put('app/layout.tsx', 'export default function Layout({ children }) { return children; }\n');
  if (ownLogo) put('public/logo.svg', ownLogo);
  return { root, put };
}

const ownSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" fill="#123456"/></svg>\n');
const configOf = (root: string) => fs.readFileSync(path.join(root, 'src/app.config.ts'), 'utf8');
const manifestOf = (root: string) => JSON.parse(fs.readFileSync(path.join(root, '.meridian/manifest.json'), 'utf8')) as { brand?: Record<string, string> };

describe('adopt in a project with its own logo', () => {
  it('points app.logo at the project drawing, writes no icon file or icon fields, keeps the project favicon and adds no install routes', () => {
    const { root, put } = nextProject(ownSvg);
    const favicon = Buffer.from('not really an icon\n');
    put('app/favicon.ico', favicon);
    const errors: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((m) => { errors.push(String(m)); });
    const status = adopt({ root, brand: {}, allowDirty: true, install: false });
    spy.mockRestore();
    expect(errors.join('\n')).toBe('');
    expect(status).toBe(0);
    const config = configOf(root);
    expect(config).toContain("logo: '/logo.svg',");
    expect(config).not.toMatch(/^[ \t]*icon\s*:/m);
    expect(config).not.toMatch(/^[ \t]*iconGround\s*:/m);
    expect(fs.readFileSync(path.join(root, 'public/logo.svg')).equals(ownSvg)).toBe(true);
    expect(fs.existsSync(path.join(root, 'public/app-icon.svg'))).toBe(false);
    expect(manifestOf(root).brand?.logo).toBe('/logo.svg');
    expect(manifestOf(root).brand?.icon).toBeUndefined();
    expect(fs.readFileSync(path.join(root, 'app/favicon.ico')).equals(favicon)).toBe(true);
    expect(fs.existsSync(path.join(root, 'app/icon.ts'))).toBe(false);
    for (const install of ['app/manifest.ts', 'app/icons', 'app/offline']) expect(fs.existsSync(path.join(root, install)), install).toBe(false);
  });

  it('keeps Meridian\'s default logo and icon when the project brings no logo of its own', () => {
    const { root } = nextProject();
    const errors: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((m) => { errors.push(String(m)); });
    const status = adopt({ root, brand: {}, allowDirty: true, install: false });
    spy.mockRestore();
    expect(errors.join('\n')).toBe('');
    expect(status).toBe(0);
    const config = configOf(root);
    expect(config).toContain("logo: '/logo.svg',");
    expect(config).toContain("icon: '/app-icon.svg',");
    expect(config).toContain("iconGround: '#666197',");
    expect(fs.existsSync(path.join(root, 'public/app-icon.svg'))).toBe(true);
  });
});
