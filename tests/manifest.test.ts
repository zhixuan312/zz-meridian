// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '@/app.config';
import dark from '../tokens/theme.dark.tokens.json';
import light from '../tokens/theme.light.tokens.json';
import palette from '../tokens/palette.tokens.json';

type Theme = { surface: { ground: { $value: string } } };

function groundHex(theme: Theme): string {
  const match = theme.surface.ground.$value.match(/^\{palette\.([^.]+)\.([^.]+)\}$/);
  expect(match).not.toBeNull();
  const group = (palette.palette as unknown as Record<string, Record<string, { $value?: { hex?: string } } | undefined>>)[match![1]!];
  return group![match![2]!]!.$value!.hex!;
}

async function load(overrides?: { theme?: string; name?: string; description?: string }) {
  vi.resetModules();
  if (overrides) {
    vi.doMock('@/app.config', async (original) => {
      const real = await original<typeof import('@/app.config')>();
      return { ...real, app: { ...real.app, ...overrides } };
    });
  }
  const mod = await import('../app/manifest');
  return mod.default();
}

afterEach(() => {
  vi.doUnmock('@/app.config');
  vi.resetModules();
});

describe('the web app manifest', () => {
  it('names the app from app.config, starts at the root and stands alone', async () => {
    const m = await load();
    expect(m).toMatchObject({
      id: '/',
      name: app.name,
      short_name: app.name,
      description: app.description,
      start_url: '/',
      scope: '/',
      display: 'standalone',
    });
  });

  it('paints its ground and theme from the dark ground token by default, and from the light ground when the app chooses light', async () => {
    const fallback = await load();
    expect(fallback.background_color).toBe(groundHex(dark as Theme));
    expect(fallback.theme_color).toBe(groundHex(dark as Theme));
    const chosen = await load({ theme: 'light', name: 'Harbor', description: 'A harbor for boats.' });
    expect(chosen.name).toBe('Harbor');
    expect(chosen.short_name).toBe('Harbor');
    expect(chosen.description).toBe('A harbor for boats.');
    expect(chosen.background_color).toBe(groundHex(light as Theme));
    expect(chosen.theme_color).toBe(groundHex(light as Theme));
  });

  it('lists the four manifest icons: 192 and 512 in any and maskable form', async () => {
    const m = await load();
    expect(m.icons).toEqual([
      { src: '/icons/any-192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-192', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/any-512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ]);
  });
});
