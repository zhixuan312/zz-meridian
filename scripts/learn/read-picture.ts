/**
 * Reads a picture into evidence: its colours and their shares, near ones joined. A picture shows no part of a page, so
 * every role is left null and somebody who looks at it decides. Chrome decodes it, sandboxed and with no network: a
 * picture from outside is never decoded by our own code.
 */
import fs from 'node:fs';
import path from 'node:path';
import { emptyEvidence, fileStem, type Evidence, type ReadOptions } from './evidence.ts';
import { keepPicture, openChrome } from './lib/browse.ts';
import { join, themeOf, toHex } from './lib/colour.ts';

const LARGEST = 24 * 1024 * 1024, SIDE = 640;

/** What a file is by its first bytes, whatever it is called. */
export function pictureKind(b: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return 'png';
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  return b.length > 16 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : null;
}

type Counted = { width: number; height: number; colours: [rgb: number, count: number, flat: number][] } | { fault: string };
/** Runs in an empty page of ours. The picture comes in as a value; nothing of it is part of the script. */
const COUNT = String.raw`async function (data, side) {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  let image; try { image = await createImageBitmap(new Blob([bytes])); } catch { return { fault: 'it could not be decoded' }; }
  const { width, height } = image;
  if (width * height > 60e6) return { fault: 'it has more than 60 million pixels' };
  // Every nth pixel, never a blend of its neighbours: a blend would be a colour nobody painted.
  const step = Math.max(1, Math.ceil(Math.max(width, height) / side / 2)), counts = new Map();
  const rows = 512, canvas = new OffscreenCanvas(width, Math.min(rows, height)), ctx = canvas.getContext('2d', { willReadFrequently: true });
  for (let top = 0; top < height; top += rows) {
    const h = Math.min(rows, height - top); ctx.clearRect(0, 0, width, h); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, h); ctx.drawImage(image, 0, top, width, h, 0, 0, width, h);
    const d = ctx.getImageData(0, 0, width, h).data, at = (x, y) => { const i = (y * width + x) * 4; return (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; };
    for (let y = (step - top % step) % step; y < h; y += step) for (let x = 0; x < width; x += step) { const c = at(x, y), e = counts.get(c) || [0, 0]; e[0]++; if ((x + 1 >= width || at(x + 1, y) === c) && (y + 1 >= h || at(x, y + 1) === c)) e[1]++; counts.set(c, e); }
  }
  const all = [...counts].map(([c, [n, f]]) => [c, n, f]).sort((a, b) => b[1] - a[1]);
  // A photograph has hundreds of thousands of colours: the tail is counted in coarser steps and never as a value.
  const kept = all.slice(0, 4000), tail = new Map();
  for (const [c, n, f] of all.slice(4000)) { const q = c & 0xf0f0f0, e = tail.get(q) || [0, 0]; e[0] += n; e[1] += f; tail.set(q, e); }
  return { width, height, colours: kept.concat([...tail].map(([c, [n, f]]) => [c | 0x080808, n, f])) };
}`;

export async function readPicture(file: string, options: ReadOptions): Promise<Evidence> {
  const e = emptyEvidence('picture', path.basename(file));
  const fail = (why: string) => { e.notes.push(`Nothing was read from the picture: ${why}.`); return e; };
  if (!fs.existsSync(file)) return fail('it is not there');
  if (fs.statSync(file).size > LARGEST) return fail('it is larger than 24 MB');
  const bytes = fs.readFileSync(file), kind = pictureKind(bytes);
  if (!kind) return fail('it is not a PNG, JPEG or WebP file');
  const page = await openChrome({ proxy: 'http://127.0.0.1:9', binary: options.binary });
  let counted: Counted;
  try {
    const world = (await page.send('Runtime.evaluate', { expression: 'globalThis' }, 5000)).result.result.objectId as string;
    const r = (await page.send('Runtime.callFunctionOn', { functionDeclaration: COUNT, objectId: world, arguments: [{ value: bytes.toString('base64') }, { value: SIDE }], awaitPromise: true, returnByValue: true }, 25_000)).result;
    counted = r.exceptionDetails ? { fault: 'it could not be decoded' } : r.result.value as Counted;
  } catch { counted = { fault: 'it took too long' }; } finally { page.close(); }
  if ('fault' in counted) return fail(counted.fault);
  const all = counted.colours.reduce((s, c) => s + c[1], 0) || 1;
  const joined = join(counted.colours.map(([c, n, flat]) => ({ value: toHex([c >> 16, (c >> 8) & 255, c & 255]), weight: n, flat })), 3);
  const name = keepPicture(options.out, `${fileStem(options.name, 'picture')}.${kind}`, bytes);
  e.pictures.push(name);
  const theme = themeOf(joined[0]!.value);
  for (const c of joined.filter((x) => x.weight / all > 0.0005).slice(0, 24)) e.colours.push({ value: c.value, paint: 'pixels', area: Math.round(c.weight / all * 1e6) / 1e6, role: null, on: null, count: c.weight, flat: Math.round(c.from.reduce((s, x) => s + x.flat, 0) / c.weight * 100) / 100, seen: { file: name, theme, width: counted.width } });
  e.notes.push('A picture shows colours and how much there is of each. It does not say what they are for: look at it, and decide.');
  return e;
}
