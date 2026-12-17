import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeCaches } from './lib/fake-caches';

const offline = vi.hoisted(() => ({ value: false }));
const pathname = vi.hoisted(() => ({ value: '/' }));
const toast = vi.hoisted(() => vi.fn());
const nav = vi.hoisted(() => ({ goTo: vi.fn(), reloadPage: vi.fn() }));

vi.mock('@/components/ui/toast', () => ({ toast }));
vi.mock('next/offline', () => ({ useOffline: () => offline.value }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }));
vi.mock('@/lib/kept-nav', () => nav);

type Kept = typeof import('@/lib/kept');
async function fresh(): Promise<Kept> {
  vi.resetModules();
  return import('@/lib/kept');
}

async function settle(ms = 0) {
  await act(async () => {
    if (ms) await vi.advanceTimersByTimeAsync(ms);
    for (let i = 0; i < 15; i++) await Promise.resolve();
  });
}

function clearCookies() {
  for (const part of document.cookie.split(';')) {
    const name = part.trim().split('=')[0];
    if (name) document.cookie = `${name}=; Max-Age=0; path=/`;
  }
}
function setMarker(value: string) {
  document.cookie = `zz_meridian_kept=${encodeURIComponent(value)}; path=/`;
}

let netOnline = true;
function setNetOnline(value: boolean) {
  netOnline = value;
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => netOnline });
  window.dispatchEvent(new Event(value ? 'online' : 'offline'));
}

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
}

function stubServedAt(at: number) {
  Object.defineProperty(performance, 'getEntriesByType', {
    configurable: true,
    value: vi.fn(() => [{ serverTiming: [{ name: 'kept', duration: at }] }]),
  });
}

function stubWorker() {
  const postMessage = vi.fn();
  const controller = { postMessage };
  const registration = { active: controller, waiting: null, installing: null };
  const serviceWorker = {
    controller,
    getRegistration: vi.fn(async () => registration),
    register: vi.fn(async () => registration),
    addEventListener: vi.fn(),
  };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker });
  return { postMessage, serviceWorker, registration, controller };
}

function clickLink(href: string, init: MouseEventInit = {}) {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = href;
  document.body.append(a);
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init });
  act(() => {
    a.dispatchEvent(event);
  });
  return { a, event };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  offline.value = false;
  pathname.value = '/';
  netOnline = true;
  history.replaceState(null, '', '/');
  clearCookies();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  offline.value = false;
  Reflect.deleteProperty(navigator, 'onLine');
  Reflect.deleteProperty(navigator, 'serviceWorker');
  Reflect.deleteProperty(document, 'visibilityState');
  Reflect.deleteProperty(performance, 'getEntriesByType');
  history.replaceState(null, '', '/');
  clearCookies();
});

describe('useConnection and WhileOffline', () => {
  it('shows the kept copy’s time only while offline, and update() reloads to a new build', async () => {
    const kept = await fresh();
    const at = Date.parse('2026-12-17T09:00:00Z');
    stubServedAt(at);
    offline.value = true;
    pathname.value = '/members';
    const useConnection = kept.useConnection;
    function Probe() {
      const c = useConnection();
      return (
        <div>
          <span data-testid="state">{`${c.online}|${c.updateReady}|${c.showing?.getTime() ?? 'none'}`}</span>
          <button type="button" onClick={() => c.update()}>Update</button>
        </div>
      );
    }
    const Runtime = kept.KeptRuntime;
    const view = render(<><Runtime /><Probe /></>);
    await settle();
    expect(view.getByTestId('state').textContent).toBe(`false|false|${at}`);
    view.getByRole('button').click();
    expect(nav.reloadPage).toHaveBeenCalledTimes(1);
    cleanup();

    offline.value = false;
    const online = render(<><Runtime /><Probe /></>);
    await settle();
    expect(online.getByTestId('state').textContent).toBe('true|false|none');
  });

  it('says a page needs a connection while it opens offline, and wraps the content again when online', async () => {
    offline.value = true;
    await fresh();
    const { WhileOffline } = await import('@/components/patterns/page-loading/while-offline');
    const view = render(<WhileOffline><span>page body</span></WhileOffline>);
    expect(view.getByText('This page needs a connection')).toBeInTheDocument();
    expect(view.getByText('It opens here by itself when you are back online.')).toBeInTheDocument();
    expect(view.queryByText('page body')).toBeNull();
    offline.value = false;
    view.rerender(<WhileOffline><span>page body</span></WhileOffline>);
    expect(view.getByText('page body')).toBeInTheDocument();
    expect(view.queryByText('This page needs a connection')).toBeNull();
  });
});

describe('the kept runtime', () => {
  it('asks the worker to keep the page a person read, once it has stayed, and not while offline', async () => {
    const kept = await fresh();
    const worker = stubWorker();
    pathname.value = '/members?range=7d';
    history.replaceState(null, '', '/members?range=7d');
    render(<kept.KeptRuntime />);
    await settle(1499);
    expect(worker.postMessage).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'keep' }));
    await settle(1);
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'keep', value: '/members?range=7d' });
    cleanup();

    vi.clearAllMocks();
    offline.value = true;
    render(<kept.KeptRuntime />);
    await settle(2000);
    expect(worker.postMessage).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'keep' }));
  });

  it('sends the marker cookie to the worker on mount, adopts the first marker without clearing, then clears on a change and never reloads', async () => {
    const kept = await fresh();
    const worker = stubWorker();
    setMarker('m1');
    const caches = new FakeCaches();
    const cache = await caches.open('meridian-pages-v1');
    await cache.put('/', new Response('page', { headers: { 'x-kept': String(Date.now()) } }));
    vi.stubGlobal('caches', caches);
    render(<kept.KeptRuntime />);
    await settle(1000);
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'marker', value: 'm1' });
    expect(worker.postMessage).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'forget' }));
    expect(await caches.has('meridian-pages-v1')).toBe(true);

    setMarker('m2');
    await settle(1000);
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'forget', value: undefined });
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'marker', value: 'm2' });
    expect(nav.reloadPage).not.toHaveBeenCalled();
    expect(await caches.has('meridian-pages-v1')).toBe(false);
  });

  it('clears offline at once and never reloads when the connection returns', async () => {
    const kept = await fresh();
    const worker = stubWorker();
    const caches = new FakeCaches();
    const cache = await caches.open('meridian-pages-v1');
    await cache.put('/', new Response('page', { headers: { 'x-kept': String(Date.now()) } }));
    vi.stubGlobal('caches', caches);
    setMarker('m1');
    render(<kept.KeptRuntime />);
    await settle(1000);
    setNetOnline(false);
    await settle();
    setMarker('m2');
    await settle(1000);
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'forget', value: undefined });
    expect(await caches.has('meridian-pages-v1')).toBe(false);
    expect(nav.reloadPage).not.toHaveBeenCalled();
    setNetOnline(true);
    await settle();
    expect(nav.reloadPage).not.toHaveBeenCalled();
  });

  it('never reloads on /sign-in when the marker changes from signed out to a fresh sign-in', async () => {
    const kept = await fresh();
    stubWorker();
    setMarker('signed-out:');
    pathname.value = '/sign-in';
    history.replaceState(null, '', '/sign-in');
    render(<kept.KeptRuntime />);
    await settle(1000);
    setMarker('fresh:stamp');
    await settle(3000);
    expect(nav.reloadPage).not.toHaveBeenCalled();
  });

  it('refuses an offline save at once with a toast, keeps quiet for the live refresh, and stays quiet on the sign-in page', async () => {
    const kept = await fresh();
    offline.value = true;
    const original = vi.fn();
    vi.stubGlobal('fetch', original);
    pathname.value = '/members';
    history.replaceState(null, '', '/members');
    const useConnection = kept.useConnection;
    function Probe() {
      const c = useConnection();
      return <span data-testid="online">{String(c.online)}</span>;
    }
    const view = render(<><kept.KeptRuntime /><Probe /></>);
    await settle();
    const save = () => window.fetch('/members', { method: 'POST', headers: { 'next-action': 'save' } });
    const res = await save();
    expect(res.status).toBe(503);
    expect(res.headers.get('x-meridian-offline')).toBe('refused');
    expect(await res.text()).toBe('Nothing was saved. Try again when you are back online.');
    expect(original).not.toHaveBeenCalled();
    expect(view.getByTestId('online').textContent).toBe('false');
    const offlineToast = { tone: 'neutral', title: 'You are offline', description: 'Nothing was saved. Try again when you are back online.' };
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(offlineToast);

    toast.mockClear();
    const quiet = await kept.quietWrites(async () => save());
    expect((await quiet).status).toBe(503);
    expect(toast).not.toHaveBeenCalled();

    history.replaceState(null, '', '/sign-in');
    const signIn = await save();
    expect(signIn.status).toBe(503);
    expect(toast).not.toHaveBeenCalled();
  });

  it('keeps a person’s save toast while a quiet live refresh is still in flight', async () => {
    const kept = await fresh();
    const pending = Promise.withResolvers<Response>();
    const original = vi.fn(() => pending.promise);
    vi.stubGlobal('fetch', original);
    render(<kept.KeptRuntime />);
    await settle();
    const quiet = kept.quietWrites(() => window.fetch('/members', { method: 'POST', headers: { 'next-action': 'refresh' } }));
    await settle();
    expect(original).toHaveBeenCalledTimes(1);
    setNetOnline(false);
    await settle();
    toast.mockClear();
    const res = await window.fetch('/members', { method: 'POST', headers: { 'next-action': 'save' } });
    expect(res.status).toBe(503);
    expect(toast).toHaveBeenCalledWith({ tone: 'neutral', title: 'You are offline', description: 'Nothing was saved. Try again when you are back online.' });
    pending.resolve(new Response('ok', { status: 200 }));
    await quiet;
  });

  it('answers a lost connection during a save with a lost toast and a 503, and treats a worker’s lost answer alike', async () => {
    const kept = await fresh();
    const original = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
    vi.stubGlobal('fetch', original);
    render(<kept.KeptRuntime />);
    await settle();
    const res = await window.fetch('/members', { method: 'POST', headers: { 'next-action': 'save' } });
    expect(res.status).toBe(503);
    expect(res.headers.get('content-type')).toBe('text/plain');
    expect(res.headers.get('x-meridian-offline')).toBe('lost');
    expect(await res.text()).toBe('The connection was lost. Check whether it was saved before you try again.');
    expect(toast).toHaveBeenCalledWith({ tone: 'critical', title: 'The connection was lost', description: 'Check whether it was saved before you try again.' });
    cleanup();

    vi.clearAllMocks();
    const kept2 = await fresh();
    const lostHeader = vi.fn(async () => new Response('lost', { status: 503, headers: { 'x-meridian-offline': 'lost' } }));
    vi.stubGlobal('fetch', lostHeader);
    render(<kept2.KeptRuntime />);
    await settle();
    const second = await window.fetch('/members', { method: 'POST', headers: { 'next-action': 'save' } });
    expect(second.status).toBe(503);
    expect(toast).toHaveBeenCalledWith({ tone: 'critical', title: 'The connection was lost', description: 'Check whether it was saved before you try again.' });
  });

  it('lets an online save go through untouched', async () => {
    const kept = await fresh();
    const sent = new Response('ok', { status: 200 });
    const original = vi.fn(async () => sent);
    vi.stubGlobal('fetch', original);
    render(<kept.KeptRuntime />);
    await settle();
    const res = await window.fetch('/members', { method: 'POST', headers: { 'next-action': 'save' } });
    expect(res).toBe(sent);
    expect(original).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it('keeps the text of a write form pressed offline and refuses its submit', async () => {
    const kept = await fresh();
    offline.value = true;
    render(<kept.KeptRuntime />);
    await settle();
    const form = document.createElement('form');
    form.innerHTML = '<fieldset><input name="name" value="typed"></fieldset>';
    document.body.append(form);
    const event = new Event('submit', { bubbles: true, cancelable: true });
    act(() => {
      form.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect((form.querySelector('input') as HTMLInputElement).value).toBe('typed');
    expect(toast).toHaveBeenCalledWith({ tone: 'neutral', title: 'You are offline', description: 'Nothing was saved. Try again when you are back online.' });
  });

  it('opens a kept page pressed offline, and stops an unread page or another view with the right words', async () => {
    const kept = await fresh();
    offline.value = true;
    pathname.value = '/members';
    history.replaceState(null, '', '/members');
    const caches = new FakeCaches();
    const cache = await caches.open('meridian-pages-v1');
    await cache.put('/settings', new Response('page', { headers: { 'x-kept': String(Date.now()) } }));
    vi.stubGlobal('caches', caches);
    render(<kept.KeptRuntime />);
    await settle();

    const keptClick = clickLink('/settings');
    await settle();
    expect(keptClick.event.defaultPrevented).toBe(true);
    expect(nav.goTo).toHaveBeenCalledWith(keptClick.a.href);
    expect(toast).not.toHaveBeenCalled();

    const unread = clickLink('/keys');
    await settle();
    expect(unread.event.defaultPrevented).toBe(true);
    expect(toast).toHaveBeenCalledWith({ tone: 'neutral', title: 'API keys needs a connection', description: 'It was not read on this device before.' });

    toast.mockClear();
    const view = clickLink('/members?range=90d');
    await settle();
    expect(view.event.defaultPrevented).toBe(true);
    expect(toast).toHaveBeenCalledWith({ tone: 'neutral', title: 'This view needs a connection', description: 'It was not read on this device before.' });
    expect(nav.goTo).toHaveBeenCalledTimes(1);

    toast.mockClear();
    const modified = clickLink('/keys', { metaKey: true });
    await settle();
    expect(modified.event.defaultPrevented).toBe(false);
    expect(toast).not.toHaveBeenCalled();
  });

  it('waits for a new build, moves on a page press without unsaved work, and never reloads under a person with unsaved work', async () => {
    const kept = await fresh();
    pathname.value = '/members';
    history.replaceState(null, '', '/members');
    let dirty = false;
    const keepDirty = (e: Event) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', keepDirty);
    try {
      const useConnection = kept.useConnection;
      function Probe() {
        const c = useConnection();
        return <span data-testid="update">{String(c.updateReady)}</span>;
      }
      const view = render(<><kept.KeptRuntime /><Probe /></>);
      await settle();
      expect(view.getByTestId('update').textContent).toBe('false');
      act(() => {
        window.dispatchEvent(new CustomEvent('meridian:build-changed'));
      });
      await settle();
      expect(view.getByTestId('update').textContent).toBe('true');

      dirty = true;
      const blocked = clickLink('/settings');
      await settle();
      expect(blocked.event.defaultPrevented).toBe(false);
      expect(nav.goTo).not.toHaveBeenCalled();
      setVisibility('hidden');
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await settle();
      expect(nav.reloadPage).not.toHaveBeenCalled();

      dirty = false;
      const moved = clickLink('/settings');
      await settle();
      expect(moved.event.defaultPrevented).toBe(true);
      expect(nav.goTo).toHaveBeenCalledWith(moved.a.href);
    } finally {
      window.removeEventListener('beforeunload', keepDirty);
    }
  });

  it('moves to a new build as soon as one is seen while the page is hidden and nothing is unsaved', async () => {
    const kept = await fresh();
    setVisibility('hidden');
    render(<kept.KeptRuntime />);
    await settle();
    act(() => {
      window.dispatchEvent(new CustomEvent('meridian:build-changed'));
    });
    await settle();
    expect(nav.reloadPage).toHaveBeenCalledTimes(1);
    cleanup();

    vi.clearAllMocks();
    const kept2 = await fresh();
    setVisibility('visible');
    render(<kept2.KeptRuntime />);
    await settle();
    act(() => {
      window.dispatchEvent(new CustomEvent('meridian:build-changed'));
    });
    await settle();
    expect(nav.reloadPage).not.toHaveBeenCalled();
    setVisibility('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await settle();
    expect(nav.reloadPage).toHaveBeenCalledTimes(1);
  });
});

describe('the root layout', () => {
  // KeptRuntime reads the address with usePathname: outside a Suspense boundary that read sits above every page and
  // turns the shell of each parameter the build did not know into an empty file.
  it('keeps KeptRuntime inside its own Suspense boundary so pages still prerender', () => {
    const layout = readFileSync(path.resolve(import.meta.dirname, '../app/layout.tsx'), 'utf8');
    expect(layout).toMatch(/<Suspense\b[^>]*>[\s\S]*?<KeptRuntime\s*\/>[\s\S]*?<\/Suspense>/);
  });
});
