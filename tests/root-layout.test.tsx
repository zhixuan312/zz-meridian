// @vitest-environment node
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/font/local', () => ({ default: () => ({ variable: 'font-variable' }) }));
vi.mock('@/components/base/providers', () => ({ Providers: ({ children }: { children?: unknown }) => children }));
// KeptRuntime reads the address with usePathname, which suspends above the page if no boundary holds it. This stands
// in for that read: the root layout must render the page around it and leave the runtime for later.
vi.mock('@/lib/kept', () => ({
  KeptRuntime: () => {
    throw new Promise<void>(() => {});
  },
}));

import RootLayout from '../app/layout';

describe('the root layout', () => {
  // The release gate's `route-policy` proves the built shells are not empty; this guards the boundary in the layout
  // itself so it cannot be dropped without a red unit test.
  it("keeps KeptRuntime's read inside Suspense so the page around it still renders", () => {
    const html = renderToStaticMarkup(<RootLayout><main>page body</main></RootLayout>);
    expect(html).toContain('<main>page body</main>');
  });
});
