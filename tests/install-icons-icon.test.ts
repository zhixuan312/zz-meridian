// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const settings = vi.hoisted(() => ({ name: 'Test', accent: 'meridian' } as {
  name: string;
  accent: string;
  logo?: string;
  icon?: string;
  iconGround?: string;
}));

vi.mock('@/app.config', () => ({ app: settings }));

// Vite's transform rewrites `import.meta.url` inside next/og's compiled ESM to a plain path and intercepts the dynamic
// import that loads it, so its wasm and font lookups fail; load the compiled module natively so the route renders the
// same PNG the build does.
vi.mock('next/og', async () => {
  const { pathToFileURL } = await import('node:url');
  const file = pathToFileURL(`${process.cwd()}/node_modules/next/dist/compiled/@vercel/og/index.node.js`).href;
  return import(/* @vite-ignore */ file);
});

import { GET } from '../app/icons/[icon]/route';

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

function rgba(png: Png, x: number, y: number) {
  const i = (y * png.width + x) * png.channels;
  return [png.pixels[i]!, png.pixels[i + 1]!, png.pixels[i + 2]!, png.channels === 4 ? png.pixels[i + 3]! : 255];
}

function background(png: Png) {
  return rgba(png, 0, 0).slice(0, 3);
}

/** Bounding box of pixels that differ from the square's background colour. */
function markBounds(png: Png) {
  const bg = background(png);
  let minX = png.width, maxX = -1, minY = png.height, maxY = -1;
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const [r, g, b] = rgba(png, x, y);
      const diff = Math.max(Math.abs(r - bg[0]!), Math.abs(g - bg[1]!), Math.abs(b - bg[2]!));
      if (diff > 24) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
    }
  }
  return { minX, maxX, minY, maxY };
}

/** Bounding box of pixels with alpha above the threshold. */
function alphaBounds(png: Png) {
  let minX = png.width, maxX = -1, minY = png.height, maxY = -1;
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      if (rgba(png, x, y)[3] > 16) {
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

async function png(name: string): Promise<Png> {
  const res = await icon(name);
  expect(res.status).toBe(200);
  return decodePng(new Uint8Array(await res.arrayBuffer()));
}

let root = '';
let dir = '';
let logo = '';
let squareLogo = '';
let appIcon = '';
let cwd: ReturnType<typeof vi.spyOn> | undefined;

beforeAll(() => {
  // The route reads its tokens and public SVG from process.cwd(); a temporary root keeps the fixtures out of the
  // checkout's real public/ folder.
  const real = process.cwd();
  root = fs.mkdtempSync(path.join(os.tmpdir(), `zz-icon-route-${process.pid}-`));
  fs.cpSync(path.join(real, 'tokens'), path.join(root, 'tokens'), { recursive: true });
  const name = `zz-icon-test-${process.pid}-${Date.now()}`;
  dir = path.join(root, 'public', name);
  fs.mkdirSync(dir, { recursive: true });
  logo = `/${name}/logo.svg`;
  squareLogo = `/${name}/logo-square.svg`;
  appIcon = `/${name}/app-icon.svg`;
  fs.writeFileSync(path.join(dir, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#e3b56d"/></svg>');
  fs.writeFileSync(path.join(dir, 'logo-square.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#e3b56d"/></svg>');
  fs.writeFileSync(path.join(dir, 'app-icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#666197"/><rect x="25" y="25" width="50" height="50" fill="#ffffff"/></svg>');
  cwd = vi.spyOn(process, 'cwd').mockReturnValue(root);
});

afterAll(() => {
  cwd?.mockRestore();
  fs.rmSync(root, { recursive: true, force: true });
});

afterEach(() => {
  delete settings.logo;
  delete settings.icon;
  delete settings.iconGround;
});

describe('install icons with a finished app icon', () => {
  it('draws the any sizes at 100% with the icon ground in the corners and no transparent pixel at 180', async () => {
    settings.icon = appIcon;
    settings.iconGround = '#10131c';
    for (const [name, size] of [['any-180', 180], ['any-192', 192], ['any-512', 512]] as const) {
      const image = await png(name);
      expect(image.width).toBe(size);
      expect(rgba(image, 0, 0)).toEqual([102, 97, 151, 255]);
      expect(rgba(image, size - 1, 0)).toEqual([102, 97, 151, 255]);
      expect(rgba(image, 0, size - 1)).toEqual([102, 97, 151, 255]);
      expect(rgba(image, size - 1, size - 1)).toEqual([102, 97, 151, 255]);
      if (name === 'any-180') {
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) expect(rgba(image, x, y)[3], `${x},${y}`).toBe(255);
        }
      }
    }
  });

  it('draws the maskable pair at 80% on iconGround, which fills the rest of the square', async () => {
    settings.icon = appIcon;
    settings.iconGround = '#10131c';
    for (const [name, size] of [['maskable-192', 192], ['maskable-512', 512]] as const) {
      const image = await png(name);
      expect(image.width).toBe(size);
      for (const [x, y] of [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]] as const) {
        expect(rgba(image, x, y)).toEqual([16, 19, 28, 255]);
      }
      const nearLeft = Math.round(size * 0.15);
      const nearTop = Math.round(size * 0.15);
      expect(rgba(image, nearLeft, Math.floor(size / 2))).toEqual([102, 97, 151, 255]);
      expect(rgba(image, Math.floor(size / 2), nearTop)).toEqual([102, 97, 151, 255]);
      expect(rgba(image, Math.round(size * 0.05), Math.floor(size / 2))).toEqual([16, 19, 28, 255]);
    }
  });

  it('uses the logo at 100% on a transparent ground for any-32 when a logo is set', async () => {
    settings.icon = appIcon;
    settings.logo = logo;
    settings.iconGround = '#10131c';
    const image = await png('any-32');
    expect(image.width).toBe(32);
    expect(rgba(image, 0, 0)[3]).toBe(0);
    expect(rgba(image, 31, 31)[3]).toBe(0);
    const box = alphaBounds(image);
    expect(box.maxX - box.minX + 1).toBeGreaterThanOrEqual(29);
    expect(box.maxY - box.minY + 1).toBeGreaterThanOrEqual(29);
    expect(rgba(image, 16, 16).slice(0, 3)).toEqual([227, 181, 109]);
  });

  it('uses the icon at 100% for any-32 when there is no logo', async () => {
    settings.icon = appIcon;
    settings.iconGround = '#10131c';
    const image = await png('any-32');
    expect(rgba(image, 0, 0)).toEqual([102, 97, 151, 255]);
    expect(rgba(image, 31, 31)).toEqual([102, 97, 151, 255]);
    expect(rgba(image, 16, 16).slice(0, 3)).toEqual([255, 255, 255]);
  });

  it('keeps the logo-only icon geometry and accent ground when icon is unset', async () => {
    settings.logo = squareLogo;
    for (const [name, size, share] of [
      ['any-32', 32, 0.72], ['any-180', 180, 0.68], ['any-192', 192, 0.72], ['any-512', 512, 0.72],
      ['maskable-192', 192, 0.56], ['maskable-512', 512, 0.56],
    ] as const) {
      const image = await png(name);
      expect(image.width).toBe(size);
      const corner = rgba(image, 0, 0);
      expect(corner[3]).toBe(255);
      expect(corner.slice(0, 3)).not.toEqual([227, 181, 109]);
      const box = markBounds(image);
      const expected = Math.round(size * share);
      expect(Math.abs((box.maxX - box.minX + 1) - expected), `${name}: ${box.maxX - box.minX + 1} vs ${expected}`).toBeLessThanOrEqual(2);
      expect(Math.abs((box.maxY - box.minY + 1) - expected), `${name}: ${box.maxY - box.minY + 1} vs ${expected}`).toBeLessThanOrEqual(2);
    }
  });
});
