/**
 * Reads a PDF into evidence: colours by the area they fill, faces, corners, and a picture of each of the first pages.
 * What is drawn is read by our own parser (`lib/pdf-draw.ts`); the pictures are Chrome's own PDF viewer's, sandboxed and
 * with no way to the network. Without Chrome the drawing is still read, and a note says that there is no picture.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from '../lib/chrome.ts';
import { cleanName, emptyEvidence, fileStem, ReadStop, type Evidence, type ReadOptions } from './evidence.ts';
import { keepPicture, openChrome } from './lib/browse.ts';
import { unit } from './lib/colour.ts';
import { inkIn } from './lib/ink.ts';
import { drawPage } from './lib/pdf-draw.ts';
import { PdfFile, PdfRefusal } from './lib/pdf-file.ts';
import { readPng, type Pixels } from './lib/png.ts';
import { gatherSheets, type Sheet } from './lib/sheets.ts';
import { parse } from '../../src/lib/color.ts';

const LARGEST = 100 * 1024 * 1024, MOST_PAGES = 60, MOST_PICTURES = 6, TIME = 35_000;
/** The viewer's own margin around a page drawn at its own size ("fit" rounds the size), and room for it. */
const LEFT = 5, TOP = 3, ROOM = { width: 10, height: 60 };

export async function readPdf(file: string, options: ReadOptions): Promise<Evidence> {
  const e = emptyEvidence('pdf', path.basename(file)), until = Date.now() + (options.limit ?? TIME);
  const sheets: (Sheet & { hidden: number; pictured: number; turned: boolean })[] = [];
  try {
    if (fs.statSync(file).size > LARGEST) throw new PdfRefusal('the file is larger than 100 MB');
    const pdf = new PdfFile(fs.readFileSync(file)), { pages, total } = pdf.pages(MOST_PAGES);
    if (total > pages.length) e.notes.push(`Only the first ${pages.length} of ${total} pages were read.`);
    for (const page of pages) {
      const w = Math.round((page.box[2] - page.box[0]) * 96 / 72), h = Math.round((page.box[3] - page.box[1]) * 96 / 72);
      if (w < 20 || h < 20 || w > 20_000 || h > 20_000) { e.notes.push('A page of an unusable size was left out.'); continue; }
      const drawn = drawPage(pdf, page, until - 15_000);
      if (drawn.unread) e.notes.push('A page draws more than is read: what came last on it is missing.');
      sheets.push({ w, h, paper: '#FFFFFF', boxes: drawn.boxes, words: drawn.words, file: null, hidden: drawn.hidden, turned: page.turned, pictured: drawn.boxes.filter((b) => b.picture).reduce((s, b) => s + b.v[2]! * b.v[3]!, 0) / (w * h) });
    }
  } catch (error) {
    const none = emptyEvidence('pdf', path.basename(file));
    none.notes.push(`Nothing was read from the PDF: ${error instanceof PdfRefusal ? error.message : (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'it is not there' : `it could not be understood (${cleanName((error as Error).message)})`}.`);
    return none;
  }
  // The words of a page are given a part by their size against the page they are on.
  for (const s of sheets) { const largest = Math.max(0, ...s.words.filter((t) => t.letters >= 3).map((t) => t.size)); for (const t of s.words) t.role = t.size >= 24 && t.size >= largest * 0.9 ? 'title' : t.size >= 20 ? 'heading' : t.size <= 12 ? 'small' : 'text'; }

  const pixels = await pictures(e, file, sheets, options, until);
  const scanned = sheets.filter((s) => !s.words.length && s.pictured > 0.6).length;
  if (scanned) e.notes.push(`${scanned} of ${sheets.length} page(s) are pictures with no words of their own, as a scan is${sheets.some((s) => s.hidden) ? '; the hidden words laid over them for searching were not counted' : ''}: give the picture itself to read its colours.`);
  gatherSheets(e, sheets.filter((s) => s.words.length || s.pictured <= 0.6), (sheet, t, on) => {
    const png = pixels.get(sheet);
    if (!png || (sheet as (typeof sheets)[number]).turned) return null;
    const c = (value: string) => { const u = unit(parse(value).map((v) => v * 255)); return [u[0] * 255, u[1] * 255, u[2] * 255]; };
    return Math.round(inkIn(png, t.v, c(on), c(t.hex!)) / (t.v[2]! * t.size) * 1000) / 1000 || null;
  });
  const marks = new Map<string, { n: number; b: Sheet['boxes'][number]; s: Sheet }>();
  for (const s of sheets) for (const b of s.boxes) if (b.picture && b.v[3]! < s.h * 0.15 && b.v[2]! < s.w * 0.35) { const key = b.v.map(Math.round).join(), at = marks.get(key); if (at) at.n++; else marks.set(key, { n: 1, b, s }); }
  const mark = [...marks.values()].filter((m) => m.n > 1).sort((a, b) => b.n - a.n)[0];
  if (mark) e.logos.push({ kind: 'image', seen: { file: mark.s.file, theme: 'light', at: mark.b.v.map(Math.round) as [number, number, number, number] } });
  const absent = [...new Set(e.faces.filter((f) => !f.loaded).map((f) => f.name))];
  if (absent.length) e.notes.push(`The file does not carry ${absent.slice(0, 4).join(', ')}: how dark its words are is not known, and its pictures show a substitute.`);
  if (!e.faces.length && !scanned) e.notes.push('The file names no typeface: its words may be drawn as shapes.');
  return e;
}

/** Pictures the first pages, each at the size its measures are in, and gives them back for measuring. */
async function pictures(e: Evidence, file: string, sheets: Sheet[], options: ReadOptions, until: number): Promise<Map<Sheet, Pixels>> {
  const out = new Map<Sheet, Pixels>(), stem = fileStem(options.name, 'pdf');
  let page: Page;
  try { page = await openChrome({ proxy: 'http://127.0.0.1:9', binary: options.binary }); } catch (error) {
    if (!(error instanceof ReadStop)) throw error;
    e.notes.push(`There is no picture of the pages, and the darkness of the words is not known: ${error.message}`);
    return out;
  }
  try {
    for (const [i, sheet] of sheets.slice(0, MOST_PICTURES).entries()) {
      if (Date.now() > until - 4000) { e.notes.push('The time was up before every page was pictured.'); break; }
      if (sheet.w > 2400 || sheet.h > 2400) { e.notes.push(`Page ${i + 1} is too large to picture at its own size.`); continue; }
      await page.send('Page.navigate', { url: 'about:blank' }, 5000);
      await page.send('Emulation.setDeviceMetricsOverride', { width: sheet.w + ROOM.width, height: sheet.h + ROOM.height, deviceScaleFactor: 1, mobile: false }, 5000);
      await page.send('Page.navigate', { url: `${pathToFileURL(file).href}#toolbar=0&navpanes=0&zoom=100&page=${i + 1}` }, 8000);
      const clip = { x: LEFT, y: TOP, width: sheet.w, height: sheet.h, scale: 1 };
      let last = '', png = '';
      // The page is drawn when two looks, one after the other, are the same and are not the empty window.
      for (let n = 0; n < 16; n++) {
        await new Promise((r) => setTimeout(r, 220));
        png = (await page.send('Page.captureScreenshot', { format: 'png', clip }, 8000)).result.data as string;
        if (png === last && n > 2) break;
        last = png;
      }
      const data = Buffer.from(png, 'base64'), picture = readPng(data);
      sheet.file = keepPicture(options.out, `${stem}-page-${i + 1}.png`, data);
      e.pictures.push(sheet.file); out.set(sheet, picture);
    }
    if (sheets.length > MOST_PICTURES) e.notes.push(`Pictures were kept of the first ${MOST_PICTURES} pages; all ${sheets.length} were weighed.`);
  } catch { e.notes.push('Not every page could be pictured.'); } finally { page.close(); }
  return out;
}
