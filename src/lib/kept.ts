'use client';

/**
 * Pages kept on this device for reading offline, and the connection state around them. The service worker
 * (`public/sw.js`) owns the caches and the fetch rules; this module registers it, asks it to keep the page a person
 * read, refuses offline presses and saves with a toast, and exposes `useConnection` and `formatShowing` to the chrome.
 *
 * `useConnection()` is the one contract the console's top line reads: `online`, `showing` (the kept copy's time when
 * this page came from it), `updateReady` (a new server build was seen) and `update()` (move to it now).
 * `formatShowing(date, now)` prints `showing 09:00`, `showing yesterday 09:00` or `showing 14 Dec, 09:00` in the app's
 * timezone. Safe-area variables `--safe-top`, `--safe-right`, `--safe-bottom`, `--safe-left` are set on `:root` by
 * `app/layout.tsx`.
 */
import { usePathname } from 'next/navigation';
import { useOffline } from 'next/offline';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { app, nav } from '@/app.config';
import type { AppIdentity } from '@/lib/app-contract';
import { toast } from '@/components/ui/toast';
import { KEPT_COOKIE } from '@/lib/kept-cookie';
import { goTo, reloadPage } from '@/lib/kept-nav';
import { dayOf } from '@/lib/format-date';

/** The pages cache: `public/sw.js` writes the same name, and the same cap of kept pages. */
const PAGES = 'meridian-pages-v1';
const KEEP_PAGES = 30;
const BUILD_EVENT = 'meridian:build-changed';
const identity: AppIdentity = app;

/** How many days a page a person read stays on this device; `app.offlineDays`, 7 when unset, 0 keeps nothing. */
const keepDays = (() => {
  const n = identity.offlineDays;
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : 7;
})();

/* Connection state shared through the root runtime and every `useConnection` reader. */
let nextOfflineFlag = false;
let browserOfflineFlag = false;
let networkDownFlag = false;
let updateReadyFlag = false;
const offlineListeners = new Set<() => void>();
const updateListeners = new Set<() => void>();
const notify = (listeners: Set<() => void>) => listeners.forEach((l) => l());

function setNextOffline(value: boolean) {
  if (nextOfflineFlag === value) return;
  nextOfflineFlag = value;
  notify(offlineListeners);
}
function setBrowserOffline(value: boolean) {
  if (browserOfflineFlag === value) return;
  browserOfflineFlag = value;
  notify(offlineListeners);
}
function setNetworkDownFlag(value: boolean) {
  if (networkDownFlag === value) return;
  networkDownFlag = value;
  notify(offlineListeners);
}
function setUpdateReady(value: boolean) {
  if (updateReadyFlag === value) return;
  updateReadyFlag = value;
  notify(updateListeners);
}
const isOffline = () =>
  nextOfflineFlag || browserOfflineFlag || networkDownFlag || (typeof navigator !== 'undefined' && navigator.onLine === false);
const subscribeOffline = (l: () => void) => {
  offlineListeners.add(l);
  return () => offlineListeners.delete(l);
};
const subscribeUpdate = (l: () => void) => {
  updateListeners.add(l);
  return () => updateListeners.delete(l);
};

/** When the navigation in view came from a kept copy, the time the worker kept it (from `server-timing: kept;dur=`). */
function servedAt(): number | undefined {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') return undefined;
  const timing = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const kept = timing?.serverTiming?.find((s) => s.name === 'kept');
  const at = kept ? Number(kept.duration) : NaN;
  return Number.isFinite(at) && at > 0 ? at : undefined;
}

const hm = new Intl.DateTimeFormat('en-GB', { timeZone: identity.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const dm = new Intl.DateTimeFormat('en-GB', { timeZone: identity.timezone, day: 'numeric', month: 'short' });

function clock(date: Date | number, now: Date | number): string {
  const at = date instanceof Date ? date : new Date(date);
  const ref = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(at.getTime()) || Number.isNaN(ref.getTime())) return '';
  const time = hm.format(at);
  const gap = Math.round((Date.parse(dayOf(ref)) - Date.parse(dayOf(at))) / 86_400_000);
  if (gap <= 0) return time;
  if (gap === 1) return `yesterday ${time}`;
  const { day, month } = Object.fromEntries(dm.formatToParts(at).map((p) => [p.type, p.value]));
  return `${day} ${month}, ${time}`;
}

/** `showing 09:00`, `showing yesterday 09:00` or `showing 14 Dec, 09:00`, in `app.timezone`. */
export function formatShowing(date: Date | number, now: Date | number = Date.now()): string {
  const text = clock(date, now);
  return text ? `showing ${text}` : '';
}

/** The kept pages on this device, `pathname + search` to the time it was kept, within `offlineDays`. */
export async function keptPaths(): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (keepDays <= 0 || typeof caches === 'undefined') return out;
  try {
    const cache = await caches.open(PAGES);
    for (const key of await cache.keys()) {
      const hit = await cache.match(key, { ignoreVary: true });
      const at = Number(hit?.headers.get('x-kept'));
      if (!at || Date.now() - at > keepDays * 86_400_000) continue;
      const url = new URL(key.url);
      if (url.pathname === '/offline' || url.pathname === '/sign-in') continue;
      out.set(url.pathname + url.search, at);
    }
  } catch {
    // No cache storage (a private window, a preview): nothing is kept.
  }
  if (out.size <= KEEP_PAGES) return out;
  return new Map([...out].sort((a, b) => b[1] - a[1]).slice(0, KEEP_PAGES));
}

const worker = async (): Promise<ServiceWorker | null> => {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration?.();
    return navigator.serviceWorker.controller ?? reg?.active ?? null;
  } catch {
    return null;
  }
};
const tell = async (type: string, value?: string): Promise<boolean> => {
  const w = await worker();
  if (!w) return false;
  w.postMessage({ type, value });
  return true;
};
/** Forget the kept pages here and in the worker; a marker given is stored after the forgetting, in that order. */
const forgetEverywhere = async (marker?: string) => {
  const w = await worker();
  w?.postMessage({ type: 'forget' });
  if (marker !== undefined) w?.postMessage({ type: 'marker', value: marker });
  if (typeof caches !== 'undefined') await caches.delete(PAGES).catch(() => {});
};

function readMarker(): string {
  if (typeof document === 'undefined') return '';
  for (const part of document.cookie.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === KEPT_COOKIE) return decodeURIComponent(rest.join('='));
  }
  return '';
}

const pageLabel = (pathname: string): string => {
  for (const group of nav) for (const item of group.items) if (item.href === pathname) return item.label;
  return '';
};

function unsaved(): boolean {
  if (typeof window === 'undefined') return false;
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

function updateApp() {
  if (typeof window === 'undefined') return;
  reloadPage();
}

function plainLink(event: MouseEvent): HTMLAnchorElement | null {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const target = event.target instanceof Element ? event.target : null;
  const a = target?.closest('a[href]');
  if (!(a instanceof HTMLAnchorElement) || a.hasAttribute('download') || (a.target && a.target !== '_self')) return null;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return null;
  return a;
}

const dismissOverlays = () => {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
};
const offlineSave = { tone: 'neutral' as const, title: 'You are offline', description: 'Nothing was saved. Try again when you are back online.' };
const lostSave = { tone: 'critical' as const, title: 'The connection was lost', description: 'Check whether it was saved before you try again.' };
/** The exact sentences the offline runtime answers a write with; Next turns the 503 body into the Error's message. */
const OFFLINE_WRITE = offlineSave.description;
const LOST_WRITE = `${lostSave.title}. ${lostSave.description}`;

/**
 * True when a write failed because the offline runtime answered it itself: the person already has the one message, so a
 * page steps aside (no toast, no error beside the field, no refresh) and keeps the form as it was.
 */
export function offlineWrite(error: unknown): boolean {
  return error instanceof Error && (error.message === OFFLINE_WRITE || error.message === LOST_WRITE);
}

/** One token per quiet request: only the fetch that the wrapped call starts is silent, never a person's save beside it. */
type QuietToken = { used: boolean };
const quietTokens: QuietToken[] = [];
const takeQuiet = (): boolean => {
  const token = quietTokens.shift();
  if (!token) return false;
  token.used = true;
  return true;
};
/** Wraps a request the app makes on its own (the live refresh) so a connection drop shows no save toast. */
export async function quietWrites<T>(run: () => Promise<T>): Promise<T> {
  const token: QuietToken = { used: false };
  quietTokens.push(token);
  try {
    return await run();
  } finally {
    const at = quietTokens.indexOf(token);
    if (at >= 0) quietTokens.splice(at, 1);
  }
}

/** The message a sign-out that could not reach the server carries to the page it leaves for, and the exact words of it. */
const SIGNED_OUT_KEY = 'meridian:signed-out-on-device';
const signedOutOnDevice = {
  tone: 'neutral' as const,
  title: 'Signed out on this device',
  description: 'Pages kept here are cleared. You are still signed in on the server: sign out again when you are back online.',
};
/** How long a sign-out waits for the server to answer before leaving the page for /sign-in without it. */
const SIGN_OUT_WAIT = 4000;

/** Next rejects a server action that redirected with its redirect error; the action did reach the server. */
const redirected = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  typeof (error as { digest?: unknown }).digest === 'string' &&
  (error as { digest: string }).digest.startsWith('NEXT_REDIRECT;');

/**
 * Signing out from this device: forget every page kept here and drop the client router's cached pages first, then call
 * the server. When the server answers, it goes on as before (to /sign-in). When it is offline or does not answer in
 * time, leave the page for /sign-in through a hard navigation, so the worker answers with the now-empty offline page;
 * one message carried in sessionStorage says the server is still signed in. The action's own refusal stays quiet.
 */
export async function signOutOnDevice(signOut: () => unknown, clearRouter: () => void): Promise<void> {
  await forgetEverywhere();
  try {
    clearRouter();
  } catch {
    // A router that cannot refresh still signs out; leaving the page clears its cached pages too.
  }
  const outcome = await new Promise<'answered' | 'failed' | 'timeout'>((resolve) => {
    let done = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const settle = (value: 'answered' | 'failed' | 'timeout') => {
      if (done) return;
      done = true;
      if (timer !== null) clearTimeout(timer);
      resolve(value);
    };
    timer = setTimeout(() => settle('timeout'), SIGN_OUT_WAIT);
    Promise.resolve(quietWrites(async () => signOut())).then(
      () => settle('answered'),
      (e) => settle(redirected(e) ? 'answered' : 'failed'),
    );
  });
  if (outcome === 'answered') return;
  try {
    sessionStorage.setItem(SIGNED_OUT_KEY, '1');
  } catch {
    // Storage unavailable (a private window): leaving the page still clears what was kept here.
  }
  goTo('/sign-in');
}

/** One per root layout: registers the worker, keeps each page once read, refuses offline links and saves, and moves to a new build only when it is safe. */
export function KeptRuntime() {
  const nextOffline = useOffline();
  const path = usePathname();
  const [netOffline, setNetOffline] = useState(false);
  const [networkDown, setDown] = useState(false);
  const [updateReady, setUpdateReadyState] = useState(false);
  const offline = nextOffline || netOffline || networkDown;

  useEffect(() => setNextOffline(nextOffline), [nextOffline]);
  // An offline sign-out left for /sign-in with one message for the page that arrives there, shown once.
  useEffect(() => {
    let pending = false;
    try {
      pending = sessionStorage.getItem(SIGNED_OUT_KEY) !== null;
      if (pending) sessionStorage.removeItem(SIGNED_OUT_KEY);
    } catch {
      // Storage unavailable: nothing was carried across.
    }
    if (pending) toast(signedOutOnDevice);
  }, []);
  useEffect(() => {
    const sync = () => {
      const down = typeof navigator !== 'undefined' && navigator.onLine === false;
      setNetOffline(down);
      setBrowserOffline(down);
    };
    sync();
    addEventListener('offline', sync);
    addEventListener('online', sync);
    return () => {
      removeEventListener('offline', sync);
      removeEventListener('online', sync);
    };
  }, []);

  useEffect(() => {
    const onBuild = () => {
      setUpdateReady(true);
      setUpdateReadyState(true);
    };
    addEventListener(BUILD_EVENT, onBuild);
    return () => removeEventListener(BUILD_EVENT, onBuild);
  }, []);

  // A new worker waits until the page is hidden, and never reloads it. The marker cookie is sent to the worker from
  // the page, because a browser never exposes `Cookie` to a service worker.
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    let waiting: ServiceWorker | null = null;
    const postMarker = () => void tell('marker', readMarker());
    const takeOver = () => {
      if (document.visibilityState !== 'hidden' || !waiting) return;
      waiting.postMessage({ type: 'skip-waiting' });
      waiting = null;
    };
    const watch = (reg: ServiceWorkerRegistration) => {
      if (reg.waiting) {
        waiting = reg.waiting;
        takeOver();
      }
    };
    navigator.serviceWorker
      .register(`/sw.js?days=${keepDays}`)
      .then((reg) => {
        watch(reg);
        postMarker();
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && reg.waiting) {
              waiting = reg.waiting;
              takeOver();
            }
          });
        });
      })
      .catch(() => {});
    navigator.serviceWorker.addEventListener?.('controllerchange', postMarker);
    if (navigator.serviceWorker.ready) void navigator.serviceWorker.ready.then(postMarker).catch(() => {});
    document.addEventListener('visibilitychange', takeOver);
    return () => {
      document.removeEventListener('visibilitychange', takeOver);
      navigator.serviceWorker.removeEventListener?.('controllerchange', postMarker);
    };
  }, []);

  // A marker cookie changes on sign-out, person switch, session expiry and a change of grants. Every page clears its
  // kept store at once and tells the worker; no marker change reloads the page under the person.
  useEffect(() => {
    let seen = readMarker();
    void tell('marker', seen);
    const check = () => {
      const now = readMarker();
      if (now === seen) return;
      // The first marker a browser receives (from its first live connection) starts the watch; it is not a change.
      if (seen === '' && now !== '') {
        seen = now;
        void tell('marker', now);
        return;
      }
      seen = now;
      void forgetEverywhere(now);
    };
    const timer = setInterval(check, 1000);
    document.addEventListener('visibilitychange', check);
    addEventListener('focus', check);
    addEventListener('online', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      removeEventListener('focus', check);
      removeEventListener('online', check);
    };
  }, []);

  // Keep the page a person read, once it has stayed long enough to be read. The marker goes first, so the worker
  // decides whose page this is before keeping it.
  useEffect(() => {
    if (offline || servedAt()) return;
    const at = location.pathname + location.search;
    if (location.pathname === '/offline' || location.pathname === '/sign-in') return;
    const timer = setTimeout(() => {
      void tell('marker', readMarker()).then(() => tell('keep', at));
    }, 1500);
    return () => clearTimeout(timer);
  }, [path, offline]);

  // Connection drops while a new page is opening: the page-loading fallback reads `useConnection`.

  // A Server Action that cannot be sent is refused and answered, so Next never holds it and sends it later.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const original = window.fetch.bind(window);
    const failed = new Response(OFFLINE_WRITE, {
      status: 503,
      headers: { 'content-type': 'text/plain', 'x-meridian-offline': 'refused' },
    });
    const lost = () =>
      new Response(LOST_WRITE, {
        status: 503,
        headers: { 'content-type': 'text/plain', 'x-meridian-offline': 'lost' },
      });
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      if (method !== 'POST' || !headers.has('next-action')) return original(input, init);
      const quietNow = takeQuiet();
      if (isOffline()) {
        if (!quietNow && location.pathname !== '/sign-in') toast(offlineSave);
        return failed.clone();
      }
      let response: Response;
      try {
        response = await original(input, init);
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') throw e;
        setNetworkDownFlag(true);
        setDown(true);
        if (!quietNow && location.pathname !== '/sign-in') toast(lostSave);
        return lost();
      }
      if (response.headers.get('x-meridian-offline') === 'lost') {
        setNetworkDownFlag(true);
        setDown(true);
        if (!quietNow && location.pathname !== '/sign-in') toast(lostSave);
      }
      return response;
    };
    return () => {
      window.fetch = original;
    };
  }, []);

  // A write form pressed offline: refuse at once, keep its text, and say the same sentence as any other save.
  useEffect(() => {
    if (!offline) return;
    const submit = (event: SubmitEvent) => {
      const form = event.target instanceof HTMLFormElement ? event.target : null;
      if (!form || !form.querySelector('fieldset')) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      toast(offlineSave);
    };
    document.addEventListener('submit', submit, true);
    return () => document.removeEventListener('submit', submit, true);
  }, [offline]);

  // Links pressed offline: a kept page opens; one never read stays put and says why.
  useEffect(() => {
    if (!offline) return;
    let paths: Map<string, number> = new Map();
    let loaded = false;
    void keptPaths().then((m) => {
      paths = m;
      loaded = true;
    });
    const fresh = async () => {
      if (!loaded) {
        paths = await keptPaths();
        loaded = true;
      }
      return paths;
    };
    const press = (event: MouseEvent) => {
      const a = plainLink(event);
      if (!a) return;
      const url = new URL(a.href, location.href);
      const here = location.pathname + location.search;
      const target = url.pathname + url.search;
      if (url.hash && target === here) return;
      if (target === here) return;
      event.preventDefault();
      event.stopPropagation();
      const go = () => {
        dismissOverlays();
        void fresh().then((kept) => {
          if (kept.has(target)) {
            goTo(a.href);
            return;
          }
          if (url.pathname === location.pathname) {
            toast({ tone: 'neutral', title: 'This view needs a connection', description: 'It was not read on this device before.' });
          } else {
            const name = pageLabel(url.pathname) || a.getAttribute('aria-label') || a.textContent?.trim().split('\n')[0]?.trim() || 'This page';
            toast({ tone: 'neutral', title: `${name} needs a connection`, description: 'It was not read on this device before.' });
          }
        });
      };
      go();
    };
    document.addEventListener('click', press, true);
    return () => document.removeEventListener('click', press, true);
  }, [offline]);

  // A release that moves the server is taken at the next page press without unsaved work, or when hidden.
  useEffect(() => {
    if (!updateReady) return;
    const moveWhenHidden = () => {
      if (document.visibilityState === 'hidden' && !unsaved()) {
        setUpdateReady(false);
        setUpdateReadyState(false);
        reloadPage();
      }
    };
    const press = (event: MouseEvent) => {
      const a = plainLink(event);
      if (!a) return;
      const url = new URL(a.href, location.href);
      if (url.pathname + url.search === location.pathname + location.search) return;
      if (unsaved()) return;
      event.preventDefault();
      event.stopPropagation();
      goTo(a.href);
    };
    document.addEventListener('visibilitychange', moveWhenHidden);
    addEventListener(BUILD_EVENT, moveWhenHidden);
    document.addEventListener('click', press, true);
    // A release seen while the page is already hidden: no page press is coming, so move now if nothing is unsaved.
    moveWhenHidden();
    return () => {
      document.removeEventListener('visibilitychange', moveWhenHidden);
      removeEventListener(BUILD_EVENT, moveWhenHidden);
      document.removeEventListener('click', press, true);
    };
  }, [updateReady]);

  // When the server is back, clear our own down flag.
  useEffect(() => {
    if (!networkDown) return;
    let stopped = false;
    const probe = async () => {
      try {
        await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' });
        if (!stopped) {
          setNetworkDownFlag(false);
          setDown(false);
        }
      } catch {
        // still down
      }
    };
    const timer = setInterval(() => void probe(), 3000);
    const onOnline = () => void probe();
    addEventListener('online', onOnline);
    return () => {
      stopped = true;
      clearInterval(timer);
      removeEventListener('online', onOnline);
    };
  }, [networkDown]);

  return null;
}


/** What the console chrome and the page-loading fallback read: `online`, the kept copy's time when this page came from it, whether a new server build is ready, and the way to move to it. */
export function useConnection(): { online: boolean; showing: Date | null; updateReady: boolean; update: () => void } {
  const nextOffline = useOffline();
  const storeOffline = useSyncExternalStore(subscribeOffline, isOffline, () => false);
  const offline = nextOffline || storeOffline;
  const updateReady = useSyncExternalStore(subscribeUpdate, () => updateReadyFlag, () => false);
  // Read on each render of a new offline page: the navigation entry carries the time the worker kept it.
  const at = offline ? servedAt() : undefined;
  const showing = at ? new Date(at) : null;
  return { online: !offline, showing, updateReady, update: updateApp };
}
