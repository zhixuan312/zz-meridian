import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** The corners the engine works out, read from the stylesheet it writes and evaluated as a browser does. */
const ROOT = path.resolve(import.meta.dirname, '..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const root = new Map([.../^:root\{\n([\s\S]*?)\n\}/m.exec(read('src/styles/tokens.css'))![1]!.matchAll(/--([\w-]+):([^;]+);/g)].map((m) => [m[1]!, m[2]!]));

/** A length in pixels from `min()`, `max()`, `calc()` and the four operations; a name takes `given` before the file's own. */
function px(css: string, given: Record<string, number>): number {
  const text = css.replace(/var\(--([\w-]+)\)/g, (_, name: string) => `(${name in given ? given[name] : px(root.get(name)!, given)})`);
  let i = 0;
  const space = () => { while (text[i] === ' ') i++; };
  const list = (): number[] => { const out = [sum()]; for (space(); text[i] === ','; space()) { i++; out.push(sum()); } i++; return out; };
  const one = (): number => {
    space();
    const m = /^(min|max|calc)?\(/.exec(text.slice(i));
    if (m) { i += m[0].length; const v = list(); return m[1] === 'min' ? Math.min(...v) : m[1] === 'max' ? Math.max(...v) : v[0]!; }
    const n = /^-?[\d.]+/.exec(text.slice(i));
    if (!n) throw new Error(`cannot read "${text.slice(i)}" of ${css}`);
    i += n[0].length;
    if (text.startsWith('px', i)) i += 2;
    return Number(n[0]);
  };
  const product = (): number => { let v = one(); for (space(); text[i] === '*' || text[i] === '/'; space()) { const op = text[i++]; const r = one(); v = op === '*' ? v * r : v / r; } return v; };
  const sum = (): number => { let v = product(); for (space(); text[i] === '+' || text[i] === '-'; space()) { const op = text[i++]; const r = product(); v = op === '+' ? v + r : v - r; } return v; };
  return sum();
}
const STEPS = ['radius-xs', 'radius-sm', 'radius-md', 'radius-lg', 'radius-xl', 'radius-pill'] as const;
const corners = (control: number, card: number, pointer: 0 | 1) => Object.fromEntries(STEPS.map((n) => [n, px(root.get(n)!, { 'radius-control': control, 'radius-card': card, pointer })])) as Record<(typeof STEPS)[number], number>;

/** Whether a corner of `inner`, `gap` inside one of `outer`, stays within its curve. */
const fits = (outer: number, inner: number, gap: number) => Math.SQRT2 * (outer - gap - inner) <= outer - inner || outer - gap - inner <= 0;

describe('the corners a look does not set', () => {
  it('are Meridian\'s own at 10 and 16, under a finger and under a pointer', () => {
    expect(root.get('radius-control')).toBe('10px');
    expect(root.get('radius-card')).toBe('16px');
    expect(corners(10, 16, 0)).toEqual({ 'radius-xs': 5, 'radius-sm': 8, 'radius-md': 10, 'radius-lg': 16, 'radius-xl': 24, 'radius-pill': 40 });
    expect(corners(10, 16, 1)['radius-xl']).toBe(16);
    expect(read('src/styles/base.css')).toMatch(/:root \{[^}]*--pointer: 1;/);
  });

  it('are all square at 0', () => {
    for (const pointer of [0, 1] as const) expect(Object.values(corners(0, 0, pointer))).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('never make a checkbox a circle, and never go under nothing or over 32', () => {
    for (const control of [0, 1, 2, 4, 6, 8, 10, 12, 16, 24, 999]) for (const card of [0, 4, 8, 12, 16, 20, 24]) {
      const c = corners(control, card, 0);
      // A checkbox is 16px wide: at 8 it is a circle and reads as a radio.
      expect(c['radius-xs'], `${control}/${card}`).toBeLessThanOrEqual(6);
      expect(Math.min(...Object.values(c)), `${control}/${card}`).toBeGreaterThanOrEqual(0);
      expect(c['radius-xl'], `${control}/${card}`).toBeLessThanOrEqual(32);
    }
  });

  it('keep every nested corner inside its parent\'s, at 0, at Meridian\'s own and at 24', () => {
    for (const [control, card] of [[0, 0], [10, 16], [24, 24], [4, 6], [8, 12], [999, 20]] as const) {
      const c = corners(control, card, 0), at = `${control}/${card}`;
      // A segment inside its track: 2px of room, and a track is a control 32 high, so its corner is 16 at most.
      const track = Math.min(c['radius-md'], 16), segment = Math.min(c['radius-sm'], 14);
      expect(fits(track, segment, 2), `segment ${at}`).toBe(true);
      // An item inside a menu: 4px of room.
      expect(fits(c['radius-lg'], c['radius-sm'], 4), `menu item ${at}`).toBe(true);
    }
  });

  it('leave what is round for its meaning round, whatever a look sets', () => {
    expect(root.get('radius-full')).toBe('9999px');
    const round: Record<string, RegExp> = {
      'radio-group': /peer relative grid size-4 shrink-0 place-items-center rounded-full/, switch: /items-center rounded-full border/, 'status-dot': /size-2 shrink-0 rounded-full/,
      avatar: /overflow-hidden rounded-full/, spinner: /spin block rounded-full/,
    };
    for (const [part, drawn] of Object.entries(round)) expect(read(`src/components/ui/${part}/index.tsx`), part).toMatch(drawn);
  });

  it('are the only corners a part draws: none is a number of its own', () => {
    const own: string[] = [];
    for (const f of fs.readdirSync(path.join(ROOT, 'src/components'), { recursive: true, encoding: 'utf8' })) {
      if (!f.endsWith('.tsx') || f.endsWith('preview.tsx')) continue;
      for (const m of read(`src/components/${f}`).matchAll(/rounded(?:-[a-z]{1,2})?-\[(?!inherit)([^\]]+)\]/g)) if (!m[1]!.includes('var(--radius-')) own.push(`${f}: ${m[0]}`);
    }
    expect(own).toEqual([]);
  });
});
