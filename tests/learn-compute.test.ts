// @vitest-environment node
// What the engine works out from what a brand sets. Meridian's own set values are put through the rules, and each computed
// name must come out as its token files hold it: one rule, for Meridian and for a brand.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { colorOf, context } from '../scripts/contrast.ts';
import { compute, computeOnce, colouredLinks, type Made } from '../scripts/learn/compute.ts';
import { cssValue, tokensOf } from '../scripts/tokens.ts';
import { over } from '../src/lib/color.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const json = (file: string) => JSON.parse(fs.readFileSync(path.join(ROOT, 'tokens', file), 'utf8'));
type Name = { name: string; type: string; by: 'set' | 'computed'; group: string };
const names = (json('look.schema.json') as { names: Name[] }).names;
const rgba = (c: number[]) => `rgb(${c.slice(0, 3).map((n) => n * 255).join(' ')} / ${c[3]})`;

/** Meridian's set colours of a theme, each resolved to a plain colour as a brand would write it. */
const own = (theme: 'light' | 'dark') => {
  const env = context(theme, 'meridian', 1);
  return Object.fromEntries(names.filter((n) => n.by === 'set' && n.type === 'color').map((n) => {
    const c = colorOf(env, n.name);
    return [n.name, rgba(c).replace(/^rgb\((\S+) (\S+) (\S+) \/ (\S+)\)$/, 'rgba($1,$2,$3,$4)')];
  }));
};
const set = { light: own('light'), dark: own('dark') };
const made = (theme: 'light' | 'dark') => compute(theme, set[theme], colouredLinks(set.light, set.dark));
const asCss = (type: string, m: Made) => cssValue({ name: '', group: '', type, value: m.value, description: '', css: m.css, raw: {} });

describe('the rules give Meridian its own values', () => {
  it('leave no computed name out, and make none of their own', () => {
    const wanted = names.filter((n) => n.by === 'computed' && n.group !== 'look').map((n) => n.name).sort();
    for (const theme of ['light', 'dark'] as const) expect(Object.keys(made(theme)).sort()).toEqual(wanted);
    expect(Object.keys(computeOnce({ 'radius-control': 10, 'radius-card': 16 }, { name: 'Sora', kind: 'sans', width: 1 })).sort()).toEqual(names.filter((n) => n.by === 'computed' && n.group === 'look').map((n) => n.name).sort());
  });

  for (const theme of ['light', 'dark'] as const) {
    const env = context(theme, 'meridian', 1), out = made(theme);
    const drawn: Record<string, string> = { ...env, ...set[theme], ...Object.fromEntries(names.filter((n) => out[n.name]).map((n) => [n.name, asCss(n.type, out[n.name]!)])) };
    const held = new Map(tokensOf(json(`theme.${theme}.tokens.json`)).map((t) => [t.name, t]));
    for (const n of names.filter((x) => x.by === 'computed' && x.group !== 'look')) it(`${theme} ${n.name}`, () => {
      if (n.type === 'color') {
        // `currentColor` is whatever the words around it are.
        if (drawn[n.name] === 'currentColor') return expect(env[n.name]).toBe('currentColor');
        const [a, b] = [colorOf(drawn, n.name), colorOf(env, n.name)];
        expect(a[3], 'opacity').toBeCloseTo(b[3], 3);
        // As it is painted on the theme's ground, no channel is further than two of 255: closer than the eye.
        const ground = colorOf(env, 'ground'), [p, q] = [over(a, ground), over(b, ground)];
        for (const i of [0, 1, 2] as const) expect(Math.abs(p[i] - q[i]) * 255, `channel ${i}`).toBeLessThanOrEqual(2);
      } else if (n.type === 'number') {
        // The accent file owns these; the last digit is a rounding.
        const now = Number(asCss(n.type, out[n.name]!)), was = Number(env[n.name]);
        expect(Math.abs(now - was)).toBeLessThanOrEqual(n.name === 'accent-h' ? 0.5 : 0.0021);
      } else {
        const same = (s: string) => s.replace(/rgba\((\d+),(\d+),(\d+),([\d.]+)\)/g, 'rgb($1 $2 $3 / $4)').replace(/,\s+/g, ',');
        expect(same(asCss(n.type, out[n.name]!))).toBe(same(cssValue(held.get(n.name)!)));
      }
    });
  }

  it('the face, the corners and the tempo', () => {
    const look = new Map(tokensOf(json('look.tokens.json')).map((t) => [t.name, t]));
    for (const [name, m] of Object.entries(computeOnce({ 'radius-control': 10, 'radius-card': 16 }, { name: 'Sora', kind: 'sans', width: 1 }))) {
      expect(m.value, name).toEqual(look.get(name)!.value);
      expect(asCss(look.get(name)!.type, m), name).toBe(cssValue(look.get(name)!));
    }
  });
});

describe('a brand of its own', () => {
  const sober = { ...set.light, ink: '#1a1a1a', line: '#dfdfdf', link: '#0269d0', 'link-hover': '#0151a0' };
  it('has its washes from its ink, where its line is a plain colour', () => {
    const out = compute('light', sober, true);
    expect(out['fill-hover']!.value).toMatchObject({ hex: '#1A1A1A', alpha: 0.04 });
    expect(out['chart-grid']!.value).toMatchObject({ hex: '#1A1A1A', alpha: 0.07 });
  });
  it('has one colour for every link, where its links have a colour in both themes', () => {
    expect(colouredLinks(set.light, set.dark)).toBe(false);
    expect(colouredLinks(sober, set.dark)).toBe(false);
    expect(colouredLinks(sober, { ...set.dark, link: '#60aaf4' })).toBe(true);
    const out = compute('light', sober, true);
    expect([out['link-inline']!.css, out['link-inline-hover']!.css]).toEqual(['var(--link)', 'var(--link-hover)']);
  });
});
