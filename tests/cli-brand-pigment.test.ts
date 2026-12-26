// @vitest-environment node
// Named cli-* like the other tests of Meridian's own branding script: it runs the script on copies of the template.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..');
const made: string[] = [];
async function copyOf(): Promise<string> {
  const c = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-brand-pigment-'));
  for (const d of ['scripts', 'src', 'tokens']) await fsp.cp(path.join(ROOT, d), path.join(c, d), { recursive: true });
  await fsp.copyFile(path.join(ROOT, 'package.json'), path.join(c, 'package.json'));
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(c, 'node_modules'));
  made.push(c);
  return c;
}
afterAll(() => { for (const c of made) fs.rmSync(c, { recursive: true, force: true }); });

const run = (cwd: string, file: string, args: string[]) => new Promise<{ failed: boolean; stdout: string; stderr: string }>((resolve) => {
  execFile(process.execPath, [file, ...args], { cwd, encoding: 'utf8' }, (error, stdout, stderr) => resolve({ failed: Boolean(error), stdout: String(stdout ?? ''), stderr: String(stderr ?? '') }));
});

type Overrides = Record<'light' | 'dark', Record<string, unknown>>;
type Made = { failed: boolean; stderr: string; overrides: Overrides; fill: string | undefined };
const overridesOf = (c: string, name: string): Overrides =>
  (JSON.parse(fs.readFileSync(path.join(c, `tokens/accent.${name}.tokens.json`), 'utf8')) as { $extensions: Record<string, { overrides: Overrides }> }).$extensions['dev.zz.meridian']!.overrides;
/** The value the generated stylesheet gives `--accent-fill` in the accent's own first rule. */
function fillOf(c: string, name: string): string | undefined {
  const lines = fs.readFileSync(path.join(c, 'src/styles/tokens.css'), 'utf8').split('\n');
  const start = lines.indexOf(`[data-accent="${name}"]{`);
  for (let i = start + 1; start >= 0 && i < lines.length && lines[i] !== '}'; i++) {
    const m = lines[i]!.match(/^\s*--accent-fill:(.*);$/);
    if (m) return m[1]!.trim();
  }
  return undefined;
}

// grey lands where neither white nor dark words read on it, so the tool's repair loop replaces the fill and its words.
const EXACT: Record<string, string> = { yellow: '#FFD400', 'near-black': '#111827', orange: '#E4572E', orange2: '#FF7A00', navy: '#0B2A6B', grey: '#777777' };
const made_: Record<string, Made> = {};
let hue: { failed: boolean; stderr: string; overrides: Overrides };

beforeAll(async () => {
  await Promise.all([
    ...Object.entries(EXACT).map(async ([name, hex]) => {
      const c = await copyOf();
      const r = await run(c, 'scripts/brand.ts', ['--existing', '--hex', hex, '--accent-name', name]);
      await run(c, 'scripts/tokens.ts', []);
      made_[name] = { failed: r.failed, stderr: r.stderr, overrides: overridesOf(c, name), fill: fillOf(c, name) };
    }),
    (async () => {
      const c = await copyOf();
      const r = await run(c, 'scripts/brand.ts', ['--existing', '--hue', '275', '--chroma', '0.05', '--accent-name', 'near-grey']);
      hue = { failed: r.failed, stderr: r.stderr, overrides: overridesOf(c, 'near-grey') };
    })(),
  ]);
}, 600_000);

describe('the brand tool writes the pigment with the button', () => {
  it.each(Object.keys(EXACT))('%s: the pigment is the button\'s fill and its words are the button\'s words, in both themes', (name) => {
    const got = made_[name]!;
    expect(got.failed, got.stderr).toBe(false);
    for (const theme of ['light', 'dark'] as const) {
      const o = got.overrides[theme];
      expect(typeof o.pigment, `${theme} pigment`).toBe('string');
      expect(o.pigment, `${theme} pigment`).toBe(o['accent-fill']);
      expect(o['on-pigment'], `${theme} on-pigment`).toBe(o['on-fill']);
    }
  });

  it.each(Object.keys(EXACT))('%s: the generated fill is an image the button can draw', (name) => {
    expect(made_[name]!.fill).toMatch(/^linear-gradient\(/);
  });

  it('a colour given by hue writes no pigment: the theme\'s own stands', () => {
    expect(hue.failed, hue.stderr).toBe(false);
    for (const theme of ['light', 'dark'] as const) {
      expect(hue.overrides[theme]).not.toHaveProperty('pigment');
      expect(hue.overrides[theme]).not.toHaveProperty('on-pigment');
    }
  });

  it('the tool holds no copy of a paper colour', () => {
    const src = fs.readFileSync(path.join(ROOT, 'scripts/brand.ts'), 'utf8').toUpperCase();
    for (const hex of ['#EDF0F8', '#090A0F', '#F1F2F4', '#0B0C10', '#14151A']) expect(src, hex).not.toContain(hex);
    // The card and the frame were written as literal colour lists beside the ground; they are read from the tokens too.
    expect(src).not.toMatch(/\b(CARD|FRAME)\s*:\s*\[/);
  });
});
