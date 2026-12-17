// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { FakeCaches } from './lib/fake-caches';
import { loadWorker, navigation, navigationResponse, request, type FakeRequest, type FetchImpl, type FetchInput, type WorkerOptions } from './lib/worker';

const ORIGIN = 'http://localhost';
const STATIC = 'meridian-static-v1';
const PAGES = 'meridian-pages-v1';
const OFFLINE = 'meridian-offline-v1';
const META = 'meridian-meta-v1';
const html = (name: string, file = 'app') => `<!doctype html><html><body>${name}<script src="/_next/static/chunks/${file}.js"></script></body></html>`;
const page = (name: string, init: ResponseInit & { url?: string; redirected?: boolean } = {}) =>
  navigationResponse(html(name), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, ...init });

function urlOf(input: FetchInput): string {
  if (typeof input === 'string') return new URL(input, ORIGIN).href;
  if (input instanceof URL) return input.href;
  return input.url;
}

function setup(fetch: FetchImpl, options: Omit<WorkerOptions, 'fetch'> = {}) {
  const wrapped = vi.fn(async (input: FetchInput, init?: RequestInit) => fetch(input, init));
  const caches = options.caches ?? new FakeCaches();
  const worker = loadWorker({ ...options, caches, fetch: wrapped });
  return { worker, caches, fetch: wrapped };
}

function onlineFetch(handler: (url: string, input: FetchInput, init?: RequestInit) => Response | Promise<Response>): FetchImpl {
  return async (input, init) => {
    const url = urlOf(input);
    if (url.includes('/_next/static/')) return new Response('console.log(1)', { status: 200, headers: { 'content-type': 'text/javascript' } });
    if (new URL(url).pathname === '/offline') {
      return new Response(html('offline', 'offline'), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
    }
    return handler(url, input, init);
  };
}

describe('the offline service worker', () => {
  it('keeps the offline page and its files at install and serves it for an unkept page offline', async () => {
    const { worker, caches, fetch } = setup(onlineFetch(async (url) => {
      if (new URL(url).pathname === '/members') return page('members');
      return page(new URL(url).pathname);
    }));
    await worker.install();
    expect(worker.skipped).toBe(0);
    expect(caches.store(OFFLINE).urls()).toEqual([`${ORIGIN}/offline`]);
    expect(caches.store(STATIC).urls()).toEqual([`${ORIGIN}/_next/static/chunks/offline.js`]);
    fetch.mockClear();
    // Every later request fails as if the connection dropped.
    fetch.mockImplementation(async () => { throw new TypeError('offline'); });
    const offline = await worker.fetch(navigation('/offline'));
    expect(offline.response?.status).toBe(200);
    expect(offline.response?.headers.get('cache-control')).toBe('no-store');
    expect(offline.response?.headers.get('server-timing')).toBe('offline;dur=1');
    expect(await offline.response?.text()).toContain('offline');
    const unkept = await worker.fetch(navigation('/never-read'));
    expect(unkept.response?.status).toBe(200);
    expect(await unkept.response?.text()).toContain('offline');
  });

  it('keeps no offline page when install is offline and keeps it on the next online navigation in the background', async () => {
    let online = false;
    const { worker, caches } = setup(async (input) => {
      if (!online) throw new TypeError('offline');
      const url = urlOf(input);
      if (url.includes('/_next/static/')) return new Response('js', { status: 200, headers: { 'content-type': 'text/javascript' } });
      if (new URL(url).pathname === '/offline') return new Response(html('offline', 'offline'), { status: 200, headers: { 'content-type': 'text/html' } });
      return page('members');
    });
    await worker.install();
    expect(caches.store(OFFLINE).urls()).toEqual([]);
    online = true;
    const res = await worker.fetch(navigation('/members'));
    expect(await res.response?.text()).toContain('members');
    // The navigation answered first; its background work kept the offline page and the page's files.
    expect(caches.store(OFFLINE).urls()).toEqual([`${ORIGIN}/offline`]);
    expect(caches.store(STATIC).urls()).toContain(`${ORIGIN}/_next/static/chunks/offline.js`);
    expect(caches.store(STATIC).urls()).toContain(`${ORIGIN}/_next/static/chunks/app.js`);
  });

  it('serves hashed static files cache-first, even when the connection is gone', async () => {
    let online = true;
    const { worker, fetch } = setup(async (input) => {
      if (!online) throw new TypeError('offline');
      const url = urlOf(input);
      if (url.includes('/_next/static/')) return new Response(url.endsWith('/app.js') ? 'cached-js' : 'js', { status: 200, headers: { 'content-type': 'text/javascript' } });
      if (new URL(url).pathname === '/offline') return new Response(html('offline', 'offline'), { status: 200, headers: { 'content-type': 'text/html' } });
      return page('members');
    });
    await worker.install();
    await worker.fetch(navigation('/members'));
    const first = await worker.fetch(request('/_next/static/chunks/app.js'));
    expect(first.response?.status).toBe(200);
    expect(await first.response?.text()).toBe('cached-js');
    const requests = fetch.mock.calls.filter(([input]) => urlOf(input).endsWith('/app.js')).length;
    online = false;
    fetch.mockClear();
    const second = await worker.fetch(request('/_next/static/chunks/app.js'));
    expect(await second.response?.text()).toBe('cached-js');
    expect(requests).toBe(1);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reads a page network-first, keeps it once, and uses the kept copy only when the network fails', async () => {
    let mode: 'first' | 'second' | 'down' = 'first';
    let now = 1_800_000_000_000;
    const { worker, caches } = setup(async (input) => {
      if (mode === 'down') throw new TypeError('offline');
      if (urlOf(input).includes('/_next/static/')) return new Response('js', { status: 200, headers: { 'content-type': 'text/javascript' } });
      return page(mode === 'first' ? 'first' : 'second');
    }, { now: () => now });
    const first = await worker.fetch(navigation('/members'));
    expect(await first.response?.text()).toContain('first');
    expect(caches.store(PAGES).urls()).toEqual([`${ORIGIN}/members`]);
    const stored = await caches.store(PAGES).match('/members');
    expect(stored?.headers.get('x-kept')).toBe(String(now));
    mode = 'second';
    now += 60_000;
    const second = await worker.fetch(navigation('/members'));
    expect(await second.response?.text()).toContain('second');
    mode = 'down';
    const kept = await worker.fetch(navigation('/members'));
    expect(kept.response?.status).toBe(200);
    expect(await kept.response?.text()).toContain('second');
    expect(kept.response?.headers.get('server-timing')).toBe(`kept;dur=${now}`);
    expect(kept.response?.headers.get('cache-control')).toBe('no-store');
  });

  it('answers an unkept page with the kept copy only for the exact address, query included', async () => {
    let online = true;
    const { worker } = setup(async (input) => {
      if (!online) throw new TypeError('offline');
      const url = urlOf(input);
      if (url.includes('/_next/static/')) return new Response('js', { status: 200 });
      if (new URL(url).pathname === '/offline') return new Response(html('offline', 'offline'), { status: 200, headers: { 'content-type': 'text/html' } });
      return page(url.includes('range=90d') ? 'ninety' : 'seven');
    });
    await worker.install();
    await worker.fetch(navigation('/members?range=7d'));
    online = false;
    const same = await worker.fetch(navigation('/members?range=7d'));
    expect(await same.response?.text()).toContain('seven');
    const other = await worker.fetch(navigation('/members?range=90d'));
    expect(await other.response?.text()).toContain('offline');
  });

  it('never keeps a 401, a redirect, a sign-in page or a non-200, and a 401 or sign-in redirect clears everything', async () => {
    let reply: () => Response = () => page('members');
    const { worker, caches } = setup(async (input) => {
      if (urlOf(input).includes('/_next/static/')) return new Response('js', { status: 200 });
      return reply();
    });
    await worker.fetch(navigation('/members'));
    expect(caches.store(PAGES).urls()).toEqual([`${ORIGIN}/members`]);

    reply = () => navigationResponse('no', { status: 401, headers: { 'content-type': 'text/html' } });
    const unauthorized = await worker.fetch(navigation('/members'));
    expect(unauthorized.response?.status).toBe(401);
    expect(caches.store(PAGES).urls()).toEqual([]);

    reply = () => page('members');
    await worker.fetch(navigation('/members'));
    reply = () => page('redirected', { redirected: true, url: `${ORIGIN}/members` });
    const redirected = await worker.fetch(navigation('/elsewhere'));
    expect(await redirected.response?.text()).toContain('redirected');
    expect(caches.store(PAGES).urls()).toEqual([`${ORIGIN}/members`]);

    reply = () => page('sign in', { redirected: true, url: `${ORIGIN}/sign-in` });
    const toSignIn = await worker.fetch(navigation('/members'));
    expect(await toSignIn.response?.text()).toContain('sign in');
    expect(caches.store(PAGES).urls()).toEqual([]);

    reply = () => page('members');
    await worker.fetch(navigation('/members'));
    reply = () => page('sign in', { url: `${ORIGIN}/sign-in` });
    await worker.fetch(navigation('/anywhere'));
    expect(caches.store(PAGES).urls()).toEqual([]);

    reply = () => page('members');
    await worker.fetch(navigation('/members'));
    reply = () => navigationResponse('boom', { status: 500, headers: { 'content-type': 'text/html' } });
    const failed = await worker.fetch(navigation('/fail'));
    expect(failed.response?.status).toBe(500);
    expect(caches.store(PAGES).urls()).toEqual([`${ORIGIN}/members`]);

    reply = () => navigationResponse('{}', { status: 200, headers: { 'content-type': 'application/json' } });
    await worker.fetch(navigation('/data'));
    expect(caches.store(PAGES).urls()).toEqual([`${ORIGIN}/members`]);
  });

  it('never keeps RSC payloads, API answers or exports', async () => {
    const { worker, fetch, caches } = setup(async (input) => {
      if (urlOf(input).includes('/_next/static/')) return new Response('js', { status: 200 });
      return new Response('payload', { status: 200, headers: { 'content-type': 'text/html' } });
    });
    const cases: FakeRequest[] = [
      request('/api/live?collections=members'),
      request('/api/export/requests?range=7d'),
      request('/members?_rsc=abc123'),
      request('/members', { headers: { RSC: '1' } }),
      navigation('/members?_rsc=abc123'),
    ];
    for (const req of cases) {
      const result = await worker.fetch(req);
      expect(result.response, req.url).toBeUndefined();
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(caches.store(PAGES).urls()).toEqual([]);
  });

  it('answers a Server Action that cannot be sent at once with 503 so Next never holds or replays it', async () => {
    let online = true;
    const { worker, fetch } = setup(async () => {
      if (!online) throw new TypeError('offline');
      return new Response('saved', { status: 200, headers: { 'content-type': 'text/plain' } });
    });
    const action = request('/members', { method: 'POST', headers: { 'next-action': 'action-id' } });
    const sent = await worker.fetch(action);
    expect(sent.response?.status).toBe(200);
    expect(await sent.response?.text()).toBe('saved');
    online = false;
    fetch.mockClear();
    const refused = await worker.fetch(action);
    expect(refused.response?.status).toBe(503);
    expect(refused.response?.headers.get('content-type')).toBe('text/plain');
    expect(refused.response?.headers.get('x-meridian-offline')).toBe('lost');
    expect(await refused.response?.text()).toBe('The connection was lost. Check whether it was saved before you try again.');
    expect(fetch).toHaveBeenCalledTimes(1);
    const plainPost = await worker.fetch(request('/members', { method: 'POST' }));
    expect(plainPost.response).toBeUndefined();
  });

  it('keeps only the last 30 pages read, oldest first, and re-reading moves one to newest', async () => {
    const { worker, caches } = setup(async (input) => {
      if (urlOf(input).includes('/_next/static/')) return new Response('js', { status: 200 });
      const path = new URL(urlOf(input)).pathname;
      return navigationResponse(html(path), { status: 200, headers: { 'content-type': 'text/html' } });
    });
    for (let i = 0; i <= 30; i++) await worker.fetch(navigation(`/p${i}`));
    const stored = caches.store(PAGES);
    expect(stored.urls()).toHaveLength(30);
    expect(stored.urls()[0]).toBe(`${ORIGIN}/p1`);
    expect(stored.urls().at(-1)).toBe(`${ORIGIN}/p30`);
    await worker.fetch(navigation('/p5'));
    expect(stored.urls()).toHaveLength(30);
    expect(stored.urls()[0]).toBe(`${ORIGIN}/p1`);
    expect(stored.urls().at(-1)).toBe(`${ORIGIN}/p5`);
    await worker.fetch(navigation('/p31'));
    expect(stored.urls()).toHaveLength(30);
    expect(stored.urls()).not.toContain(`${ORIGIN}/p1`);
    expect(stored.urls().at(-1)).toBe(`${ORIGIN}/p31`);
  });

  it('drops a kept page after its days, keeps it for the app’s own days, and keeps nothing with offlineDays 0', async () => {
    let now = 1_800_000_000_000;
    const online = async (input: FetchInput) => {
      const url = urlOf(input);
      if (url.includes('/_next/static/')) return new Response('js', { status: 200 });
      if (new URL(url).pathname === '/offline') return new Response(html('offline', 'offline'), { status: 200, headers: { 'content-type': 'text/html' } });
      return page('members');
    };
    const seven = setup(online, { now: () => now });
    await seven.worker.install();
    await seven.worker.fetch(navigation('/members'));
    now += 7 * 86_400_000;
    seven.fetch.mockImplementation(async () => { throw new TypeError('offline'); });
    const still = await seven.worker.fetch(navigation('/members'));
    expect(await still.response?.text()).toContain('members');
    now += 1;
    const gone = await seven.worker.fetch(navigation('/members'));
    expect(await gone.response?.text()).toContain('offline');
    expect(seven.caches.store(PAGES).urls()).toEqual([]);

    now = 1_800_000_000_000;
    const day = setup(online, { now: () => now, days: 1 });
    await day.worker.install();
    await day.worker.fetch(navigation('/members'));
    now += 86_400_000;
    day.fetch.mockImplementation(async () => { throw new TypeError('offline'); });
    expect(await (await day.worker.fetch(navigation('/members'))).response?.text()).toContain('members');
    now += 1;
    expect(await (await day.worker.fetch(navigation('/members'))).response?.text()).toContain('offline');
    expect(day.caches.store(PAGES).urls()).toEqual([]);

    now = 1_800_000_000_000;
    const none = setup(online, { now: () => now, days: 0 });
    await none.worker.install();
    await none.worker.fetch(navigation('/members'));
    expect(none.caches.store(PAGES).urls()).toEqual([]);
    none.fetch.mockImplementation(async () => { throw new TypeError('offline'); });
    expect(await (await none.worker.fetch(navigation('/members'))).response?.text()).toContain('offline');
  });

  it('clears kept pages when the marker message changes, stores the first marker without clearing, and keeps a later page under the new marker', async () => {
    const { worker, caches } = setup(async (input) => {
      if (urlOf(input).includes('/_next/static/')) return new Response('js', { status: 200 });
      return page(new URL(urlOf(input)).pathname);
    });
    await worker.fetch(navigation('/members'));
    await worker.fetch(navigation('/other'));
    expect(caches.store(PAGES).urls().sort()).toEqual([`${ORIGIN}/members`, `${ORIGIN}/other`]);
    await worker.message({ type: 'marker', value: 'a:one' });
    expect(await caches.store(META).text('/__meridian_kept_when')).toBe('a:one');
    expect(caches.store(PAGES).urls().sort()).toEqual([`${ORIGIN}/members`, `${ORIGIN}/other`]);
    // The same marker changes nothing.
    await worker.fetch(navigation('/third'));
    await worker.message({ type: 'marker', value: 'a:one' });
    expect(caches.store(PAGES).urls()).toHaveLength(3);
    // A new marker clears before the next page is kept under it.
    await worker.message({ type: 'marker', value: 'b:two' });
    expect(caches.store(PAGES).urls()).toEqual([]);
    expect(await caches.store(META).text('/__meridian_kept_when')).toBe('b:two');
    await worker.message({ type: 'keep', value: '/members' });
    expect(caches.store(PAGES).urls()).toEqual([`${ORIGIN}/members`]);
    await worker.message({ type: 'marker', value: 'c:three' });
    expect(caches.store(PAGES).urls()).toEqual([]);
    expect(await caches.store(META).text('/__meridian_kept_when')).toBe('c:three');
  });

  it('forgets every kept page on a sign-in navigation, online or offline', async () => {
    let online = true;
    const { worker, caches } = setup(async (input) => {
      if (!online) throw new TypeError('offline');
      if (urlOf(input).includes('/_next/static/')) return new Response('js', { status: 200 });
      if (new URL(urlOf(input)).pathname === '/sign-in') return page('sign in');
      return page('members');
    });
    await worker.fetch(navigation('/members'));
    expect(caches.store(PAGES).urls()).toEqual([`${ORIGIN}/members`]);
    await worker.fetch(navigation('/sign-in'));
    expect(caches.store(PAGES).urls()).toEqual([]);
    await worker.fetch(navigation('/members'));
    online = false;
    await worker.fetch(navigation('/sign-in'));
    expect(caches.store(PAGES).urls()).toEqual([]);
  });

  it('keeps a page on the worker’s keep message, skips it for five minutes, and ignores sign-in, the offline page and other origins', async () => {
    let now = 1_800_000_000_000;
    const { worker, caches, fetch } = setup(async (input) => {
      if (urlOf(input).includes('/_next/static/')) return new Response('js', { status: 200 });
      if (new URL(urlOf(input)).pathname === '/sign-in') return page('sign in');
      return page('members');
    }, { now: () => now });
    const port = { postMessage: vi.fn() };
    await worker.message({ type: 'keep', value: '/members' }, [port]);
    expect(port.postMessage).toHaveBeenCalledWith('done');
    expect(caches.store(PAGES).urls()).toEqual([`${ORIGIN}/members`]);
    expect(await caches.store(PAGES).text('/members')).toContain('members');
    const calls = fetch.mock.calls.filter(([input]) => urlOf(input).endsWith('/members')).length;
    expect(calls).toBe(1);
    now += 60_000;
    await worker.message({ type: 'keep', value: '/members' });
    expect(fetch.mock.calls.filter(([input]) => urlOf(input).endsWith('/members')).length).toBe(1);
    now += 5 * 60_000;
    await worker.message({ type: 'keep', value: '/members' });
    expect(fetch.mock.calls.filter(([input]) => urlOf(input).endsWith('/members')).length).toBe(2);
    fetch.mockClear();
    await worker.message({ type: 'keep', value: '/sign-in' });
    await worker.message({ type: 'keep', value: '/offline' });
    await worker.message({ type: 'keep', value: 'https://other.example/members' });
    expect(fetch).not.toHaveBeenCalled();
    expect(caches.store(PAGES).urls()).toEqual([`${ORIGIN}/members`]);
  });

  it('forgets every kept page on a keep that meets a 401 or a sign-in redirect', async () => {
    let reply: () => Response = () => page('members');
    const { worker, caches } = setup(async (input) => {
      if (urlOf(input).includes('/_next/static/')) return new Response('js', { status: 200 });
      return reply();
    });
    await worker.fetch(navigation('/members'));
    reply = () => page('sign in', { redirected: true, url: `${ORIGIN}/sign-in` });
    await worker.message({ type: 'keep', value: '/other' });
    expect(caches.store(PAGES).urls()).toEqual([]);
    await worker.fetch(navigation('/members'));
    reply = () => navigationResponse('no', { status: 401, headers: { 'content-type': 'text/html' } });
    await worker.message({ type: 'keep', value: '/other' });
    expect(caches.store(PAGES).urls()).toEqual([]);
  });

  it('drops a keep still in flight when a forget lands, from either a keep message or a navigation', async () => {
    let openFetch: ((res: Response) => void) | undefined;
    const { worker, caches } = setup(async (input) => {
      const url = urlOf(input);
      if (url.includes('/_next/static/')) return new Response('js', { status: 200 });
      if (new URL(url).pathname === '/offline') return new Response(html('offline'), { status: 200, headers: { 'content-type': 'text/html' } });
      return new Promise<Response>((resolve) => { openFetch = resolve; });
    });
    const port = { postMessage: vi.fn() };
    const keeping = worker.message({ type: 'keep', value: '/members' }, [port]);
    await vi.waitFor(() => expect(openFetch).toBeDefined());
    await worker.message({ type: 'forget' });
    openFetch!(new Response(html('members'), { status: 200, headers: { 'content-type': 'text/html' } }));
    await keeping;
    expect(caches.store(PAGES).urls()).toEqual([]);
    expect(port.postMessage).toHaveBeenCalledWith('done');

    openFetch = undefined;
    const navigating = worker.fetch(navigation('/members'));
    await vi.waitFor(() => expect(openFetch).toBeDefined());
    await worker.message({ type: 'forget' });
    openFetch!(new Response(html('members'), { status: 200, headers: { 'content-type': 'text/html' } }));
    const result = await navigating;
    expect(await result.response?.text()).toContain('members');
    expect(caches.store(PAGES).urls()).toEqual([]);
  });

  it('lets a new worker take over only on the skip-waiting message, never by itself at install or activation', async () => {
    const { worker } = setup(async (input) => {
      if (urlOf(input).includes('/_next/static/')) return new Response('js', { status: 200 });
      if (new URL(urlOf(input)).pathname === '/offline') return new Response(html('offline'), { status: 200, headers: { 'content-type': 'text/html' } });
      return page('members');
    });
    await worker.install();
    await worker.activate();
    expect(worker.skipped).toBe(0);
    expect(worker.claimed).toBe(1);
    await worker.message({ type: 'skip-waiting' });
    expect(worker.skipped).toBe(1);
  });
});
