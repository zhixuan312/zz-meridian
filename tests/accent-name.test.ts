// @vitest-environment node
// An own accent's name must not collide with a preset's name in the appearance choices.
import { afterEach, describe, expect, it, vi } from 'vitest';

async function load(overrides?: { name?: string; accent?: string }) {
  vi.resetModules();
  if (overrides) {
    vi.doMock('@/app.config', async (original) => {
      const real = await original<typeof import('@/app.config')>();
      return { ...real, app: { ...real.app, ...overrides } };
    });
  }
  const mod = await import('../src/lib/preferences');
  return { ACCENTS: mod.ACCENTS, accentName: mod.accentName };
}

afterEach(() => {
  vi.doUnmock('@/app.config');
  vi.resetModules();
});

describe('the names of the accents', () => {
  it('puts the product name in front, with the colour lower case, when the own accent id would name a preset', async () => {
    const { ACCENTS, accentName } = await load({ name: 'Acme', accent: 'indigo' });
    const names = ACCENTS.map(accentName);
    expect(names).toEqual(['Indigo', 'Azurite', 'Verdigris', 'Cobalt violet', 'Ink', 'Acme indigo']);
    expect(new Set(names).size).toBe(ACCENTS.length);
    expect(names.at(-1)).toBe('Acme indigo');
  });

  it('keeps an own accent named from its id with a capital when it collides with no preset', async () => {
    const { ACCENTS, accentName } = await load({ name: 'Acme', accent: 'brand' });
    expect(ACCENTS.map(accentName)).toEqual(['Indigo', 'Azurite', 'Verdigris', 'Cobalt violet', 'Ink', 'Brand']);
    expect(accentName('cobalt')).toBe('Cobalt');
  });

  it('keeps the five presets unchanged when the project ships a preset', async () => {
    const { ACCENTS, accentName } = await load({ accent: 'meridian' });
    expect(ACCENTS.map(accentName)).toEqual(['Indigo', 'Azurite', 'Verdigris', 'Cobalt violet', 'Ink']);
  });
});
