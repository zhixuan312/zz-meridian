import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { groundOf } from '../src/lib/ground.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const json = (file: string) => JSON.parse(read(file));

/** The ground as the token files state it, resolved here by hand so the helper is checked against the files. */
function stated(theme: 'dark' | 'light'): string {
  const ref = /^\{palette\.([^.]+)\.([^.}]+)\}$/.exec(String(json(`tokens/theme.${theme}.tokens.json`).surface.ground.$value));
  if (!ref) throw new Error(`theme.${theme}: the ground names no palette colour`);
  return json('tokens/palette.tokens.json').palette[ref[1]!][ref[2]!].$value.hex;
}

describe("the browser's colour is the theme's ground", () => {
  it('the helper returns each theme\'s ground as the palette writes it', () => {
    for (const theme of ['dark', 'light'] as const) {
      expect(groundOf(theme), theme).toMatch(/^#[0-9a-f]{6}$/i);
      expect(groundOf(theme).toLowerCase(), theme).toBe(stated(theme).toLowerCase());
    }
    expect(groundOf('dark')).not.toBe(groundOf('light'));
  });

  it('the layout writes no colour by hand and reads both grounds', () => {
    const layout = read('app/layout.tsx');
    expect(layout).not.toMatch(/#[0-9a-f]{6}\b/i);
    expect(layout).not.toMatch(/allow-literal-colour/);
    expect(layout).toMatch(/groundOf\('light'\)/);
    expect(layout).toMatch(/groundOf\('dark'\)/);
  });

  it('the manifest reads the same helper and keeps no resolver of its own', () => {
    const manifest = read('app/manifest.ts');
    expect(manifest).toMatch(/from '@\/lib\/ground'/);
    expect(manifest).not.toMatch(/function ground\b/);
    expect(manifest).not.toMatch(/palette\.tokens\.json/);
  });
});
