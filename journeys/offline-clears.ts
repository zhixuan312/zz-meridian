/**
 * Clearing kept pages: signing out, switching person with View as, and having a grant removed clear every page kept on
 * this device.
 *
 *   node journeys/offline-clears.ts [--base http://localhost:3100]
 *
 * The grant-removal step suspends the Member persona from a second browser and reactivates them again before it ends.
 * Exits 0 when every step passed, 1 when one failed, 2 when no browser could be launched.
 */
import { launch, type Page } from '../scripts/lib/chrome.ts';
import config from '../scripts/verify.config.ts';
import { ask, bodyText, centre, finish, heading, keptKeys, markerCookie, open, parseBase, press, readyWorker, sleep, step, until, waitKept, waitMarker } from './offline-kit.ts';

const base = parseBase();
const owner = config.personas?.owner;
const member = config.personas?.member;
const MENU = { role: 'button' as const, re: '(account|workspace) menu$' };
const PEOPLE = ['Priya Nair', 'Jonas Weber', 'Lucas Meyer', 'Ravi Patel'];

const oldGone = async (page: Page, paths: string[]) => {
  const keys = await keptKeys(page).catch(() => [] as { path: string }[]);
  return paths.every((path) => !keys.some((key) => key.path === path));
};

if (import.meta.main) {
  if (!owner || !member) {
    console.log('n/a  offline clears: verify.config.ts declares no owner or member persona');
    console.log('offline-clears: {"status":"ok","steps":0,"notApplicable":"no owner or member persona"}');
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
    results.push(await step('signing out clears every kept page and writes the signed-out marker', async () => {
      await open(page, base, '/', owner.cookie);
      await readyWorker(page);
      await waitKept(page, '/');
      await open(page, base, '/members', owner.cookie);
      await waitKept(page, '/members');
      await waitMarker(page);
      await press(page, MENU);
      await press(page, { role: 'menuitem', name: 'Sign out' });
      await until('the sign-in page', async () => (await page.eval<string>('location.pathname').catch(() => '')) === '/sign-in');
      await until('the kept pages to be cleared', () => page.eval<boolean>(`(async () => (await (await caches.open('meridian-pages-v1')).keys()).length === 0)()`), 10_000);
      const marker = await until('the signed-out marker', async () => {
        const value = await markerCookie(page);
        return value.startsWith('signed-out:') ? value : null;
      });
      if (!marker.startsWith('signed-out:')) throw new Error(`expected the signed-out marker; found "${marker}"`);
      return '(0 kept)';
    }));

    results.push(await step('switching person with View as clears the previous person’s kept pages', async () => {
      await open(page, base, '/', owner.cookie);
      await readyWorker(page);
      await waitKept(page, '/');
      await open(page, base, '/members', owner.cookie);
      await waitKept(page, '/members');
      await open(page, base, '/settings', owner.cookie);
      await until('the Settings heading', async () => (await heading(page)) === 'Settings');
      const before = await waitMarker(page);
      await press(page, MENU);
      const target = await until('another person in the View as group', () => ask<string | null>(page, `
        const radios = [...document.querySelectorAll('[role="menuitemradio"]')];
        const names = ${JSON.stringify(PEOPLE)};
        const el = radios.find((r) => names.includes(text(r)) && r.getAttribute('aria-checked') !== 'true' && r.getAttribute('aria-disabled') !== 'true' && !r.hasAttribute('data-disabled'));
        return el ? text(el) : null;`));
      await press(page, { role: 'menuitemradio', name: target });
      await until(`${target} to clear the previous person’s pages`, async () => {
        const marker = await markerCookie(page);
        return marker !== '' && marker !== before && (await oldGone(page, ['/', '/members']));
      }, 15_000);
      return `(as ${target})`;
    }));
  } finally {
    page.close();
  }

  results.push(await step('a removed grant ends the live stream and clears the device', async () => {
    let a: Page | undefined;
    let b: Page | undefined;
    let suspended = false;
    try {
      a = await launch();
      await open(a, base, '/', member.cookie);
      await readyWorker(a);
      await waitKept(a, '/');
      await open(a, base, '/members', member.cookie);
      await waitKept(a, '/members');
      const before = await waitMarker(a);

      b = await launch();
      await open(b, base, '/members', owner.cookie);
      await until('the Members heading', async () => (await heading(b!)) === 'Members');
      await press(b, { role: 'button', name: 'Actions for Priya Nair' });
      await press(b, { role: 'menuitem', name: 'Suspend' });
      suspended = true;
      await until('the suspension to save', async () => {
        const body = await bodyText(b!);
        return body.includes('Member suspended') || body.includes('Suspended') ? body : null;
      });

      await until('the suspended person’s device to clear its kept pages', async () => {
        const marker = await markerCookie(a!);
        return marker !== '' && marker !== before && (await oldGone(a!, ['/', '/members']));
      }, 20_000);
      return '(stream ended, kept pages cleared)';
    } finally {
      if (b && suspended) {
        try {
          await press(b, { role: 'button', name: 'Actions for Priya Nair' });
          await until('the Reactivate item', () => centre(b!, { role: 'menuitem', name: 'Reactivate' }));
          await press(b, { role: 'menuitem', name: 'Reactivate' });
          await until('the member to be active again', async () => {
            const body = await bodyText(b!);
            return body.includes('Member reactivated') ? body : null;
          }, 10_000);
          await sleep(300);
        } catch (e) {
          console.log(`note: could not reactivate Priya Nair after the check: ${(e as Error).message}`);
        }
      }
      b?.close();
      a?.close();
    }
  }));

  const failed = results.some((ok) => !ok);
  finish('offline-clears', failed, results.length);
}
