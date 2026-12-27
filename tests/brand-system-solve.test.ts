// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { compute } from '../scripts/learn/compute.ts';
import { CHART, apart, chartFaults, computedColour, contrast, lch, misses, needs, paint, solve, type Colours } from '../scripts/learn/solve.ts';
import { fill, isRed } from '../scripts/learn/rules.ts';
import { faultsIn, type BrandSystem } from '../scripts/learn/system.ts';
import { designSystem, type Said } from '../scripts/learn/values.ts';
import { AVATARS, MIXES, PAIRS } from '../src/lib/contrast-pairs.ts';

/** Ten brands made up to pull apart: what each says is all that is known of it. */
const BRANDS: Record<string, Said> = {
  pale: { light: { ground: '#FFFFFF', pigment: '#BFD9F2', 'on-pigment': '#FFFFFF', ink: '#5B7083' } },
  'dark only': { dark: { ground: '#101014', pigment: '#7C5CFF', ink: '#EDEDF2' } },
  grey: { light: { ground: '#F4F4F4', pigment: '#8A8A8A', link: '#8A8A8A' } },
  neon: { light: { ground: '#FFFFFF', pigment: '#39FF14', link: '#39FF14' } },
  brown: { light: { ground: '#FBF7F0', pigment: '#7B4B2A' } },
  red: { light: { ground: '#FFFFFF', pigment: '#E60023' } },
  green: { light: { ground: '#F6FAF6', pigment: '#00A34A' } },
  yellow: { light: { ground: '#FFFFFF', pigment: '#FFD400', link: '#FFD400' } },
  'near black': { light: { ground: '#FFFFFF', pigment: '#0A0A0A', ink: '#000000' }, dark: { ground: '#000000', pigment: '#FAFAFA' } },
  'two hues': { light: { ground: '#F7F7F9', pigment: '#0F62FE', link: '#D12771', 'series-2': '#D12771' } },
};
const THEMES = ['light', 'dark'] as const;
const of = (s: BrandSystem, theme: 'light' | 'dark'): Colours => Object.fromEntries(Object.entries(s[theme]).map(([k, v]) => [k, v.value as string | null]));
const made = Object.entries(BRANDS).map(([name, said]) => {
  const started = performance.now(), r = designSystem([], { brand: name, ...said });
  return { name, said: { brand: name, ...said }, r, ms: performance.now() - started };
});

describe('ten brands, solved', () => {
  it.each(made)('$name reads in both themes, in under two seconds, and is finished', ({ r, ms }) => {
    for (const theme of THEMES) {
      const c = of(r.system, theme);
      expect(misses(theme, c).map((m) => `${theme} ${m.name} on ${m.with}: ${m.ratio}`)).toEqual([]);
      expect(chartFaults(theme, c)).toEqual([]);
      // Nothing passed by not being measured.
      expect(needs(theme).filter((n) => n.measure(c) === null).map((n) => n.move)).toEqual([]);
    }
    expect(r.unmet).toEqual([]);
    expect(faultsIn(r.system).faults).toEqual([]);
    // The whole way: the rules choose the chart's six, and that is most of it.
    expect(ms).toBeLessThan(2000);
  });

  it.each(made)('$name is solved the same way twice, and once solved stays as it is', ({ said, r }) => {
    expect(designSystem([], said).system).toEqual(r.system);
    const again = solve(r.system);
    expect(again.system).toEqual(r.system);
  });

  it('keeps the stated colour beside each one that moved, and every paper as it was said', () => {
    let kept = 0;
    for (const { said, r } of made) for (const theme of THEMES) for (const [name, stated] of Object.entries(said[theme] ?? {})) {
      const v = r.system[theme][name]!;
      expect(v.from).toBe('given');
      if (v.value === stated) expect(v.stated, name).toBeUndefined(); else { kept++; expect(v.stated, name).toBe(stated); }
      if (name === 'ground') expect(v.value).toBe(stated);
    }
    expect(kept).toBeGreaterThan(5);
  });

  it('tells every state from the others and from the brand\'s own colour', () => {
    for (const { name, r } of made) for (const theme of THEMES) {
      const c = of(r.system, theme), states = ['positive', 'warning', 'critical'];
      for (const [i, a] of states.entries()) {
        for (const b of states.slice(i + 1)) expect(apart(c[a]!, c[b]!), `${name}, ${theme}: ${a} and ${b}`).toBeGreaterThan(12);
        // A red brand's own red is its word for wrong.
        if (a !== 'critical' || !isRed(lch(c.accent!).h)) expect(apart(c[a]!, c.accent!), `${name}, ${theme}: ${a} and the accent`).toBeGreaterThan(8);
      }
      expect(apart(c['warning-ink']!, c['critical-ink']!), `${name}, ${theme}: the words`).toBeGreaterThan(9);
    }
  });
  it('moves a colour in lightness, at its own hue', () => {
    const link = made.find((m) => m.name === 'yellow')!.r.system.light.link!;
    expect(link.stated).toBe('#FFD400');
    expect(Math.abs(lch(String(link.value)).h - lch('#FFD400').h)).toBeLessThan(3);
    expect(contrast(String(link.value), '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    // Least: a step back towards the brand's own would not read.
    expect(contrast(String(link.value), '#FFFFFF')).toBeLessThan(4.75);
  });
});

describe('what the solver does with one value', () => {
  it('leaves a colour that reads exactly as it is, with no margin asked of it', () => {
    const r = designSystem([], { brand: 'x', light: { ground: '#FFFBF8', pigment: '#D93841', 'on-pigment': '#FFFFFF' } });
    expect(contrast('#FFFFFF', '#D93841')).toBeLessThan(4.6);
    expect(r.system.light.pigment).toEqual({ value: '#D93841', from: 'given' });
    expect(r.system.light['on-pigment']!.value).toBe('#FFFFFF');
  });
  it('darkens a button a little for its white words, and gives a pale one dark words instead', () => {
    const near = designSystem([], { brand: 'x', light: { ground: '#FFFFFF', pigment: '#2E8BE6', 'on-pigment': '#FFFFFF' } }).system.light;
    expect(near['on-pigment']!.value).toBe('#FFFFFF');
    expect(near.pigment!.stated).toBe('#2E8BE6');
    const pale = designSystem([], { brand: 'x', light: { ground: '#FFFFFF', pigment: '#FFD400', 'on-pigment': '#FFFFFF' } }).system.light;
    expect(pale.pigment).toEqual({ value: '#FFD400', from: 'given' });
    expect(lch(String(pale['on-pigment']!.value)).L).toBeLessThan(0.3);
  });
  it('says which pair cannot be met, and with what', () => {
    // A paper of the middle, asked to be a light theme with a white card: no word reads on both.
    const r = designSystem([], { brand: 'x', light: { ground: '#3A3A3A', pigment: '#0F62FE' } });
    const ink = r.unmet.find((m) => m.name === 'ink');
    expect(ink).toMatchObject({ theme: 'light', name: 'ink', min: 4.5 });
    expect(ink && 'with' in ink && ink.with).toMatch(/ground|surface/);
    expect(faultsIn(r.system).faults.some((f) => f.theme === 'light' && f.name === 'ink' && /needs 4\.5/.test(f.fault))).toBe(true);
  });
});

describe('what is measured', () => {
  it('is every pair of the engine\'s own list', () => {
    // The light on the Tile is asked twice: lit, and as the dot of a look that gives off none.
    for (const theme of THEMES) expect(needs(theme)).toHaveLength(PAIRS.length + MIXES.length + AVATARS.tints.length + 2);
  });
  it('works out a computed colour as the engine does', () => {
    for (const { r } of made) for (const theme of THEMES) {
      const c = of(r.system, theme) as Record<string, string>, engine = compute(theme, c, false);
      for (const name of new Set(PAIRS.flatMap(([fg, bg]) => [fg, ...[bg].flat()]).filter((n) => !(n in c)))) {
        const want = engine[name]!.value as { components: number[]; alpha: number };
        [...want.components, want.alpha].forEach((n, i) => expect(computedColour(theme, name, c)![i], `${theme} ${name}`).toBeCloseTo(n, 2));
      }
    }
  });
  it('tells the chart\'s six apart, and lets only the first be a grey', () => {
    const c = of(made.find((m) => m.name === 'grey')!.r.system, 'light');
    expect(lch(c['series-1']!).C).toBeLessThan(CHART.chroma);
    expect(chartFaults('light', c)).toEqual([]);
    expect(chartFaults('light', { ...c, 'series-3': c['series-1']! }).map((f) => f.name)).toContain('series-3');
    expect(chartFaults('light', { ...c, 'series-3': c['series-2']! }).some((f) => /colour-blind/.test(f.fault))).toBe(true);
  });
  it('measures nothing against a name nobody has decided', () => {
    const waiting = solve(fill({ ...made[0]!.r.system, light: {} , dark: {} }));
    expect(waiting.unmet).toEqual([]);
    expect(faultsIn(waiting.system).faults.find((f) => f.theme === 'light' && f.name === 'ground')?.fault).toMatch(/^is unset/);
  });
  it('reads every colour a brand may be written in', () => {
    expect(paint('oklch(0.5 0.1 250)')).toHaveLength(4);
    const r = designSystem([], { brand: 'x', light: { ground: 'oklch(0.99 0.002 250)', pigment: 'oklch(0.5 0.18 255)' } });
    expect(faultsIn(r.system).faults).toEqual([]);
  });
});
