/** Pixels from a PNG that Chrome drew: 8 bits a channel, not interlaced. A file from outside is decoded by Chrome, never here. */
import zlib from 'node:zlib';

export type Pixels = { width: number; height: number; at: (x: number, y: number) => [number, number, number] };

export function readPng(file: Buffer): Pixels {
  const width = file.readUInt32BE(16), height = file.readUInt32BE(20), kind = file[25]!;
  if (file[24] !== 8 || (kind !== 2 && kind !== 6) || file[28] !== 0) throw new Error('not a picture Chrome wrote');
  const parts: Buffer[] = [];
  for (let at = 8; at + 8 <= file.length;) {
    const size = file.readUInt32BE(at), type = file.toString('latin1', at + 4, at + 8);
    if (type === 'IDAT') parts.push(file.subarray(at + 8, at + 8 + size));
    if (type === 'IEND') break;
    at += size + 12;
  }
  const n = kind === 6 ? 4 : 3, line = width * n, raw = zlib.inflateSync(Buffer.concat(parts), { maxOutputLength: (line + 1) * height }), out = Buffer.alloc(line * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (line + 1)]!, from = y * (line + 1) + 1, to = y * line, up = to - line;
    for (let x = 0; x < line; x++) {
      const v = raw[from + x]!, a = x >= n ? out[to + x - n]! : 0, b = y ? out[up + x]! : 0;
      let p = 0;
      if (filter === 1) p = a;
      else if (filter === 2) p = b;
      else if (filter === 3) p = (a + b) >> 1;
      else if (filter === 4) {
        const c = x >= n && y ? out[up + x - n]! : 0, e = a + b - c, pa = Math.abs(e - a), pb = Math.abs(e - b), pc = Math.abs(e - c);
        p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[to + x] = (v + p) & 255;
    }
  }
  return { width, height, at: (x, y) => { const i = Math.min(height - 1, Math.max(0, y)) * line + Math.min(width - 1, Math.max(0, x)) * n; return [out[i]!, out[i + 1]!, out[i + 2]!]; } };
}
