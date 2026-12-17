/**
 * Shared helpers for the offline browser checks (`journeys/offline-*.ts`), run against a built app with `--base <url>`.
 * They drive one real headless Chrome through `scripts/lib/chrome.ts`, find controls by role and accessible name, and
 * read the kept-page cache and the marker cookie the product itself writes.
 */
import type { Page } from '../scripts/lib/chrome.ts';

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const parseBase = () => {
  const args = process.argv.slice(2);
  const at = args.indexOf('--base');
  return (at >= 0 ? args[at + 1] : (process.env.BASE ?? 'http://localhost:3100')).replace(/\/$/, '');
};

export const until = async <T>(what: string, probe: () => Promise<T | null | undefined | false>, ms = 15_000): Promise<T> => {
  const end = Date.now() + ms;
  for (;;) {
    const value = await probe().catch(() => null);
    if (value !== null && value !== undefined && value !== false) return value;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(100);
  }
};

/** Runs in the page: role, accessible name, visibility and text helpers, as the journeys script uses. */
const LIB = String.raw`
const text = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
const shown = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none'; };
const roleOf = (el) => {
  const r = el.getAttribute('role'); if (r) return r;
  const t = el.tagName;
  if (t === 'A') return el.hasAttribute('href') ? 'link' : '';
  if (t === 'BUTTON') return 'button';
  if (t === 'TEXTAREA') return 'textbox';
  if (t === 'INPUT') { const ty = el.getAttribute('type') || 'text'; return ty === 'checkbox' ? 'checkbox' : ty === 'search' ? 'searchbox' : ty === 'button' || ty === 'submit' ? 'button' : 'textbox'; }
  return '';
};
const nameOf = (el) => {
  const l = el.getAttribute('aria-label'); if (l) return l.trim();
  const by = el.getAttribute('aria-labelledby');
  if (by) return by.split(/\s+/).map((i) => { const n = document.getElementById(i); return n ? text(n) : ''; }).join(' ').trim();
  if (el.labels && el.labels.length) return [...el.labels].map(text).join(' ');
  return text(el);
};
const find = (spec) => {
  const root = spec.within ? document.querySelector(spec.within) : document;
  if (!root) return [];
  const re = spec.re ? new RegExp(spec.re) : null;
  const href = spec.hrefRe ? new RegExp(spec.hrefRe) : null;
  return [...root.querySelectorAll('a[href],button,input,textarea,[role]')].filter((el) =>
    roleOf(el) === spec.role && shown(el) &&
    (re ? re.test(nameOf(el)) : spec.name === undefined || nameOf(el) === spec.name) &&
    (!href || href.test(el.getAttribute('href') || '')));
};
`;

export type Spec = { role: string; name?: string; re?: string; within?: string; hrefRe?: string };

export const ask = <T>(page: Page, body: string) => page.eval<T>(`(() => { ${LIB}\n${body}\n})()`);

/** Centre of the first matching visible control that nothing covers; null while there is none. */
export const centre = (page: Page, spec: Spec) =>
  ask<{ x: number; y: number } | null>(page, `
    const el = find(${JSON.stringify(spec)})[0]; if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const top = document.elementFromPoint(x, y);
    return top && (el === top || el.contains(top)) ? { x, y } : null;`);

export async function press(page: Page, spec: Spec) {
  const at = await until(`${spec.role} ${spec.name ?? spec.re ?? ''} to be pressable`, () => centre(page, spec));
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button: 'left', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y, button: 'left', clickCount: 1 });
}

export const key = (page: Page, k: string, code: string, vk: number, text?: string, modifiers?: number) => {
  const mods = modifiers ? { modifiers } : {};
  return page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, ...mods, ...(text ? { text, unmodifiedText: text } : {}) })
    .then(() => page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, ...mods }));
};

/** Type into the focused field, one key at a time. */
export async function typeText(page: Page, s: string) {
  for (const c of s) {
    if (c === ' ') await key(page, ' ', 'Space', 32, ' ');
    else await key(page, c, /[a-z]/i.test(c) ? `Key${c.toUpperCase()}` : /\d/.test(c) ? `Digit${c}` : '', c.toUpperCase().charCodeAt(0), c);
  }
}

export const bodyText = (page: Page) => page.eval<string>(`document.body ? document.body.innerText : ''`);
export const mainText = (page: Page) => page.eval<string>(`(() => { const m = document.querySelector('main'); return m ? (m.innerText || '') : ''; })()`);

export const setOffline = (page: Page, offline: boolean) =>
  page.send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

export type Kept = { url: string; path: string; at: number };

/** The pages in the worker's kept-page cache, with the time each was kept. */
export const keptKeys = (page: Page) => page.eval<Kept[]>(`(async () => {
  if (!('caches' in window)) return [];
  const cache = await caches.open('meridian-pages-v1');
  const out = [];
  for (const key of await cache.keys()) {
    const hit = await cache.match(key, { ignoreVary: true });
    const at = Number(hit?.headers.get('x-kept') ?? 0);
    const u = new URL(key.url);
    out.push({ url: key.url, path: u.pathname + u.search, at });
  }
  return out;
})().catch(() => [])`);

/** Wait until the page was read long enough for the worker to have kept it; returns the time it was kept. */
export async function waitKept(page: Page, path: string, ms = 15_000): Promise<number> {
  let at = 0;
  await until(`${path} to be kept`, async () => {
    const hit = (await keptKeys(page)).find((k) => k.path === path);
    if (!hit?.at) return null;
    at = hit.at;
    return hit;
  }, ms);
  return at;
}

/** Wait until the worker is installed and controlling this page, with the offline page already kept. */
export async function readyWorker(page: Page, ms = 20_000) {
  await until('the service worker to control the page', () => page.eval<boolean>(`(async () => {
    if (!('serviceWorker' in navigator)) return false;
    const reg = await navigator.serviceWorker.ready;
    return !!navigator.serviceWorker.controller && !!reg.active;
  })().catch(() => false)`), ms);
  await until('the offline page to be kept at install', () => page.eval<boolean>(`(async () => {
    if (!('caches' in window)) return false;
    const cache = await caches.open('meridian-offline-v1');
    return (await cache.keys()).length > 0;
  })().catch(() => false)`), ms);
}

/** The device marker cookie's value, or '' when none was written yet. */
export const markerCookie = (page: Page) => page.eval<string>(`(() => {
  for (const part of document.cookie.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === 'zz_meridian_kept') return decodeURIComponent(rest.join('='));
  }
  return '';
})()`);

export const waitMarker = (page: Page, ms = 15_000) => until('the kept marker cookie', async () => {
  const value = await markerCookie(page);
  return value || null;
}, ms);

/** `HH:MM` in the app's own timezone, the clock format `formatShowing` uses. */
export const clockOf = (at: number, timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(at));

export const open = (page: Page, base: string, path: string, cookie?: { name: string; value: string }) =>
  page.open(base + path, { width: 1440, height: 900, theme: 'dark', wait: 300, ...(cookie ? { cookie } : {}) });

export const heading = (page: Page) => until('the page heading', () => page.eval<string | null>(`
  if (document.querySelector('[role="status"][aria-busy="true"]')) return null;
  const h = document.querySelector('main h1, h1');
  return h && (h.textContent || '').trim() ? (h.textContent || '').trim() : null;`));

export async function step(name: string, run: () => Promise<string | void>) {
  const t = Date.now();
  try {
    const note = await run();
    console.log(`ok   ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)${note ? ` ${note}` : ''}`);
    return true;
  } catch (e) {
    console.log(`FAIL ${name}: ${(e as Error).message}`);
    return false;
  }
}

export function finish(check: string, failed: boolean, steps: number) {
  console.log(`${check}: ${JSON.stringify({ status: failed ? 'failed' : 'ok', steps })}`);
  process.exit(failed ? 1 : 0);
}
