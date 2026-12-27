/**
 * What each painted box of a page is for. Works on the facts `walk.ts` returned, so it runs, and is tested, without a
 * browser. A picture, a cookie banner and a chat bubble take the room they take and set no role.
 */
import type { Role, Theme } from '../evidence.ts';
import { apart, chroma, contrast, join, onto, themeOf, toHex } from './colour.ts';
import type { Pixels } from './png.ts';
import { PICTURE, Surface, type Painted } from './surface.ts';
import type { RawBox, RawPage } from './walk.ts';

export type View = { file: string; asked: Theme; width: number; page: RawPage; boxes: RawBox[]; pixels: Pixels | null };
export type Part = {
  box: RawBox; role: Role; paint: 'fill' | 'gradient' | 'line' | 'words';
  value: string; on: string | null; area: number; count: number;
};
export type Button = { control: RawBox; box: RawBox; value: string; on: string; letters: number; score: number };
export type ReadView = { view: View; theme: Theme; ground: string; pictures: number; parts: Part[]; buttons: Button[]; roles: Map<number, Role> };

const wide = (b: RawBox, w: number) => b.r[2] >= w * 0.86;
const covers = (b: RawBox, c: RawBox) => b.r[2] >= c.r[2] * 0.7 && b.r[3] >= c.r[3] * 0.6 && b.r[2] <= c.r[2] * 1.15 + 8 && b.r[3] <= c.r[3] * 1.3 + 8;
const isInput = (b: RawBox) => /^(textarea|select)$/.test(b.tag) || /^(textbox|combobox|searchbox)$/.test(b.role) || (b.tag === 'input' && !/^(submit|button|reset|image|checkbox|radio|range|hidden|file|color)$/.test(b.type));

/** The first reading of a view: what is seen, and every part but the choice between main and second buttons. */
export function readView(view: View): ReadView {
  const { page, boxes } = view, W = page.width, H = page.height;
  const surface = new Surface(W, H, toHex(page.canvas), view.pixels);
  const painted = new Map<number, Painted>();
  const lay = (b: RawBox) => {
    // What floats over the page hides it and is not it: the page is weighed as if it were gone.
    if (b.aside || (!b.fill && !b.picture && !b.stops.length)) return;
    if (b.picture === 'svg' && b.r[2] * b.r[3] < 4096) return;
    const p: Painted = { v: b.v, fill: b.fill, picture: Boolean(b.picture) || b.stops.length > 0 };
    surface.lay(p); painted.set(b.i, p);
  };
  // A box held in place is drawn over the page, whatever its place in the source.
  for (const b of boxes) if (!b.fixed) lay(b);
  for (const b of boxes) if (b.fixed) lay(b);
  // Every height within 160 px of words, of a picture or of a control, and the first screen.
  const busy = new Uint8Array(H + 1); busy.fill(1, 0, Math.min(H, 900));
  for (const b of boxes) if (!b.aside && (b.words || b.picture || b.ctl === b.i) && b.v[3] < H * 0.6) busy.fill(1, Math.max(0, Math.floor(b.v[1] - 160)), Math.min(H, Math.ceil(b.v[1] + b.v[3] + 160)));
  const rest = surface.settle((y) => busy[y] === 1);

  const parent = (b: RawBox) => (b.p >= 0 ? boxes[b.p] : undefined);
  const letters = new Map<number, number>(), pictured = new Set<number>();
  for (const b of boxes) {
    if (b.words) for (let at: RawBox | undefined = b, n = 0; at && n < 40; at = parent(at), n++) letters.set(at.i, (letters.get(at.i) ?? 0) + b.words.n);
    if (b.picture) for (let at = parent(b), n = 0; at && n < 40; at = parent(at), n++) pictured.add(at.i);
  }
  const roles = new Map<number, Role>();
  const set = (b: RawBox, role: Role) => { if (!roles.has(b.i)) roles.set(b.i, role); };

  // Controls: the box that paints a control may be the control, a box inside it, or one drawn before or after it.
  const inside = new Map<number, RawBox[]>();
  for (const b of boxes) if (b.ctl >= 0 && !b.aside) inside.set(b.ctl, [...(inside.get(b.ctl) ?? []), b]);
  const buttons: Button[] = [];
  const kind = new Map<number, 'button' | 'plain' | 'input'>();
  for (const [ctl, group] of inside) {
    const c = boxes[ctl]!;
    if (isInput(c)) {
      kind.set(ctl, 'input');
      let body: RawBox | undefined = group.find((b) => (b.fill || b.line) && covers(b, c));
      for (let at = parent(c), n = 0; !body?.line && at && n < 4; at = parent(at), n++) if ((at.line || at.fill) && at.r[3] <= c.r[3] * 2 && at.r[3] <= 80 && at.r[2] <= c.r[2] + 160) body = at;
      if (body && body.r[3] >= 20 && body.r[3] <= 90) set(body, 'input');
      continue;
    }
    const h = c.r[3], w = c.r[2];
    if (c.tag === 'input' && !/^(submit|button|reset)$/.test(c.type)) { kind.set(ctl, 'plain'); continue; }
    if (h < 22 || h > 84 || w < 24 || w > Math.max(520, W * 0.36)) { if (h <= 84) kind.set(ctl, 'plain'); continue; }
    // A raised button is two boxes, one over the other: its colour is the one that is seen, and the lower one is its edge.
    const filled = group.filter((b) => ((b.fill && (painted.get(b.i)?.value ?? null)) || b.stops.length) && covers(b, c)), under = filled[0];
    const body = (under && !under.stops.length ? filled.slice(1).findLast((b) => !b.stops.length && (painted.get(b.i)?.area ?? 0) > (painted.get(under.i)?.area ?? 0)) : undefined) ?? under ?? group.find((b) => b.line && b.line.sides >= 3 && covers(b, c));
    const n = letters.get(ctl) ?? 0;
    const square = !n || w < h * 1.25;
    if (!body || n > 48) { kind.set(ctl, 'plain'); continue; }
    kind.set(ctl, 'button');
    const p = painted.get(body.i), on = p?.on ?? surface.under(body.v);
    const value = body.stops.length ? toHex(body.stops[0]!) : p?.value ?? '';
    // A current place, a tab and a small mark in the navigation are not what a page asks a person to press.
    if (body.place || c.role === 'tab') { set(body, 'place'); continue; }
    buttons.push({ control: c, box: body, value, on, letters: square ? 0 : n, score: value ? score(value, on, c, square) : 0 });
  }

  for (const b of boxes) {
    if (b.aside || roles.has(b.i)) continue;
    if (b.ctl >= 0 && kind.has(b.ctl)) { if (b.place && (b.fill || b.line)) set(b, 'place'); continue; }
    const n = letters.get(b.i) ?? 0, [, y, w, h] = b.r;
    const shows = Boolean(b.fill || b.line || b.shadow || b.stops.length);
    if (b.place && shows && h <= 90) set(b, 'place');
    else if (b.nav === b.i && h > 24 && ((y < 200 && h < 220 && w > W * 0.5) || (h > 500 && w < Math.max(420, W * 0.3)))) set(b, 'frame');
    else if (b.head && b.fill) set(b, 'table-head');
    else if ((h <= 2 || w <= 2) && b.fill) set(b, 'line');
    else if (shows && n > 0 && n <= 28 && h >= 14 && h <= 36 && w >= 18 && w <= 220 && !(w < h * 1.3 && b.corner >= h / 2 - 1) && !b.head && !b.row && b.nav < 0 && b.r[2] < W * 0.5 && (b.fill || (b.line?.sides ?? 0) === 4)) set(b, 'tag');
    else if (shows && !wide(b, W) && w >= Math.min(160, W * 0.4) && h >= 64 && b.v[2] * b.v[3] < W * H * 0.55 && (n > 0 || pictured.has(b.i)) && !b.picture && (b.fill || b.stops.length || (b.line?.sides ?? 0) >= 3 || b.shadow) && !b.row) set(b, 'card');
    else if (W < 600 && shows && w >= W * 0.6 && w < W - 8 && h >= 64 && h < 1200 && n > 0 && ((b.line?.sides ?? 0) >= 3 || b.corner > 0) && !b.picture) set(b, 'card');
  }

  // The ground is the paper most of the page is seen to lie on: full-width boxes and the page itself, never a card.
  const papers = boxes.filter((b) => !b.aside && !roles.has(b.i) && b.ctl < 0 && b.fill && !b.picture && painted.get(b.i)?.value && (wide(b, W) || b.r[2] * b.r[3] > W * H * 0.3));
  const weighed = join([
    { value: toHex(page.canvas), weight: rest.paper, box: null as RawBox | null },
    ...papers.map((b) => ({ value: painted.get(b.i)!.value!, weight: painted.get(b.i)!.area ?? 0, box: b as RawBox | null })),
  ]);
  const ground = weighed[0]?.weight ? weighed[0].value : toHex(page.canvas);
  const parts: Part[] = [];
  for (const b of papers) set(b, apart(painted.get(b.i)!.value!, ground) < 1.2 ? 'ground' : 'section');
  if (rest.paper > 0) parts.push({ box: boxes[0]!, role: apart(toHex(page.canvas), ground) < 1.2 ? 'ground' : 'section', paint: 'fill', value: toHex(page.canvas), on: null, area: rest.paper, count: 1 });

  const all = W * H;
  for (const b of boxes) {
    if (b.aside) continue;
    const p = painted.get(b.i), role = roles.get(b.i) ?? 'other', area = p?.area ?? 0;
    const on = p?.on ?? null;
    if (b.fill && p?.value && !b.stops.length && !b.picture && !buttons.some((x) => x.box === b)) {
      if (area > 0 && (role !== 'other' || area > 0.0004)) parts.push({ box: b, role, paint: 'fill', value: p.value, on: role === 'ground' ? null : on, area, count: 1 });
    }
    // A frame that paints nothing of its own shows what it lies on.
    if (role === 'frame' && !b.fill && !b.stops.length) { const under = surface.under([b.v[0], b.v[1], b.v[2], b.v[3]]); if (under !== PICTURE) parts.push({ box: b, role, paint: 'fill', value: under, on: under, area: b.v[2] * b.v[3] / all, count: 1 }); }
    if (b.stops.length && b.v[2] * b.v[3] > 200) for (const s of b.stops) parts.push({ box: b, role, paint: 'gradient', value: onto(s, on && on !== PICTURE ? on : ground), on, area: b.v[2] * b.v[3] / all / b.stops.length, count: 1 });
    if (b.line && !buttons.some((x) => x.box === b)) {
      const lies = b.fill && p?.value ? p.value : on && on !== PICTURE ? on : surface.under(b.v);
      const value = lies === PICTURE ? (b.line.c[3] > 0.85 ? toHex(b.line.c) : null) : onto(b.line.c, lies);
      if (value && (lies === PICTURE || apart(value, lies) > 0.6)) parts.push({ box: b, role: role === 'other' || role === 'ground' || role === 'section' ? 'line' : role, paint: 'line', value, on: lies, area: Math.max(b.v[2], b.v[3]) * b.line.w * Math.max(1, b.line.sides / 2) / all, count: 1 });
    }
  }
  words(view, surface, roles, buttons, kind, parts, all);
  return { view, theme: themeOf(ground), ground, pictures: rest.pictures, parts, buttons, roles };
}

/** How much a filled control looks like the one to press: how it stands from its ground, its hue, its place and its size. */
function score(value: string, on: string, c: RawBox, square: boolean): number {
  // A bright green on white is as pale as a grey and is still the first thing seen, so its hue counts as well as its light.
  const stands = on === PICTURE ? 0.6 : Math.min(1, Math.max((contrast(value, on) - 1) / 2, (chroma(value) - chroma(on)) / 0.16));
  if (stands < 0.12) return 0;
  return stands * (1 + 0.9 * Math.min(1, chroma(value) / 0.14)) * (c.r[1] < 1000 ? 2 : 1) * (square ? 0.15 : 1) * Math.min(1.5, Math.sqrt(c.r[2] * c.r[3]) / 70);
}

function words(view: View, surface: Surface, roles: Map<number, Role>, buttons: Button[], kind: Map<number, string>, parts: Part[], all: number) {
  const { boxes, page } = view;
  const own = boxes.filter((b) => b.words && !b.aside && b.words.face >= 0);
  const body = new Map(buttons.map((b) => [b.control.i, b]));
  const free = own.filter((b) => b.ctl < 0 && b.nav < 0 && b.words!.c[3] > 0.1 || /^h[1-6]$/.test(b.tag));
  const sizes = free.filter((b) => b.words!.n >= 4 && b.words!.r[1] < 2400).map((b) => page.faces[b.words!.face]!.size);
  const largest = Math.max(0, ...sizes), first = Math.max(0, ...boxes.filter((b) => b.words && b.tag === 'h1' && !b.aside).map((b) => page.faces[b.words!.face]!.size));
  const drawn = new Set<string>(), floating = boxes.filter((b) => b.aside && b.fill).map((b) => b.v);
  // What floats over words hides them in the picture, so the picture is not asked about those.
  const hidden = (r: number[]) => floating.some((f) => r[0]! < f[0] + f[2] && f[0] < r[0]! + r[2]! && r[1]! < f[1] + f[3] && f[1] < r[1]! + r[3]!);
  for (const b of own) {
    const w = b.words!, f = page.faces[w.face]!, place = `${w.r.map(Math.round).join()} ${w.n}`;
    // The same words laid twice in one place, one blended over the other, are read once.
    if (drawn.has(place)) continue;
    drawn.add(place);
    let role: Role | null = null;
    for (let at: RawBox | undefined = b, n = 0; at && n < 12 && !role; at = at.p >= 0 ? boxes[at.p] : undefined, n++) { const r = roles.get(at.i); if (r === 'tag' || r === 'place' || r === 'input' || r === 'table-head') role = r; }
    if (b.head) role = 'table-head';
    const button = b.ctl >= 0 ? body.get(b.ctl) : undefined;
    if (!role && button) role = 'main-button'; // settled with its button, in `settleButtons`
    if (!role && b.nav >= 0) for (let at: RawBox | undefined = b, n = 0; at && n < 40 && !role; at = at.p >= 0 ? boxes[at.p] : undefined, n++) if (roles.get(at.i) === 'frame') role = 'frame';
    if (!role && b.ctl >= 0 && kind.get(b.ctl) === 'plain' && boxes[b.ctl]!.tag === 'a' && f.size < 24) role = 'link';
    if (!role) {
      const strong = f.weight >= 500 || f.size >= 22;
      if (f.size >= 24 && (b.tag === 'h1' || (first ? f.size >= first * 0.94 : f.size >= largest * 0.85))) role = 'title';
      else if (/^h[1-6]$/.test(b.tag) && f.size >= 15 || (f.size >= 18 && strong)) role = 'heading';
      else role = f.size <= 13 ? 'small' : 'text';
    }
    const on = button?.value || surface.under(w.r);
    let value = w.c[3] < 0.1 ? null : on === PICTURE ? (w.c[3] > 0.85 ? toHex(w.c) : null) : onto(w.c, on);
    // Words nobody can see are not evidence of a colour.
    if (value === null || (on !== PICTURE && apart(value, on) < 2)) { if (w.c[3] >= 0.1) continue; }
    if (value && on !== PICTURE && f.size >= 24 && !hidden(w.r)) value = surface.wordsSeen(w.r, value, on);
    parts.push({ box: b, role, paint: 'words', value: value ?? '', on, area: Math.min(1, w.n * f.size * f.size * 0.14 / all), count: w.n });
  }
}

/**
 * Which buttons are the main one, over every view of one theme: the colour whose buttons look most like the one to press.
 * A photograph never takes part, however large, because only a control is weighed.
 */
export function settleButtons(views: ReadView[]): string | null {
  const all = views.flatMap((v) => v.buttons.map((b) => ({ v, b })));
  const groups = join(all.filter(({ b }) => b.score > 0).map(({ b }) => ({ value: b.value, weight: b.score })), 2.5);
  const main = groups[0]?.value ?? null;
  for (const { v, b } of all) {
    const role: Role = main && b.value && b.score > 0 && apart(b.value, main) <= 2.5 ? 'main-button' : 'second-button';
    v.roles.set(b.box.i, role);
    const W = v.view.page.width * v.view.page.height, area = b.box.v[2] * b.box.v[3] / W;
    if (b.box.stops.length) for (const s of b.box.stops) v.parts.push({ box: b.box, role, paint: 'gradient', value: toHex(s), on: b.on, area: area / b.box.stops.length, count: 1 });
    else if (b.value) v.parts.push({ box: b.box, role, paint: 'fill', value: b.value, on: b.on, area, count: 1 });
    if (b.box.line) { const lies = b.value || b.on; const value = lies === PICTURE ? toHex(b.box.line.c) : onto(b.box.line.c, lies); if (lies === PICTURE || apart(value, lies) > 0.6) v.parts.push({ box: b.box, role, paint: 'line', value, on: lies, area: (b.box.v[2] + b.box.v[3]) * 2 * b.box.line.w / W, count: 1 }); }
    for (const p of v.parts) if (p.paint === 'words' && p.box.ctl === b.control.i && p.role === 'main-button') p.role = role;
  }
  return main;
}
