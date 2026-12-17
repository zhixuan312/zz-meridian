/**
 * Offline reading: pages a person already read open again with no network, each showing the time it was kept, and an
 * address never read draws the offline page with what is still here and opens by itself when the connection is back.
 *
 *   node journeys/offline-reading.ts [--base http://localhost:3100]
 *
 * Reads only; changes nothing on the server. Exits 0 when every step passed, 1 when one failed, 2 when no browser could
 * be launched.
 */
import { launch, type Page } from '../scripts/lib/chrome.ts';
import config from '../scripts/verify.config.ts';
import { app } from '../src/app.config.ts';
import { bodyText, clockOf, finish, heading, mainText, open, parseBase, readyWorker, setOffline, sleep, step, until, waitKept } from './offline-kit.ts';

const base = parseBase();
const persona = config.personas?.owner;
const paths = ['/', '/members', '/settings'] as const;
const labels: Record<string, string> = { '/': 'Home', '/members': 'Members', '/settings': 'Settings' };

if (import.meta.main) {
  if (!persona) {
    console.log('n/a  offline reading: verify.config.ts declares no owner persona');
    console.log('offline-reading: {"status":"ok","steps":0,"notApplicable":"no owner persona"}');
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
  const keptAt = new Map<string, number>();
  try {
    results.push(await step('the pages a person reads are kept by the worker', async () => {
      await open(page, base, '/', persona.cookie);
      await readyWorker(page);
      for (const path of paths) {
        await open(page, base, path, persona.cookie);
        await until(`${path} to have opened`, async () => (await heading(page)) !== null);
        keptAt.set(path, await waitKept(page, path));
      }
      if (keptAt.size !== paths.length) throw new Error(`expected ${paths.length} kept pages; found ${keptAt.size}`);
      return `(${paths.join(', ')})`;
    }));

    results.push(await step('every kept page opens offline and shows the time it was kept', async () => {
      await open(page, base, '/', persona.cookie);
      await setOffline(page, true);
      for (const path of paths) {
        await open(page, base, path);
        await until(`${path} offline to draw its page`, async () => {
          const main = await mainText(page);
          return main.includes(labels[path]!) && !main.includes('You are offline') ? main : null;
        });
        const body = await bodyText(page);
        const hm = clockOf(keptAt.get(path)!, app.timezone);
        if (!/Offline\s*·\s*showing/.test(body)) throw new Error(`expected the offline top line "Offline · showing …" on ${path}; found "${body.slice(0, 140)}"`);
        if (!body.includes(hm)) throw new Error(`expected ${path} to say it was kept at ${hm} (${app.timezone}); found "${body.slice(0, 180)}"`);
      }
      return `(showing times: ${paths.map((path) => `${labels[path]} ${clockOf(keptAt.get(path)!, app.timezone)}`).join(', ')})`;
    }));

    results.push(await step('an address never read draws the offline page with what is still here, and opens itself when online', async () => {
      await open(page, base, '/keys');
      await until('the offline page', async () => {
        const body = await bodyText(page);
        return body.includes('You are offline') && body.includes(`${app.name} opens by itself when the connection is back.`) ? body : null;
      });
      const body = await bodyText(page);
      if (!body.includes('Read before, still here')) throw new Error('expected the offline page to list what was read before');
      for (const path of paths) {
        const hm = clockOf(keptAt.get(path)!, app.timezone);
        if (!body.includes(labels[path]!)) throw new Error(`expected the offline page to list ${labels[path]} as still here`);
        if (!body.includes(hm)) throw new Error(`expected the offline page to show ${labels[path]} at ${hm}`);
      }
      await setOffline(page, false);
      await until('the address to open by itself when the connection is back', async () => {
        const state = await page.eval<{ path: string; body: string }>(`({ path: location.pathname, body: document.body ? document.body.innerText : '' })`).catch(() => null);
        return state && state.path === '/keys' && !state.body.includes('You are offline') && state.body.includes('API keys') ? state : null;
      }, 25_000);
      await sleep(300);
      if ((await heading(page)) !== 'API keys') throw new Error(`expected /keys to open online by itself; found "${await heading(page)}"`);
      return '(/keys opened itself)';
    }));
  } finally {
    page.close();
  }
  const failed = results.some((ok) => !ok);
  finish('offline-reading', failed, results.length);
}
