// Meridian's service worker, one plain file with no dependency.
// Three jobs: /_next/static from the cache, the pages a person has read kept for when there is no connection, and the
// offline page. A release never reloads a page: a new worker waits until the page is hidden.
const STATIC = 'meridian-static-v1';
const PAGES = 'meridian-pages-v1';
const OFFLINE = 'meridian-offline-v1';
const META = 'meridian-meta-v1';
const OFFLINE_PATH = '/offline';
const KEPT_WHEN_KEY = '/__meridian_kept_when';
const KEEP_FILES = 400;
const KEEP_PAGES = 30;
const OK = { ignoreVary: true };
const origin = self.location.origin;
const offlineUrl = new URL(OFFLINE_PATH, origin).href;
const whenUrl = new URL(KEPT_WHEN_KEY, origin).href;
const rawDays = new URL(self.location).searchParams.get('days');
const parsedDays = rawDays === null ? 7 : Number(rawDays);
const DAYS = Number.isFinite(parsedDays) ? Math.max(0, parsedDays) : 7;

let refreshed = false;
/** Bumped by every clear; a keep started before it is dropped however long its fetch took. */
let generation = 0;
/** Cookie marker compares run one at a time, so two requests cannot both decide the stored marker is old. */
let whoChain = Promise.resolve();
let trimChain = Promise.resolve();

const filesOf = (text) => [...new Set(Array.from(text.matchAll(/\/_next\/static\/[^"'\\\s)<]+/g), (m) => m[0]))];
const keyOf = (url) => {
  const u = new URL(url, origin);
  u.hash = '';
  u.searchParams.delete('_rsc');
  return u.href;
};
const cookieMarker = (request) => {
  const raw = request.headers.get('cookie') ?? '';
  const match = raw.match(/(?:^|;\s*)zz_meridian_kept=([^;]*)/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
};

async function keepFiles(text) {
  const cache = await caches.open(STATIC);
  const files = filesOf(text);
  await Promise.all(
    files.map(async (file) => {
      if (await cache.match(file, OK)) return;
      try {
        const res = await fetch(file, { credentials: 'same-origin' });
        if (res.status === 200 && !res.redirected) await cache.put(file, res);
      } catch {
        // offline: the file is fetched again when it can be
      }
    }),
  );
  return files;
}

async function keepOffline() {
  try {
    const res = await fetch(OFFLINE_PATH, { cache: 'no-store', credentials: 'same-origin' });
    if (res.status !== 200 || res.redirected) return;
    const text = await res.clone().text();
    await keepFiles(text);
    await (await caches.open(OFFLINE)).put(offlineUrl, new Response(text, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
    refreshed = true;
  } catch {
    // still offline: the install or the next online navigation tries again
  }
}

/** Forget every kept page. A keep still on its way belongs to the generation before and is dropped. */
async function forget() {
  generation += 1;
  await caches.delete(PAGES);
}

async function syncWho(marker) {
  if (!marker) return whoChain;
  whoChain = whoChain
    .then(async () => {
      const meta = await caches.open(META);
      const hit = await meta.match(whenUrl, OK);
      const stored = hit ? await hit.text() : undefined;
      if (stored === marker) return;
      if (stored !== undefined) await forget();
      await meta.put(whenUrl, new Response(marker));
    })
    .catch(() => {});
  return whoChain;
}

async function trim() {
  trimChain = trimChain
    .then(async () => {
      const cache = await caches.open(STATIC);
      const keys = await cache.keys();
      if (keys.length <= KEEP_FILES) return;
      const needed = new Set();
      const addFiles = async (res) => {
        if (!res) return;
        for (const file of filesOf(await res.text())) needed.add(new URL(file, origin).pathname);
      };
      await addFiles(await (await caches.open(OFFLINE)).match(offlineUrl, OK));
      const pages = await caches.open(PAGES);
      for (const key of await pages.keys()) await addFiles(await pages.match(key, OK));
      const removable = keys.filter((k) => !needed.has(new URL(k.url).pathname));
      await Promise.all(removable.slice(0, keys.length - KEEP_FILES).map((k) => cache.delete(k)));
    })
    .catch(() => {});
  return trimChain;
}

async function put(url, res, mine) {
  if (DAYS <= 0) return;
  if (!res || res.status !== 200 || res.redirected) return;
  if (!(res.headers.get('content-type') ?? '').toLowerCase().startsWith('text/html')) return;
  const text = await res.text();
  await keepFiles(text);
  if (mine !== generation) return;
  const key = keyOf(url);
  const cache = await caches.open(PAGES);
  // Delete first so the cache's insertion order is the order pages were read.
  await cache.delete(key);
  await cache.put(
    key,
    new Response(text, { headers: { 'content-type': 'text/html; charset=utf-8', 'x-kept': String(Date.now()) } }),
  );
  if (mine !== generation) {
    await cache.delete(key);
    return;
  }
  const keys = await cache.keys();
  if (keys.length > KEEP_PAGES) await Promise.all(keys.slice(0, keys.length - KEEP_PAGES).map((k) => cache.delete(k)));
  void trim();
}

async function kept(url) {
  if (DAYS <= 0) return undefined;
  const cache = await caches.open(PAGES);
  const key = keyOf(url);
  const hit = await cache.match(key, OK);
  if (!hit) return undefined;
  const at = Number(hit.headers.get('x-kept'));
  if (!at || Date.now() - at > DAYS * 86_400_000) {
    await cache.delete(key);
    return undefined;
  }
  return new Response(hit.body, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'server-timing': `kept;dur=${at}` },
  });
}

async function offlinePage() {
  const hit = await (await caches.open(OFFLINE)).match(offlineUrl, OK);
  if (!hit) return undefined;
  return new Response(hit.body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

/** A page reached by a press or a soft navigation: read again online and kept; a soft navigation never fetches HTML, so the page asks for it. */
async function keepPage(url) {
  if (DAYS <= 0) return;
  let target;
  try {
    target = new URL(url, origin);
  } catch {
    return;
  }
  if (target.origin !== origin || target.pathname === '/sign-in' || target.pathname === OFFLINE_PATH) return;
  const key = keyOf(target.href);
  const cache = await caches.open(PAGES);
  const hit = await cache.match(key, OK);
  if (hit && Date.now() - Number(hit.headers.get('x-kept')) < 5 * 60_000) return;
  const mine = generation;
  let res;
  try {
    res = await fetch(target.href, {
      credentials: 'include',
      redirect: 'follow',
      cache: 'no-store',
      headers: { accept: 'text/html' },
    });
  } catch {
    return;
  }
  const final = new URL(res.url || target.href, origin);
  if (res.status === 401 || final.pathname === '/sign-in') {
    await forget();
    return;
  }
  if (res.redirected || res.status !== 200 || final.pathname === '/sign-in' || final.pathname === OFFLINE_PATH) return;
  await put(target.href, res, mine);
}

self.addEventListener('install', (event) => {
  // No skipWaiting: a new worker waits until the page says it is hidden.
  event.waitUntil(keepOffline());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const { type, value } = event.data ?? {};
  if (type === 'skip-waiting') {
    void self.skipWaiting();
    return;
  }
  const run = type === 'forget' ? forget() : type === 'keep' ? keepPage(value).catch(() => {}) : undefined;
  if (run) event.waitUntil(run.then(() => { try { event.ports?.[0]?.postMessage('done'); } catch { /* no port */ } }));
});

async function navigate(request, url, marker, track) {
  await syncWho(marker);
  const mine = generation;
  if (url.pathname === '/sign-in') await forget();
  try {
    const res = await fetch(request);
    if (!refreshed) track(keepOffline());
    const final = new URL(res.url || request.url, origin);
    if (res.status === 401 || final.pathname === '/sign-in') {
      await forget();
      return res;
    }
    if (url.pathname !== '/sign-in' && url.pathname !== OFFLINE_PATH && res.status === 200 && !res.redirected) {
      track(put(request.url, res.clone(), mine));
    }
    return res;
  } catch {
    return (await kept(request.url)) ?? (await offlinePage()) ?? Response.error();
  }
}

/**
 * Answers a fetch event and keeps the worker alive for background work that starts while the answer is being made.
 * `waitUntil` is called synchronously with the event; the work it covers may be added by `run` as it goes.
 */
function respondAndWait(event, run) {
  const pending = [];
  let finish;
  const life = new Promise((resolve) => (finish = resolve));
  event.waitUntil(life);
  const track = (work) => {
    pending.push(Promise.resolve(work).catch(() => {}));
  };
  const answer = Promise.resolve()
    .then(() => run(track))
    .finally(() => {
      void Promise.all(pending).then(() => finish());
    });
  event.respondWith(answer);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // A write that cannot be sent is answered at once, so Next.js never holds it and sends it by itself once back online.
  if (request.method === 'POST' && request.headers.has('next-action')) {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response('The connection was lost. Check whether it was saved before you try again.', {
            status: 503,
            headers: { 'content-type': 'text/plain; charset=utf-8', 'x-meridian-offline': 'lost' },
          }),
      ),
    );
    return;
  }
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== origin) return;
  const marker = cookieMarker(request);

  if (url.pathname.startsWith('/_next/static/')) {
    if (marker) event.waitUntil(syncWho(marker));
    respondAndWait(event, async (track) => {
      const cache = await caches.open(STATIC);
      const hit = await cache.match(request, OK);
      if (hit) return hit;
      const res = await fetch(request);
      if (res.status === 200 && !res.redirected) track(cache.put(request, res.clone()).then(() => trim()));
      return res;
    });
    return;
  }

  // RSC payloads, HTTP APIs and exports are never kept.
  if (url.pathname.startsWith('/api/') || url.searchParams.has('_rsc') || request.headers.get('RSC') === '1') {
    if (marker) event.waitUntil(syncWho(marker));
    return;
  }

  if (request.mode === 'navigate') {
    respondAndWait(event, async (track) => {
      if (url.pathname === OFFLINE_PATH) {
        try {
          return await fetch(request);
        } catch {
          return (await offlinePage()) ?? Response.error();
        }
      }
      return navigate(request, url, marker, track);
    });
    return;
  }

  if (marker) event.waitUntil(syncWho(marker));
});
