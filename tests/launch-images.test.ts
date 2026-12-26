// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const settings = vi.hoisted(() => ({ name: 'Test', accent: 'meridian' } as {
  name: string;
  accent: string;
  theme?: 'dark' | 'light';
  logo?: string;
  icon?: string;
  iconGround?: string;
}));

vi.mock('@/app.config', () => ({ app: settings }));

// Vite rewrites `import.meta.url` inside next/og's compiled ESM; load it natively, as the icon drawing tests do.
vi.mock('next/og', async () => {
  const { pathToFileURL } = await import('node:url');
  const file = pathToFileURL(`${process.cwd()}/node_modules/next/dist/compiled/@vercel/og/index.node.js`).href;
  return import(/* @vite-ignore */ file);
});

import { GET, generateStaticParams } from '../app/launch/[image]/route';
import { LAUNCH_IMAGES } from '@/lib/launch';

type Png = { width: number; height: number; channels: number; pixels: Uint8Array };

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
      expect(bytes[at + 16]).toBe(8);
      const colorType = bytes[at + 17];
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

async function image(name: string): Promise<Response> {
  return GET(new Request(`http://localhost/launch/${name}`), { params: Promise.resolve({ image: name }) });
}

async function png(name: string): Promise<Png> {
  const res = await image(name);
  expect(res.status).toBe(200);
  return decodePng(new Uint8Array(await res.arrayBuffer()));
}

/** Bounding box of pixels that differ from the canvas ground. */
function tileBounds(image: Png, ground: number[]) {
  let minX = image.width, maxX = -1, minY = image.height, maxY = -1;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const [r, g, b] = rgba(image, x, y);
      if (Math.max(Math.abs(r - ground[0]!), Math.abs(g - ground[1]!), Math.abs(b - ground[2]!)) > 8) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
    }
  }
  return { minX, maxX, minY, maxY };
}

let dir = '';
let logo = '';
let appIcon = '';

beforeAll(() => {
  const name = `zz-launch-test-${process.pid}-${Date.now()}`;
  dir = path.join(process.cwd(), 'public', name);
  fs.mkdirSync(dir, { recursive: true });
  logo = `/${name}/logo.svg`;
  appIcon = `/${name}/app-icon.svg`;
  fs.writeFileSync(path.join(dir, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#e3b56d"/></svg>');
  fs.writeFileSync(path.join(dir, 'app-icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#666197"/><rect x="25" y="25" width="50" height="50" fill="#ffffff"/></svg>');
});

afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); });
afterEach(() => { delete settings.theme; delete settings.logo; delete settings.icon; delete settings.iconGround; });

const DARK_GROUND = [11, 12, 16];
const LIGHT_GROUND = [241, 242, 244];

describe('the iPhone launch pictures', () => {
  it('lists all 22 theme and pixel-size names and rejects every other name with 404', async () => {
    const names = generateStaticParams().map((p) => p.image).sort();
    expect(names).toEqual([...LAUNCH_IMAGES].sort());
    expect(LAUNCH_IMAGES).toEqual(expect.arrayContaining([
      'dark-1320x2868', 'light-1320x2868', 'dark-1290x2796', 'light-1290x2796', 'dark-1284x2778', 'light-1284x2778',
      'dark-1260x2736', 'light-1260x2736', 'dark-1206x2622', 'light-1206x2622', 'dark-1179x2556', 'light-1179x2556',
      'dark-1170x2532', 'light-1170x2532', 'dark-1125x2436', 'light-1125x2436', 'dark-1398x2034', 'light-1398x2034',
      'dark-828x1792', 'light-828x1792', 'dark-750x1334', 'light-750x1334',
    ]));
    expect(LAUNCH_IMAGES).toHaveLength(22);
    for (const bad of ['dark-1320x2868.png', 'dark-440x956', 'sepia-1320x2868', '']) {
      const res = await image(bad);
      expect(res.status, bad).toBe(404);
    }
  }, 20_000);

  it.each([['dark', DARK_GROUND], ['light', LIGHT_GROUND]] as const)('draws the bare template on the %s ground, opaque, 48 points wide and centred', async (theme, ground) => {
    const image = await png(`${theme}-750x1334`);
    expect([image.width, image.height]).toEqual([750, 1334]);
    // Fully opaque, and the outer ground is the theme's ground token.
    for (const [x, y] of [[0, 0], [749, 0], [0, 1333], [749, 1333], [375, 20], [375, 1310]] as const) expect(rgba(image, x, y), `${x},${y}`).toEqual([...ground, 255]);
    for (let y = 0; y < image.height; y += 37) for (let x = 0; x < image.width; x += 41) expect(rgba(image, x, y)[3], `${x},${y}`).toBe(255);
    // 48 points at ratio 2 is a 96px tile, centred.
    const box = tileBounds(image, ground);
    expect(box.maxX - box.minX + 1).toBe(96);
    expect(box.maxY - box.minY + 1).toBe(96);
    expect(box.minX).toBe((750 - 96) / 2);
    expect(box.minY).toBe((1334 - 96) / 2);
    // Rounded corners at 22.5% of the tile: the tile's own corner pixel is the canvas ground, not the tile.
    expect(rgba(image, box.minX, box.minY).slice(0, 3)).toEqual(ground);
    expect(rgba(image, box.minX + 48, box.minY + 48).slice(0, 3)).not.toEqual(ground);
  }, 30_000);

  it('draws the same any-512 drawing at 48 points times 3 for a 3x screen', async () => {
    const image = await png('dark-1170x2532');
    expect([image.width, image.height]).toEqual([1170, 2532]);
    const box = tileBounds(image, DARK_GROUND);
    expect(box.maxX - box.minX + 1).toBe(144);
    expect(box.maxY - box.minY + 1).toBe(144);
    expect(box.minX).toBe((1170 - 144) / 2);
    expect(box.minY).toBe((2532 - 144) / 2);
    for (const [x, y] of [[0, 0], [1169, 0], [0, 2531], [1169, 2531]] as const) expect(rgba(image, x, y)).toEqual([...DARK_GROUND, 255]);
  }, 30_000);

  it('draws a logo-only project with the same tile and geometry', async () => {
    settings.logo = logo;
    const image = await png('dark-750x1334');
    const box = tileBounds(image, DARK_GROUND);
    expect(box.maxX - box.minX + 1).toBe(96);
    expect(box.maxY - box.minY + 1).toBe(96);
    expect(box.minX).toBe(327);
    expect(box.minY).toBe(619);
    // The logo is drawn inside the tile on the accent ground.
    const tileCorner = rgba(image, box.minX + 8, box.minY + 8);
    expect(tileCorner[3]).toBe(255);
    expect(tileCorner.slice(0, 3)).not.toEqual(DARK_GROUND);
  }, 30_000);

  it('draws a finished app icon at 100% in the rounded tile, with the ground showing through its corners', async () => {
    settings.icon = appIcon;
    const image = await png('dark-750x1334');
    const box = tileBounds(image, DARK_GROUND);
    expect(box.maxX - box.minX + 1).toBe(96);
    expect(box.maxY - box.minY + 1).toBe(96);
    expect(box.minX).toBe(327);
    expect(box.minY).toBe(619);
    expect(rgba(image, 375, 630).slice(0, 3)).toEqual([102, 97, 151]);
    expect(rgba(image, 375, 630)[3]).toBe(255);
    expect(rgba(image, 375, 667).slice(0, 3)).toEqual([255, 255, 255]);
    // The rounded corner clips the square icon back to the theme ground.
    expect(rgba(image, box.minX, box.minY).slice(0, 3)).toEqual(DARK_GROUND);
  }, 30_000);

  it('uses the fixed app.theme ground for both images when the theme is fixed', async () => {
    settings.theme = 'light';
    const darkNamed = await png('dark-750x1334');
    expect(rgba(darkNamed, 0, 0)).toEqual([...LIGHT_GROUND, 255]);
    settings.theme = 'dark';
    const lightNamed = await png('light-750x1334');
    expect(rgba(lightNamed, 0, 0)).toEqual([...DARK_GROUND, 255]);
  }, 30_000);
});
