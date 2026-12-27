import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  usePathname: () => '/b',
  useRouter: () => ({ push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} }),
}));

import { Home } from 'lucide-react';
import { Rail } from '@/components/patterns/rail';

/**
 * The marker is drawn where the current link was measured. A link moves without a navigation: the rail is resized, a
 * font arrives after first paint, a group above it changes height. The marker follows the list, not only the address
 * (issue #23).
 *
 * The first measurement is the one `observe` delivers by itself: the rail takes no offsets of its own, because a rail
 * mounts inside the tap that opens the phone drawer and a read there lays the page out inside that tap. The fake
 * observer therefore answers `observe` the way the platform does, after the effect that called it.
 */
describe('the rail\'s marker', () => {
  const at = { top: 40 };
  const observers: (() => void)[] = [];
  const real = { RO: globalThis.ResizeObserver, top: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetTop'), height: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight') };

  beforeEach(() => {
    at.top = 40;
    observers.length = 0;
    globalThis.ResizeObserver = class {
      constructor(cb: () => void) { observers.push(cb); }
      observe() { for (const cb of observers) queueMicrotask(cb); }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', { configurable: true, get: () => at.top });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 32 });
  });
  afterEach(() => {
    globalThis.ResizeObserver = real.RO;
    if (real.top) Object.defineProperty(HTMLElement.prototype, 'offsetTop', real.top);
    if (real.height) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', real.height);
  });

  const nav = [{ label: 'Group', items: [{ href: '/a', label: 'A', icon: Home, needs: 'public' as const }, { href: '/b', label: 'B', icon: Home, needs: 'public' as const }] }];
  const marker = (c: HTMLElement) => c.querySelector<HTMLElement>('nav [style*="translateY"]')?.style.transform;

  it('is measured when the list is observed, and again when it changes size, with the address unchanged', async () => {
    let c!: HTMLElement;
    await act(async () => { c = render(<Rail nav={nav as never} user={{ name: 'Maya Chen', role: 'Owner' }} />).container; });
    expect(marker(c)).toBe('translateY(40px)');
    at.top = 96;
    await act(async () => { for (const notify of observers) notify(); });
    expect(marker(c)).toBe('translateY(96px)');
  });

  // An ordinary update could wait until a page's fade had ended, and the marker slid after it. No `act` here, so nothing
  // but the callback itself can have drawn it.
  it('is drawn in the observer\'s own callback, not in a later render', async () => {
    let c!: HTMLElement;
    await act(async () => { c = render(<Rail nav={nav as never} user={{ name: 'Maya Chen', role: 'Owner' }} />).container; });
    at.top = 96;
    for (const notify of observers) notify();
    expect(marker(c)).toBe('translateY(96px)');
  });
});
