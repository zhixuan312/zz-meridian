/**
 * Saving while offline or without a reachable server: a write form refuses at once, says nothing was saved, keeps the
 * person's text, and nothing reaches the server once the connection comes back. The last step stops the server by PID
 * while the browser says it is online, presses Save, starts the server again, waits ten seconds, and reads the value at
 * the server to prove nothing arrived later.
 *
 *   node journeys/offline-writes.ts
 *
 * Starts its own server of the built app on a free port so it can stop and restart it without touching the shared one.
 * Changes nothing when it passes (the attempt while offline or unreachable must never be sent). Exits 0 when every step
 * passed, 1 when one failed, 2 when no browser could be launched.
 */
import { launch, type Page } from '../scripts/lib/chrome.ts';
import config from '../scripts/verify.config.ts';
import { status } from '../scripts/lib/bin.ts';
import { bodyText, centre, finish, key, open, press, readyWorker, setOffline, sleep, startOwnServer, step, stopOwnServer, type OwnServer, typeText, until } from './offline-kit.ts';

const persona = config.personas?.owner;
const FIELD = { role: 'textbox', name: 'Name' };
const SAVE = { role: 'button', name: 'Save changes' };
const SILENT = ['The save could not be confirmed', 'Check the latest workspace', 'Save needs attention'];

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
  let own: OwnServer | undefined;
  const results: boolean[] = [];
  let original = '';
  let edited = '';
  try {
    results.push(await step('a write form refuses offline, says nothing was saved and keeps the text', async () => {
      own = await startOwnServer();
      await open(page, own.base, '/settings', persona.cookie);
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
      const body = await bodyText(page);
      if (body.includes('Workspace saved')) throw new Error('expected no save confirmation while offline');
      for (const phrase of SILENT) if (body.includes(phrase)) throw new Error(`expected the page to stay silent after the offline toast; found "${phrase}"`);
      return `("${edited}")`;
    }));

    results.push(await step('reconnecting sends nothing: the server still holds the old name', async () => {
      if (!own) throw new Error('no server was started');
      await setOffline(page, false);
      // Give Next or a held action time to send anything it kept; the worker answered 503, so nothing should be in flight.
      await sleep(4000);
      if ((await valueOf(page)) !== edited) throw new Error('expected the form to keep its text after reconnecting');
      if ((await bodyText(page)).includes('Workspace saved')) throw new Error('expected no delayed save to have succeeded after reconnecting');
      await open(page, own.base, '/settings', persona.cookie);
      await until('the Settings page to read the server value', async () => {
        const value = await valueOf(page);
        return value !== null ? value : null;
      });
      const now = (await valueOf(page)) ?? '';
      if (now !== original) throw new Error(`expected the server to hold workspace name "${original}"; found "${now}" after reconnecting`);
      return `(still "${original}")`;
    }));

    results.push(await step('a server that is down while the browser says online saves nothing and sends nothing later', async () => {
      if (!own) throw new Error('no server was started');
      await readyWorker(page);
      const before = await until('the Workspace name field on a fresh page', () => valueOf(page));
      if (before === null) throw new Error('expected the Workspace name field');
      const lost = `${before} connection lost try`;
      await press(page, FIELD);
      await key(page, 'End', 'End', 35);
      await typeText(page, ' connection lost try');
      await until('the typed value before the server stops', async () => (await valueOf(page)) === lost);
      await until('the save bar', () => centre(page, SAVE));
      if (!(await page.eval<boolean>('navigator.onLine'))) throw new Error('expected the browser to report itself online before stopping the server');
      await stopOwnServer(own.server, own.port);
      if ((await status(own.port)) !== null) throw new Error('expected the server to be unreachable before pressing Save');

      await press(page, SAVE);
      await until('the connection-lost toast', async () => {
        const body = await bodyText(page);
        return body.includes('The connection was lost') && body.includes('Check whether it was saved before you try again.') ? body : null;
      }, 15_000);
      if ((await valueOf(page)) !== lost) throw new Error('expected the form to keep its text after the connection was lost');
      const body = await bodyText(page);
      if (body.includes('Workspace saved')) throw new Error('expected no save confirmation while the server was unreachable');
      for (const phrase of SILENT) if (body.includes(phrase)) throw new Error(`expected the page to stay silent after the lost-connection toast; found "${phrase}"`);

      own = await startOwnServer(own.port);
      // A delayed retry would land in this window; nothing should.
      await sleep(10_000);
      if ((await valueOf(page)) !== lost) throw new Error('expected the form to keep its text after the server came back');
      const res = await fetch(`${own.base}/settings`, { headers: { cookie: `${persona.cookie.name}=${persona.cookie.value}` } });
      const served = await res.text();
      if (!res.ok) throw new Error(`expected /settings to answer 200 from the restarted server; found ${res.status}`);
      if (served.includes(lost) || !served.includes(before)) throw new Error(`expected the restarted server to hold "${before}" unchanged after 10 s; it did not`);
      return `(still "${before}" at the server)`;
    }));
  } finally {
    page.close();
    if (own) await stopOwnServer(own.server, own.port).catch(() => {});
  }
  const failed = results.some((ok) => !ok);
  finish('offline-writes', failed, results.length);
}
