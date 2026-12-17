import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeCaches } from './lib/fake-caches';

const toasts = vi.hoisted(() => [] as { tone: string; title?: string; description?: string }[]);
const offline = vi.hoisted(() => ({ value: false }));
const nav = vi.hoisted(() => ({ goTo: vi.fn(), reloadPage: vi.fn() }));

vi.mock('@/components/ui/toast', () => ({ toast: (t: { tone: string; title?: string; description?: string }) => { toasts.push(t); } }));
vi.mock('next/offline', () => ({ useOffline: () => offline.value }));
vi.mock('next/navigation', () => ({ usePathname: () => '/' }));
vi.mock('@/lib/kept-nav', () => nav);

const SIGNED_OUT_TITLE = 'Signed out on this device';
const SIGNED_OUT_BODY = 'Pages kept here are cleared. You are still signed in on the server: sign out again when you are back online.';
const PAGES = 'meridian-pages-v1';

type Kept = typeof import('@/lib/kept');
async function fresh(): Promise<Kept> {
  vi.resetModules();
  return import('@/lib/kept');
}
const flush = async (n = 20) => {
  await act(async () => {
    for (let i = 0; i < n; i++) await Promise.resolve();
  });
};

let caches: FakeCaches;
const keptGone = async () => !(await caches.has(PAGES));

beforeEach(async () => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  offline.value = false;
  toasts.length = 0;
  sessionStorage.clear();
  caches = new FakeCaches();
  vi.stubGlobal('caches', caches);
  const cache = await caches.open(PAGES);
  await cache.put('http://localhost/members', new Response('kept members', { headers: { 'x-kept': String(Date.now()) } }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  offline.value = false;
});

describe('signing out from this device', () => {
  it('clears the kept and router pages before the server call, and treats its redirect as answered', async () => {
    const kept = await fresh();
    const order: string[] = [];
    const clear = vi.fn(() => { order.push('router'); });
    const signOut = vi.fn(async () => {
      order.push('server');
      expect(clear).toHaveBeenCalledTimes(1);
      expect(await keptGone()).toBe(true);
      throw Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;push;/sign-in;307;' });
    });

    await kept.signOutOnDevice(signOut, clear);

    expect(order).toEqual(['router', 'server']);
    expect(await keptGone()).toBe(true);
    expect(nav.goTo).not.toHaveBeenCalled();
    expect(sessionStorage.length).toBe(0);
    expect(toasts).toEqual([]);
  });

  it('treats a server call that resolves as answered and stays quiet', async () => {
    const kept = await fresh();
    const order: string[] = [];
    const clear = vi.fn(() => { order.push('router'); });
    const signOut = vi.fn(async () => { order.push('server'); });

    await kept.signOutOnDevice(signOut, clear);

    expect(order).toEqual(['router', 'server']);
    expect(await keptGone()).toBe(true);
    expect(nav.goTo).not.toHaveBeenCalled();
    expect(sessionStorage.length).toBe(0);
    expect(toasts).toEqual([]);
  });

  it('leaves for /sign-in without a save toast when offline, then shows the one message on the page it opens', async () => {
    const kept = await fresh();
    offline.value = true;
    const originalFetch = vi.fn();
    vi.stubGlobal('fetch', originalFetch);
    render(<kept.KeptRuntime />);
    await flush();

    const order: string[] = [];
    const clear = vi.fn(() => { order.push('router'); });
    const signOut = async () => {
      order.push('server');
      const res = await fetch('/settings', { method: 'POST', headers: { 'next-action': 'test' } });
      throw new Error(await res.text());
    };

    await kept.signOutOnDevice(signOut, clear);
    await flush();

    expect(order).toEqual(['router', 'server']);
    expect(await keptGone()).toBe(true);
    expect(originalFetch).not.toHaveBeenCalled();
    expect(toasts).toEqual([]);
    expect(sessionStorage.length).toBe(1);
    expect(nav.goTo).toHaveBeenCalledWith('/sign-in');

    // The next page (the worker's offline page at /sign-in) shows the one message and consumes it.
    cleanup();
    toasts.length = 0;
    render(<kept.KeptRuntime />);
    await flush();
    expect(toasts).toEqual([{ tone: 'neutral', title: SIGNED_OUT_TITLE, description: SIGNED_OUT_BODY }]);
    expect(sessionStorage.length).toBe(0);
  });

  it('leaves for /sign-in when the server never answers, and a late answer changes nothing', async () => {
    const kept = await fresh();
    let rejectLate: (e: unknown) => void = () => {};
    const pending = new Promise<void>((_, reject) => { rejectLate = reject; });
    const clear = vi.fn();
    let called = false;
    let done = false;
    const signOut = vi.fn(() => { called = true; return pending; });

    const running = kept.signOutOnDevice(signOut, clear).then(() => { done = true; });
    await flush();
    expect(called).toBe(true);
    expect(done).toBe(false);
    expect(nav.goTo).not.toHaveBeenCalled();

    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    await running;

    expect(done).toBe(true);
    expect(await keptGone()).toBe(true);
    expect(nav.goTo).toHaveBeenCalledWith('/sign-in');
    expect(sessionStorage.length).toBe(1);
    expect(toasts).toEqual([]);

    rejectLate(new Error('late answer'));
    await flush();
    expect(nav.goTo).toHaveBeenCalledTimes(1);
    expect(sessionStorage.length).toBe(1);
    expect(toasts).toEqual([]);
  });
});
