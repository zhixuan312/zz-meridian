import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  usePathname: () => '/customers',
  useRouter: () => ({ push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} }),
}));

import { PageFrame } from '@/components/base/shell';

/**
 * Under a finger the top bar has its ground whenever the page has scrolled under it. It was switched by the title, which
 * a page headed by its name keeps out of the flow below 1024 (`sr-only`), where it never leaves the view: the page's
 * words then printed through the bar's. jsdom has no layout and scrolls nothing, so what is held here is what is watched
 * and what it switches; that it leaves the view on a scroll is measured in a browser.
 */
describe('the top bar of a scrolled page', () => {
  type Watch = { say: (seen: boolean[]) => void; root: unknown; el?: Element };
  const watches: Watch[] = [];
  const real = globalThis.IntersectionObserver;
  beforeEach(() => {
    watches.length = 0;
    globalThis.IntersectionObserver = class {
      watch: Watch;
      constructor(cb: (entries: { isIntersecting: boolean }[]) => void, options: { root?: unknown } = {}) {
        this.watch = { say: (seen) => cb(seen.map((isIntersecting) => ({ isIntersecting }))), root: options.root };
        watches.push(this.watch);
      }
      observe(el: Element) { this.watch.el = el; }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof IntersectionObserver;
  });
  afterEach(() => { globalThis.IntersectionObserver = real; });

  const pages = {
    'a page headed by its name': <PageFrame title="Customers" description="Who is calling.">Body</PageFrame>,
    'a page headed by a sentence': <PageFrame name="Revenue" title="Up on last week.">Body</PageFrame>,
  };
  for (const [kind, page] of Object.entries(pages)) {
    it(`takes its ground from the page's own first pixel, not from the title: ${kind}`, () => {
      const { container } = render(page);
      const region = container.querySelector('[data-scroll-region]')!;
      const bar = region.querySelector('.sticky')!;
      const first = watches.find((w) => w.root === region)!;
      // In the flow, before everything the page draws: no title, and nothing that may be taken out of the flow.
      expect(first.el).toBe(region.firstElementChild);
      expect(first.el!.className).not.toMatch(/sr-only|absolute|fixed|sticky/);
      expect(bar.hasAttribute('data-stuck')).toBe(false);
      act(() => first.say([false]));
      expect(bar.hasAttribute('data-stuck')).toBe(true);
      // A flick may deliver both at once: the last one holds.
      act(() => first.say([false, true]));
      expect(bar.hasAttribute('data-stuck')).toBe(false);
    });
  }
});
