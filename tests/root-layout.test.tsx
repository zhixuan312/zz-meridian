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

import RootLayout, { metadata } from '../app/layout';

describe('the root layout', () => {
  // The release gate's `route-policy` proves the built shells are not empty; this guards the boundary in the layout
  // itself so it cannot be dropped without a red unit test.
  it("keeps KeptRuntime's read inside Suspense so the page around it still renders", () => {
    const html = renderToStaticMarkup(<RootLayout><main>page body</main></RootLayout>);
    expect(html).toContain('<main>page body</main>');
  });

  it('carries the Apple-named web app capable meta tag beside the startup images', () => {
    expect(metadata.other).toMatchObject({ 'apple-mobile-web-app-capable': 'yes' });
  });

  it('passes all 22 launch pictures as appleWebApp.startupImage with a full portrait media query per theme', () => {
    const images = (metadata.appleWebApp as { startupImage?: { url: string; media?: string }[] } | undefined)?.startupImage;
    expect(images).toHaveLength(22);
    expect(new Set(images!.map((i) => i.url)).size).toBe(22);
    const screens = [
      [440, 956, 3], [430, 932, 3], [428, 926, 3], [420, 912, 3], [402, 874, 3], [393, 852, 3],
      [390, 844, 3], [375, 812, 3], [466, 678, 3], [414, 896, 2], [375, 667, 2],
    ];
    for (const [w, h, ratio] of screens) {
      for (const theme of ['dark', 'light']) {
        const name = `${theme}-${w! * ratio!}x${h! * ratio!}`;
        expect(images).toContainEqual({
          url: `/launch/${name}`,
          media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait) and (prefers-color-scheme: ${theme})`,
        });
      }
    }
  });
});
