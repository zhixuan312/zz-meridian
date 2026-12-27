// How a product's name is drawn: in Meridian's strokes in its own look alone, in the brand's face in a brand's, and as the
// brand's wordmark where the product is the brand itself.
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.doUnmock('@/styles/look'); vi.doUnmock('@/app.config'); vi.resetModules(); });

type App = { name: string; logo?: string; logoDark?: string; icon?: string };
/** The three places a name stands, in a product that wears this look. */
async function wearing(look: { BRAND: string; WORDMARK: number }, app: App) {
  vi.resetModules();
  vi.doMock('@/styles/look', async (original) => ({ ...(await original<object>()), ...look }));
  vi.doMock('@/app.config', async (original) => {
    const real = await original<typeof import('@/app.config')>();
    const { logo: _logo, icon: _icon, iconGround: _ground, ...rest } = real.app;
    return { ...real, app: { ...rest, ...app } };
  });
  const [{ Lockup }, { Standalone }, { default: Offline }] = await Promise.all([import('@/components/base/lockup'), import('@/views/standalone'), import('../app/offline/page')]);
  return {
    rail: render(<Lockup line="Production" />).container,
    signIn: render(<Standalone sentence="Sign in." />).container.querySelector('header')!,
    offline: render(<Offline />).container,
  };
}
const drawings = (at: Element) => [...at.querySelectorAll('img')].map((i) => i.getAttribute('src'));

describe('Meridian\'s own look', () => {
  it('draws a short name in its strokes', async () => {
    const { rail, signIn, offline } = await wearing({ BRAND: '', WORDMARK: 0 }, { name: 'Atlas', logo: '/logo.svg' });
    for (const at of [rail, signIn]) { expect(at.querySelector('[data-wordmark]')).not.toBeNull(); expect(drawings(at)).toEqual(['/logo.svg']); }
    expect(drawings(offline)).toEqual(['/logo.svg']);
  });
});

describe('a brand\'s look', () => {
  it('sets the name in the brand\'s face at the title\'s weight, with room for its descenders, and never in strokes', async () => {
    const { rail, signIn } = await wearing({ BRAND: 'Gadget Co', WORDMARK: 0 }, { name: 'Payday' });
    for (const at of [rail, signIn]) expect(at.querySelector('[data-wordmark]')).toBeNull();
    const name = rail.querySelector('[data-lockup-words] > [title="Payday"]')!;
    expect(name.textContent).toBe('Payday');
    expect(name.className).toMatch(/\bfont-title\b/);
    expect(name.className).toMatch(/\bpb-1\b/);
    expect(signIn.querySelector('a')!.className).toMatch(/\bfont-title\b/);
    expect(signIn.querySelector('a')!.lastChild!.textContent).toBe('Payday');
  });

  it('stands on the name\'s first letter where the brand has no logo, and never on Meridian\'s mark', async () => {
    for (const at of Object.values(await wearing({ BRAND: 'Gadget Co', WORDMARK: 0 }, { name: 'payday' }))) {
      const mark = at.querySelector('[data-mark-letter]')!;
      expect(mark.textContent).toBe('P');
      expect(mark).toHaveAttribute('aria-hidden', 'true');
      expect(at.querySelector('linearGradient, path')).toBeNull();
    }
  });

  const logos = { logo: '/logo.svg', logoDark: '/logo-dark.svg', icon: '/app-icon.svg' };
  it('draws the wordmark, one for each ground, where the product is the brand', async () => {
    const places = await wearing({ BRAND: 'Gadget', WORDMARK: 4 }, { name: 'gadget ', ...logos });
    for (const [place, at] of Object.entries(places)) {
      const marks = [...at.querySelectorAll('img')].filter((i) => i.getAttribute('src')!.startsWith('/logo'));
      expect(marks.map((i) => [i.getAttribute('src'), /\bon-(light|dark)\b/.exec(i.className)?.[1]]), place).toEqual([['/logo.svg', 'light'], ['/logo-dark.svg', 'dark']]);
      // Both sides are stated, in the drawing's own shape, so nothing moves when it arrives.
      for (const i of marks) { expect(Number(i.getAttribute('width')) / Number(i.getAttribute('height')), place).toBeCloseTo(4, 0); expect(i.getAttribute('alt')).toBe('gadget '); }
    }
    // The compact rail has room for a square: the icon stands there, and nowhere else.
    expect(drawings(places.rail)).toEqual(['/app-icon.svg', '/logo.svg', '/logo-dark.svg']);
  });

  it('keeps a product\'s own name beside the brand\'s icon, since the wordmark says another', async () => {
    const { rail, signIn } = await wearing({ BRAND: 'Gadget', WORDMARK: 4 }, { name: 'Payday', ...logos });
    for (const at of [rail, signIn]) { expect(drawings(at)).toEqual(['/app-icon.svg']); expect(at.textContent).toContain('Payday'); }
  });

  it('draws a square logo as a mark, one for each ground, beside the name', async () => {
    const { rail } = await wearing({ BRAND: 'Gadget', WORDMARK: 0 }, { name: 'Gadget', ...logos });
    expect(drawings(rail)).toEqual(['/logo.svg', '/logo-dark.svg']);
    expect(rail.textContent).toContain('Gadget');
  });
});
