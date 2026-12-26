// @vitest-environment node
// Named cli-* so the payload leaves it out: it runs Meridian's own branding script on copies of the template.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..');
const made: string[] = [];
async function copyOf(): Promise<string> {
  const c = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-brand-own-'));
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

type ThemeValues = Record<string, unknown>;
type Colour = { h: number; c: number; light: ThemeValues; dark: ThemeValues };
const KEYS = ['accent-h', 'accent-c', 'accent-l', 'accent-l-hover', 'accent-l-ink', 'accent-k-ink', 'accent-sweep', 'on-accent', 'accent-a-tint', 'accent-a-feature', 'accent-a-glow', 'accent-a-halo', 'accent-fill', 'on-fill', 'pigment', 'on-pigment'];

async function brandHex(hex: string, name: string): Promise<{ failed: boolean; stderr: string; stdout: string; values: Record<string, ThemeValues> }> {
  const c = await copyOf();
  const r = await run(c, 'scripts/brand.ts', ['--existing', '--hex', hex, '--accent-name', name]);
  const file = path.join(c, `tokens/accent.${name}.tokens.json`);
  if (!fs.existsSync(file)) return { ...r, values: {} };
  const j = JSON.parse(fs.readFileSync(file, 'utf8')) as { accent: Record<string, { $value: unknown }>; $extensions: Record<string, { overrides: Record<string, ThemeValues> }> };
  const overrides = j.$extensions['dev.zz.meridian'].overrides;
  const values = Object.fromEntries((['light', 'dark'] as const).map((t) => [t, {
    'accent-h': j.accent['accent-h'].$value,
    ...Object.fromEntries(KEYS.slice(1).filter((k) => k in overrides[t]!).map((k) => [k, overrides[t]![k]])),
  }]));
  return { ...r, values };
}

async function brandHue(hue: number, chroma: number, name: string) {
  const c = await copyOf();
  const r = await run(c, 'scripts/brand.ts', ['--existing', '--hue', String(hue), '--chroma', String(chroma), '--accent-name', name]);
  const j = JSON.parse(fs.readFileSync(path.join(c, `tokens/accent.${name}.tokens.json`), 'utf8')) as { accent: Record<string, { $value: unknown }>; $extensions: Record<string, { overrides: Record<string, ThemeValues> }> };
  const overrides = j.$extensions['dev.zz.meridian'].overrides;
  return { r, h: j.accent['accent-h'].$value, c: j.accent['accent-c'].$value, light: overrides.light!, dark: overrides.dark! };
}

// Expected numbers from the colour rule: values-own for yellow, near-black and red, values-pale for cream, sky, blush and slate.
// The near-black light hover is 0.15 from the rule (0.21 - 0.06); values-own lists 0.31, which the rule does not produce.
const EXPECTED: Record<string, { hex: string; values: Colour }> = {
  yellow: { hex: '#FFD400', values: {
    h: 94, c: 0.181,
    light: { 'accent-h': 94, 'accent-c': 0.116, 'accent-l': 0.561, 'accent-l-hover': 0.501, 'accent-l-ink': 0.493, 'accent-k-ink': 0.879, 'accent-sweep': 0, 'on-accent': '#FFFFFF', 'accent-a-tint': 0.13, 'accent-a-feature': 0.033, 'accent-a-glow': 0.088, 'accent-a-halo': 0.088, 'accent-fill': '#FFD400', 'on-fill': '#0B0C12', pigment: '#FFD400', 'on-pigment': '#0B0C12' },
    dark: { 'accent-h': 94, 'accent-c': 0.181, 'accent-l': 0.881, 'accent-l-hover': 0.821, 'accent-l-ink': 0.8, 'accent-k-ink': 0.751, 'accent-sweep': 0, 'on-accent': '#0B0C12', 'accent-a-tint': 0.1, 'accent-a-glow': 0.07, 'accent-a-feature': 0.07, 'accent-a-halo': 0.07, 'accent-fill': '#FFD400', 'on-fill': '#0B0C12', pigment: '#FFD400', 'on-pigment': '#0B0C12' },
  } },
  'near-black': { hex: '#111827', values: {
    h: 265, c: 0.032,
    light: { 'accent-h': 265, 'accent-c': 0.032, 'accent-l': 0.21, 'accent-l-hover': 0.15, 'accent-l-ink': 0.21, 'accent-k-ink': 1, 'accent-sweep': 0, 'on-accent': '#FFFFFF', 'accent-a-tint': 0.07, 'accent-a-glow': 0.05, 'accent-a-feature': 0.03, 'accent-a-halo': 0.06, 'accent-fill': '#111827', 'on-fill': '#FFFFFF', pigment: '#111827', 'on-pigment': '#FFFFFF' },
    dark: { 'accent-h': 265, 'accent-c': 0.012, 'accent-l': 0.93, 'accent-l-hover': 0.85, 'accent-l-ink': 0.93, 'accent-k-ink': 1, 'accent-sweep': 0, 'on-accent': '#0B0C12', 'accent-a-tint': 0.1, 'accent-a-glow': 0.07, 'accent-a-feature': 0.07, 'accent-a-halo': 0.07, 'accent-fill': '#E4E8F0', 'on-fill': '#0B0C12', pigment: '#E4E8F0', 'on-pigment': '#0B0C12' },
  } },
  red: { hex: '#E11D2E', values: {
    h: 25, c: 0.223,
    light: { 'accent-h': 25, 'accent-c': 0.223, 'accent-l': 0.582, 'accent-l-hover': 0.522, 'accent-l-ink': 0.503, 'accent-k-ink': 0.924, 'accent-sweep': 0, 'on-accent': '#FFFFFF', 'accent-a-tint': 0.13, 'accent-a-feature': 0.017, 'accent-a-glow': 0.046, 'accent-a-halo': 0.046, 'accent-fill': '#E11D2E', 'on-fill': '#FFFFFF', pigment: '#E11D2E', 'on-pigment': '#FFFFFF' },
    dark: { 'accent-h': 25, 'accent-c': 0.223, 'accent-l': 0.582, 'accent-l-hover': 0.522, 'accent-l-ink': 0.8, 'accent-k-ink': 0.52, 'accent-sweep': 0, 'on-accent': '#FFFFFF', 'accent-a-glow': 0.095, 'accent-a-feature': 0.067, 'accent-a-halo': 0.09, 'accent-fill': '#E11E2D', 'on-fill': '#FFFFFF', pigment: '#E11E2D', 'on-pigment': '#FFFFFF' },
  } },
  cream: { hex: '#F3E7C9', values: {
    h: 89, c: 0.042,
    light: { 'accent-h': 89, 'accent-c': 0.042, 'accent-l': 0.3, 'accent-l-hover': 0.4, 'accent-l-ink': 0.3, 'accent-k-ink': 1, 'accent-sweep': 0, 'on-accent': '#FFFFFF', 'accent-a-tint': 0.07, 'accent-a-glow': 0.05, 'accent-a-feature': 0.03, 'accent-a-halo': 0.06, 'accent-fill': '#362D13', 'on-fill': '#FFFFFF', pigment: '#362D13', 'on-pigment': '#FFFFFF' },
    dark: { 'accent-h': 89, 'accent-c': 0.042, 'accent-l': 0.93, 'accent-l-hover': 0.87, 'accent-l-ink': 0.8, 'accent-k-ink': 0.762, 'accent-sweep': 0, 'on-accent': '#0B0C12', 'accent-a-tint': 0.1, 'accent-a-glow': 0.07, 'accent-a-feature': 0.07, 'accent-a-halo': 0.07, 'accent-fill': '#F3E7C9', 'on-fill': '#0B0C12', pigment: '#F3E7C9', 'on-pigment': '#0B0C12' },
  } },
  sky: { hex: '#D6ECF5', values: {
    h: 224, c: 0.026,
    light: { 'accent-h': 224, 'accent-c': 0.026, 'accent-l': 0.3, 'accent-l-hover': 0.4, 'accent-l-ink': 0.3, 'accent-k-ink': 1, 'accent-sweep': 0, 'on-accent': '#FFFFFF', 'accent-a-tint': 0.07, 'accent-a-glow': 0.05, 'accent-a-feature': 0.03, 'accent-a-halo': 0.06, 'accent-fill': '#1F3138', 'on-fill': '#FFFFFF', pigment: '#1F3138', 'on-pigment': '#FFFFFF' },
    dark: { 'accent-h': 224, 'accent-c': 0.026, 'accent-l': 0.93, 'accent-l-hover': 0.87, 'accent-l-ink': 0.8, 'accent-k-ink': 0.769, 'accent-sweep': 0, 'on-accent': '#0B0C12', 'accent-a-tint': 0.1, 'accent-a-glow': 0.07, 'accent-a-feature': 0.07, 'accent-a-halo': 0.07, 'accent-fill': '#D6ECF5', 'on-fill': '#0B0C12', pigment: '#D6ECF5', 'on-pigment': '#0B0C12' },
  } },
  blush: { hex: '#F9D9DC', values: {
    h: 11, c: 0.036,
    light: { 'accent-h': 11, 'accent-c': 0.036, 'accent-l': 0.3, 'accent-l-hover': 0.4, 'accent-l-ink': 0.3, 'accent-k-ink': 1, 'accent-sweep': 0, 'on-accent': '#FFFFFF', 'accent-a-tint': 0.07, 'accent-a-glow': 0.05, 'accent-a-feature': 0.03, 'accent-a-halo': 0.06, 'accent-fill': '#3E2629', 'on-fill': '#FFFFFF', pigment: '#3E2629', 'on-pigment': '#FFFFFF' },
    dark: { 'accent-h': 11, 'accent-c': 0.036, 'accent-l': 0.913, 'accent-l-hover': 0.853, 'accent-l-ink': 0.8, 'accent-k-ink': 0.75, 'accent-sweep': 0, 'on-accent': '#0B0C12', 'accent-a-tint': 0.1, 'accent-a-glow': 0.07, 'accent-a-feature': 0.07, 'accent-a-halo': 0.07, 'accent-fill': '#F9D9DC', 'on-fill': '#0B0C12', pigment: '#F9D9DC', 'on-pigment': '#0B0C12' },
  } },
  slate: { hex: '#64748B', values: {
    h: 257, c: 0.041,
    light: { 'accent-h': 257, 'accent-c': 0.041, 'accent-l': 0.554, 'accent-l-hover': 0.494, 'accent-l-ink': 0.493, 'accent-k-ink': 1, 'accent-sweep': 0, 'on-accent': '#FFFFFF', 'accent-a-tint': 0.07, 'accent-a-glow': 0.05, 'accent-a-feature': 0.03, 'accent-a-halo': 0.06, 'accent-fill': '#64748B', 'on-fill': '#FFFFFF', pigment: '#64748B', 'on-pigment': '#FFFFFF' },
    dark: { 'accent-h': 257, 'accent-c': 0.041, 'accent-l': 0.554, 'accent-l-hover': 0.494, 'accent-l-ink': 0.8, 'accent-k-ink': 0.756, 'accent-sweep': 0, 'on-accent': '#FFFFFF', 'accent-a-tint': 0.1, 'accent-a-glow': 0.07, 'accent-a-feature': 0.07, 'accent-a-halo': 0.07, 'accent-fill': '#64748B', 'on-fill': '#FFFFFF', pigment: '#64748B', 'on-pigment': '#FFFFFF' },
  } },
};

const results: Record<string, Awaited<ReturnType<typeof brandHex>>> = {};
const extra: Record<string, Awaited<ReturnType<typeof brandHex>>> = {};
const EXTRA: Record<string, string> = { orange: '#E4572E', veryDark: '#0A0A0A', grey: '#808080', navy: '#0B2A6B', orange2: '#FF7A00' };
let hueZero: Awaited<ReturnType<typeof brandHue>>;
let hueLow: Awaited<ReturnType<typeof brandHue>>;

beforeAll(async () => {
  await Promise.all([
    ...Object.entries(EXPECTED).map(async ([name, { hex }]) => { results[name] = await brandHex(hex, name); }),
    ...Object.entries(EXTRA).map(async ([name, hex]) => { extra[name] = await brandHex(hex, name); }),
    brandHue(275, 0, 'graphite-like').then((r) => { hueZero = r; }),
    brandHue(275, 0.05, 'near-grey').then((r) => { hueLow = r; }),
  ]);
}, 600_000);

describe('a colour given with --hex follows the own-colour rule', () => {
  it.each(Object.keys(EXPECTED))('%s gives the rule’s numbers and passes the contrast gate', (name) => {
    const got = results[name]!;
    expect(got.failed, got.stderr).toBe(false);
    expect(got.values).toEqual({ light: EXPECTED[name]!.values.light, dark: EXPECTED[name]!.values.dark });
    expect(got.stdout).toContain(`accent ${name}: hue ${EXPECTED[name]!.values.h}, chroma ${EXPECTED[name]!.values.c}`);
  });

  it.each(Object.keys(EXTRA))('%s ends well and passes the contrast gate, on-fill pair included', (name) => {
    const got = extra[name]!;
    expect(got.failed, `${name}: ${got.stderr}`).toBe(false);
    expect(Object.keys(got.values).sort()).toEqual(['dark', 'light']);
    expect(got.stdout).not.toMatch(/FAIL/);
  });

  it('takes Ink’s lightness at once for --hue/--chroma under chroma 0.06', () => {
    expect(hueZero.r.failed, hueZero.r.stderr).toBe(false);
    expect(hueZero.c).toBe(0);
    expect(hueZero.light).toMatchObject({ 'accent-c': 0, 'accent-l': 0.3, 'accent-l-hover': 0.4, 'accent-l-ink': 0.3, 'accent-k-ink': 1, 'on-accent': '#FFFFFF', 'accent-sweep': 0, 'accent-a-tint': 0.07, 'accent-a-glow': 0.05, 'accent-a-feature': 0.03, 'accent-a-halo': 0.06 });
    expect(hueZero.dark).toMatchObject({ 'accent-c': 0, 'accent-l': 0.93, 'accent-l-hover': 0.85, 'accent-l-ink': 0.93, 'accent-k-ink': 1, 'on-accent': '#0B0C12', 'accent-sweep': 0, 'accent-a-tint': 0.1, 'accent-a-glow': 0.07, 'accent-a-feature': 0.07, 'accent-a-halo': 0.07 });
    expect(hueLow.r.failed, hueLow.r.stderr).toBe(false);
    expect(hueLow.light['accent-l']).toBe(0.3);
    expect(hueLow.dark['accent-l']).toBe(0.93);
  });
});
