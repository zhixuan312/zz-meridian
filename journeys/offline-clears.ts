/**
 * Clearing kept pages: signing out (online and offline), switching person with View as, a marker changed while no page
 * watched, and having a grant removed clear every page kept on this device without reloading the page on screen.
 *
 *   node journeys/offline-clears.ts [--base http://localhost:3100]
 *
 * The offline sign-out step starts its own server, goes offline, signs out, and checks the empty offline page, its one
 * toast and that no earlier page opens from the cache. The grant-removal step suspends the Member persona from a second
 * browser, keeps an Undo toast open on that admin's page to prove no reload takes it away, and reactivates them again
 * before it ends. Exits 0 when every step passed, 1 when one failed, 2 when no browser could be launched.
 */
import { launch, type Page } from '../scripts/lib/chrome.ts';
import config from '../scripts/verify.config.ts';
import { ask, bodyText, centre, finish, heading, keptKeys, markerCookie, open, parseBase, press, readyWorker, setKeptMarker, setOffline, sleep, startOwnServer, step, stopOwnServer, storedMarker, until, waitKept, waitMarker, type OwnServer } from './offline-kit.ts';

const base = parseBase();
const owner = config.personas?.owner;
const member = config.personas?.member;
const MENU = { role: 'button' as const, re: '(account|workspace) menu$' };
const PEOPLE = ['Grace Liu', 'Priya Nair', 'Jonas Weber', 'Lucas Meyer'];
const VIEWER = 'Grace Liu';

const oldGone = async (page: Page, paths: string[]) => {
  const keys = await keptKeys(page).catch(() => [] as { path: string }[]);
  return paths.every((path) => !keys.some((key) => key.path === path));
};

const rowHas = (page: Page, name: string) => ask<boolean>(page, `return [...document.querySelectorAll('main tbody tr')].some((tr) => text(tr).includes(${JSON.stringify(name)}));`);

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
    results.push(await step('signing out clears every kept page, writes the signed-out marker, and reloads nothing on /sign-in', async () => {
      await open(page, base, '/', owner.cookie);
      await readyWorker(page);
      await waitKept(page, '/');
      await open(page, base, '/members', owner.cookie);
      await waitKept(page, '/members');
      await waitMarker(page);
      const token = await page.eval<string>(`(() => { const t = Math.random().toString(36); window.__clearsSignOut = t; return t; })()`);
      await press(page, MENU);
      await press(page, { role: 'menuitem', name: 'Sign out' });
      await until('the sign-in page', async () => (await page.eval<string>('location.pathname').catch(() => '')) === '/sign-in');
      await until('the kept pages to be cleared', () => page.eval<boolean>(`(async () => (await (await caches.open('meridian-pages-v1')).keys()).length === 0)()`), 10_000);
      const marker = await until('the signed-out marker', async () => {
        const value = await markerCookie(page);
        return value.startsWith('signed-out:') ? value : null;
      });
      if (!marker.startsWith('signed-out:')) throw new Error(`expected the signed-out marker; found "${marker}"`);
      if ((await page.eval<string>('window.__clearsSignOut')) !== token) throw new Error('expected signing out not to reload the page');

      // The marker changing while the address is still /sign-in must not reload it and clear the session just made.
      await setKeptMarker(page, base, 'sign-in-fresh:changed');
      await sleep(1600);
      const state = await page.eval<{ path: string; token: string | undefined; cookie: string }>(`({ path: location.pathname, token: window.__clearsSignOut, cookie: document.cookie })`);
      if (state.token !== token || state.path !== '/sign-in') throw new Error(`expected no reload on /sign-in when the marker changed; found ${JSON.stringify(state)}`);
      if (!state.cookie.includes('zz_meridian_kept=sign-in-fresh')) throw new Error('expected the fresh marker cookie to remain on /sign-in');
      return '(0 kept, no reload)';
    }));

    results.push(await step('signing out offline clears kept pages, says the server is still signed in, and opens no earlier page', async () => {
      const title = 'Signed out on this device';
      const description = 'Pages kept here are cleared. You are still signed in on the server: sign out again when you are back online.';
      let own: OwnServer | undefined;
      let stopped = false;
      try {
        own = await startOwnServer();
        await open(page, own.base, '/', owner.cookie);
        await readyWorker(page);
        await waitKept(page, '/');
        await open(page, own.base, '/members', owner.cookie);
        await until('the Members heading', async () => (await heading(page)) === 'Members');
        await waitKept(page, '/members');
        await waitMarker(page);

        await setOffline(page, true);
        // Stop the server too: offline emulation alone may not reach the worker's own fetch.
        await stopOwnServer(own.server, own.port);
        stopped = true;

        await press(page, MENU);
        await press(page, { role: 'menuitem', name: 'Sign out' });
        const arrived = await until('the offline page at /sign-in after signing out', async () => {
          const state = await page.eval<{ path: string; heading: string; body: string; statuses: string[] }>(`(() => {
            const h = document.querySelector('main h1, h1');
            return {
              path: location.pathname,
              heading: h ? (h.textContent || '').trim() : '',
              body: document.body ? document.body.innerText : '',
              statuses: [...document.querySelectorAll('[role="status"], [role="alert"]')].map((el) => el.textContent || ''),
            };
          })()`).catch(() => null);
          if (!state || state.path !== '/sign-in' || state.heading !== 'You are offline') return null;
          return state.statuses.some((text) => text.includes(title) && text.includes(description)) ? state : null;
        });
        if (arrived.statuses.length !== 1) throw new Error(`expected one toast after signing out offline; found ${JSON.stringify(arrived.statuses)}`);
        if (!arrived.statuses[0]!.includes(title) || !arrived.statuses[0]!.includes(description)) {
          throw new Error(`expected the toast "${title}" with "${description}"; found "${arrived.statuses[0]}"`);
        }
        if (arrived.body.includes('Nothing was saved')) throw new Error('expected no save refusal toast when signing out');
        if (arrived.body.includes('Read before, still here')) throw new Error('expected the offline page to list nothing after signing out');
        if (arrived.body.includes('Zoe Martin')) throw new Error('expected no member data on the offline page after signing out');
        await until('the kept pages to be gone', async () => (await keptKeys(page)).length === 0 ? true : null);

        // An earlier kept address must not open from the cache: the worker answers with the offline page instead.
        await page.send('Page.navigate', { url: `${own.base}/members` });
        const earlier = await until('the earlier address to draw the offline page, not its kept copy', async () => {
          const state = await page.eval<{ path: string; heading: string; body: string }>(`(() => {
            const h = document.querySelector('main h1, h1');
            return {
              path: location.pathname,
              heading: h ? (h.textContent || '').trim() : '',
              body: document.body ? document.body.innerText : '',
            };
          })()`).catch(() => null);
          return state && state.path === '/members' && state.heading === 'You are offline' ? state : null;
        });
        if (earlier.body.includes('Zoe Martin') || earlier.body.includes('Read before, still here')) {
          throw new Error('expected the earlier page not to reopen from the kept cache after signing out offline');
        }
        return '(empty offline page, one toast, no kept page)';
      } finally {
        await setOffline(page, false).catch(() => {});
        if (own && !stopped) await stopOwnServer(own.server, own.port).catch(() => {});
      }
    }));

    results.push(await step('switching person with View as clears the previous person’s kept pages without reloading', async () => {
      await open(page, base, '/', owner.cookie);
      await readyWorker(page);
      await waitKept(page, '/');
      await open(page, base, '/members', owner.cookie);
      await waitKept(page, '/members');
      await open(page, base, '/settings', owner.cookie);
      await until('the Settings heading', async () => (await heading(page)) === 'Settings');
      const before = await waitMarker(page);
      const token = await page.eval<string>(`(() => { const t = Math.random().toString(36); window.__clearsSwitch = t; return t; })()`);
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
      const state = await page.eval<{ path: string; token: string | undefined }>(`({ path: location.pathname, token: window.__clearsSwitch })`);
      if (state.token !== token || state.path !== '/settings') throw new Error(`expected switching person not to reload the page; found ${JSON.stringify(state)}`);
      return `(as ${target}, no reload)`;
    }));

    results.push(await step('a person switch drops the previous person’s pages from the client router cache', async () => {
      await open(page, base, '/', owner.cookie);
      await readyWorker(page);
      await until('the Home heading', async () => (await heading(page) ?? '').startsWith('Home'));
      await press(page, { role: 'link', name: 'Members' });
      await until('the Members heading and its data', async () => {
        const body = await bodyText(page);
        return (await heading(page)) === 'Members' && body.includes('Zoe Martin') ? body : null;
      });
      await press(page, { role: 'link', name: 'Home' });
      await until('the Home heading after going back', async () => (await heading(page) ?? '').startsWith('Home'));
      await sleep(500);
      const before = await waitMarker(page);
      const token = await page.eval<string>(`(() => { const t = Math.random().toString(36); window.__clearsCache = t; return t; })()`);
      await press(page, MENU);
      await press(page, { role: 'menuitemradio', name: VIEWER });
      await until(`${VIEWER} to be signed in and the rail to draw the viewer’s links`, async () => {
        const marker = await markerCookie(page);
        if (marker === '' || marker === before) return null;
        return await ask<boolean>(page, `return !document.querySelector('nav[aria-label="Main"] a[href="/members"]');`) ? marker : null;
      }, 15_000);
      if ((await page.eval<string>('window.__clearsCache')) !== token) throw new Error('expected switching person not to reload the page');
      await page.eval('history.back()');
      await until('the previous address to draw the viewer’s refusal, not the owner’s cached page', async () => {
        const state = await page.eval<{ path: string; noAccess: boolean; text: string }>(`({
          path: location.pathname,
          noAccess: !!document.querySelector('[data-no-access]'),
          text: document.body ? document.body.innerText : '',
        })`).catch(() => null);
        if (!state || state.path !== '/members') return null;
        if (state.noAccess || state.text.includes('You don’t have access')) return state;
        return null;
      }, 15_000);
      const seen = await page.eval<{ noAccess: boolean; text: string }>(`({ noAccess: !!document.querySelector('[data-no-access]'), text: document.body ? document.body.innerText : '' })`);
      if (!seen.noAccess) throw new Error('expected the viewer’s no-access page at /members');
      if (seen.text.includes('Zoe Martin')) throw new Error('expected the previous person’s members page not to return from the client router cache');
      if ((await page.eval<string>('window.__clearsCache')) !== token) throw new Error('expected returning to /members not to reload the page');
      return '(no cached owner page)';
    }));

    results.push(await step('a marker changed while no page is watching clears the kept pages when the app opens again', async () => {
      await open(page, base, '/', owner.cookie);
      await readyWorker(page);
      await waitKept(page, '/');
      await open(page, base, '/members', owner.cookie);
      await waitKept(page, '/members');
      const marker = await waitMarker(page);
      await until('the worker to store the current marker', async () => (await storedMarker(page)) === marker ? true : null);
      await page.send('Page.navigate', { url: 'about:blank' });
      await until('the app to be closed', async () => (await page.eval<string>('location.href').catch(() => '')) === 'about:blank');
      // The old page is gone and no app page is watching; change the marker as a sign-in or another device would.
      await sleep(1600);
      const changed = 'changed-without-page:stamp';
      await setKeptMarker(page, base, changed);
      await open(page, base, '/settings', owner.cookie);
      await until('the Settings heading', async () => (await heading(page)) === 'Settings');
      await until('the marker change made while away to clear the kept pages', async () => (await storedMarker(page)) === changed && (await oldGone(page, ['/', '/members'])), 15_000);
      return '(cleared on next open)';
    }));
  } finally {
    page.close();
  }

  results.push(await step('a removed grant ends the live stream, clears both devices, and leaves the admin’s Undo and page untouched', async () => {
    let a: Page | undefined;
    let b: Page | undefined;
    let suspended = false;
    let held = false;
    const hoverRemovalToast = async () => {
      const at = await b!.eval<{ x: number; y: number } | null>(`(() => {
        const toast = [...document.querySelectorAll('[role="status"]')].find((el) => (el.textContent || '').includes('Lucas Meyer removed'));
        if (!toast) return null;
        const r = toast.getBoundingClientRect();
        return { x: r.left + Math.min(40, r.width / 2), y: r.top + r.height / 2 };
      })()`);
      if (!at) return false;
      await b!.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y });
      return true;
    };
    try {
      a = await launch();
      await open(a, base, '/', member.cookie);
      await readyWorker(a);
      await waitKept(a, '/');
      await open(a, base, '/members', member.cookie);
      await waitKept(a, '/members');
      const before = await waitMarker(a);

      b = await launch();
      await open(b, base, '/', owner.cookie);
      await readyWorker(b);
      await waitKept(b, '/');
      await open(b, base, '/members', owner.cookie);
      await until('the Members heading', async () => (await heading(b!)) === 'Members');
      await waitKept(b, '/members');
      const adminBefore = await waitMarker(b);
      const adminToken = await b.eval<string>(`(() => { const t = Math.random().toString(36); window.__clearsAdmin = t; return t; })()`);

      // Hold one removal for its Undo, then change someone else's grant from the same page.
      await press(b, { role: 'button', name: 'Actions for Lucas Meyer' });
      await press(b, { role: 'menuitem', name: 'Remove' });
      held = true;
      await until('the removal toast with Undo', async () => (await bodyText(b!)).includes('Lucas Meyer removed') ? bodyText(b!) : null);
      if (await rowHas(b, 'Lucas Meyer')) throw new Error('expected the removed row to hide while its Undo is open');
      if (!(await hoverRemovalToast())) throw new Error('expected the removal toast to stay under the pointer');

      await press(b, { role: 'button', name: 'Actions for Priya Nair' });
      await until('the Suspend item', () => centre(b!, { role: 'menuitem', name: 'Suspend' }));
      await press(b, { role: 'menuitem', name: 'Suspend' });
      suspended = true;
      await until('the suspension to save', async () => {
        const body = await bodyText(b!);
        return body.includes('Member suspended') || body.includes('Suspended') ? body : null;
      });
      if (!(await hoverRemovalToast())) throw new Error('expected the removal toast to stay under the pointer after suspending');

      await until('the caller’s marker to change and own kept pages to clear', async () => {
        const marker = await markerCookie(b!);
        return marker !== '' && marker !== adminBefore && (await oldGone(b!, ['/', '/members']));
      }, 20_000);
      await until('the suspended person’s device to clear its kept pages', async () => {
        const marker = await markerCookie(a!);
        return marker !== '' && marker !== before && (await oldGone(a!, ['/', '/members']));
      }, 20_000);
      // More than one marker-poll tick: without the fix the admin page reloaded here and sent the held removal on pagehide.
      await sleep(1800);
      const admin = await b.eval<{ path: string; token: string | undefined }>(`({ path: location.pathname, token: window.__clearsAdmin })`);
      if (admin.token !== adminToken || admin.path !== '/members') throw new Error(`expected the admin’s page not to reload on the marker change; found ${JSON.stringify(admin)}`);
      if (!(await centre(b, { role: 'button', name: 'Undo' }))) throw new Error('expected the admin’s Undo to stay after the marker change');
      if (await rowHas(b, 'Lucas Meyer')) throw new Error('expected the removed row to stay hidden while its Undo is still offered');

      await press(b, { role: 'button', name: 'Undo' });
      held = false;
      await until('the removed row to return after Undo', async () => (await rowHas(b!, 'Lucas Meyer')) ? true : null);
      if ((await b.eval<string>('window.__clearsAdmin')) !== adminToken) throw new Error('expected Undo not to reload the admin’s page');
      return '(both devices cleared, no reload, Undo kept)';
    } finally {
      if (b && held) {
        try {
          await press(b, { role: 'button', name: 'Undo' });
          held = false;
          await sleep(200);
        } catch (e) {
          console.log(`note: could not press Undo after the check: ${(e as Error).message}`);
        }
      }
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
