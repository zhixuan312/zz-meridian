/**
 * A release never reloads a page under a person: when the live stream names another build while a form has unsaved
 * text, the page stays put, keeps the form's text and does not reload for a full minute. The page is API keys, which
 * holds a live stream, with its Create key sheet open as the form.
 *
 *   node journeys/offline-update.ts [--base http://localhost:3100]
 *
 * The check injects a wrapper around the page's own EventSource only to deliver a `build` frame naming another build,
 * exactly as `/api/live` sends it when a new server holds the port; no server is restarted and nothing is written.
 * Exits 0 when every step passed, 1 when one failed, 2 when no browser could be launched.
 */
import { launch, type Page } from '../scripts/lib/chrome.ts';
import config from '../scripts/verify.config.ts';
import { bodyText, finish, key, open, parseBase, press, readyWorker, sleep, step, typeText, until } from './offline-kit.ts';

const base = parseBase();
const owner = config.personas?.owner;
const FIELD = { role: 'textbox', re: '^Name\\*?$' };
const OPEN = { role: 'button', name: 'Create key' };

/** Wraps EventSource before the app's scripts run, so a `build` frame can be delivered from the live stream's listener. */
const SOURCE = String.raw`
(() => {
  const Real = window.EventSource;
  if (!Real) return;
  const open = [];
  function Wrapped(url, config) {
    const source = new Real(url, config);
    open.push(source);
    return source;
  }
  Wrapped.prototype = Real.prototype;
  Object.setPrototypeOf(Wrapped, Real);
  window.EventSource = Wrapped;
  window.__offlineStreamOpen = () => open.some((source) => source.readyState === 1);
  window.__offlineFakeBuild = (id) => {
    for (const source of open) {
      try { source.dispatchEvent(new MessageEvent('build', { data: JSON.stringify({ id }) })); } catch { /* closed */ }
    }
  };
})();
`;

const valueOf = (page: Page) => page.eval<string | null>(`(() => {
  const input = [...document.querySelectorAll('input')].find((el) => {
    const labels = el.labels ? [...el.labels].map((l) => (l.textContent || '').trim()) : [];
    return labels.includes('Name') || labels.includes('Name*');
  });
  return input ? input.value : null;
})()`);

if (import.meta.main) {
  if (!owner) {
    console.log('n/a  offline update: verify.config.ts declares no owner persona');
    console.log('offline-update: {"status":"ok","steps":0,"notApplicable":"no owner persona"}');
    process.exit(0);
  }
  let page: Page;
  try {
    page = await launch();
  } catch (e) {
    console.log(`not run: no browser could be launched (${(e as Error).message})`);
    process.exit(2);
  }
  const results: boolean[] = [];
  try {
    results.push(await step('a form with unsaved changes survives a new build for 60 s', async () => {
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: SOURCE });
      await open(page, base, '/keys', owner.cookie);
      await readyWorker(page);
      await until('the live stream to open', () => page.eval<boolean>('window.__offlineStreamOpen && window.__offlineStreamOpen()'));
      await press(page, OPEN);
      const original = await until('the Name field of the new key', () => valueOf(page));
      if (original === null) throw new Error('expected the Create key form');
      await press(page, FIELD);
      await key(page, 'End', 'End', 35);
      await typeText(page, 'unsaved draft');
      const edited = `${original}unsaved draft`;
      await until('the typed value', async () => (await valueOf(page)) === edited);
      const token = await page.eval<string>(`(() => { const t = Math.random().toString(36); window.__offlineForm = { token: t }; return t; })()`);

      // The server from another build is named by the live stream: the tab learns of it without reading on the old build.
      await page.eval(`window.__offlineFakeBuild('other-build')`);
      await until('the page to know a new build is ready', async () => {
        const body = await bodyText(page);
        return body.includes('Update ready') ? body : null;
      }, 10_000);

      const end = Date.now() + 60_000;
      while (Date.now() < end) {
        const state = await page.eval<{ token: string | undefined; path: string; value: string | null; body: string }>(`(() => ({
          token: window.__offlineForm && window.__offlineForm.token,
          path: location.pathname,
          value: (() => { const input = [...document.querySelectorAll('input')].find((el) => { const labels = el.labels ? [...el.labels].map((l) => (l.textContent || '').trim()) : []; return labels.includes('Name') || labels.includes('Name*'); }); return input ? input.value : null; })(),
          body: document.body ? document.body.innerText : '',
        }))()`).catch(() => null);
        if (!state || state.token !== token || state.path !== '/keys' || state.value !== edited) {
          throw new Error(`the page reloaded or lost the form during the 60 s after the new build: ${JSON.stringify(state)}`);
        }
        if (!state.body.includes('Update ready')) throw new Error('expected the page to still say Update ready while the form is unsaved');
        await sleep(1000);
      }
      if ((await valueOf(page)) !== edited) throw new Error('expected the form text to survive the 60 s');
      return '(no reload, text kept for 60 s)';
    }));
  } finally {
    page.close();
  }
  const failed = results.some((ok) => !ok);
  finish('offline-update', failed, results.length);
}
