/**
 * How wide a typeface runs: the mean advance of a letter in one sentence, in em, read from the font file itself. A chart
 * fits its words before a page is drawn, so the width has to be a number and not something a browser is asked. And the
 * weights a variable face holds, from the same file.
 *
 * Reads WOFF2, WOFF, TrueType and OpenType. A variable face is read at its default weight.
 */
import zlib from 'node:zlib';

const SENTENCE = 'The quick brown fox jumps over 13 lazy dogs';
type Tables = Map<string, Buffer>;
/** No font unpacks to more. */
const LARGEST = 64 * 1024 * 1024;

/** The lengths in a WOFF2 directory are written seven bits to a byte. */
function base128(b: Buffer, at: number): [value: number, next: number] {
  let value = 0;
  for (let i = 0; i < 5; i++) { const byte = b[at + i]!; value = value * 128 + (byte & 127); if (!(byte & 128)) return [value, at + i + 1]; }
  throw new Error('a length in its directory does not end');
}
/** The tags a WOFF2 directory writes as a number, in the format's own order. Only their places are needed. */
const KNOWN = 'cmap head hhea hmtx maxp name OS/2 post cvt  fpgm glyf loca prep CFF  VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG  sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill'.match(/.{4}(?: |$)/g)!.map((t) => t.slice(0, 4));

function woff2(b: Buffer): Tables {
  const out: Tables = new Map(), entries: [string, number][] = [];
  let at = 48;
  for (let n = b.readUInt16BE(12); n > 0; n--) {
    const flags = b[at++]!, index = flags & 63, version = flags >> 6;
    let tag = KNOWN[index]!, length: number;
    if (index === 63) { tag = b.toString('latin1', at, at + 4); at += 4; }
    [length, at] = base128(b, at);
    // glyf and loca are stored changed unless they say otherwise; every other table is stored as it is unless it says so.
    if (tag === 'glyf' || tag === 'loca' ? version !== 3 : version !== 0) [length, at] = base128(b, at);
    entries.push([tag === 'hmtx' && version !== 0 ? 'hmtx*' : tag, length]);
  }
  const data = zlib.brotliDecompressSync(b.subarray(at, at + b.readUInt32BE(20)), { maxOutputLength: LARGEST });
  let from = 0;
  for (const [tag, length] of entries) { out.set(tag, data.subarray(from, from + length)); from += length; }
  return out;
}
function sfnt(b: Buffer, packed: boolean): Tables {
  const out: Tables = new Map(), start = packed ? 44 : 12, step = packed ? 20 : 16;
  for (let i = 0, n = b.readUInt16BE(packed ? 12 : 4); i < n; i++) {
    const at = start + i * step, tag = b.toString('latin1', at, at + 4), offset = b.readUInt32BE(at + (packed ? 4 : 8)), length = b.readUInt32BE(at + (packed ? 8 : 12));
    const raw = b.subarray(offset, offset + length);
    out.set(tag, packed && length < b.readUInt32BE(at + 12) ? zlib.inflateSync(raw, { maxOutputLength: LARGEST }) : raw);
  }
  return out;
}

/** The glyph of a character, from the font's own table (formats 4 and 12, which every font for a page has one of). */
function glyphs(cmap: Buffer): (code: number) => number {
  const at: number[] = [];
  for (let i = 0; i < cmap.readUInt16BE(2); i++) at.push(cmap.readUInt32BE(4 + i * 8 + 4));
  const wide = at.find((o) => cmap.readUInt16BE(o) === 12), plain = at.find((o) => cmap.readUInt16BE(o) === 4);
  if (wide !== undefined) return (code) => {
    for (let i = 0, n = cmap.readUInt32BE(wide + 12); i < n; i++) { const g = wide + 16 + i * 12, first = cmap.readUInt32BE(g); if (code >= first && code <= cmap.readUInt32BE(g + 4)) return cmap.readUInt32BE(g + 8) + code - first; }
    return 0;
  };
  if (plain === undefined) throw new Error('it has no table of characters this reads');
  const twice = cmap.readUInt16BE(plain + 6), ends = plain + 14, starts = ends + twice + 2, deltas = starts + twice, offsets = deltas + twice;
  return (code) => {
    for (let i = 0; i < twice; i += 2) {
      if (code > cmap.readUInt16BE(ends + i)) continue;
      const first = cmap.readUInt16BE(starts + i), delta = cmap.readUInt16BE(deltas + i), range = cmap.readUInt16BE(offsets + i);
      if (code < first) return 0;
      const glyph = range ? cmap.readUInt16BE(offsets + i + range + (code - first) * 2) : code;
      return range && !glyph ? 0 : (glyph + delta) & 0xffff;
    }
    return 0;
  };
}

function tablesOf(bytes: Buffer): Tables {
  const kind = bytes.toString('latin1', 0, 4);
  return kind === 'wOF2' ? woff2(bytes) : sfnt(bytes, kind === 'wOFF');
}

/** The lightest and the heaviest weight of a variable face; null where its weight does not vary. */
export function fontWeights(bytes: Buffer): [number, number] | null {
  const fvar = tablesOf(bytes).get('fvar');
  if (!fvar) return null;
  const start = fvar.readUInt16BE(4), step = fvar.readUInt16BE(10);
  for (let i = 0, n = fvar.readUInt16BE(8); i < n; i++) {
    const at = start + i * step;
    // An axis is written in 65536ths.
    if (fvar.toString('latin1', at, at + 4) === 'wght') return [Math.ceil(fvar.readInt32BE(at + 4) / 65536), Math.floor(fvar.readInt32BE(at + 12) / 65536)];
  }
  return null;
}

/** Whether ten digits can stand under ten others: they are of one width as they come, or the font has a set that is (`tnum`). */
export function evenDigits(bytes: Buffer): boolean {
  const t = tablesOf(bytes);
  if (t.get('GSUB')?.includes('tnum')) return true;
  const [hhea, cmap, changed, hmtx] = [t.get('hhea'), t.get('cmap'), t.get('hmtx*'), t.get('hmtx')];
  if (!hhea || !cmap || !(hmtx || changed)) return false;
  const count = hhea.readUInt16BE(34), glyph = glyphs(cmap), width = (g: number) => { const i = Math.min(g, count - 1); return changed ? changed.readUInt16BE(1 + i * 2) : hmtx!.readUInt16BE(i * 4); };
  return new Set([...'0123456789'].map((c) => width(glyph(c.codePointAt(0)!)))).size === 1;
}

/** The mean advance of a letter, in em. Throws, with the reason, where the bytes are not a font this reads. */
export function fontWidth(bytes: Buffer): number {
  const t = tablesOf(bytes);
  const [head, hhea, cmap, changed] = [t.get('head'), t.get('hhea'), t.get('cmap'), t.get('hmtx*')], hmtx = t.get('hmtx');
  if (!head || !hhea || !cmap || !(hmtx || changed)) throw new Error('it holds no widths this reads');
  const count = hhea.readUInt16BE(34), glyph = glyphs(cmap);
  // A stored-as-it-is table has a side bearing after each width; a changed one has a byte first and then widths alone.
  const width = (g: number) => { const i = Math.min(g, count - 1); return changed ? changed.readUInt16BE(1 + i * 2) : hmtx!.readUInt16BE(i * 4); };
  const letters = [...SENTENCE].map((c) => glyph(c.codePointAt(0)!));
  if (letters.some((g) => !g)) throw new Error('it lacks some of the letters a to z');
  return letters.reduce((sum, g) => sum + width(g), 0) / head.readUInt16BE(18) / letters.length;
}
