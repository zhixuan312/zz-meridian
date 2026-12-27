/**
 * How dark and how wide words are, measured from their picture. A declared weight says neither: two faces at "300" can
 * differ as much as two weights of one. A brand's words and a stand-in's go through the same functions, on the same
 * sentence, so the numbers compare.
 *
 * darkness = the ink of a row of words / (its width x its size). Line height and box padding are left out.
 */
import { cleanName } from '../evidence.ts';
import { readPng, type Pixels } from './png.ts';
import type { Browser } from './browse.ts';

/** Ours, and the same for every face. */
export const SAMPLE = 'The quick brown fox jumps over 13 lazy dogs';
/** A face kept by the walk (`face`), or one the caller has loaded into the page itself (`family` and `weight`, as CSS). */
export type SampleRow = { size: number } & ({ face: number } | { family: string; weight: number; smoothing?: 'auto' | 'antialiased' });
export type Measured = { darkness: number; widthPerEm: number; drawn: string | null; system: boolean };

/** The ink in a rectangle: how far each pixel stands between the ground and the words' colour. */
export function inkIn(png: Pixels, [x, y, w, h]: number[], ground: number[], ink: number[]): number {
  const d = [0, 1, 2].map((k) => ink[k]! - ground[k]!), length = d.reduce((s, v) => s + v * v, 0);
  if (length < 400) return 0;
  let sum = 0;
  for (let py = Math.round(y!); py < Math.round(y! + h!); py++) for (let px = Math.round(x!); px < Math.round(x! + w!); px++) {
    const p = png.at(px, py);
    sum += Math.min(1, Math.max(0, ((p[0] - ground[0]!) * d[0]! + (p[1] - ground[1]!) * d[1]! + (p[2] - ground[2]!) * d[2]!) / length));
  }
  return sum;
}

type Sheet = { x: number; y: number; height: number; rows: ({ y: number; h: number; w: number } | null)[] };

/** Draws the sentence in each face above the open page, pictures it, and measures it. A row that could not be drawn is null. */
export async function measureFaces(browser: Browser, rows: SampleRow[]): Promise<(Measured | null)[]> {
  const out: (Measured | null)[] = rows.map(() => null);
  let left = rows.map((_, i) => i);
  // A page and each frame in it hold faces of their own, so each document gets its own sheet.
  for (let round = 0; left.length && round < 4; round++) {
    const sheet = await browser.run<Sheet>(`__learn.sheet(${JSON.stringify(left.map((i) => rows[i]))}, ${JSON.stringify(SAMPLE)})`);
    const png = readPng(await browser.picture({ x: Math.max(0, sheet.x), y: Math.max(0, sheet.y), width: 1400, height: Math.min(2000, sheet.height) }));
    const again: number[] = [];
    for (const [at, i] of left.entries()) {
      const row = sheet.rows[at];
      if (!row) { again.push(i); continue; }
      if (row.w < 10) continue;
      const size = Math.min(rows[i]!.size, 84);
      const ink = inkIn(png, [8, row.y - 2, row.w + 10, row.h + 4], [255, 255, 255], [0, 0, 0]);
      out[i] = { darkness: Math.round(ink / (row.w * size) * 1000) / 1000, widthPerEm: Math.round(row.w / size / SAMPLE.length * 1000) / 1000, ...await drawnName(browser, at) };
    }
    if (again.length === left.length) break;
    left = again;
  }
  await browser.run('__learn.clear()');
  return out;
}

/** The typeface Chrome really drew a row with, by its own name, and whether it came from this computer. */
async function drawnName(browser: Browser, row: number): Promise<{ drawn: string | null; system: boolean }> {
  try {
    const nodeId = await browser.nodeId(`__learn.row(${row})`);
    const fonts = (await browser.page.send('CSS.getPlatformFontsForNode', { nodeId }, 4000)).result.fonts as { familyName: string; glyphCount: number; isCustomFont: boolean }[];
    const most = fonts.sort((a, b) => b.glyphCount - a.glyphCount)[0];
    return { drawn: most ? cleanName(most.familyName) : null, system: !most?.isCustomFont };
  } catch { return { drawn: null, system: true }; }
}
