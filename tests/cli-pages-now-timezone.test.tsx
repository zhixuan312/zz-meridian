// Named cli-* so the payload leaves it out: it is about the sample's own Now page, which a product replaces.
import { render } from '@testing-library/react';
import { Tooltip } from 'radix-ui';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (n: string) => (n === 'zz_meridian_view_as' ? { name: n, value: 'members_1' } : undefined), set: () => {} }),
  headers: async () => new Headers(),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/engineering',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} }),
}));
// A product that reports in its own zone: its verification runs are cut into days at that midnight.
vi.mock('@/app.config', async (orig) => {
  const real = await orig<typeof import('@/app.config')>();
  return { ...real, app: { ...real.app, timezone: 'Asia/Singapore' } };
});

import { contextText } from '@/lib/shared-context';
import { NowBody } from '@/views/now';
import { nowContext } from '@/logic/now-context';
import { nowTool } from '@/logic/tools';

describe("Now names the product's reporting timezone wherever it names a zone", () => {
  it('in the context and on the page, never UTC', async () => {
    const { data } = await nowTool.read({});
    const { container } = render(<Tooltip.Provider><NowBody {...data} /></Tooltip.Provider>);
    const context = contextText(nowContext(data));
    expect(context).toMatch(/Asia\/Singapore/);
    expect(context).not.toMatch(/UTC/);
    // A ticket's title is what its reporter wrote, and one of the sample's names UTC: the page's own words are read without the tickets.
    for (const ticket of container.querySelectorAll('a[href^="/operations-tickets"]')) ticket.remove();
    expect(container.textContent).toMatch(/Days inside the band/);
    expect(container.textContent).not.toMatch(/UTC/);
  });
});
