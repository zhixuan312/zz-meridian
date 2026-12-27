import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAIRS, TEXT } from '../src/lib/contrast-pairs';

const ROOT = path.resolve(import.meta.dirname, '..');
const css = fs.readFileSync(path.join(ROOT, 'src/styles/tokens.css'), 'utf8');
const json = (file: string) => JSON.parse(fs.readFileSync(path.join(ROOT, 'tokens', file), 'utf8')) as Record<string, Record<string, unknown>>;

/** The declarations of the rule whose selector line is exactly `selector{`. */
function block(selector: string): Map<string, string> {
  const lines = css.split('\n');
  const start = lines.indexOf(`${selector}{`);
  if (start < 0) throw new Error(`tokens.css has no rule ${selector}`);
  const out = new Map<string, string>();
  for (let i = start + 1; i < lines.length && lines[i] !== '}'; i++) {
    const m = lines[i]!.match(/^\s*--([a-z0-9-]+):(.*);$/);
    if (m) out.set(m[1]!, m[2]!);
  }
  return out;
}
const norm = (v: string | undefined) => (v ?? '').replace(/\s+/g, '').toLowerCase();
const clear = (v: string | undefined) => /^(transparent|rgba\(\d+,\d+,\d+,0\))$/.test(norm(v));
/** Every token name a file defines, whatever its group. */
const names = (file: string) => Object.entries(json(file)).filter(([g]) => !g.startsWith('$')).flatMap(([, g]) => Object.keys(g).filter((k) => !k.startsWith('$')));

const LOOK = ['font-sans', 'font-mono', 'dur-press', 'dur-enter', 'dur-grow', 'ease-out', 'ease-in-out', 'ease-spring'];
const DARK = { ground: '#0b0c10', surface: '#14151a', 'surface-sunk': '#0f1014', 'surface-raised': '#1c1d23' };
const LIGHT = { ground: '#f1f2f4', surface: '#ffffff', 'surface-sunk': '#f6f7f9', 'surface-raised': '#ffffff' };
const NONE = ['shadow-accent', 'shadow-card', 'shadow-halo', 'shadow-control', 'glow-ground', 'glow-feature'];

describe('the look is in the token files', () => {
  const root = block(':root'), dark = block('[data-theme="dark"]'), light = block('[data-theme="light"]');

  it('the dark paper is the family\'s, on the root and under the dark theme', () => {
    for (const scope of [root, dark]) {
      for (const [k, v] of Object.entries(DARK)) expect(norm(scope.get(k)), k).toBe(v);
      expect(clear(scope.get('frame')), 'frame').toBe(true);
    }
  });

  it('the light paper is the family\'s', () => {
    for (const [k, v] of Object.entries(LIGHT)) expect(norm(light.get(k)), k).toBe(v);
    expect(clear(light.get('frame')), 'frame').toBe(true);
    expect(norm(light.get('chart-stack-lo'))).toBe('0.24');
  });

  it('both themes are flat and wear one pigment', () => {
    for (const scope of [root, dark, light]) {
      // A shade is written as one nobody sees: `none` in a list of shades would void the ring beside it.
      for (const k of NONE) expect(norm(scope.get(k)), k).toBe(k.startsWith('shadow') ? '00#0000' : 'none');
      expect(clear(scope.get('highlight-top')), 'highlight-top').toBe(true);
      expect(clear(scope.get('positive-tint')), 'positive-tint').toBe(true);
      expect(norm(scope.get('positive'))).toBe('var(--ink-3)');
      expect(norm(scope.get('positive-ink'))).toBe('var(--ink-2)');
      expect(norm(scope.get('pigment'))).toBe('var(--accent)');
      expect(norm(scope.get('on-pigment'))).toBe('var(--on-fill)');
      const fill = norm(scope.get('accent-fill'));
      expect(fill.split('var(--pigment)').length - 1, 'accent-fill stops').toBe(2);
      expect(fill).not.toContain('oklch(');
      expect(norm(scope.get('tile'))).toBe('var(--pigment)');
      expect(norm(scope.get('shadow-tile'))).toContain('var(--tile)');
    }
  });

  it('the default accent is as dusty as the prototype drew it: 0.11 in the dark theme, 0.105 in the light', () => {
    expect(norm(root.get('accent-c'))).toBe('0.11');
    expect(norm(dark.get('accent-c'))).toBe('0.11');
    expect(norm(light.get('accent-c'))).toBe('0.105');
  });

  it('the phone\'s bar is the glass the prototype drew', () => {
    const DARK_GLASS = { 'glass-face': 'rgba(24,26,33,0.56)', 'glass-face-bottom': 'rgba(24,26,33,0.56)', 'glass-blur': 'blur(16px)saturate(2)', 'glass-edge': 'blur(2px)saturate(2)brightness(1.5)' };
    const LIGHT_GLASS = { 'glass-face': 'rgba(255,255,255,0.56)', 'glass-face-bottom': 'rgba(223,227,243,0.56)', 'glass-blur': 'blur(14px)saturate(2.4)brightness(0.97)', 'glass-edge': 'blur(1.5px)saturate(2.6)brightness(0.86)' };
    for (const scope of [root, dark]) for (const [k, v] of Object.entries(DARK_GLASS)) expect(norm(scope.get(k)), k).toBe(v);
    for (const [k, v] of Object.entries(LIGHT_GLASS)) expect(norm(light.get(k)), k).toBe(v);
  });

  it('the tempo and the faces are the look\'s, on the root', () => {
    expect(norm(root.get('dur-press'))).toBe('100ms');
    expect(norm(root.get('dur-enter'))).toBe('240ms');
    expect(norm(root.get('dur-grow'))).toBe('960ms');
    for (const k of ['ease-out', 'ease-in-out', 'ease-spring']) expect(norm(root.get(k)), k).toBe('cubic-bezier(0.2,0.7,0.2,1)');
    expect(['var(--font-sans)', norm(root.get('font-sans'))]).toContain(norm(root.get('font-mono')));
  });

  it('the face, the tempo and the curves live in look.tokens.json, which the resolver lists, and not in core', () => {
    expect(names('look.tokens.json')).toEqual(expect.arrayContaining(LOOK));
    const core = new Set(names('core.tokens.json'));
    expect(LOOK.filter((n) => core.has(n))).toEqual([]);
    expect(JSON.stringify(json('zz-meridian.resolver.json').sets)).toContain('look.tokens.json');
  });

  it('the pigment\'s words are a measured pair', () => {
    expect(PAIRS.some(([fg, bg, min]) => fg === 'on-pigment' && bg === 'pigment' && min === TEXT)).toBe(true);
  });

  it('theme.css still exposes the faces and the three curves to Tailwind', () => {
    const theme = fs.readFileSync(path.join(ROOT, 'src/styles/theme.css'), 'utf8');
    for (const n of ['font-sans', 'font-mono', 'ease-out', 'ease-in-out', 'ease-spring']) expect(theme, n).toContain(`--${n}: var(--${n});`);
  });

  it('the weights and the letter spacing are the family\'s: names and figures 600, labels, buttons and column heads 500', () => {
    for (const k of ['weight-title', 'weight-card', 'weight-figure']) expect(root.get(k), k).toBe('600');
    for (const k of ['weight-label', 'weight-action', 'weight-head']) expect(root.get(k), k).toBe('500');
    // With their unit: a bare 0 in the sum of a role's own spacing is no length, and the whole sum would be dropped.
    for (const k of ['track-title', 'track-figure']) expect(root.get(k), k).toBe('0em');
  });

  it('a solid accent-fill override comes out as a gradient the button can draw', () => {
    const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-look-fill-'));
    try {
      for (const d of ['scripts', 'tokens']) fs.cpSync(path.join(ROOT, d), path.join(copy, d), { recursive: true });
      const file = path.join(copy, 'tokens/accent.meridian.tokens.json');
      const accent = JSON.parse(fs.readFileSync(file, 'utf8')) as { $extensions: Record<string, { overrides: Record<string, Record<string, unknown>> }> };
      accent.$extensions['dev.zz.meridian']!.overrides.light!['accent-fill'] = '#FFD400';
      fs.writeFileSync(file, JSON.stringify(accent, null, 2));
      execFileSync(process.execPath, ['scripts/tokens.ts'], { cwd: copy });
      const made = fs.readFileSync(path.join(copy, 'src/styles/tokens.css'), 'utf8');
      expect(made).toMatch(/--accent-fill:linear-gradient\([^;]*#FFD400[^;]*#FFD400[^;]*\);/i);
      expect(made).not.toMatch(/--accent-fill:#FFD400;/i);
    } finally {
      fs.rmSync(copy, { recursive: true, force: true });
    }
  });
});
