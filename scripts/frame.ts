/**
 * The frame around a page at each of its boundaries: the phone's bar under 744, the rail in its compact form from 744,
 * the side bar from 1124.
 *
 *   node scripts/frame.ts [--base http://localhost:3100] [--as <persona>] [--routes /,/business]
 *
 * `--routes` are the pages the check starts from, one for each rail it should read (a workspace's home); `/` alone by
 * default. Fails (exit 1) when, on the first of them: at 743 the phone's bar is not drawn or the rail is; at 744, 1023,
 * 1024 or 1123 the rail is not `--rail-compact` wide or the phone's bar is drawn; at 1124 the rail is not `--rail-width`
 * wide; from 744 no Search is in sight; or the page scrolls sideways at any of them. And when, at 768, from each of them: a
 * place in the rail, hovered and then focused, shows no tooltip in sight that carries the place's name, or the tooltip
 * stays when the pointer has left; or, on any page the rail leads to, something of the page stands under the rail, the
 * page scrolls sideways, or the page has a main action and it is not in sight in the page's head (it still floats, or its
 * twin in a list's head is still drawn).
 *
 * In a look whose navigation is a bar across the window (`shell`: top) the rail is that bar: from 744 it is as wide as the
 * window and one height, a place says its name by itself, and nothing of the page stands under it.
 *
 * It measures a production build that is already running; it changes no data.
 */
import { holdArgs } from './lib/args.ts';
import { launch, type Page } from './lib/chrome.ts';
import { personaCookie } from './lib/team-config.ts';

const args = process.argv.slice(2);
holdArgs('frame', args, ['--as', '--base', '--routes']);
const opt = (k: string, d: string) => {
  const i = args.indexOf(k);
  if (i < 0) return d;
  const v = args.splice(i, 2)[1];
  if (v === undefined || v.startsWith('--')) { console.error(`frame: ${k} needs a value`); process.exit(1); }
  return v;
};
const base = opt('--base', process.env.BASE ?? 'http://localhost:3100');
const cookie = personaCookie('frame', opt('--as', ''));
const routes = opt('--routes', '/').split(',').filter(Boolean);
const route = routes[0] ?? '/';

const RAIL = 'aside[aria-label="Primary"]';
const PLACES = `${RAIL} nav a[href]`;
const HEIGHT = 900;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** What stands in the frame, read in the page. Lengths are CSS pixels. */
type Frame = { across: boolean; tall: number; full: number; rail: number; bar: boolean; compact: number; wide: number; sideways: number; search: boolean };
const FRAME = `(() => {
  const seen = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }); };
  const rail = document.querySelector('${RAIL}');
  const region = document.querySelector('[data-scroll-region]');
  const root = getComputedStyle(document.documentElement);
  return {
    across: Boolean(rail && rail.querySelector('[data-top-bar]')), tall: seen(rail) ? rail.getBoundingClientRect().height : 0, full: window.innerWidth,
    rail: seen(rail) ? rail.getBoundingClientRect().width : 0,
    bar: seen(document.querySelector('[data-phone-bar]')),
    compact: parseFloat(root.getPropertyValue('--rail-compact')),
    wide: parseFloat(root.getPropertyValue('--rail-width')),
    sideways: Math.max(document.documentElement.scrollWidth - window.innerWidth, region ? region.scrollWidth - region.clientWidth : 0),
    search: [...document.querySelectorAll('button, a[href], input')].some((el) => seen(el) && /^search/i.test((el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '').trim())),
  };
})()`;

/** What a page shows beside the rail at one width: what stands under the rail, and whether its main action is in sight. */
type Beside = { under: string[]; actions: number; inSight: boolean; floats: boolean; twin: boolean; sideways: number };
const BESIDE = `(() => {
  const seen = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }); };
  const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.tagName).replace(/\\s+/g, ' ').trim().slice(0, 40);
  const rail = document.querySelector('${RAIL}');
  const edge = seen(rail) ? rail.getBoundingClientRect().right : 0;
  const region = document.querySelector('[data-scroll-region]');
  const under = [];
  const across = Boolean(rail && rail.querySelector('[data-top-bar]'));
  if (across) {
    const foot = rail.getBoundingClientRect().bottom, main = document.querySelector('main');
    for (const share of [0.02, 0.3, 0.5, 0.7, 0.98]) {
      const top = document.elementFromPoint(window.innerWidth * share, foot - 4);
      if (top && !rail.contains(top)) under.push(top.tagName.toLowerCase() + ':' + name(top));
    }
    if (main && main.getBoundingClientRect().top < foot - 0.5) under.push('main starts at ' + main.getBoundingClientRect().top);
  } else if (edge > 0) {
    for (const x of [edge / 2, edge - 2]) {
      for (const share of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const top = document.elementFromPoint(x, window.innerHeight * share);
        if (top && !rail.contains(top)) under.push(top.tagName.toLowerCase() + ':' + name(top));
      }
    }
    const main = document.querySelector('main');
    if (main && main.getBoundingClientRect().left < edge - 0.5) under.push('main starts at ' + main.getBoundingClientRect().left);
  }
  const actions = [...document.querySelectorAll('[data-primary-float] button, [data-primary-float] a')];
  const twin = [...document.querySelectorAll('[data-primary-slot] button, [data-primary-slot] a')].some(seen);
  const floats = actions.some((el) => seen(el) && getComputedStyle(el.closest('[data-primary-float]')).position === 'fixed');
  const inSight = actions.some((el) => {
    if (!seen(el)) return false;
    const r = el.getBoundingClientRect();
    if ((!across && r.left < edge - 0.5) || r.right > window.innerWidth + 0.5 || r.top < 0 || r.bottom > window.innerHeight) return false;
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return Boolean(top) && (el === top || el.contains(top));
  });
  return { under: [...new Set(under)], actions: actions.length, inSight, floats, twin, sideways: Math.max(document.documentElement.scrollWidth - window.innerWidth, region ? region.scrollWidth - region.clientWidth : 0) };
})()`;

/** The rail's places that are drawn: where each stands, what it is named, and where it leads. */
type Place = { x: number; y: number; name: string; href: string };
const LIST = `(() => [...document.querySelectorAll('${PLACES}')].map((el, index) => ({ el, index })).filter(({ el }) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }); }).map(({ el, index }) => { const r = el.getBoundingClientRect(); return { index, x: r.left + r.width / 2, y: r.top + r.height / 2, name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\\s+/g, ' ').trim(), href: el.getAttribute('href') }; }))()`;

/** The text of the tooltips in sight: each drawn box that holds a `role="tooltip"`, whole inside the window. */
const TOOLTIPS = `(() => [...document.querySelectorAll('[role="tooltip"]')].map((t) => t.parentElement).filter((box) => { if (!box) return false; const r = box.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight && box.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }); }).map((box) => (box.textContent || '').replace(/\\s+/g, ' ').trim()))()`;

let failures = 0;
const line = (ok: boolean, what: string, detail = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}${detail ? `: ${detail}` : ''}`);
};

/** Waits until `done` holds for what `read` returns, or the wait is spent; returns the last reading. */
async function until<T>(read: () => Promise<T>, done: (value: T) => boolean, ms = 2000): Promise<T> {
  const end = Date.now() + ms;
  let value = await read();
  while (!done(value) && Date.now() < end) {
    await sleep(100);
    value = await read();
  }
  return value;
}

const open = (page: Page, path: string, width: number) => page.open(base + path, { width, height: HEIGHT, theme: 'light', wait: 1200, cookie });
const move = (page: Page, x: number, y: number) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', pointerType: 'mouse' });

const page = await launch();
try {
  // 1. The boundaries, on one route.
  for (const width of [743, 744, 1023, 1024, 1123, 1124]) {
    await open(page, route, width);
    const f = await page.eval<Frame>(FRAME);
    const want = width < 744 ? 0 : f.across ? f.full : width < 1124 ? f.compact : f.wide;
    if (width === 744) line(f.compact === 76, 'the compact rail is 76 wide', `--rail-compact is ${f.compact}`);
    line(Number.isFinite(want) && Math.abs(f.rail - want) <= 0.5, `${width}: the rail is ${want} wide`, `it is ${f.rail}`);
    if (f.across && width >= 744) line(f.tall >= 64 && f.tall <= 65, `${width}: the bar is 64 high and its line`, `it is ${f.tall}`);
    line(f.bar === width < 744, `${width}: the phone's bar is ${width < 744 ? 'drawn' : 'not drawn'}`);
    line(f.sideways <= 0, `${width}: the page does not scroll sideways`, f.sideways > 0 ? `by ${f.sideways}` : '');
    // Under 744 Search is behind More, in the phone's bar; from 744 no bar is drawn, so the frame itself must hold it.
    if (width >= 744) line(f.search, `${width}: Search is in sight`);
  }

  for (const from of routes) {
    // 2. At 768, every place in the rail says its name, under a pointer and under the keyboard's focus.
    await open(page, from, 768);
    const places = await page.eval<(Place & { index: number })[]>(LIST);
    line(places.length > 0, `768 ${from}: the rail holds places`, `${places.length} drawn`);
    const said = (name: string) => (tips: string[]) => tips.some((t) => t.includes(name));
    /**
     * Takes the pointer off the rail and says whether the place's tooltip went. The pointer keeps moving while it waits:
     * a tooltip closes on a move it hears after the pointer has left, and it starts listening a moment after the leave.
     * Only this place's tooltip is judged; another control's, under where the pointer rests, is not this check's.
     */
    const leave = async (name: string) => {
      const end = Date.now() + 2500;
      for (let i = 0; Date.now() < end; i += 1) {
        await move(page, 480 + (i % 2) * 40, 860 + (i % 2) * 12);
        await sleep(120);
        if (!said(name)(await page.eval<string[]>(TOOLTIPS))) return true;
      }
      return false;
    };
    // A bar writes every name out: there is nothing for a tooltip to say.
    const across = await page.eval<boolean>(`Boolean(document.querySelector('${RAIL} [data-top-bar]'))`);
    for (const place of places) {
      line(place.name !== '', `768 ${from}: the place to ${place.href} has a name`);
      if (place.name === '' || across) continue;
      await move(page, place.x, place.y);
      const hovered = await until(() => page.eval<string[]>(TOOLTIPS), said(place.name));
      line(said(place.name)(hovered), `768 ${from}: "${place.name}" says its name when hovered`, hovered.join(' | '));
      // The focus is judged with no tooltip left from the hover: one still in sight would answer for it.
      const left = await leave(place.name);
      line(left, `768 ${from}: the tooltip of "${place.name}" goes when the pointer leaves`);
      if (!left) continue;
      await page.eval(`document.querySelectorAll('${PLACES}')[${place.index}].focus({ focusVisible: true })`);
      const focused = await until(() => page.eval<string[]>(TOOLTIPS), said(place.name));
      line(said(place.name)(focused), `768 ${from}: "${place.name}" says its name when focused`, focused.join(' | '));
      await page.eval('document.activeElement && document.activeElement.blur()');
      await until(() => page.eval<string[]>(TOOLTIPS), (tips) => !said(place.name)(tips), 2000);
    }

    // 3. At 768, every page this rail leads to: nothing under the rail, no sideways scroll, and its main action in the
    //    head: in sight, not afloat, and drawn once.
    for (const href of [...new Set(places.map((p) => p.href))]) {
      await open(page, href, 768);
      const b = await page.eval<Beside>(BESIDE);
      line(b.under.length === 0, `768 ${href}: nothing stands under the rail`, b.under.join(' ; '));
      line(b.sideways <= 0, `768 ${href}: the page does not scroll sideways`, b.sideways > 0 ? `by ${b.sideways}` : '');
      if (b.actions > 0) {
        line(b.inSight, `768 ${href}: the page's main action is in sight`);
        line(!b.floats, `768 ${href}: the main action stands in the head and does not float`);
        line(!b.twin, `768 ${href}: the main action is drawn once, with no twin in a list's head`);
      }
    }
  }
} finally {
  page.close();
}
console.log(`frame: ${failures} ${failures === 1 ? 'failure' : 'failures'}`);
process.exit(failures > 0 ? 1 : 0);
