/**
 * Saving while offline: a write form refuses at once, says nothing was saved, keeps the person's text, and nothing
 * reaches the server once the connection comes back.
 *
 *   node journeys/offline-writes.ts [--base http://localhost:3100]
 *
 * Changes nothing when it passes (the attempt while offline must never be sent). Exits 0 when every step passed, 1 when
 * one failed, 2 when no browser could be launched.
 */
import { launch, type Page } from '../scripts/lib/chrome.ts';
import config from '../scripts/verify.config.ts';
import { bodyText, centre, finish, key, open, parseBase, press, readyWorker, setOffline, sleep, step, typeText, until } from './offline-kit.ts';

const base = parseBase();
const persona = config.personas?.owner;
const FIELD = { role: 'textbox', name: 'Name' };
const SAVE = { role: 'button', name: 'Save changes' };

const valueOf = (page: Page) => page.eval<string | null>(`(() => {
  const input = [...document.querySelectorAll('input')].find((el) => {
    const labels = el.labels ? [...el.labels].map((l) => (l.textContent || '').trim()) : [];
    return labels.includes('Name');
  });
  return input ? input.value : null;
})()`);

if (import.meta.main) {
  if (!persona) {
    console.log('n/a  offline writes: verify.config.ts declares no owner persona');
    console.log('offline-writes: {"status":"ok","steps":0,"notApplicable":"no owner persona"}');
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
  let original = '';
  let edited = '';
  try {
    results.push(await step('a write form refuses offline, says nothing was saved and keeps the text', async () => {
      await open(page, base, '/settings', persona.cookie);
      await until('the Workspace name field', () => valueOf(page));
      await readyWorker(page);
      original = (await valueOf(page)) ?? '';
      edited = `${original} offline try`;
      await press(page, FIELD);
      await key(page, 'End', 'End', 35);
      await typeText(page, ' offline try');
      await until('the typed value', async () => (await valueOf(page)) === edited);
      await until('the save bar', () => centre(page, SAVE));
      await setOffline(page, true);
      await press(page, SAVE);
      await until('the offline save toast', async () => {
        const body = await bodyText(page);
        return body.includes('You are offline') && body.includes('Nothing was saved. Try again when you are back online.') ? body : null;
      });
      if ((await valueOf(page)) !== edited) throw new Error('expected the form to keep its text after refusing the save offline');
      if ((await bodyText(page)).includes('Workspace saved')) throw new Error('expected no save confirmation while offline');
      return `("${edited}")`;
    }));

    results.push(await step('reconnecting sends nothing: the server still holds the old name', async () => {
      await setOffline(page, false);
      // Give Next or a held action time to send anything it kept; the worker answered 503, so nothing should be in flight.
      await sleep(4000);
      if ((await valueOf(page)) !== edited) throw new Error('expected the form to keep its text after reconnecting');
      if ((await bodyText(page)).includes('Workspace saved')) throw new Error('expected no delayed save to have succeeded after reconnecting');
      await open(page, base, '/settings', persona.cookie);
      await until('the Settings page to read the server value', async () => {
        const value = await valueOf(page);
        return value !== null ? value : null;
      });
      const now = (await valueOf(page)) ?? '';
      if (now !== original) throw new Error(`expected the server to hold workspace name "${original}"; found "${now}" after reconnecting`);
      return `(still "${original}")`;
    }));
  } finally {
    page.close();
  }
  const failed = results.some((ok) => !ok);
  finish('offline-writes', failed, results.length);
}
