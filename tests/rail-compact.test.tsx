import { act, fireEvent, render, screen } from '@testing-library/react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const at = vi.hoisted(() => ({ path: '/' }));
vi.mock('next/navigation', () => ({
  usePathname: () => at.path,
  useRouter: () => ({ push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} }),
}));

import { Activity, BarChart3, Home } from 'lucide-react';
import type { NavGroup } from '@/app.config';
import { Providers } from '@/components/base/providers';
import { Rail } from '@/components/patterns/rail';

/** Usage holds Requests; the page in view is Home, so the branch is closed on arrival. */
const NAV: NavGroup[] = [{
  items: [
    { href: '/', label: 'Home', icon: Home, needs: 'public' },
    { href: '/usage', label: 'Usage', icon: BarChart3, needs: 'public' },
    { href: '/requests', label: 'Requests', icon: Activity, needs: 'public', under: '/usage' },
  ],
}];
const rail = <Providers><Rail nav={NAV} user={null} /></Providers>;

const real = globalThis.matchMedia;
const listeners = new Set<() => void>();
let width = 1440;
/** A window whose width the test sets: a query answers from its own `min-width`s, one inside `not (...)` turned about. */
const resize = (to: number) => act(() => { width = to; for (const fn of listeners) fn(); });
beforeEach(() => {
  at.path = '/';
  width = 1440;
  listeners.clear();
  globalThis.matchMedia = ((media: string) => ({
    get matches() {
      const bounds = [...media.matchAll(/(not \()?\(?min-width: (\d+)px\)/g)];
      return bounds.length > 0 && bounds.every(([, not, px]) => (width >= Number(px)) !== Boolean(not));
    },
    media,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  })) as unknown as typeof globalThis.matchMedia;
});

const places = (root: ParentNode = document) => [...root.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Main"] a')];
const hrefs = (root?: ParentNode) => places(root).map((a) => a.getAttribute('href'));
const branch = () => screen.getByRole('button', { name: 'Usage pages', hidden: true });

describe('the compact rail', () => {
  it('draws a place under another whose branch is closed, with its icon, and the side bar does not', () => {
    width = 768;
    render(rail);
    expect(hrefs()).toEqual(['/', '/usage', '/requests']);
    for (const a of places()) expect(a.querySelector('svg'), a.href).not.toBeNull();
    resize(1124);
    expect(hrefs()).toEqual(['/', '/usage']);
    resize(1123);
    expect(hrefs()).toEqual(['/', '/usage', '/requests']);
  });

  it('keeps what the person set a branch to for the side bar', () => {
    render(rail);
    fireEvent.click(branch());
    expect(hrefs()).toEqual(['/', '/usage', '/requests']);
    fireEvent.click(branch());
    expect(hrefs()).toEqual(['/', '/usage']);
    resize(768);
    expect(hrefs()).toEqual(['/', '/usage', '/requests']);
    resize(1440);
    expect(branch()).toHaveAttribute('aria-expanded', 'false');
    expect(hrefs()).toEqual(['/', '/usage']);
  });
});

describe('the rail in the server\'s HTML, where the window is not known', () => {
  let root: Root | undefined;
  let host: HTMLElement;
  beforeEach(() => { host = document.body.appendChild(document.createElement('div')); host.innerHTML = renderToString(rail); });
  afterEach(() => { act(() => root?.unmount()); root = undefined; host.remove(); globalThis.matchMedia = real; });
  const hydrate = async () => {
    const problems: unknown[] = [];
    await act(async () => { root = hydrateRoot(host, rail, { onRecoverableError: (e) => problems.push(e) }); });
    expect(problems).toEqual([]);
  };

  it('holds every place with its icon, a closed branch displayed by the compact rail alone', () => {
    expect(hrefs(host)).toEqual(['/', '/usage', '/requests']);
    const requests = host.querySelector('a[href="/requests"]')!;
    expect(requests.querySelector('svg')).not.toBeNull();
    expect(requests.closest('ul')).toHaveAttribute('data-unplaced');
    // Not displayed is what keeps it out of the side bar's tab order and prefetches; the compact variant displays it.
    expect(requests.closest('ul')).toHaveClass('hidden', 'compact:flex');
    expect(host.querySelectorAll('[data-unplaced]')).toHaveLength(1);
  });

  it('keeps every place as the compact rail hydrates, the closed branch then drawn like any other', async () => {
    width = 768;
    await hydrate();
    expect(hrefs(host)).toEqual(['/', '/usage', '/requests']);
    expect(host.querySelector('[data-unplaced]')).toBeNull();
    expect(host.querySelector('a[href="/requests"]')!.closest('ul')).not.toHaveClass('hidden');
  });

  it('drops the closed branch as the side bar hydrates', async () => {
    await hydrate();
    expect(hrefs(host)).toEqual(['/', '/usage']);
  });
});
