/** What a PDF page draws: its fills, lines, pictures and words, in px from the top left, 96 to an inch. */
import { cleanName, type Face } from '../evidence.ts';
import { kindOf } from './gather.ts';
import { isStream, Lexer, Name, Op, type Dict, type PdfFile, type PdfPage, type Value } from './pdf-file.ts';
import type { SheetBox, SheetWords } from './sheets.ts';

type Mat = [number, number, number, number, number, number];
type Font = { name: string; weight: number | null; kind: Face['kind']; wide: boolean; embedded: boolean; width: (code: number) => number; space: (code: number) => boolean };
type Space = { n: number; hex: (c: number[]) => string | null };
type Paint = { hex: string | null; stops: string[] };
type State = { m: Mat; fill: Paint; line: Paint; fillSpace: Space; lineSpace: Space; alpha: number; width: number; clip: number[]; font: Font | null; size: number; track: number; word: number; scale: number; lead: number; rise: number; mode: number };
export type Drawn = { boxes: SheetBox[]; words: SheetWords[]; hidden: number; unread: boolean };

const mul = (m: Mat, n: Mat): Mat => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const to = (m: Mat, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const hexOf = (c: number[]) => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
const GRAY: Space = { n: 1, hex: ([g]) => hexOf([g!, g!, g!]) }, RGB: Space = { n: 3, hex: (c) => hexOf(c.slice(0, 3)) }, CMYK: Space = { n: 4, hex: ([c, m, y, k]) => hexOf([(1 - c!) * (1 - k!), (1 - m!) * (1 - k!), (1 - y!) * (1 - k!)]) };
const cut = (a: number[], b: number[]) => { const x = Math.max(a[0]!, b[0]!), y = Math.max(a[1]!, b[1]!); return [x, y, Math.max(0, Math.min(a[0]! + a[2]!, b[0]! + b[2]!) - x), Math.max(0, Math.min(a[1]! + a[3]!, b[1]! + b[3]!) - y)]; };
const boundsOf = (p: number[][]): number[] => { let [x, y, r, b] = [Infinity, Infinity, -Infinity, -Infinity]; for (const [px, py] of p) { x = Math.min(x, px!); y = Math.min(y, py!); r = Math.max(r, px!); b = Math.max(b, py!); } return [x, y, r - x, b - y]; };
const areaOf = (p: number[][]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a[0]! * b[1]! - b[0]! * a[1]!; }, 0)) / 2;

/** A path that is a box, with the corner it was drawn with; null for any other shape. */
export function boxOf(points: number[][], curved: boolean, ends: number[][] = points): { v: number[]; corner: number } | null {
  const v = boundsOf(points), [x, y, w, h] = v as [number, number, number, number];
  if (!(w > 0.2 && h > 0.2) || areaOf(points) < w * h * (curved ? 0.77 : 0.97)) return null;
  if (!curved) return { v, corner: 0 };
  // A round corner begins where the straight edge ends.
  const top = ends.filter((p) => Math.abs(p[1]! - y) < 0.02).map((p) => p[0]! - x), left = ends.filter((p) => Math.abs(p[0]! - x) < 0.02).map((p) => p[1]! - y);
  const a = Math.min(...top), b = Math.min(...left);
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(1, a * 0.15) ? { v, corner: Math.round((a + b) / 2 * 10) / 10 } : { v, corner: 0 };
}

export function drawPage(file: PdfFile, page: PdfPage, until: number): Drawn {
  const k = 96 / 72, [x0, y0, x1, y1] = page.box, w = (x1 - x0) * k, h = (y1 - y0) * k;
  const out: Drawn = { boxes: [], words: [], hidden: 0, unread: false }, black: Paint = { hex: '#000000', stops: [] }, fonts = new Map<Value, Font>();
  let spent = 0;

  function run(content: Buffer, resources: Dict, first: State, depth: number): void {
    const lex = new Lexer(content), stack: State[] = [], args: Value[] = [];
    let s = { ...first }, path: { p: number[][]; ends: number[][]; curved: boolean }[] = [], at: number[] = [0, 0], tm: Mat = [1, 0, 0, 1, 0, 0], tl: Mat = tm, clipping = false;
    const num = (i: number) => { const v = args[i]; return typeof v === 'number' ? v : 0; };
    const res = (kind: string, name: Value | undefined) => (name instanceof Name ? file.dict(resources.get(kind))?.get(name.name) : undefined);
    const move = (x: number, y: number) => { path.push({ p: [to(s.m, x, y)], ends: [to(s.m, x, y)], curved: false }); at = [x, y]; };
    const curve = (a: number[]) => { const sub = path.at(-1); if (!sub) return; const [x, y] = at as [number, number]; for (let i = 1; i <= 8; i++) { const t = i / 8, u = 1 - t; sub.p.push(to(s.m, u ** 3 * x + 3 * u * u * t * a[0]! + 3 * u * t * t * a[2]! + t ** 3 * a[4]!, u ** 3 * y + 3 * u * u * t * a[1]! + 3 * u * t * t * a[3]! + t ** 3 * a[5]!)); } sub.ends.push(to(s.m, a[4]!, a[5]!)); sub.curved = true; at = [a[4]!, a[5]!]; };
    const paint = (fill: boolean, stroke: boolean) => {
      const subs = path.filter((q) => q.p.length > 1);
      const width = Math.max(0.5, Math.round(s.width * Math.sqrt(Math.abs(s.m[0] * s.m[3] - s.m[1] * s.m[2])) * 10) / 10), line = stroke && s.line.hex ? { hex: s.line.hex, px: width } : null;
      if (subs.length && (fill || line) && out.boxes.length < 20_000) {
        const boxes = subs.map((q) => boxOf(q.p, q.curved, q.ends));
        // Two boxes, one inside the other, filled together, are a frame: a border drawn as a shape.
        const ring = fill && subs.length === 2 && boxes[0] && boxes[1] ? [boxes[0], boxes[1]].sort((a, b) => b.v[2]! * b.v[3]! - a.v[2]! * a.v[3]!) : null;
        if (ring && ring[1]!.v[0]! > ring[0]!.v[0]! && ring[1]!.v[1]! >= ring[0]!.v[1]! && ring[1]!.v[2]! < ring[0]!.v[2]! && ring[1]!.v[0]! - ring[0]!.v[0]! < 12) {
          const v = cut(ring[0]!.v, s.clip); if (v[2]! > 0 && v[3]! > 0 && s.fill.hex) out.boxes.push({ v, fill: null, line: { hex: s.fill.hex, px: Math.round((ring[1]!.v[0]! - ring[0]!.v[0]!) * 10) / 10 }, corner: ring[0]!.corner });
        } else for (const [i, sub] of subs.entries()) {
          const box = boxes[i], bounds = box?.v ?? boundsOf(sub.p), v = cut(bounds, s.clip);
          if (!line && (v[2]! <= 0 || v[3]! <= 0)) continue;
          const clear = { fill: fill && s.fill.hex ? { hex: s.fill.hex, alpha: s.alpha } : null, stops: fill ? s.fill.stops : [], line };
          if (!clear.fill && !clear.stops.length && !line) continue;
          if (box || !fill) out.boxes.push({ v, ...clear, corner: box?.corner ?? null });
          else out.boxes.push({ v, ...clear, stops: [], loose: Math.min(areaOf(sub.p), v[2]! * v[3]!), corner: null });
        }
      }
      if (clipping && path.length) s.clip = cut(s.clip, boundsOf(path.flatMap((q) => q.p)));
      clipping = false; path = [];
    };
    const show = (b: Buffer) => {
      const f = s.font; if (!f) return;
      const from = to(mul(s.m, tm), 0, s.rise); let letters = 0, advance = 0, units = 0, n = 0;
      for (let i = 0; i < b.length; i += f.wide ? 2 : 1) { const code = f.wide ? (b[i]! << 8) | (b[i + 1] ?? 0) : b[i]!, wide = f.width(code), blank = f.space(code); units += wide; n++; if (!blank) letters++; advance += (wide * s.size + s.track + (blank && !f.wide ? s.word : 0)) * s.scale; }
      tm = mul(tm, [1, 0, 0, 1, advance, 0]);
      const m = mul(s.m, tm), end = to(m, 0, s.rise), size = s.size * Math.hypot(m[2], m[3]), v = cut([Math.min(from[0], end[0]), from[1] - size * 0.95, Math.abs(end[0] - from[0]), size * 1.25], s.clip);
      if (!letters || size < 2 || Math.abs(end[1] - from[1]) > size) return;
      if (s.mode === 3) { out.hidden += letters; return; }
      if (v[2]! < 1 || v[3]! < 1) return;
      const last = out.words.at(-1), hex = s.mode === 1 ? s.line.hex : s.fill.hex, gap = last ? v[0]! - (last.v[0]! + last.v[2]!) : 0;
      if (last && last.face === f.name && last.hex === hex && Math.abs(last.size - size) < 0.2 && Math.abs(last.v[1]! - v[1]!) < 0.5 && gap > -size * 0.3 && gap < size * 0.6) {
        last.widthPerEm = ((last.widthPerEm ?? 0) * last.letters + units / n * letters) / (last.letters + letters); last.letters += letters; last.v[2] = v[0]! + v[2]! - last.v[0]!;
      } else out.words.push({ v, letters, hex, face: f.name, weight: f.weight, kind: f.kind, size, role: 'text', embedded: f.embedded, track: s.size ? s.track / s.size : 0, widthPerEm: units / n });
    };
    const colour = (space: Space, line: boolean) => {
      const name = args.at(-1);
      let p: Paint;
      if (name instanceof Name) p = { hex: null, stops: stopsOf(res('Pattern', name)) };
      else p = { hex: space.hex(args.filter((x): x is number => typeof x === 'number')), stops: [] };
      if (line) s.line = p; else s.fill = p;
    };
    const stopsOf = (pattern: Value | undefined): string[] => { const d = file.dict(pattern), shade = file.dict(d?.get('Shading')) ?? d; if (!shade?.has('ShadingType')) return []; const space = spaceOf(shade.get('ColorSpace'), resources), f = functionOf(shade.get('Function')); return f ? [0, 0.5, 1].map((t) => space.hex(f(t))).filter((x): x is string => Boolean(x)) : []; };
    const setSpace = (line: boolean, sp: Space) => { const p = { hex: sp.hex(Array(sp.n).fill(sp === CMYK ? 0 : sp.n === 1 && sp !== GRAY ? 1 : 0)), stops: [] }; if (sp === CMYK) p.hex = '#000000'; if (line) { s.lineSpace = sp; s.line = p; } else { s.fillSpace = sp; s.fill = p; } };
    const device = (line: boolean, sp: Space) => { setSpace(line, sp); colour(sp, line); };

    for (let v = lex.next(false); v !== undefined; v = lex.next(false)) {
      if (!(v instanceof Op)) { args.push(v); if (args.length > 2000) args.shift(); continue; }
      if (++spent > 3_000_000 || (spent % 4096 === 0 && Date.now() > until)) { out.unread = true; return; }
      switch (v.op) {
        case 'q': stack.push({ ...s }); if (stack.length > 500) return; break;
        case 'Q': s = stack.pop() ?? s; break;
        case 'cm': s.m = mul(s.m, [0, 1, 2, 3, 4, 5].map(num) as Mat); break;
        case 'w': s.width = num(0); break;
        case 'gs': { const g = file.dict(res('ExtGState', args[0])); const a = file.get(g?.get('ca')); if (typeof a === 'number') s.alpha = a; const lw = file.get(g?.get('LW')); if (typeof lw === 'number') s.width = lw; break; }
        case 'm': move(num(0), num(1)); break;
        case 'l': path.at(-1)?.p.push(to(s.m, num(0), num(1))); path.at(-1)?.ends.push(to(s.m, num(0), num(1))); at = [num(0), num(1)]; break;
        case 'c': curve([0, 1, 2, 3, 4, 5].map(num)); break;
        case 'v': curve([at[0]!, at[1]!, num(0), num(1), num(2), num(3)]); break;
        case 'y': curve([num(0), num(1), num(2), num(3), num(2), num(3)]); break;
        case 're': { const [x, y, rw, rh] = [0, 1, 2, 3].map(num) as [number, number, number, number]; path.push({ p: [to(s.m, x, y), to(s.m, x + rw, y), to(s.m, x + rw, y + rh), to(s.m, x, y + rh)], ends: [], curved: false }); at = [x, y]; break; }
        case 'W': case 'W*': clipping = true; break;
        case 'n': paint(false, false); break;
        case 'f': case 'F': case 'f*': paint(true, false); break;
        case 'S': case 's': paint(false, true); break;
        case 'B': case 'B*': case 'b': case 'b*': paint(true, true); break;
        case 'g': device(false, GRAY); break; case 'G': device(true, GRAY); break;
        case 'rg': device(false, RGB); break; case 'RG': device(true, RGB); break;
        case 'k': device(false, CMYK); break; case 'K': device(true, CMYK); break;
        case 'cs': setSpace(false, spaceOf(args[0], resources)); break; case 'CS': setSpace(true, spaceOf(args[0], resources)); break;
        case 'sc': case 'scn': colour(s.fillSpace, false); break; case 'SC': case 'SCN': colour(s.lineSpace, true); break;
        case 'sh': { const stops = stopsOf(res('Shading', args[0])); if (s.clip[2]! > 1 && s.clip[3]! > 1) out.boxes.push({ v: [...s.clip], fill: null, stops, picture: !stops.length }); break; }
        case 'BT': tm = tl = [1, 0, 0, 1, 0, 0]; break;
        case 'Tf': { const f = res('Font', args[0]), d = file.dict(f); s.size = num(1); if (d) { let font = fonts.get(d); if (!font) { font = fontOf(file, d); fonts.set(d, font); } s.font = font; } break; }
        case 'Tc': s.track = num(0); break; case 'Tw': s.word = num(0); break; case 'Tz': s.scale = num(0) / 100; break; case 'TL': s.lead = num(0); break; case 'Ts': s.rise = num(0); break; case 'Tr': s.mode = num(0); break;
        case 'Td': tm = tl = mul(tl, [1, 0, 0, 1, num(0), num(1)]); break;
        case 'TD': s.lead = -num(1); tm = tl = mul(tl, [1, 0, 0, 1, num(0), num(1)]); break;
        case 'Tm': tm = tl = [0, 1, 2, 3, 4, 5].map(num) as Mat; break;
        case 'T*': tm = tl = mul(tl, [1, 0, 0, 1, 0, -s.lead]); break;
        case 'Tj': if (Buffer.isBuffer(args[0])) show(args[0]); break;
        case "'": case '"': tm = tl = mul(tl, [1, 0, 0, 1, 0, -s.lead]); if (Buffer.isBuffer(args.at(-1))) show(args.at(-1) as Buffer); break;
        case 'TJ': for (const x of Array.isArray(args[0]) ? args[0] : []) { if (Buffer.isBuffer(x)) show(x); else if (typeof x === 'number') tm = mul(tm, [1, 0, 0, 1, -x / 1000 * s.size * s.scale, 0]); } break;
        case 'Do': {
          const x = file.get(res('XObject', args[0]));
          if (!isStream(x)) break;
          if (file.name(x.dict.get('Subtype')) === 'Image') { const v2 = cut(boundsOf([to(s.m, 0, 0), to(s.m, 1, 0), to(s.m, 0, 1), to(s.m, 1, 1)]), s.clip); if (v2[2]! > 0 && v2[3]! > 0) out.boxes.push({ v: v2, fill: null, picture: true, role: 'picture' }); }
          else if (depth < 8) { const m = file.numbers(x.dict.get('Matrix')), data = file.bytes(x), inner = { ...s, m: m.length === 6 ? mul(s.m, m as Mat) : s.m }; const b = file.numbers(x.dict.get('BBox')); if (b.length === 4) inner.clip = cut(s.clip, boundsOf([to(inner.m, b[0]!, b[1]!), to(inner.m, b[2]!, b[1]!), to(inner.m, b[0]!, b[3]!), to(inner.m, b[2]!, b[3]!)])); if (data) run(data, file.dict(x.dict.get('Resources')) ?? resources, inner, depth + 1); }
          break;
        }
        case 'BI': { const end = content.indexOf('EI', lex.at + 2); lex.at = end < 0 ? content.length : end + 2; out.boxes.push({ v: cut(boundsOf([to(s.m, 0, 0), to(s.m, 1, 1)]), s.clip), fill: null, picture: true, role: 'picture' }); break; }
        default:
      }
      args.length = 0;
    }
  }

  function spaceOf(v: Value | undefined, resources: Dict, depth = 0): Space {
    const x = file.get(v), name = x instanceof Name ? x.name : Array.isArray(x) ? file.name(x[0]) : '';
    if (/^(DeviceGray|G|CalGray)$/.test(name)) return GRAY;
    if (/^(DeviceRGB|RGB|CalRGB)$/.test(name)) return RGB;
    if (/^(DeviceCMYK|CMYK)$/.test(name)) return CMYK;
    if (x instanceof Name) { const named = file.dict(resources.get('ColorSpace'))?.get(name); return named && depth < 6 ? spaceOf(named, resources, depth + 1) : { n: 0, hex: () => null }; }
    if (!Array.isArray(x) || depth > 6) return RGB;
    if (name === 'ICCBased') { const n = Number(file.get(file.dict(x[1])?.get('N')) ?? 3); return n === 1 ? GRAY : n === 4 ? CMYK : RGB; }
    if (name === 'Lab') return { n: 3, hex: ([L]) => hexOf([L! / 100, L! / 100, L! / 100]) };
    if (name === 'Separation' || name === 'DeviceN') { const base = spaceOf(x[2], resources, depth + 1), f = functionOf(x[3]); return { n: name === 'DeviceN' ? file.list(x[1]).length : 1, hex: (c) => (f && c.length === 1 ? base.hex(f(c[0]!)) : null) }; }
    if (name === 'Indexed') { const base = spaceOf(x[1], resources, depth + 1), t = file.get(x[3]), table = Buffer.isBuffer(t) ? t : isStream(t) ? file.bytes(t) : null; return { n: 1, hex: ([i]) => (table && base.n ? base.hex([...table.subarray(i! * base.n, (i! + 1) * base.n)].map((b) => b / 255)) : null) }; }
    return { n: 0, hex: () => null };
  }
  /** A colour's function of one number, of the kinds a brand file uses: a blend, blends in a row, and a table. */
  function functionOf(v: Value | undefined, depth = 0): ((t: number) => number[]) | null {
    const x = file.get(v), d = file.dict(v);
    if (Array.isArray(x)) { const all = x.map((f) => functionOf(f, depth + 1)); return all.every(Boolean) ? (t) => all.flatMap((f) => f!(t)) : null; }
    if (!d || depth > 6) return null;
    const kind = Number(file.get(d.get('FunctionType')));
    if (kind === 2) { const a = file.numbers(d.get('C0')), b = file.numbers(d.get('C1')), n = Number(file.get(d.get('N')) ?? 1), from = a.length ? a : [0], end = b.length ? b : [1]; return (t) => from.map((c, i) => c + t ** n * ((end[i] ?? c) - c)); }
    if (kind === 3) { const parts = file.list(d.get('Functions')).map((f) => functionOf(f, depth + 1)), bounds = file.numbers(d.get('Bounds')), code = file.numbers(d.get('Encode')); return parts.length && parts.every(Boolean) ? (t) => { let i = bounds.findIndex((b) => t < b); if (i < 0) i = parts.length - 1; const lo = i ? bounds[i - 1]! : 0, hi = bounds[i] ?? 1, [e0, e1] = [code[i * 2] ?? 0, code[i * 2 + 1] ?? 1]; return parts[i]!(hi > lo ? e0 + (t - lo) / (hi - lo) * (e1 - e0) : e0); } : null; }
    if (kind === 0 && isStream(x)) { const data = file.bytes(x), size = file.numbers(d.get('Size'))[0] ?? 0, bits = Number(file.get(d.get('BitsPerSample'))), range = file.numbers(d.get('Range')), n = range.length / 2; return data && bits === 8 && n >= 1 && file.numbers(d.get('Size')).length === 1 ? (t) => { const at = Math.round(Math.min(1, Math.max(0, t)) * (size - 1)) * n; return Array.from({ length: n }, (_, i) => range[i * 2]! + (data[at + i] ?? 0) / 255 * (range[i * 2 + 1]! - range[i * 2]!)); } : null; }
    return null;
  }

  run(page.content, page.resources, { m: [k, 0, 0, -k, -x0 * k, y1 * k], fill: black, line: black, fillSpace: GRAY, lineSpace: GRAY, alpha: 1, width: 1, clip: [0, 0, w, h], font: null, size: 1, track: 0, word: 0, scale: 1, lead: 0, rise: 0, mode: 0 }, 0);
  return out;
}

const WEIGHTS: [RegExp, number][] = [[/hairline|thin/i, 100], [/extra-?light|ultra-?light/i, 200], [/semi-?bold|demi/i, 600], [/extra-?bold|ultra-?bold/i, 800], [/black|heavy/i, 900], [/light/i, 300], [/medium/i, 500], [/bold/i, 700], [/regular|book|roman|normal/i, 400]];
/** `ABCDEF+SpaceGrotesk-Medium`: the family, and the weight its name declares. */
export function faceName(raw: string): { name: string; weight: number | null } {
  const name = raw.replace(/^[A-Z]{6}\+/, ''), [family, ...rest] = name.split(/[-,]/), style = rest.join(' ') || (/(Thin|Light|Medium|SemiBold|DemiBold|ExtraBold|Bold|Black|Heavy)(Italic)?(MT)?$/.exec(name)?.[1] ?? '');
  const base = family!.replace(/(PS)?MT$/, '').replace(new RegExp(`${style || '\\b\\B'}$`), '').replace(/([a-z])([A-Z])/g, '$1 $2');
  return { name: cleanName(base), weight: WEIGHTS.find(([re]) => re.test(style))?.[1] ?? null };
}

function fontOf(file: PdfFile, d: Dict): Font {
  const wide = file.name(d.get('Subtype')) === 'Type0', inner = wide ? file.dict(file.list(d.get('DescendantFonts'))[0]) ?? d : d, about = file.dict(inner.get('FontDescriptor'));
  const face = faceName(file.name(inner.get('BaseFont')) || file.name(d.get('BaseFont')) || file.name(about?.get('FontName'))), flags = Number(file.get(about?.get('Flags')) ?? 0), stated = Number(file.get(about?.get('FontWeight')) ?? 0);
  const widths = new Map<number, number>(), blanks = new Set<number>();
  let other = Number(file.get(wide ? inner.get('DW') : about?.get('MissingWidth')) ?? (wide ? 1000 : 500)) / 1000;
  if (wide) { const w = file.list(inner.get('W')); for (let i = 0; i < w.length && widths.size < 70_000;) { const from = Number(file.get(w[i])), second = file.get(w[i + 1]); if (Array.isArray(second)) { second.forEach((x, n) => widths.set(from + n, Number(file.get(x)) / 1000)); i += 2; } else { for (let c = from; c <= Math.min(Number(second), from + 65_535); c++) widths.set(c, Number(file.get(w[i + 2])) / 1000); i += 3; } } }
  else { const from = Number(file.get(d.get('FirstChar')) ?? 0); file.numbers(d.get('Widths')).forEach((x, n) => widths.set(from + n, x / 1000)); if (!widths.size) other = 0.5; }
  const map = file.get(d.get('ToUnicode'));
  if (isStream(map)) { const text = file.bytes(map)?.toString('latin1') ?? ''; for (const m of text.matchAll(/<([0-9a-f]{2,4})>\s*(?:<([0-9a-f]{2,4})>\s*)?<(?:0020|00a0)>/gi)) blanks.add(parseInt(m[1]!, 16)); }
  const scale = file.name(d.get('Subtype')) === 'Type3' ? Math.abs(file.numbers(d.get('FontMatrix'))[0] ?? 0.001) * 1000 : 1;
  return {
    name: face.name, weight: stated >= 100 && stated <= 950 ? stated : face.weight ?? (face.name ? 400 : null), wide,
    embedded: ['FontFile', 'FontFile2', 'FontFile3'].some((k) => about?.has(k)) || file.name(d.get('Subtype')) === 'Type3',
    kind: flags & 1 ? 'mono' : flags & 2 ? 'serif' : face.name ? kindOf(face.name) ?? (about ? 'sans' : null) : null,
    width: (code) => (widths.get(code) ?? other) * scale, space: (code) => blanks.has(code) || (!wide && code === 32),
  };
}
