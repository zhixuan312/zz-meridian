/** Slides and pages of a file as evidence: what each paints, weighed on the same grid as a website. */
import { cleanName, type Corner, type Evidence, type Face, type Line, type Role, type Seen } from '../evidence.ts';
import { apart, contrast, themeOf } from './colour.ts';
import { kindOf } from './gather.ts';
import { PICTURE, Surface, type Painted } from './surface.ts';
import type { Rgba } from './walk.ts';

export type SheetBox = {
  v: number[]; fill: { hex: string; alpha: number } | null; stops?: string[]; picture?: boolean;
  line?: { hex: string; px: number } | null;
  /** In px of the sheet; null for a shape whose corner is not a number the file gives. */
  corner?: number | null;
  role?: Role;
  /** For a shape that is not a box: the area it really fills, in square px. It is counted, and hides nothing. */
  loose?: number;
};
export type SheetWords = {
  v: number[]; letters: number; hex: string | null; face: string; weight: number | null; size: number; role: Role;
  kind?: Face['kind']; track?: number; caps?: boolean; on?: string; widthPerEm?: number | null; darkness?: number | null;
  /** Whether the file carries the face; without it a picture shows a substitute's darkness, which is not given. */
  embedded?: boolean;
};
export type Sheet = { w: number; h: number; paper: string; boxes: SheetBox[]; words: SheetWords[]; file: string | null; ground?: string };

const rgba = (c: { hex: string; alpha: number }): Rgba => [0, 1, 2].map((i) => parseInt(c.hex.slice(1 + i * 2, 3 + i * 2), 16)).concat(c.alpha) as Rgba;
const round = (n: number, by = 1e6) => Math.round(n * by) / by;

/** `ink` measures a run of words from the sheet's picture, once the ground it lies on is known. */
export function gatherSheets(e: Evidence, sheets: Sheet[], ink?: (sheet: Sheet, words: SheetWords, on: string) => number | null): void {
  const whole = sheets.reduce((s, x) => s + x.w * x.h, 0) || 1;
  type Fact = Evidence['colours'][number] & { most: number };
  const facts = new Map<string, Fact>(), corners = new Map<string, Corner>(), lines = new Map<string, Line>(), faces = new Map<string, Face & { ink: number; wide: number; inked: number; widened: number }>();
  for (const sheet of sheets) {
    const all = sheet.w * sheet.h, surface = new Surface(sheet.w, sheet.h, sheet.paper);
    const laid = sheet.boxes.map((b) => {
      const p: Painted = { v: b.v, fill: b.fill ? rgba(b.fill) : null, picture: Boolean(b.picture) || Boolean(b.stops?.length) };
      if (b.loose !== undefined) { if (b.fill) { p.value = b.fill.hex; p.on = surface.under(b.v); p.area = b.loose / all; } } else if (p.fill || p.picture) surface.lay(p);
      return { b, p };
    });
    const rest = surface.settle();
    const big = (v: number[]) => v[2]! >= sheet.w * 0.86 && v[3]! >= sheet.h * 0.6;
    const grounds = [{ hex: sheet.paper, area: rest.paper }, ...laid.filter(({ b, p }) => p.value && b.loose === undefined && big(b.v)).map(({ p }) => ({ hex: p.value!, area: p.area ?? 0 }))].sort((a, b) => b.area - a.area);
    const ground = grounds[0]!.hex, theme = themeOf(ground);
    sheet.ground = ground;
    const seen = (v?: number[]): Seen => ({ file: sheet.file, theme, ...(v && sheet.file ? { at: v.map(Math.round) as [number, number, number, number] } : {}) });
    e.themes[theme] ??= { ground, answers: [], picture: sheet.file };
    const add = (value: string, paint: Fact['paint'], role: Role, on: string | null, area: number, count: number, v?: number[]) => {
      const key = [value, paint, role, on, theme].join('|'), at = facts.get(key), part = area * all / whole;
      if (!at) facts.set(key, { value, paint, role, on, area: part, count, seen: seen(v), most: part });
      else { at.area! += part; at.count += count; if (part > at.most) { at.most = part; at.seen = seen(v); } }
    };
    if (rest.paper > 0) add(sheet.paper, 'fill', sheet.paper === ground ? 'ground' : 'section', null, rest.paper, 1);
    for (const { b, p } of laid) {
      const [, , w, h] = b.v as [number, number, number, number], thin = w <= 3 || h <= 3;
      const holds = sheet.words.some((x) => x.v[0]! >= b.v[0]! - 2 && x.v[1]! >= b.v[1]! - 2 && x.v[0]! + x.v[2]! <= b.v[0]! + w + 2 && x.v[1]! + x.v[3]! <= b.v[1]! + h + 2);
      const role: Role = b.role ?? (b.loose !== undefined ? 'other' : thin ? 'line' : big(b.v) ? (p.value && apart(p.value, ground) < 1.2 ? 'ground' : 'section') : w >= sheet.w * 0.86 ? 'section' : holds && w > 80 && h > 40 ? 'card' : 'other');
      if (p.value && (p.area ?? 0) > 0) add(p.value, 'fill', role, role === 'ground' ? null : p.on ?? null, p.area!, 1, b.v);
      for (const s of b.stops ?? []) add(s, 'gradient', role, p.on ?? null, w * h / all / b.stops!.length, 1, b.v);
      if (b.line) {
        const on = p.on ?? surface.under(b.v), of = role === 'other' ? 'line' : role;
        add(b.line.hex, 'line', of, on, (thin ? Math.max(w, h) : 2 * (w + h)) * b.line.px / all, 1, b.v);
        const key = `${of}|${b.line.hex}|${b.line.px}`, l = lines.get(key);
        if (l) l.count++; else lines.set(key, { role: of, value: b.line.hex, px: b.line.px, on, count: 1, seen: seen(b.v) });
      }
      if (b.corner !== undefined && b.corner !== null && !thin && !big(b.v) && (b.fill || b.line || b.stops?.length)) {
        const key = `${role}|${b.corner}`, c = corners.get(key);
        if (c) c.count++; else corners.set(key, { role, px: b.corner, round: b.corner > 0 && b.corner >= Math.min(w, h) / 2 - 0.6, count: 1, height: Math.round(h), seen: seen(b.v) });
      }
    }
    for (const t of sheet.words) {
      const on = t.on ?? surface.under(t.v);
      t.on = on;
      if (ink && t.embedded && t.hex && on !== PICTURE && t.letters >= 6 && contrast(t.hex, on) > 1.5) t.darkness = ink(sheet, t, on);
      if (t.hex && (on === PICTURE || contrast(t.hex, on) > 1.05)) add(t.hex, 'words', t.role, on, t.letters * t.size * t.size * 0.14 / all, t.letters, t.v);
      const name = cleanName(t.face);
      if (!name) continue;
      const key = `${name}|${t.role}|${t.weight}|${Math.round(t.size)}`;
      let f = faces.get(key);
      if (!f) { f = { name, drawn: null, loaded: t.embedded ?? false, kind: t.kind ?? kindOf(name), role: t.role, declared: t.weight, darkness: null, widthPerEm: null, measuredOn: null, size: round(t.size, 10), track: round(t.track ?? 0, 1000), caps: t.caps ?? false, letters: 0, seen: seen(t.v), ink: 0, wide: 0, inked: 0, widened: 0 }; faces.set(key, f); }
      f.letters += t.letters;
      if (t.darkness) { f.ink += t.darkness * t.letters; f.inked += t.letters; }
      if (t.widthPerEm) { f.wide += t.widthPerEm * t.letters; f.widened += t.letters; }
    }
    if (rest.pictures > 0.5) e.notes.push('A page or slide is mostly a picture or a gradient: look at it; it sets no role.');
  }
  e.colours.push(...[...facts.values()].map(({ most: _most, ...c }) => ({ ...c, area: round(Math.min(1, c.area!)) })).sort((a, b) => b.area - a.area));
  e.corners.push(...[...corners.values()].sort((a, b) => b.count - a.count).slice(0, 30));
  e.lines.push(...[...lines.values()].sort((a, b) => b.count - a.count).slice(0, 30));
  e.faces.push(...[...faces.values()].sort((a, b) => b.letters - a.letters).slice(0, 24).map(({ ink, wide, inked, widened, ...f }) => ({ ...f, darkness: inked ? round(ink / inked, 1000) : null, widthPerEm: widened ? round(wide / widened, 1000) : null, measuredOn: inked || widened ? ('page' as const) : null })));
  e.notes = [...new Set(e.notes)];
}

/** The theme's own names, as the file declares them; one that nothing draws says so. */
export function declareTheme(e: Evidence, slots: Record<string, string>, custom: { name: string; hex: string }[], fonts: [string, string][]): void {
  const painted = e.colours.map((c) => c.value);
  const drawn = (hex: string) => painted.some((p) => apart(p, hex) < 0.6);
  for (const [name, hex] of Object.entries(slots)) e.declared.push({ name: `theme ${cleanName(name)}`, value: hex, painted: drawn(hex) });
  for (const c of custom.slice(0, 40)) if (cleanName(c.name)) e.declared.push({ name: `custom ${cleanName(c.name)}`, value: c.hex, painted: drawn(c.hex) });
  for (const [name, face] of fonts) if (cleanName(face)) e.declared.push({ name, value: cleanName(face), painted: e.faces.some((f) => f.name === cleanName(face)) });
}
