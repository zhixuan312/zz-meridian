/** Brings the views of one site together: one entry for one fact, with the picture that shows it best. */
import { cleanName, type Declared, type Density, type Evidence, type Face, type Role, type Seen, type Theme } from '../evidence.ts';
import { chroma, median, same, toHex } from './colour.ts';
import type { Measured } from './ink.ts';
import type { Part, ReadView } from './roles.ts';
import type { RawFace, RawPage } from './walk.ts';

const share = (n: number) => Math.round(n * 1e6) / 1e6;
const seenIn = (v: ReadView, part: { v: number[] } | null, views = 1): Seen => ({
  file: v.view.file, theme: v.theme, width: v.view.width, views,
  ...(part ? { at: part.v.map(Math.round) as [number, number, number, number] } : {}),
});

/** Colours, corners, lines, shadows and sizes of every view. Areas are the largest share any one view showed. */
export function gather(e: Evidence, views: ReadView[]): void {
  type Key = { role: Role; paint: Part['paint']; theme: Theme; on: string | null; value: string; per: Map<ReadView, { area: number; count: number; best: Part }> };
  const keys: Key[] = [];
  for (const v of views) {
    const parts = v.parts.filter((p) => p.value).sort((a, b) => b.area - a.area);
    for (const p of parts) {
      let k = keys.find((x) => x.role === p.role && x.paint === p.paint && x.theme === v.theme && (x.on === p.on || (x.on !== null && p.on !== null && x.on !== 'picture' && p.on !== 'picture' && same(x.on, p.on))) && same(x.value, p.value));
      if (!k) { k = { role: p.role, paint: p.paint, theme: v.theme, on: p.on, value: p.value, per: new Map() }; keys.push(k); }
      const at = k.per.get(v) ?? { area: 0, count: 0, best: p };
      at.area += p.area; at.count += p.count; k.per.set(v, at);
    }
  }
  for (const k of keys) {
    const [v, most] = [...k.per].sort((a, b) => b[1].area - a[1].area)[0]!;
    const count = Math.max(...[...k.per.values()].map((x) => x.count));
    if (k.role === 'other' && most.area < 0.001 && k.paint !== 'words') continue;
    e.colours.push({ value: k.value, paint: k.paint, area: share(Math.min(1, most.area)), role: k.role, on: k.on, count, seen: seenIn(v, k.paint === 'words' ? { v: most.best.box.words!.r } : { v: most.best.box.v }, k.per.size) });
  }
  e.colours.sort((a, b) => (b.area ?? 0) - (a.area ?? 0));
  // Many shades are one thing to a reader of evidence: the rarest of each part are left out, and the note says so.
  const kept = new Map<string, number>(), before = e.colours.length;
  e.colours = e.colours.filter((c) => { const k = `${c.role}|${c.paint}|${c.seen.theme}`, n = (kept.get(k) ?? 0) + 1; kept.set(k, n); return n <= 14; });
  if (e.colours.length < before) e.notes.push(`${before - e.colours.length} rarer colours were left out: at most 14 for one part, paint and theme.`);

  const shaped = new Set<Role>(['main-button', 'second-button', 'input', 'tag', 'card', 'place']);
  const corners = new Tally<Evidence['corners'][number]>(), lines = new Tally<Evidence['lines'][number]>(), shadows = new Tally<Evidence['shadows'][number]>();
  const sizes = new Map<string, number[]>();
  const size = (part: Density['part'], v: ReadView, px: number) => { if (px > 0) sizes.set(`${part}|${v.view.width}`, [...(sizes.get(`${part}|${v.view.width}`) ?? []), px]); };
  for (const v of views) {
    for (const b of v.view.boxes) {
      const role = v.roles.get(b.i);
      if (b.row && b.r[3] > 16 && b.r[3] < 140 && !b.head) size('row', v, b.r[3]);
      if (b.aside || !role) continue;
      if (shaped.has(role) && (b.fill || b.line || b.stops.length)) {
        const half = Math.min(b.r[2], b.r[3]) / 2, round = b.corner > 0 && b.corner >= half - 0.6, px = Math.round(Math.min(b.corner, half) * 10) / 10;
        corners.add(v, `${role}|${round ? 'round' : px}`, () => ({ role, px, round, count: 0, height: Math.round(b.r[3]), seen: seenIn(v, b) }));
        if (role === 'card') size('card-inset', v, b.inset); else if (role !== 'place') size(role as Density['part'], v, b.r[3]);
      }
      const value = b.shadow && role !== 'line' ? shadowOf(b.shadow) : '';
      if (value) shadows.add(v, `${role}|${value}|${v.theme}`, () => ({ role, value, count: 0, seen: seenIn(v, b) }));
    }
    for (const p of v.parts) if (p.paint === 'line') {
      const px = p.box.line!.w;
      lines.add(v, `${p.role}|${p.value}|${px}|${v.theme}`, () => ({ role: p.role, value: p.value, px, on: p.on, count: 0, seen: seenIn(v, p.box) }));
    }
  }
  e.corners = corners.most(40); e.lines = lines.most(30); e.shadows = shadows.most(20);
  for (const v of views) { const f = v.parts.filter((p) => p.paint === 'words' && p.role === 'text').map((p) => v.view.page.faces[p.box.words!.face]!); if (f.length) size('text-line', v, median(f.map((x) => x.lineHeight).filter(Boolean))); }
  e.density = [...sizes].map(([k, list]) => { const [part, width] = k.split('|') as [Density['part'], string]; return { part, px: Math.round(median(list) * 10) / 10, count: list.length, width: Number(width) }; });
}

/** Counts one fact in each view and keeps the most any view showed, so a page read four times is not four pages. */
class Tally<T extends { count: number }> {
  private readonly facts = new Map<string, { fact: T; per: Map<ReadView, number> }>();
  add(v: ReadView, key: string, make: () => T): void {
    let at = this.facts.get(key);
    if (!at) { at = { fact: make(), per: new Map() }; this.facts.set(key, at); }
    at.per.set(v, (at.per.get(v) ?? 0) + 1);
    at.fact.count = Math.max(...at.per.values());
  }
  most(n: number): T[] { return [...this.facts.values()].map((x) => x.fact).sort((a, b) => b.count - a.count).slice(0, n); }
}

/** A shadow as numbers and colours only: anything else a page wrote there is dropped. */
function shadowOf(css: string): string {
  return /^[\w\s().,%/#+-]+$/.test(css) && !/^(?:rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(?:, )?)+$/.test(css) ? css.replace(/rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(?:, )?/g, '').replace(/, $/, '') : '';
}

export type FaceUse = { view: ReadView; face: number; raw: RawFace; role: Role; letters: number; part: Part };

/** The faces worth measuring: for each part, the ones that set most of its letters. */
export function faceUses(views: ReadView[], perRole = 2): FaceUse[] {
  const uses = new Map<string, FaceUse>();
  for (const v of views) for (const p of v.parts) {
    if (p.paint !== 'words') continue;
    const face = p.box.words!.face, raw = v.view.page.faces[face]!, key = `${p.role}|${raw.stack.join()}|${raw.weight}|${raw.axis}|${Math.round(raw.size)}`;
    const at = uses.get(key);
    if (at) { at.letters += p.count; continue; }
    uses.set(key, { view: v, face, raw, role: p.role, letters: p.count, part: p });
  }
  const out: FaceUse[] = [];
  for (const role of new Set([...uses.values()].map((u) => u.role))) {
    if (role === 'other' || role === 'line') continue;
    const heavy = (u: FaceUse) => u.letters * (role === 'title' ? u.raw.size ** 2 : 1);
    out.push(...[...uses.values()].filter((u) => u.role === role).sort((a, b) => heavy(b) - heavy(a)).slice(0, perRole));
  }
  return out;
}

const GENERIC = /^(ui-)?(sans-serif|serif|monospace|system-ui|rounded|inherit|initial|cursive|fantasy|math|emoji)$|^(-apple-system|BlinkMacSystemFont)$/i;
/** `__Inter_a1b2c3` and `inter-abc123 Fallback` are a bundler's names, not the typeface's. */
const bundled = (name: string) => /^__|_[0-9a-f]{6}$|Fallback/i.test(name);
const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function faceOf(use: FaceUse, m: Measured | null): Face {
  const drawn = m?.drawn ?? null;
  // A list may begin with a face that holds a few signs (flags, emoji): the page's own face that drew the words is the brand's.
  const drew = drawn && !m!.system ? use.raw.stack.find((n) => !GENERIC.test(n) && squash(n) && squash(drawn).startsWith(squash(n))) : undefined;
  const first = drew ?? use.raw.stack.find((n) => !GENERIC.test(n)) ?? use.raw.stack[0] ?? '';
  // A face installed here under the name asked for is as good as the page's own; anything else stood in for it.
  const loaded = Boolean(m) && (!m!.system || drawn === null || (drawn !== null && squash(drawn).startsWith(squash(first).slice(0, 5)) && squash(first).length > 0) || GENERIC.test(first));
  const name = bundled(first) && drawn && !m!.system ? drawn : cleanName(first);
  return {
    name, drawn, loaded, kind: kindOf(`${name} ${drawn ?? ''}`, use.raw.stack), role: use.role, declared: use.raw.weight,
    darkness: m?.darkness ?? null, widthPerEm: m?.widthPerEm ?? null, measuredOn: m ? 'sample' : null,
    size: Math.round(use.raw.size * 10) / 10, track: use.raw.track, caps: use.raw.caps, letters: use.letters, seen: seenIn(use.view, { v: use.part.box.words!.r }),
  };
}

/** The class of a face, from its name and from what its own list falls back to. */
export function kindOf(name: string, stack: string[] = []): Face['kind'] {
  const last = stack.findLast((s) => /^(sans-serif|serif|monospace|ui-monospace|ui-serif|ui-sans-serif|system-ui)$/i.test(s))?.toLowerCase();
  if (/\bmono\b|courier|consolas|menlo|source code|fira code|inconsolata/i.test(name) || last?.includes('monospace')) return 'mono';
  if (/\bsans\b|gothic|grotesk|arial|helvetica|\binter\b|roboto|poppins/i.test(name)) return 'sans';
  if (/serif|tiempos|georgia|\btimes\b|garamond|baskerville|caslon|playfair|\blora\b|merriweather|cambria/i.test(name) || last === 'serif' || last === 'ui-serif') return 'serif';
  return last ? 'sans' : null;
}

const ROLE_NAME = /primary|brand|accent|action|button|btn|surface|background|\bbg\b|text|ink|border|line|radius|font|link|success|danger|warning|error|info|chart|card/i;
/** The names a page declares, the painted and the telling ones first. A value is a colour, a length or a checked name. */
export function declaredOf(pages: RawPage[], painted: string[]): Declared[] {
  const out = new Map<string, Declared & { rank: number }>();
  const real = [...new Set(painted)];
  for (const page of pages) for (const d of page.declared) {
    const value = d.colour ? toHex(d.colour) + (d.colour[3] < 1 ? Math.round(d.colour[3] * 255).toString(16).padStart(2, '0').toUpperCase() : '') : d.px !== undefined ? `${d.px}px` : cleanName(d.family ?? '');
    if (!value || out.has(`${d.name} ${value}`)) continue;
    const seen = d.colour ? d.colour[3] === 1 && real.some((r) => same(r, value, 0.6)) : false;
    out.set(`${d.name} ${value}`, { name: d.name, value, painted: seen, rank: (seen ? 4 : 0) + (ROLE_NAME.test(d.name) ? 2 : 0) + (d.colour && chroma(toHex(d.colour)) > 0.05 ? 1 : 0) });
  }
  return [...out.values()].sort((a, b) => b.rank - a.rank).slice(0, 300).map(({ name, value, painted: p }) => ({ name, value, painted: p }));
}
