// @vitest-environment node
import zlib from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';

// Vite's transform rewrites `import.meta.url` inside next/og's compiled ESM to a plain path and intercepts the dynamic
// import that loads it, so its wasm and font lookups fail; load the compiled module natively so the route renders the
// same PNG the build does.
vi.mock('next/og', async () => {
  const { pathToFileURL } = await import('node:url');
  const file = pathToFileURL(`${process.cwd()}/node_modules/next/dist/compiled/@vercel/og/index.node.js`).href;
  return import(/* @vite-ignore */ file);
});
import { GET, ICONS } from '../app/icons/[icon]/route';

type Png = { width: number; height: number; channels: number; pixels: Uint8Array };

/** Decodes an 8-bit, non-interlaced RGB or RGBA PNG into its pixels (row-major, channels per pixel). */
function decodePng(bytes: Uint8Array): Png {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  let at = 8;
  let width = 0, height = 0, channels = 0;
  const idat: Buffer[] = [];
  while (at < bytes.length) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const data = bytes.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      const depth = bytes[at + 16];
      const colorType = bytes[at + 17];
      expect(depth).toBe(8);
      expect([2, 6]).toContain(colorType);
      expect(bytes[at + 20]).toBe(0);
      channels = colorType === 6 ? 4 : 3;
    } else if (type === 'IDAT') idat.push(Buffer.from(data));
    else if (type === 'IEND') break;
    at += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const pixels = new Uint8Array(stride * height);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    if (filter > 4) throw new Error(`unsupported PNG filter ${filter}`);
    const line = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const out = new Uint8Array(stride);
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? out[x - channels]! : 0;
      const up = prev[x]!;
      const upLeft = x >= channels ? prev[x - channels]! : 0;
      let value = line[x]!;
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += Math.floor((left + up) / 2);
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left), pb = Math.abs(p - up), pc = Math.abs(p - upLeft);
        value += pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      }
      out[x] = value & 0xff;
    }
    pixels.set(out, y * stride);
    prev = out;
  }
  return { width, height, channels, pixels };
}

function background(png: Png) {
  return [...png.pixels.subarray(0, 3)];
}

/** Bounding box of pixels that differ from the square's background colour. */
function markBounds(png: Png) {
  const bg = background(png);
  let minX = png.width, maxX = -1, minY = png.height, maxY = -1;
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const i = (y * png.width + x) * png.channels;
      const diff = Math.max(Math.abs(png.pixels[i]! - bg[0]!), Math.abs(png.pixels[i + 1]! - bg[1]!), Math.abs(png.pixels[i + 2]! - bg[2]!));
      if (diff > 24) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
    }
  }
  return { minX, maxX, minY, maxY };
}

async function icon(name: string): Promise<Response> {
  return GET(new Request(`http://localhost/icons/${name}`), { params: Promise.resolve({ icon: name }) });
}

describe('install icons', () => {
  it('lists the six sizes and answers 404 for any other name', async () => {
    expect(ICONS).toEqual(['any-32', 'any-180', 'any-192', 'any-512', 'maskable-192', 'maskable-512']);
    expect((await icon('any-64')).status).toBe(404);
    expect((await icon('maskable-1024')).status).toBe(404);
  });

  it('draws the template\'s 32px icon as Meridian\'s logo on a transparent ground', async () => {
    const res = await icon('any-32');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/png');
    const png = decodePng(new Uint8Array(await res.arrayBuffer()));
    expect([png.width, png.height]).toEqual([32, 32]);
    for (const [x, y] of [[0, 0], [31, 0], [0, 31], [31, 31]] as const) {
      const i = (y * png.width + x) * png.channels;
      expect(png.channels).toBe(4);
      expect(png.pixels[i + 3]).toBe(0);
    }
    const box = markBounds(png);
    expect(box.maxX - box.minX).toBeGreaterThan(32 * 0.9);
    expect(box.maxY - box.minY).toBeGreaterThan(32 * 0.9);
  });

  it.each([
    ['any-180', 180], ['any-192', 192], ['any-512', 512], ['maskable-192', 192], ['maskable-512', 512],
  ] as const)('draws %s as a %ix%i PNG with the mark inside the safe zone', async (name, size) => {
    const res = await icon(name);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/png');
    const png = decodePng(new Uint8Array(await res.arrayBuffer()));
    expect(png.width).toBe(size);
    expect(png.height).toBe(size);
    const box = markBounds(png);
    expect(box.maxX).toBeGreaterThanOrEqual(box.minX);
    expect(box.maxY).toBeGreaterThanOrEqual(box.minY);
    expect(box.maxX - box.minX).toBeGreaterThan(size * 0.2);
    // The mark is a square image inside the square icon; 180 fills its square while the rest sit inside the central 80%.
    expect(box.minX).toBeGreaterThan(size * 0.08);
    expect(box.minY).toBeGreaterThan(size * 0.08);
    expect(box.maxX).toBeLessThan(size * 0.92);
    expect(box.maxY).toBeLessThan(size * 0.92);
    if (name.startsWith('maskable-')) {
      const cx = (size - 1) / 2, cy = (size - 1) / 2, r = size * 0.4;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = (y * size + x) * png.channels;
          const bg = background(png);
          const diff = Math.max(Math.abs(png.pixels[i]! - bg[0]!), Math.abs(png.pixels[i + 1]! - bg[1]!), Math.abs(png.pixels[i + 2]! - bg[2]!));
          if (diff > 24) expect(Math.hypot(x - cx, y - cy)).toBeLessThanOrEqual(r + 0.75);
        }
      }
    }
    // The background fills the whole square (no transparent corners), so iOS can round the 180 and Android can crop any.
    expect(png.channels === 3 || png.pixels[3] === 255).toBe(true);
  });
});
