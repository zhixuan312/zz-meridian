/**
 * The objects of a PDF file, read by our own small parser: enough for colours, boxes and faces, and nothing that runs.
 * Objects are found by scanning, so a broken table of contents does not matter. Everything is bounded.
 */
import zlib from 'node:zlib';

export class PdfRefusal extends Error {}
export class Name { readonly name: string; constructor(name: string) { this.name = name; } }
export class Ref { readonly id: number; constructor(id: number) { this.id = id; } }
export class Op { readonly op: string; constructor(op: string) { this.op = op; } }
export type Dict = Map<string, Value>;
export type Stream = { dict: Dict; raw: Buffer };
export type Value = number | boolean | null | Name | Ref | Op | Buffer | Value[] | Dict | Stream;

const MAX_OUT = 48 * 1024 * 1024, MAX_OBJECTS = 200_000, MAX_ALL = 256 * 1024 * 1024;
const SPACE = new Set([0, 9, 10, 12, 13, 32]), ENDS = new Set([40, 41, 60, 62, 91, 93, 123, 125, 47, 37]);

/** Reads one value after another from bytes: a file's objects and a page's drawing are written alike. */
export class Lexer {
  at: number;
  private readonly b: Buffer;
  constructor(b: Buffer, at = 0) { this.b = b; this.at = at; }
  private skip() { for (;;) { const c = this.b[this.at]; if (c === undefined) return; if (SPACE.has(c)) this.at++; else if (c === 37) { while (this.at < this.b.length && this.b[this.at] !== 10 && this.b[this.at] !== 13) this.at++; } else return; } }
  /** The next value, or undefined at the end. `refs` reads `12 0 R` as one. */
  next(refs = true, depth = 0): Value | undefined {
    if (depth > 60) throw new PdfRefusal('the file is nested too deep');
    this.skip();
    const b = this.b, c = b[this.at];
    if (c === undefined) return undefined;
    if (c === 47) { this.at++; const from = this.at; while (this.at < b.length && !SPACE.has(b[this.at]!) && !ENDS.has(b[this.at]!)) this.at++; return new Name(b.toString('latin1', from, this.at).replace(/#([0-9a-f]{2})/gi, (_m, h: string) => String.fromCharCode(parseInt(h, 16)))); }
    if (c === 40) return this.string();
    if (c === 60 && b[this.at + 1] === 60) {
      this.at += 2; const d: Dict = new Map();
      for (;;) { this.skip(); if (this.at >= b.length) return d; if (b[this.at] === 62) { this.at += 2; return d; } const k = this.next(refs, depth + 1); if (!(k instanceof Name)) { if (k === undefined) return d; continue; } this.skip(); if (b[this.at] === 62) return d; const v = this.next(refs, depth + 1); if (v !== undefined) d.set(k.name, v); }
    }
    if (c === 60) { this.at++; const from = this.at; while (this.at < b.length && b[this.at] !== 62) this.at++; const hex = b.toString('latin1', from, this.at++).replace(/[^0-9a-f]/gi, ''); return Buffer.from(hex.length % 2 ? `${hex}0` : hex, 'hex'); }
    if (c === 91) { this.at++; const list: Value[] = []; for (;;) { this.skip(); if (this.at >= b.length) return list; if (b[this.at] === 93) { this.at++; return list; } const v = this.next(refs, depth + 1); if (v !== undefined) list.push(v); } }
    if (c === 93 || c === 62 || c === 41 || c === 123 || c === 125) { this.at++; return new Op(String.fromCharCode(c)); }
    const from = this.at;
    while (this.at < b.length && !SPACE.has(b[this.at]!) && !ENDS.has(b[this.at]!)) this.at++;
    const word = b.toString('latin1', from, this.at);
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) {
      if (refs && /^\d+$/.test(word)) { const m = /^\s+\d+\s+R(?![A-Za-z])/.exec(b.toString('latin1', this.at, this.at + 24)); if (m) { this.at += m[0].length; return new Ref(Number(word)); } }
      return Number(word);
    }
    return word === 'true' ? true : word === 'false' ? false : word === 'null' ? null : new Op(word);
  }
  private string(): Buffer {
    const b = this.b, out: number[] = []; let depth = 1; this.at++;
    while (this.at < b.length) {
      let c = b[this.at++]!;
      if (c === 92) {
        c = b[this.at++] ?? 0;
        if (c >= 48 && c <= 55) { let n = c - 48; for (let k = 0; k < 2 && b[this.at]! >= 48 && b[this.at]! <= 55; k++) n = n * 8 + b[this.at++]! - 48; out.push(n & 255); }
        else if (c === 13) { if (b[this.at] === 10) this.at++; } else if (c !== 10) out.push({ 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 }[c] ?? c);
        continue;
      }
      if (c === 40) depth++;
      if (c === 41 && --depth === 0) break;
      out.push(c);
    }
    return Buffer.from(out);
  }
}

export const isDict = (v: Value | undefined): v is Dict => v instanceof Map;
export const isStream = (v: Value | undefined): v is Stream => typeof v === 'object' && v !== null && 'raw' in v;

export type PdfPage = { box: [number, number, number, number]; resources: Dict; content: Buffer; turned: boolean };

export class PdfFile {
  private readonly objects = new Map<number, Value>();
  private spent = 0;
  constructor(b: Buffer) {
    if (b.subarray(0, 1024).indexOf('%PDF-') < 0) throw new PdfRefusal('the file is not a PDF');
    const text = b.toString('latin1'), find = /(\d{1,10})\s+\d{1,5}\s+obj\b/g;
    for (let m = find.exec(text); m; m = find.exec(text)) {
      if (this.objects.size > MAX_OBJECTS) throw new PdfRefusal('the file holds too many objects');
      const lex = new Lexer(b, m.index + m[0].length), v = lex.next();
      if (v === undefined) break;
      let end = lex.at;
      const after = /^\s*stream(\r\n|\n|\r)/.exec(text.slice(end, end + 40));
      if (isDict(v) && after) {
        const from = end + after[0].length, stated = v.get('Length');
        let to = typeof stated === 'number' && /^\s*endstream/.test(text.slice(from + stated, from + stated + 20)) ? from + stated : text.indexOf('endstream', from);
        if (to < 0) to = b.length;
        this.objects.set(Number(m[1]), { dict: v, raw: b.subarray(from, to) }); end = to;
      } else this.objects.set(Number(m[1]), v);
      find.lastIndex = Math.max(end, m.index + m[0].length);
    }
    // The key of a locked file is named by its trailer, or by the table that stands in for one.
    if (/trailer\s*<<[^]{0,4000}?\/Encrypt\b/.test(text) || [...this.objects.values()].some((o) => isStream(o) && this.name(o.dict.get('Type')) === 'XRef' && o.dict.has('Encrypt'))) throw new PdfRefusal('the file is locked with a password or a permission');
    for (const o of [...this.objects.values()]) if (isStream(o) && this.name(o.dict.get('Type')) === 'ObjStm') {
      const data = this.bytes(o), n = Number(this.get(o.dict.get('N')) ?? 0), first = Number(this.get(o.dict.get('First')) ?? 0);
      if (!data) continue;
      const head = new Lexer(data), at: [number, number][] = [];
      for (let i = 0; i < Math.min(n, MAX_OBJECTS); i++) { const id = head.next(false), from = head.next(false); if (typeof id !== 'number' || typeof from !== 'number') break; at.push([id, from]); }
      for (const [id, from] of at) if (!this.objects.has(id)) { const v = new Lexer(data, first + from).next(); if (v !== undefined) this.objects.set(id, v); }
    }
  }

  get(v: Value | undefined): Value | undefined { for (let n = 0; v instanceof Ref && n < 20; n++) v = this.objects.get(v.id); return v instanceof Ref ? undefined : v; }
  dict(v: Value | undefined): Dict | undefined { const x = this.get(v); return isDict(x) ? x : isStream(x) ? x.dict : undefined; }
  list(v: Value | undefined): Value[] { const x = this.get(v); return Array.isArray(x) ? x : []; }
  numbers(v: Value | undefined): number[] { return this.list(v).map((x) => Number(this.get(x))).filter(Number.isFinite); }
  name(v: Value | undefined): string { const x = this.get(v); return x instanceof Name ? x.name : ''; }

  /** A stream's bytes. Null for a packing used only for pictures, which are not read. */
  bytes(s: Stream): Buffer | null {
    const f = this.get(s.dict.get('Filter')), filters = (Array.isArray(f) ? f : f ? [f] : []).map((x) => this.name(x));
    const p = this.get(s.dict.get('DecodeParms')), parms = Array.isArray(p) ? p : [p];
    let out = s.raw;
    for (const [i, filter] of filters.entries()) {
      if (filter === 'FlateDecode' || filter === 'Fl') {
        try { out = zlib.inflateSync(out, { maxOutputLength: MAX_OUT, finishFlush: zlib.constants.Z_SYNC_FLUSH }); } catch { return null; }
        out = unpredict(out, this.dict(parms[i]), (v) => Number(this.get(v)));
      } else if (filter === 'ASCIIHexDecode' || filter === 'AHx') out = Buffer.from(out.toString('latin1').split('>')[0]!.replace(/[^0-9a-f]/gi, ''), 'hex');
      else if (filter === 'ASCII85Decode' || filter === 'A85') out = ascii85(out);
      else return null;
      this.spent += out.length;
      if (this.spent > MAX_ALL) throw new PdfRefusal('the file expands past what is read');
    }
    return out;
  }

  pages(most: number): { pages: PdfPage[]; total: number } {
    const root = [...this.objects.values()].filter((o): o is Dict => isDict(o) && this.name(o.get('Type')) === 'Catalog').at(-1);
    const out: PdfPage[] = [], seen = new Set<Value>(); let total = 0;
    const walk = (v: Value | undefined, from: { box?: Value; resources?: Value; turn?: Value }, depth: number) => {
      const node = this.dict(v);
      if (!node || seen.has(node) || depth > 40) return;
      seen.add(node);
      const own = { box: node.get('CropBox') ?? node.get('MediaBox') ?? from.box, resources: node.get('Resources') ?? from.resources, turn: node.get('Rotate') ?? from.turn };
      if (node.has('Kids')) { for (const k of this.list(node.get('Kids'))) walk(k, own, depth + 1); return; }
      total++;
      if (out.length >= most) return;
      const b = this.numbers(own.box), box = b.length === 4 ? [Math.min(b[0]!, b[2]!), Math.min(b[1]!, b[3]!), Math.max(b[0]!, b[2]!), Math.max(b[1]!, b[3]!)] as [number, number, number, number] : [0, 0, 612, 792] as [number, number, number, number];
      const c = this.get(node.get('Contents')), parts = (Array.isArray(c) ? c : [c]).map((x) => this.get(x)).filter(isStream).map((s) => this.bytes(s) ?? Buffer.alloc(0));
      out.push({ box, resources: this.dict(own.resources) ?? new Map(), content: Buffer.concat(parts.flatMap((x) => [x, Buffer.from('\n')])), turned: Number(this.get(own.turn) ?? 0) % 360 !== 0 });
    };
    walk(root?.get('Pages'), {}, 0);
    if (!out.length) for (const o of this.objects.values()) if (isDict(o) && this.name(o.get('Type')) === 'Page') walk(o, {}, 1);
    if (!out.length) throw new PdfRefusal('the PDF has no page that can be read');
    return { pages: out, total };
  }
}

function unpredict(b: Buffer, d: Dict | undefined, num: (v: Value | undefined) => number): Buffer {
  const kind = d ? num(d.get('Predictor')) || 1 : 1;
  if (kind < 10) return b;
  const n = Math.max(1, Math.ceil((num(d!.get('Colors')) || 1) * (num(d!.get('BitsPerComponent')) || 8) / 8)), line = Math.max(1, Math.ceil((num(d!.get('Columns')) || 1) * (num(d!.get('Colors')) || 1) * (num(d!.get('BitsPerComponent')) || 8) / 8)), rows = Math.floor(b.length / (line + 1)), out = Buffer.alloc(rows * line);
  for (let y = 0; y < rows; y++) for (let x = 0; x < line; x++) {
    const f = b[y * (line + 1)]!, v = b[y * (line + 1) + 1 + x]!, a = x >= n ? out[y * line + x - n]! : 0, u = y ? out[(y - 1) * line + x]! : 0, c = x >= n && y ? out[(y - 1) * line + x - n]! : 0;
    const p = a + u - c, pa = Math.abs(p - a), pu = Math.abs(p - u), pc = Math.abs(p - c);
    out[y * line + x] = (v + (f === 1 ? a : f === 2 ? u : f === 3 ? (a + u) >> 1 : f === 4 ? (pa <= pu && pa <= pc ? a : pu <= pc ? u : c) : 0)) & 255;
  }
  return out;
}
function ascii85(b: Buffer): Buffer {
  const out: number[] = []; let group: number[] = [];
  const flush = (n: number) => { let v = 0; for (let i = 0; i < 5; i++) v = v * 85 + (group[i] ?? 84); for (let i = 0; i < n; i++) out.push(Math.floor(v / 256 ** (3 - i)) & 255); group = []; };
  for (const c of b) { if (c === 126) break; if (c === 122 && !group.length) { out.push(0, 0, 0, 0); continue; } if (c < 33 || c > 117) continue; group.push(c - 33); if (group.length === 5) flush(4); }
  if (group.length > 1) flush(group.length - 1);
  return Buffer.from(out);
}
