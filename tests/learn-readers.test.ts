// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { coloursOf, type Evidence, type Role } from '../scripts/learn/evidence.ts';
import { faceName } from '../scripts/learn/lib/pdf-draw.ts';
import { readPng } from '../scripts/learn/lib/png.ts';
import { readOffice } from '../scripts/learn/read-office.ts';
import { readPdf } from '../scripts/learn/read-pdf.ts';
import { readPicture } from '../scripts/learn/read-picture.ts';
import { furtherPages, readSite } from '../scripts/learn/read-site.ts';
import { launch } from '../scripts/lib/chrome.ts';
import { docx, pdf, photo, picture, pptx } from './fixtures/learn/make.ts';
import { noSandbox, serveSite } from './fixtures/learn/serve.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'learn-readers-')), out = path.join(dir, 'evidence');
const write = (name: string, body: Buffer | string) => { const file = path.join(dir, name); fs.writeFileSync(file, body); return file; };
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
const values = (e: Evidence, role: Role | null, paint: 'fill' | 'line' | 'words' | 'gradient' | 'pixels', theme?: 'light' | 'dark') => coloursOf(e, role, paint, theme).map((c) => c.value);

/** A PDF as a browser exports one: its faces are inside it, cut to the letters used. */
async function printed(): Promise<Buffer> {
  const face = fs.readFileSync('src/styles/fonts/Sora-Variable.woff2').toString('base64'), page = await launch({ untrusted: true });
  try {
    const html = `<style>@font-face{font-family:H;src:url(data:font/woff2;base64,${face});font-weight:100 800}body{margin:0;font-family:H}div{width:300px;height:120px;margin:20px;border-radius:12px;background:#0B5FFF}</style><div></div><p style="font-size:40px;font-weight:800">Berths and tides</p><p style="font-size:30px;font-weight:200">Berths and tides</p>`;
    await page.send('Page.setDocumentContent', { frameId: (await page.send('Page.getFrameTree')).result.frameTree.frame.id, html });
    await page.eval('document.fonts.ready.then(() => 1)');
    return Buffer.from((await page.send('Page.printToPDF', { printBackground: true })).result.data, 'base64');
  } finally { page.close(); }
}

describe('a website, a picture and a PDF, read in Chrome', () => {
  let site: Evidence, paged: Evidence, scan: Evidence, exported: Evidence, shown: Evidence, asked: string[] = [], refused = '';
  beforeAll(async () => {
    const served = await serveSite();
    asked = served.asked;
    try {
      [site, [paged, scan, shown], exported] = await Promise.all([
        // What is read is asked here and not how fast: the reading's own 36 s would cut it short on a busy machine.
        readSite(served.url, { out, local: true, limit: 100_000 }),
        (async () => [await readPdf(write('guide.pdf', pdf()), { out, name: 'guide', limit: 100_000 }), await readPdf(write('scan.pdf', pdf({ scan: true })), { out, name: 'scan', limit: 100_000 }), await readPicture(write('shot.png', picture()), { out, name: 'shot' })] as const)(),
        (async () => readPdf(write('export.pdf', await printed()), { out, name: 'export', limit: 100_000 }))(),
      ]);
    } catch (e) { if (!noSandbox(e)) throw e; refused = `not run: ${(e as Error).message}`; } finally { served.close(); }
  }, 120_000);
  const chrome = (name: string, run: () => void) => it(name, (context) => { if (refused) context.skip(refused); run(); });

  chrome('says which theme answered, and what each lies on', () => {
    expect(site.themes.light).toMatchObject({ ground: '#F4F6F8', answers: ['light'] });
    expect(site.themes.dark).toMatchObject({ ground: '#0E1419', answers: ['dark'] });
    expect(values(site, 'card', 'fill', 'light')[0]).toBe('#FFFFFF');
    expect(values(site, 'card', 'fill', 'dark')[0]).toBe('#18212A');
    expect(values(site, 'title', 'words', 'dark')).toContain('#EDF2F6');
  });
  chrome('ranks a small button as the main one over a larger photograph and a gradient', () => {
    const [main] = coloursOf(site, 'main-button', 'fill', 'light');
    expect(main).toMatchObject({ value: '#0B5FFF', on: '#F4F6F8' });
    // The photograph's orange and the campaign's pink are far larger, and set no part of the page.
    expect(main!.area!).toBeLessThan(0.02);
    expect(Math.max(...site.colours.filter((c) => c.paint === 'gradient').map((c) => c.area!))).toBeGreaterThan(main!.area! * 5);
    expect(site.colours.filter((c) => c.role !== 'other' && ['#FF3D81', '#FFB800'].includes(c.value)).map((c) => c.state)).toEqual(['focus', 'focus']);
    expect(site.colours.filter((c) => c.role === 'main-button' && c.paint === 'fill' && !c.state).every((c) => c.value === '#0B5FFF')).toBe(true);
  });
  chrome('reads the main button under a pointer and with the focus', () => {
    expect(site.colours.find((c) => c.state === 'hover' && c.paint === 'fill')?.value).toBe('#0846C2');
    expect(site.colours.find((c) => c.state === 'focus')?.value).toBe('#FFB800');
  });
  chrome('gives each part its own colours, corners, lines and shadow', () => {
    expect(values(site, 'frame', 'fill', 'light')).toEqual(['#10314F']);
    expect(values(site, 'table-head', 'fill', 'light')).toEqual(['#E3EAF0']);
    expect(values(site, 'tag', 'fill', 'light')).toEqual(['#D9F2E3']);
    expect(values(site, 'tag', 'words', 'light')).toEqual(['#11643A']);
    expect(values(site, 'input', 'line', 'light')).toEqual(['#8896A3']);
    expect(values(site, 'link', 'words', 'light')).toEqual(['#0A58CA']);
    expect(values(site, 'place', 'fill')).toEqual(['#1E4A73']);
    const corner = (role: Role) => site.corners.filter((c) => c.role === role).map((c) => c.px);
    expect([corner('main-button'), corner('second-button'), corner('input'), corner('tag')]).toEqual([[6], [6], [4], [3]]);
    expect(corner('card')[0]).toBe(12);
    expect(site.shadows.find((s) => s.role === 'card')?.value).toBe('rgba(16, 49, 79, 0.12) 0px 2px 6px 0px');
    expect(site.density.find((d) => d.part === 'main-button' && d.width === 1440)?.px).toBe(40);
  });
  chrome('reads open shadow roots and frames of the same place, and no banner or bubble', () => {
    expect(values(site, 'card', 'fill')).toEqual(expect.arrayContaining(['#FFF1C2', '#C7E8FF']));
    const all = site.colours.flatMap((c) => [c.value, c.on]);
    for (const loud of ['#7A00CC', '#FF0000', '#00C853']) expect(all).not.toContain(loud);
  });
  chrome('says how dark words are drawn, whatever weight is declared', () => {
    const titles = site.faces.filter((f) => f.role === 'title' && f.name === 'Harbour Sans');
    // Both pages declare 300; the second sets its font to 650 behind that number, and only the picture says so.
    expect(titles.map((f) => [f.declared, f.size, f.drawn, f.loaded])).toEqual([[300, 40, 'Sora', true], [300, 40, 'Sora', true]]);
    expect(titles[1]!.darkness! / titles[0]!.darkness!).toBeGreaterThan(1.3);
    const button = site.faces.find((f) => f.role === 'main-button')!;
    expect(button.declared).toBe(600);
    expect(button.darkness! / titles[0]!.darkness!).toBeGreaterThan(1.3);
    expect(titles[0]!.widthPerEm).toBeCloseTo(0.51, 1);
  });
  chrome('tells a declared colour that is painted from one that is not', () => {
    const declared = (name: string) => site.declared.find((d) => d.name === name);
    expect(declared('--color-primary')).toEqual({ name: '--color-primary', value: '#0B5FFF', painted: true });
    expect(declared('--color-unused')?.painted).toBe(false);
    expect(declared('--radius-control')?.value).toBe('6px');
  });
  chrome('follows a product page and leaves a sign-in alone, and keeps a picture of each view', () => {
    expect(asked).toContain('/product');
    expect(asked).not.toContain('/login');
    expect(site.pictures).toEqual(['site-1-1440-light.png', 'site-1-1440-dark.png', 'site-1-390-dark.png', 'site-1-390-light.png', 'site-2-1440-light.png']);
    // At 390 the fixture's table is wider than the screen, and a phone then shows the whole of it.
    for (const p of site.pictures) { const { width } = readPng(fs.readFileSync(path.join(out, p))); if (p.includes('1440')) expect(width).toBe(1440); else { expect(width).toBeGreaterThanOrEqual(390); expect(width).toBeLessThan(600); } }
    expect(site.logos[0]?.seen).toMatchObject({ file: 'site-1-1440-light.png', at: [32, 18, 120, 28] });
  });

  chrome('gives a picture its colours and shares, and no role', () => {
    expect(shown.colours.slice(0, 3).map((c) => [c.value, Math.round(c.area! * 100)])).toEqual([['#F4F6F8', 60], ['#10314F', 25], ['#0B5FFF', 10]]);
    expect(shown.colours.every((c) => c.role === null && c.on === null)).toBe(true);
    expect([shown.faces, shown.corners, shown.themes]).toEqual([[], [], {}]);
    expect(shown.colours[0]!.flat!).toBeGreaterThan(0.95);
  });
  chrome('gives a PDF its areas, its corner, its faces, and a picture of the right page', () => {
    const area = (role: Role, value: string) => paged.colours.find((c) => c.role === role && c.value === value)?.area;
    expect(area('other', '#0B5FFF')).toBeCloseTo(400 * 200 / (2 * 960 * 720), 3);
    expect(area('section', '#10314F')).toBeCloseTo(0.05, 3);
    expect(paged.themes.dark?.ground).toBe('#10314F');
    expect(paged.corners.find((c) => c.role === 'other')?.px).toBe(12);
    expect(paged.faces.map((f) => [f.role, f.name, f.declared, f.kind, f.size])).toEqual([['text', 'Helvetica', 400, 'sans', 16], ['title', 'Harbour Serif', 700, 'serif', 48]]);
    // The file names these faces and does not carry them: Chrome draws others, so no darkness is given.
    expect(paged.faces.map((f) => [f.loaded, f.darkness])).toEqual([[false, null], [false, null]]);
    const page = (n: number) => readPng(fs.readFileSync(path.join(out, `guide-page-${n}.png`)));
    // The box's own edges, to the pixel: the picture is at the size the measures are in.
    expect([[121, 380], [518, 380], [300, 281], [300, 478]].map(([x, y]) => page(1).at(x!, y!))).toEqual(Array(4).fill([11, 95, 255]));
    expect([[118, 380], [522, 380], [300, 277], [300, 482]].map(([x, y]) => page(1).at(x!, y!))).toEqual(Array(4).fill([244, 246, 248]));
    expect(page(2).at(500, 650)).toEqual([16, 49, 79]);
  });
  chrome('says how dark the words of a real export are, whose faces it carries', () => {
    const { faces } = exported;
    // Both are called Sora Regular; the file states the weight each was drawn at beside the name.
    expect(faces.map((f) => [f.name, f.declared])).toEqual([['Sora', 800], ['Sora', 200]]);
    expect(faces.every((f) => f.loaded && f.darkness !== null && f.measuredOn === 'page')).toBe(true);
    const at = (size: number) => faces.find((f) => Math.round(f.size) === size)!;
    expect(at(40).darkness! / at(30).darkness!).toBeGreaterThan(1.4);
    expect(exported.corners.map((c) => c.px)).toContain(12);
    expect(exported.colours.some((c) => c.value === '#0B5FFF' && c.paint === 'fill')).toBe(true);
  });
  chrome('says of a scan that it is one, and guesses nothing', () => {
    expect([scan.colours, scan.faces]).toEqual([[], []]);
    expect(scan.notes.join(' ')).toMatch(/pictures with no words of their own.*hidden words/);
  });
});

describe('Office files, read from their own XML', () => {
  it('weighs a PowerPoint slide by its shapes, in the order the slides are shown', () => {
    const e = readOffice(write('deck.pptx', pptx()));
    const area = (role: Role, value: string) => e.colours.find((c) => c.role === role && c.value === value);
    expect(area('ground', '#10314F')?.area).toBeCloseTo(0.5, 3);
    expect(area('card', '#0B5FFF')).toMatchObject({ on: '#F4F6F8', count: 1 });
    expect(area('card', '#0B5FFF')!.area).toBeCloseTo(0.125, 2);
    // The same accent at half its lightness, as the file changes it.
    expect(area('other', '#002E85')?.area).toBeCloseTo(300 * 100 / (2 * 1280 * 720), 2);
    expect(e.corners.find((c) => c.role === 'card')?.px).toBe(24);
    expect(values(e, 'title', 'words')).toEqual(['#10314F']);
    expect(e.faces.find((f) => f.role === 'title')).toMatchObject({ name: 'Harbour Serif', declared: 700, kind: 'serif', darkness: null });
    expect(e.declared.filter((d) => !d.painted).map((d) => d.name)).toEqual(['theme accent2', 'theme accent3']);
  });
  it('reads a Word file by its styles, and gives an area only where the file states a size', () => {
    const e = readOffice(write('report.docx', docx()));
    expect(coloursOf(e, 'title', 'words')[0]).toMatchObject({ value: '#0B5FFF', area: null, count: 13 });
    expect(values(e, 'table-head', 'fill')).toEqual(['#10314F']);
    expect(coloursOf(e, 'other', 'fill')[0]).toMatchObject({ value: '#FFB800' });
    expect(coloursOf(e, 'other', 'fill')[0]!.area).toBeCloseTo(400 * 100 / (816 * 1056), 3);
    expect(e.corners).toMatchObject([{ px: 10 }]);
    expect(e.faces.find((f) => f.role === 'title')).toMatchObject({ name: 'Harbour Serif', declared: 700 });
  });
});

describe('what cannot be read is a note, never a guess', () => {
  it.each([['not-there.pptx', null], ['words.pptx', Buffer.from('only words')], ['picture.docx', photo()], ['deck.docx', pptx()]])('%s', (name, body) => {
    const e = readOffice(body ? write(name, body) : path.join(dir, name));
    expect([e.colours, e.faces, e.corners, e.declared]).toEqual([[], [], [], []]);
    expect(e.notes).toHaveLength(1);
    expect(e.notes[0]).toMatch(/^Nothing was read from the (PowerPoint|Word) file: /);
  });
  it('a PDF that is not one, one that is locked, and a picture that is not one', async () => {
    const locked = Buffer.from(pdf().toString('latin1').replace('/Root 1 0 R', '/Root 1 0 R/Encrypt 9 0 R'), 'latin1');
    expect((await readPdf(write('words.pdf', 'only words'), { out })).notes).toEqual(['Nothing was read from the PDF: the file is not a PDF.']);
    expect((await readPdf(write('locked.pdf', locked), { out })).notes[0]).toMatch(/locked/);
    expect((await readPicture(write('words.png', 'only words'), { out })).notes[0]).toMatch(/not a PNG, JPEG or WebP/);
  });
  it('knows a face by its name inside a PDF, and a product page by its address', () => {
    expect([faceName('ABCDEF+SpaceGrotesk-Medium'), faceName('ArialMT'), faceName('Arial-BoldMT'), faceName('Inter-ExtraLight')]).toEqual([{ name: 'Space Grotesk', weight: 500 }, { name: 'Arial', weight: null }, { name: 'Arial', weight: 700 }, { name: 'Inter', weight: 200 }]);
    const at = (p: string) => `https://harbour.example${p}`;
    expect(furtherPages(['/legal', '/pricing', '/login', '/design/colour', '/dashboard', '/product', '/blog/product'].map(at), 3)).toEqual(['/dashboard', '/design/colour', '/product'].map(at));
  });
});
