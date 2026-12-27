import { describe, expect, it } from 'vitest';
import { emptyEvidence, type Arrangement, type Evidence } from '../scripts/learn/evidence.ts';
import { arrangementOf } from '../scripts/learn/lib/arrange.ts';
import { readView, type View } from '../scripts/learn/lib/roles.ts';
import type { RawBox, RawFace } from '../scripts/learn/lib/walk.ts';
import { fill } from '../scripts/learn/rules.ts';
import { solve } from '../scripts/learn/solve.ts';
import { designSystem } from '../scripts/learn/values.ts';

const BLACK: RawBox['fill'] = [0, 0, 0, 1];
let n = 0;
const box = (r: RawBox['r'], over: Partial<RawBox> = {}): RawBox => ({ i: n++, p: -1, r, v: r, tag: 'div', role: '', type: '', fill: null, stops: [], picture: null, line: null, corner: 0, shadow: null, inset: 0, ctl: -1, nav: -1, place: false, head: false, row: false, fixed: false, aside: false, pseudo: false, logo: false, words: null, ...over });
const face = (size: number, weight: number): RawFace => ({ stack: ['Sans'], weight, axis: 0, size, track: 0, caps: false, lineHeight: size });
const words = (face: number, letters: number, y: number) => box([100, y, 400, 40], { words: { n: letters, c: [0, 0, 0, 1], r: [100, y, 400, 40], face, under: false } });
function view(title: [number, number], body: number, boxes: () => RawBox[]): View {
  n = 0;
  return { file: 'page.png', asked: 'light', width: 1440, pixels: null, boxes: [words(0, 12, 200), words(1, 900, 400), ...boxes()], page: { width: 1440, height: 4000, full: 4000, canvas: [255, 255, 255, 1], boxes: 0, faces: [face(...title), face(body, 400)], declared: [], links: [], frames: 0, closed: 0, framed: null, cut: false } };
}
const many = (count: number, make: (i: number) => RawBox) => Array.from({ length: count }, (_, i) => make(i));

describe('how a page is put together, read off its boxes', () => {
  it('counts fields of colour, boxes, hairlines and rows, and the largest words', () => {
    const got = arrangementOf(view([104, 800], 18, () => [
      box([0, 0, 1440, 700], { fill: [159, 232, 112, 1] }), box([40, 800, 600, 400], { fill: [22, 51, 0, 1], corner: 32 }), box([40, 1300, 600, 400], { fill: [240, 240, 240, 1], corner: 32 }),
      ...many(3, (i) => box([40 + i * 320, 1800, 300, 200], { line: { c: BLACK!, w: 1, sides: 4 } })),
      ...many(4, (i) => box([0, 2100 + i * 90, 1440, 1], { fill: BLACK })), ...many(5, (i) => box([40, 2600 + i * 40, 900, 40], { row: true })),
    ]));
    expect(got).toMatchObject({ title: 104, weight: 800, body: 18, fields: 2, fill: '#9FE870', tall: true, boxed: 3, lines: 4, rows: 5, side: null });
  });
  it('tells a product by the column at its left, and a sheet laid beside one', () => {
    const column = () => box([0, 0, 240, 900], { nav: 2 });
    expect(arrangementOf(view([20, 600], 14, () => [column()]))?.side).toBe('flush');
    expect(arrangementOf(view([20, 600], 14, () => [column(), box([240, 8, 1190, 880], { corner: 10, fill: [250, 250, 250, 1] })]))?.side).toBe('inset');
  });
  it('says nothing of a page with no words on it', () => {
    expect(arrangementOf({ ...view([20, 600], 14, () => []), boxes: [box([0, 0, 1440, 900])] })).toBeNull();
  });
});

const seen = { file: 'page.png', theme: 'light' as const, width: 1440 };
const site = (theme: 'light' | 'dark', ...arranged: Partial<Arrangement>[]): Evidence => ({
  ...emptyEvidence('site', 'https://halyard.example/'), pictures: ['page.png'], themes: { [theme]: { ground: theme === 'dark' ? '#0B0C0E' : '#FFFFFF', answers: [theme], picture: 'page.png' } },
  arranged: arranged.map((a) => ({ title: 48, weight: 600, body: 16, tall: true, fields: 0, fill: null, boxed: 0, lines: 0, rows: 0, side: null, seen, ...a })),
});
const wordsOf = (e: Evidence) => { const { system, open } = designSystem([e]); return { words: ['shell', 'hold', 'scale', 'trend'].map((name) => system.both[name]!.value).join(' '), open: open.filter((o) => o.theme === 'both').map((o) => o.name), system }; };

describe('the words that arrange a page', () => {
  it('follow from what the pages hold many of, and how large their words are', () => {
    expect(wordsOf(site('light', { title: 104, weight: 800, body: 20, fields: 3 })).words).toBe('top bands loud bars');
    expect(wordsOf(site('light', { title: 56, weight: 300, lines: 11 })).words).toBe('side open fine pen');
    expect(wordsOf(site('dark', { title: 44, weight: 590, body: 15 }, { rows: 57 })).words).toBe('inset rows small line');
    expect(wordsOf(site('light', { title: 60, weight: 600, body: 18, boxed: 12 })).words).toBe('top cards even bars');
    expect(wordsOf(site('light', { title: 80, weight: 500, boxed: 20 })).words).toBe('top cards fine bars');
  });
  it('draw the days of a brand that washes its pages in colour as a line over a wash', () => {
    const washed = site('light', { title: 56, weight: 300, lines: 11 });
    washed.colours = [{ value: '#F582F5', paint: 'gradient', area: 0.07, role: 'other', on: null, count: 1, seen }];
    expect(wordsOf(washed).words).toBe('side open fine line');
    washed.colours[0]!.value = '#F4F4F4';
    expect(wordsOf(washed).words).toBe('side open fine pen');
  });
  it('weigh the first page over one deep in the site', () => {
    expect(wordsOf(site('light', { title: 64, weight: 400, boxed: 4 }, { lines: 5 })).words).toBe('top cards fine bars');
  });
  it('take a loud brand with no field of colour to cards, and one page behind a question for no page', () => {
    expect(wordsOf(site('light', { title: 64, weight: 700, body: 17 })).words).toBe('top cards loud bars');
    expect(wordsOf(site('light', { title: 20, weight: 700, tall: false }, { title: 104, weight: 800, fields: 3 })).words).toBe('top bands loud bars');
  });
  it('lay the leading figure on the largest field of colour, where the parts lie on fields', () => {
    const { system } = wordsOf(site('light', { title: 104, weight: 800, fields: 3, fill: '#9FE870' }));
    expect(system.light.tile).toMatchObject({ value: '#9FE870', from: 'measured' });
    expect(wordsOf(site('light', { title: 48, boxed: 12, fields: 1, fill: '#9FE870' })).system.light.tile!.value).not.toBe('#9FE870');
  });
  it('read the navigation off a product, and name it as worth a look where none was seen', () => {
    expect(wordsOf(site('light', { title: 60, boxed: 12 })).open).toContain('shell');
    const product = wordsOf(site('light', { title: 60, boxed: 12, side: 'inset' }));
    expect(product.words).toBe('inset cards even bars');
    expect(product.open).not.toContain('shell');
    expect(product.system.both.shell!.from).toBe('measured');
  });
  it('are filled from the weight of a title where only slides were given, and by rule where nothing was', () => {
    const deck: Evidence = { ...emptyEvidence('pptx', 'deck.pptx'), themes: { light: { ground: '#FFFFFF', answers: ['light'], picture: null } }, faces: [{ name: 'Sans', drawn: null, loaded: false, kind: 'sans', role: 'title', declared: 800, darkness: null, widthPerEm: null, measuredOn: null, size: 40, track: 0, caps: false, letters: 40, seen: { file: null, theme: 'light' } }] };
    expect(wordsOf(deck).words).toBe('top bands loud bars');
    expect(wordsOf({ ...deck, faces: [] }).words).toBe('top cards even bars');
  });
  it('give a loud brand its title at the weight of its largest words', () => {
    expect(wordsOf(site('light', { title: 104, weight: 800, fields: 3 })).system.both.scale!.why).toBe('its largest words are 104px at 800, beside text of 16px');
  });
});

describe('a site that was read before its arrangement was', () => {
  const old = (arranged?: unknown) => ({ ...site('light'), arranged }) as Evidence;
  it('moves nothing, says to read it again, and names the navigation as worth a look', () => {
    for (const kept of [undefined, [], [null], [{ title: 'large' }]]) {
      const { words, open, system } = wordsOf(old(kept));
      expect([words, open]).toEqual(['side cards even pen', ['shell']]);
      expect(system.both.shell!.why).toMatch(/give its address again/);
    }
  });
  it('is not slides: those have no page, so the navigation is worked out and named too', () => {
    const { words, open } = wordsOf(emptyEvidence('pptx', 'deck.pptx'));
    expect([words, open]).toEqual(['top cards even bars', ['shell']]);
  });
});

describe('a brand that was learned before a page was read this way', () => {
  it('keeps the arrangement it has, and says that learning it again gives its own', () => {
    const { system } = designSystem([site('light', { title: 104, weight: 800, fields: 3 })]);
    for (const name of ['shell', 'hold', 'scale', 'trend']) delete system.both[name];
    const older = fill({ ...system, names: 2 });
    expect(['shell', 'hold', 'scale', 'trend'].map((name) => older.both[name]!.value)).toEqual(['side', 'cards', 'even', 'pen']);
    expect(older.both.shell).toMatchObject({ from: 'ours', why: expect.stringMatching(/learn it again/) });
  });
});

describe('the hue of a brand whose button has none', () => {
  const seenIn = (value: string, over: object) => ({ value, paint: 'fill' as const, area: 0.01, role: 'main-button' as const, on: '#FFFFFF', count: 1, seen, ...over });
  const black = (...more: Evidence['colours']): Evidence => ({ ...site('light', { title: 60 }), colours: [seenIn('#000000', {}), ...more] });
  it('is that of its largest field, over a yellow it set one title in', () => {
    const { light } = wordsOf(black(seenIn('#C7B9FF', { role: 'section', area: 0.19 }), seenIn('#FECC1D', { paint: 'words', role: 'heading', area: 0.0007, count: 35, on: '#000000' }))).system;
    expect(light.accent).toMatchObject({ stated: '#C7B9FF', why: expect.stringMatching(/largest fields/) });
  });
  it('is no focus ring the brand spends nowhere else: that may be the browser’s own blue', () => {
    expect(wordsOf(black(seenIn('#005FCC', { paint: 'line', area: null, state: 'focus' }))).system.light.accent!.value).toBe('#000000');
    expect(wordsOf(black(seenIn('#5E69D1', { paint: 'line', area: null, state: 'focus' }), seenIn('#6873D8', { role: 'tag', count: 3 }))).system.light.accent!.value).toMatch(/^#[56]/);
  });
});

describe('what a second look at Wise found', () => {
  it('a bright pale button outranks a dark one no larger', () => {
    const press = (y: number, fill: RawBox['fill']) => { const b = box([100, y, 160, 48], { tag: 'button', fill, corner: 24 }); b.ctl = b.i; return b; };
    const { buttons } = readView(view([60, 800], 16, () => [press(100, [159, 232, 112, 1]), press(200, [22, 51, 0, 1])]));
    expect(buttons.length).toBe(2);
    expect(buttons[0]!.score).toBeGreaterThan(buttons[1]!.score);
  });
  it('a quiet bar moves away from its paper and never into it', () => {
    const { system } = designSystem([site('dark', {})]), neutral = structuredClone(system);
    neutral.dark.surface = { value: '#161715', from: 'given' }; neutral.dark['chart-neutral'] = { value: '#15210D', from: 'derived' };
    const now = solve(neutral).system.dark, light = (v: unknown) => [1, 3, 5].reduce((a, i) => a + parseInt(String(v).slice(i, i + 2), 16), 0);
    expect(light(now['chart-neutral']!.value)).toBeGreaterThan(light(now.surface!.value));
  });
});
