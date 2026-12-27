// @vitest-environment node
// A fresh agent learned PostHog with the packed skill and got three things that were not PostHog's: the edge under its
// raised button for the button's colour, a flag-signs font for its typeface, and the sign-in box's corner for a card's.
import { describe, expect, it } from 'vitest';
import type { Evidence } from '../scripts/learn/evidence.ts';
import { faceOf, type FaceUse } from '../scripts/learn/lib/gather.ts';
import { readView, settleButtons, type View } from '../scripts/learn/lib/roles.ts';
import type { RawBox, RawPage, Rgba } from '../scripts/learn/lib/walk.ts';
import { valuesFrom } from '../scripts/learn/values.ts';

const box = (i: number, p: number, r: RawBox['r'], more: Partial<RawBox> = {}): RawBox => ({
  i, p, r, v: r, tag: 'div', role: '', type: '', fill: null, stops: [], picture: null, line: null, corner: 6, shadow: null, inset: 0,
  ctl: -1, nav: -1, place: false, head: false, row: false, fixed: false, aside: false, pseudo: false, logo: false, words: null, ...more,
});
const FACE: RawPage['faces'][number] = { stack: ['Flag Signs', 'RoundHog', 'sans-serif'], weight: 700, axis: 0, size: 15, track: 0, caps: false, lineHeight: 24 };
const AMBER: Rgba = [235, 157, 42, 1], EDGE: Rgba = [205, 132, 7, 1];
const view = (boxes: RawBox[]): View => ({
  file: 'page.png', asked: 'light', width: 1440, pixels: null, boxes,
  page: { width: 1440, height: 900, full: 900, canvas: [255, 255, 255, 1], boxes: boxes.length, faces: [FACE], declared: [], links: [], frames: 0, closed: 0, framed: null, cut: false },
});

describe('what a page paints is read for what a person sees', () => {
  it('a raised button is the colour of its face, not of the edge under it', () => {
    const read = readView(view([
      box(0, -1, [0, 0, 1440, 900]),
      box(1, 0, [766, 348, 203, 47], { tag: 'button', ctl: 1, fill: EDGE }),
      box(2, 1, [765, 345, 204, 45], { ctl: 1, fill: AMBER, words: { n: 11, c: [0, 0, 0, 1], r: [800, 356, 130, 20], face: 0, under: false } }),
    ]));
    expect(settleButtons([read])).toBe('#EB9D2A');
    expect(read.parts.filter((p) => p.role === 'main-button').map((p) => [p.paint, p.value, p.on])).toContainEqual(['words', '#000000', '#EB9D2A']);
  });

  it('a plain button stays the colour of its own box, whatever small thing lies on it', () => {
    const read = readView(view([
      box(0, -1, [0, 0, 1440, 900]),
      box(1, 0, [100, 100, 200, 44], { tag: 'button', ctl: 1, fill: AMBER, words: { n: 9, c: [0, 0, 0, 1], r: [120, 110, 90, 20], face: 0, under: false } }),
      box(2, 1, [270, 112, 20, 20], { ctl: 1, fill: EDGE }),
    ]));
    expect(settleButtons([read])).toBe('#EB9D2A');
  });

  it('a typeface is the one that drew the words, not a font of signs listed before it', () => {
    const v = view([box(0, -1, [0, 0, 300, 20], { words: { n: 9, c: [0, 0, 0, 1], r: [0, 0, 90, 20], face: 0, under: false } })]), read = readView(v);
    const use: FaceUse = { view: read, face: 0, raw: FACE, role: 'text', letters: 9, part: read.parts.find((p) => p.paint === 'words')! };
    const drawn = (name: string, system: boolean) => faceOf(use, { darkness: 0.27, widthPerEm: 0.48, drawn: name, system });
    expect(drawn('RoundHog SemiBold', false)).toMatchObject({ name: 'RoundHog', loaded: true });
    // Nothing of the page's own arrived: what the page asks for first is all there is to say.
    expect(drawn('Helvetica', true)).toMatchObject({ name: 'Flag Signs', loaded: false });
  });
});

const source = (ref: string, corner: number): Evidence => {
  const seen = { file: 'page.png', theme: 'light' as const, width: 1440 };
  return {
    source: { kind: 'site', ref, read: '2026-12-28' }, pictures: ['page.png'], themes: { light: { ground: '#F3F4F0', answers: ['light'], picture: 'page.png' } },
    colours: [{ value: '#EB9D2A', paint: 'fill', area: 0.01, role: 'main-button', on: '#F3F4F0', count: 1, seen }],
    faces: [], corners: [{ role: 'card', px: corner, round: false, count: 1, height: 400, seen }], lines: [], shadows: [], density: [], arranged: [], declared: [], logos: [], notes: [],
  };
};
describe('a page to sign in on', () => {
  const door = source('https://us.example.com/login', 16), shop = source('https://example.com/', 6);
  it('does not say what a card is where another page does, though it outranks that page', () => {
    expect(valuesFrom([{ evidence: door, as: 'product' }, { evidence: shop, as: 'marketing' }]).system.both['radius-card']?.value).toBe(6);
  });
  it('is better than nothing', () => {
    expect(valuesFrom([{ evidence: door, as: 'product' }]).system.both['radius-card']?.value).toBe(16);
  });
});
