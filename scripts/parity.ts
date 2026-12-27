/**
 * Whether two served builds draw the same pictures: the console's pages, the embeds, sign-in and every card's preview in
 * the Atlas, at 1440 and 390, dark and light.
 *
 *   node scripts/parity.ts --before http://localhost:3532 --after http://localhost:3540
 *                          [--only <part of an address,...>] [--width 1440,390] [--theme dark,light]
 *                          [--browsers 4] [--out out/parity] [--keep <folder>]
 *
 * It ends with `N of M pictures differ` and exits 1 when N is not 0. Each difference is named with how many pixels moved,
 * how far the furthest one did and the box they lie in, and leaves three files in out/parity/: the picture before, the
 * picture after, and one with the pixels that moved in red.
 *
 * A picture is the whole page at one device pixel to a CSS pixel, motion reduced. The two builds are captured one after
 * the other by the same browser, and each capture waits until the page has stood still, so a chart that measures itself
 * late is compared drawn. A pair that differs is taken once more, slowly, before it is called different. With `--keep` the
 * pictures of the build before are written to that folder and read back by the next run. The two servers have to be
 * started with the same environment: an assistant that is on in one of them is a difference of the environment.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { holdArgs } from './lib/args.ts';
import { atlasEntries } from './lib/atlas.ts';
import { launch, type Page } from './lib/chrome.ts';
import { capacityFrom, pool } from './lib/pool.ts';
import { discover } from './lib/routes.ts';
import config from './verify.config.ts';

process.env.DPR = '1';

type Picture = { route: string; width: number; theme: 'dark' | 'light' };
type Moved = { pixels: number; furthest: number; box: [x: number, y: number, width: number, height: number] };
type Pixels = { width: number; height: number; rgba: Uint8Array };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const nameOf = (p: Picture) => `${p.route.replace(/^\//, '').replace(/[^a-z0-9]+/gi, '-').replace(/-$/, '') || 'home'}-${p.width}-${p.theme}`;

/** The pixels of a PNG as Chrome writes it: 8 bits a channel, no interlacing, with or without alpha. */
function decode(png: Buffer): Pixels {
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20), channels = png[25] === 6 ? 4 : 3;
  if (png[24] !== 8 || png[28] !== 0 || (png[25] !== 6 && png[25] !== 2)) throw new Error('not a PNG this reads');
  const parts: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const size = png.readUInt32BE(at);
    if (png.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + size));
    at += size + 12;
  }
  const raw = zlib.inflateSync(Buffer.concat(parts));
  const stride = width * channels, rows = new Uint8Array(stride * height), rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], from = y * (stride + 1) + 1, to = y * stride;
    for (let i = 0; i < stride; i++) {
      const left = i >= channels ? rows[to + i - channels]! : 0, up = y ? rows[to + i - stride]! : 0, corner = y && i >= channels ? rows[to + i - stride - channels]! : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - corner);
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      rows[to + i] = raw[from + i]! + guess;
    }
  }
  for (let i = 0, j = 0; j < rgba.length; i += channels, j += 4) {
    rgba[j] = rows[i]!; rgba[j + 1] = rows[i + 1]!; rgba[j + 2] = rows[i + 2]!; rgba[j + 3] = channels === 4 ? rows[i + 3]! : 255;
  }
  return { width, height, rgba };
}

function encode({ width, height, rgba }: Pixels): Buffer {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(zlib.crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** What moved between two pictures, and the later one faded with every pixel that moved in red. */
function compare(a: Pixels, b: Pixels): { moved: Moved | null; drawn: Pixels } {
  const width = Math.max(a.width, b.width), height = Math.max(a.height, b.height), rgba = new Uint8Array(width * height * 4);
  let pixels = 0, furthest = 0, left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4, inA = x < a.width && y < a.height, inB = x < b.width && y < b.height;
      const i = (y * a.width + x) * 4, j = (y * b.width + x) * 4;
      let far = inA && inB ? 0 : 255;
      if (inA && inB) for (let c = 0; c < 4; c++) far = Math.max(far, Math.abs(a.rgba[i + c]! - b.rgba[j + c]!));
      if (far) {
        pixels++; furthest = Math.max(furthest, far);
        left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
        rgba.set([255, 0, 0, 255], at);
      } else {
        const grey = Math.round(255 - (255 - (b.rgba[j]! + b.rgba[j + 1]! + b.rgba[j + 2]!) / 3) * 0.25);
        rgba.set([grey, grey, grey, 255], at);
      }
    }
  }
  return { moved: pixels ? { pixels, furthest, box: [left, top, right - left + 1, bottom - top + 1] } : null, drawn: { width, height, rgba } };
}

/** How high the page is with nothing scrolled out of sight, and how much is in it: the two that grow while it is arriving. */
const EXTENT = `(() => { const s = document.querySelector('[data-scroll-region]'); return [innerHeight + (s ? s.scrollHeight - s.clientHeight : Math.max(0, document.documentElement.scrollHeight - innerHeight)), document.querySelectorAll('*').length]; })()`;

/** The whole page, once it has stopped growing and two captures in a row are the same bytes. */
async function capture(page: Page, base: string, p: Picture, wait: number): Promise<Buffer> {
  // From a blank page: the first capture after a change of theme can show the frame before it (scripts/shot.ts).
  await page.send('Page.navigate', { url: 'about:blank' });
  // The offline page lists what this browser has kept, which is whatever its lane drew before.
  await page.send('Storage.clearDataForOrigin', { origin: new URL(base).origin, storageTypes: 'all' });
  const screen = p.width < 600 ? 844 : 900;
  await page.open(base + p.route, { width: p.width, height: screen, theme: p.theme, wait });
  let height = 0, elements = 0, last = '';
  for (let i = 0, still = 0; i < 60; i++) {
    const [h, n] = await page.eval<[number, number]>(EXTENT);
    if (h !== height || n !== elements) {
      if (h > (height || screen)) await page.send('Emulation.setDeviceMetricsOverride', { width: p.width, height: h, deviceScaleFactor: 1, mobile: p.width < 600 });
      [height, elements, still, last] = [h, n, 0, ''];
    } else if (++still > 2) {
      const now = (await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: p.width, height, scale: 1 } })).result.data as string;
      if (now === last) break;
      last = now;
    }
    await sleep(80);
  }
  return Buffer.from(last, 'base64');
}

const args = process.argv.slice(2);
holdArgs('parity', args, ['--after', '--before', '--browsers', '--keep', '--only', '--out', '--theme', '--width']);
const opt = (name: string, fallback?: string) => {
  const i = args.indexOf(name);
  return i < 0 ? fallback : args[i + 1];
};
const before = opt('--before'), after = opt('--after');
if (!before || !after) {
  console.error('parity: --before and --after each need the address of a served build');
  process.exit(1);
}
const keep = opt('--keep');
const only = opt('--only')?.split(',');
const out = opt('--out', 'out/parity')!;
const pages = [...new Set([...discover(), ...config.detailRoutes])].filter((r) => !r.startsWith('/system'));
const cards = (await atlasEntries()).filter((e) => e.kind === 'card').map((e) => e.href.replace('/system/', '/system/preview/'));
const routes = [...pages, ...cards].filter((r) => !only || only.some((o) => (o === '/' ? r === '/' : r.includes(o))));
const pictures = routes.flatMap((route) => opt('--width', '1440,390')!.split(',').flatMap((width) => (opt('--theme', 'dark,light')!.split(',') as Picture['theme'][]).map((theme): Picture => ({ route, width: Number(width), theme }))));
if (!pictures.length) {
  console.error('parity: nothing to compare');
  process.exit(1);
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
if (keep) fs.mkdirSync(keep, { recursive: true });
const queue = [...pictures];
const differ: { name: string; moved: Moved }[] = [];
const failed: string[] = [];
let again = 0;

/**
 * A browser for one lane. Chrome offers to install a product when it likes, on one visit and not the next, and the shell
 * then draws a row for it: the offer is kept from the page. A service worker would answer one build's page from what it
 * kept a moment earlier, so none is used.
 */
async function browser(): Promise<Page> {
  const page = await launch();
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: "addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);" });
  await page.send('Network.setBypassServiceWorker', { bypass: true });
  return page;
}

async function lane(): Promise<void> {
  let page = await browser();
  for (let p = queue.shift(); p; p = queue.shift()) {
    const name = nameOf(p);
    try {
      const kept = keep && path.join(keep, `${name}.png`);
      let a = kept && fs.existsSync(kept) ? fs.readFileSync(kept) : await capture(page, before!, p, 150);
      if (kept) fs.writeFileSync(kept, a);
      let b = await capture(page, after!, p, 150);
      if (!a.equals(b)) {
        again++;
        [a, b] = [await capture(page, before!, p, 1500), await capture(page, after!, p, 1500)];
        if (kept) fs.writeFileSync(kept, a);
      }
      if (a.equals(b)) continue;
      const { moved, drawn } = compare(decode(a), decode(b));
      if (!moved) continue;
      for (const [kind, png] of [['before', a], ['after', b], ['diff', encode(drawn)]] as const) fs.writeFileSync(path.join(out, `${name}.${kind}.png`), png);
      differ.push({ name, moved });
    } catch (e) {
      failed.push(`${name}: ${(e as Error).message.split('\n')[0]}`);
      page.close();
      page = await browser();
    }
  }
  page.close();
}

const lanes = Math.min(capacityFrom(opt('--browsers'), os.availableParallelism()), pictures.length);
await pool(Array.from({ length: lanes }, () => ({ start: lane })), lanes);

for (const { name, moved } of differ.sort((x, y) => x.name.localeCompare(y.name))) {
  console.log(`${name}: ${moved.pixels} pixels, the furthest by ${moved.furthest} of 255, in ${moved.box[2]}x${moved.box[3]} at ${moved.box[0]},${moved.box[1]} (${path.join(out, `${name}.diff.png`)})`);
}
for (const f of failed) console.log(`not compared: ${f}`);
if (again) console.log(`${again} pairs were taken a second time`);
console.log(`${differ.length} of ${pictures.length} pictures differ${failed.length ? `, ${failed.length} not compared` : ''}`);
process.exit(differ.length || failed.length ? 1 : 0);
