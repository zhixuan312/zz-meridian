/**
 * Reads a website address into evidence: the page at 1440 and 390, asked for light and for dark, and up to three more
 * pages of the same place. The site is untrusted: see `lib/address.ts` and `lib/browse.ts` for what holds it. It is
 * finished within 40 seconds, with what it has.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ReadStop, emptyEvidence, fileStem, type Evidence, type ReadOptions, type Theme } from './evidence.ts';
import { checkAddress } from './lib/address.ts';
import { Browser, keepPicture } from './lib/browse.ts';
import { arrangementOf } from './lib/arrange.ts';
import { onto, same, toHex } from './lib/colour.ts';
import { declaredOf, faceOf, faceUses, gather } from './lib/gather.ts';
import { measureFaces } from './lib/ink.ts';
import { readPng } from './lib/png.ts';
import { readView, settleButtons, type Button, type ReadView, type View } from './lib/roles.ts';
import type { Rgba } from './lib/walk.ts';

export type SiteOptions = ReadOptions & {
  /** Allows an address on this computer or its network: for tests, and for a site that is not public yet. */
  local?: boolean;
  /** How many further pages may be opened: 3 unless told. */
  more?: number;
  /** The most the browser may take, in milliseconds. */
  limit?: number;
  /** Given each view as it was read, so that a reading can be kept and weighed again without the site. */
  keep?: (view: View) => void;
};
/** The whole reading, from the first look at the address; what is left of 40 seconds puts it together. */
const TOTAL = 36_000;
const TELLING: [RegExp, number][] = [[/dashboard|console|admin|management|template|example|demo/i, 5], [/design|brand|component|foundation|style/i, 4], [/product|platform|feature|app\b|solution/i, 3], [/pricing|service|use-case/i, 1]];
// Whole words of an address: "design" holds "sign".
const NOT_TELLING = /(?:^|[/_-])(?:log-?in|log-?out|sign-?(?:in|up|on|out)|sign|legal|privacy|terms|cookies?|careers?|jobs?|press|blogs?|news|newsroom|changelog|docs?|support|help|contact)(?:$|[/_.-])|\.(?:pdf|zip|png|jpe?g|svg|xml)$/i;

/** The pages most likely to show the product, told from their addresses alone. */
export function furtherPages(links: string[], most: number): string[] {
  return links
    .map((url) => { const path = new URL(url).pathname; return { url, rank: NOT_TELLING.test(path) ? 0 : TELLING.reduce((n, [re, v]) => (re.test(path) ? Math.max(n, v) : n), 0) - path.split('/').filter(Boolean).length * 0.1 }; })
    .filter((l) => l.rank > 0).sort((a, b) => b.rank - a.rank || a.url.length - b.url.length).slice(0, most).map((l) => l.url);
}

export async function readSite(address: string, options: SiteOptions): Promise<Evidence> {
  const total = options.limit ?? TOTAL, started = Date.now(), left = () => total - (Date.now() - started);
  const url = await checkAddress(address, options.local);
  const e = emptyEvidence('site', url.origin + url.pathname);
  const stem = fileStem(options.name, 'site');
  const browser = await Browser.open({ local: options.local, binary: options.binary, ms: left() });
  const views: ReadView[] = [];
  // Whatever a page does, the reading ends on time with what it has.
  const alarm = setTimeout(() => browser.close(), Math.max(0, left()));
  try {
    await browser.page.send('DOM.enable'); await browser.page.send('CSS.enable');
    const take = async (page: number, asked: Theme, width: number, again = false): Promise<ReadView> => {
      if (!again) await browser.run('__learn.scroll(700)');
      const raw = await browser.read();
      const png = await browser.picture({ x: 0, y: 0, width: raw.page.width, height: raw.page.height });
      const file = keepPicture(options.out, `${stem}-${page}-${width}-${asked}.png`, png);
      const one: View = { file, asked, width, page: raw.page, boxes: raw.boxes, pixels: readPng(png) };
      options.keep?.(one);
      const view = readView(one);
      e.pictures.push(file); views.push(view);
      return view;
    };

    const forget = (v: ReadView) => {
      if (!views.includes(v)) return;
      views.splice(views.indexOf(v), 1);
      e.pictures = e.pictures.filter((p) => p !== v.view.file);
      fs.rmSync(path.join(options.out, v.view.file), { force: true });
    };

    await browser.view(1440, 'light');
    const failed = await browser.go(url.href, Math.min(14_000, left()));
    if (failed) { e.notes.push(`The page could not be read: ${failed}.`); return e; }
    let address = url.href, first = await take(1, 'light', 1440);
    // A page that only holds another in a frame shows nothing of its own: the page in the frame is the one to read.
    const framed = first.view.page.framed;
    if (framed && framed.area > 0.45 * 1440 * Math.min(900, first.view.page.height)) {
      forget(first);
      const inner = new URL(framed.url);
      address = inner.href;
      const why = await browser.go(address, Math.min(14_000, left()));
      if (why) { e.notes.push(`The page is a frame that fills it, and the page in the frame could not be read: ${why}.`); return e; }
      e.notes.push(`The page is a frame that fills it; what is read is the page in the frame, at ${inner.hostname}.`);
      first = await take(1, 'light', 1440);
    }
    await state(browser, e, first);
    await faces(browser, e, [first]);

    // The other theme: asked for while the page is open, and once more from the start where that changed nothing.
    await browser.view(1440, 'dark');
    await pause(700);
    let dark = await take(1, 'dark', 1440, true);
    if (unchanged(first, dark) && left() > 24_000) {
      forget(dark);
      if (!(await browser.go(address, 8000))) dark = await take(1, 'dark', 1440);
    }
    const answered = !unchanged(first, dark) && first.theme !== dark.theme;
    if (answered) { await state(browser, e, dark); }
    else forget(dark);
    e.notes.push(answered ? 'Asked for light and for dark, the page answered each.'
      : `Asked for ${first.theme === 'dark' ? 'light' : 'dark'}, the page stayed ${first.theme}: the other theme is not shown.`);

    for (const asked of answered ? (['dark', 'light'] as const) : ([first.theme] as const)) {
      if (left() < 9000) { e.notes.push(`At 390 px the ${asked} page was not read: the time was up.`); continue; }
      await browser.view(390, asked);
      await pause(700);
      await take(1, asked, 390);
    }

    const further = furtherPages(first.view.page.links, options.more ?? 3);
    for (const [n, next] of further.entries()) {
      if (left() < 9000) { e.notes.push(`${further.length - n} more page(s) were not opened: the time was up.`); break; }
      await browser.view(1440, 'light');
      const why = await browser.go(next, Math.min(8000, left() - 5000));
      if (why) { e.notes.push(`A further page could not be read: ${why}.`); continue; }
      const view = await take(n + 2, 'light', 1440);
      if (!arrangementOf(view.view)) { forget(view); e.notes.push('A further page showed no words in the time there was, and is left out.'); continue; }
      if (left() > 4000) await faces(browser, e, [view], 1);
    }
  } catch (error) {
    if (error instanceof ReadStop) throw error;
    e.notes.push(`The reading stopped early: ${(error as Error).message.replace(/[^\w :.,'()-]/g, '').slice(0, 120)}.`);
  } finally {
    clearTimeout(alarm);
    browser.close();
  }
  finish(e, views);
  if (browser.proxy.refused()) e.notes.push(`${browser.proxy.refused()} request(s) of the page were refused: to this computer, its network, or a name that was not found.`);
  if (browser.proxy.full()) e.notes.push('The page sent more than is read; what came later is missing.');
  return e;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Whether two views show the same page in the same colours. */
function unchanged(a: ReadView, b: ReadView): boolean {
  if (!same(a.ground, b.ground, 2)) return false;
  const top = (v: ReadView) => v.parts.filter((p) => p.paint === 'words' && p.value).sort((x, y) => y.count - x.count).slice(0, 3).map((p) => p.value);
  const [x, y] = [top(a), top(b)];
  return x.filter((c) => y.some((d) => same(c, d, 2))).length >= Math.min(x.length, 2);
}

/** Puts the views together. Apart, so that a kept reading can be weighed again without the site. */
export function finish(e: Evidence, views: ReadView[]): void {
  for (const theme of ['light', 'dark'] as const) {
    const of = views.filter((v) => v.theme === theme);
    if (!of.length) continue;
    settleButtons(of);
    const home = of[0]!;
    e.themes[theme] = { ground: home.ground, answers: [...new Set(of.map((v) => v.view.asked))], picture: home.view.file };
  }
  gather(e, views);
  const wide = views.filter((v) => v.view.width === 1440);
  e.arranged = wide.filter((v) => v.theme === wide[0]!.theme).map((v) => arrangementOf(v.view)).filter((a) => a !== null);
  e.declared = declaredOf(views.map((v) => v.view.page), views.flatMap((v) => v.parts.map((p) => p.value).filter(Boolean)));
  for (const v of views.filter((x) => x.view.width === 1440).slice(0, 2)) {
    const mark = v.view.boxes.find((b) => b.logo && !b.aside && b.r[1] < 200);
    if (mark) e.logos.push({ kind: mark.picture === 'image' ? 'image' : mark.words ? 'words' : 'svg', seen: { file: v.view.file, theme: v.theme, width: 1440, at: mark.v.map(Math.round) as [number, number, number, number] } });
  }
  const pictures = views.length ? Math.max(...views.map((v) => v.pictures)) : 0;
  if (pictures > 0.05) e.notes.push(`Photographs, drawings and videos cover up to ${Math.round(pictures * 100)}% of a view. They set no colour here; look at the pictures.`);
  const pages = views.map((v) => v.view.page);
  if (pages.some((p) => p.cut)) e.notes.push('A page held more boxes than are read; what came last is missing.');
  if (pages.some((p) => p.closed)) e.notes.push(`${Math.max(...pages.map((p) => p.closed))} custom element(s) keep their inside closed: what they paint is in the picture only.`);
  for (const f of e.faces) if (!f.loaded && f.role !== 'small') { const note = `"${f.name}" did not arrive; ${f.drawn ?? 'another face'} was drawn, and is what was measured.`; if (!e.notes.includes(note)) e.notes.push(note); }
}

async function faces(browser: Browser, e: Evidence, of: ReadView[], perRole = 2): Promise<void> {
  // Two pages may declare one weight and draw another: a weight set on the font itself is always measured.
  const uses = faceUses(of, perRole).filter((u) => u.raw.axis || !e.faces.some((f) => f.role === u.role && f.declared === u.raw.weight && Math.abs(f.size - u.raw.size) < 1));
  const done = await measureFaces(browser, uses.map((u) => ({ face: u.face, size: u.raw.size }))).catch(() => uses.map(() => null));
  uses.forEach((u, i) => e.faces.push(faceOf(u, done[i] ?? null)));
}

type State = Record<'self' | 'before' | 'after', { fill: Rgba; words: Rgba; line: Rgba | null; ring: Rgba | null; shadow: Rgba | null; opacity: number }>;
/** What the main button does under a pointer and with the focus: the browser is told the state, nothing is pressed. */
async function state(browser: Browser, e: Evidence, view: ReadView): Promise<void> {
  const best = view.buttons.reduce<Button | null>((m, b) => (b.score > (m?.score ?? 0) ? b : m), null);
  if (!best) return;
  try {
    const nodeId = await browser.nodeId(`__learn.node(${best.control.i})`), at = best.box.i, seen = { file: view.view.file, theme: view.theme, width: 1440, at: best.box.v.map(Math.round) as [number, number, number, number] };
    const look = () => browser.run<State | null>(`__learn.stateOf(${at})`);
    const rest = await look();
    for (const [name, forced] of [['hover', ['hover']], ['focus', ['focus', 'focus-visible']]] as const) {
      await browser.page.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: forced }, 4000);
      await pause(380);
      const now = await look();
      if (!rest || !now) continue;
      const push = (value: string, paint: 'fill' | 'line' | 'words', on: string | null) => e.colours.push({ value, paint, area: null, role: 'main-button', on, count: 1, state: name, seen });
      const part = best.box.pseudo ? (now.before.fill[3] > 0 ? 'before' : 'after') : 'self', lies = best.on === 'picture' ? view.ground : best.on;
      const fill = now[part].fill[3] > 0.02 ? onto(now[part].fill, lies) : best.value;
      if (name === 'hover' && best.value && !same(fill, best.value, 0.5)) push(fill, 'fill', best.on);
      if (name === 'hover' && toHex(now.self.words) !== toHex(rest.self.words)) push(toHex(now.self.words), 'words', fill);
      const ring = now.self.ring ?? now.after.ring ?? (now.self.shadow && toHex(now.self.shadow) !== toHex(rest.self.shadow ?? [0, 0, 0, 0]) ? now.self.shadow : null);
      if (name === 'focus' && ring && ring[3] > 0.05) push(onto(ring, lies), 'line', best.on);
    }
    await browser.page.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] }, 4000);
  } catch { e.notes.push('The main button could not be read under a pointer or with the focus.'); }
}
