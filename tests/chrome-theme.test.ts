// A product that wears a brand starts everyone in the brand's theme, and its pages then ignored the preference the
// browser suites emulate: `shot.ts --theme dark` took a light picture and the audit of the dark theme read the light one.
import { afterEach, expect, it } from 'vitest';
import { followTheme } from '../scripts/lib/chrome';

const KEY = 'support-desk.preferences';
const product = { app: { theme: 'light' }, slug: 'support-desk' };
const run = (source: string | null) => { if (source) new Function(source)(); };
const stored = () => JSON.parse(localStorage.getItem(KEY) ?? 'null');
afterEach(() => localStorage.clear());

it('makes a device that chose nothing follow the theme the suite asks for', () => {
  run(followTheme(product));
  expect(stored()).toEqual({ theme: 'system' });
});

it('keeps what the device already holds, and a theme chosen in the page', () => {
  localStorage.setItem(KEY, '{"density":"compact"}');
  run(followTheme(product));
  expect(stored()).toEqual({ density: 'compact', theme: 'system' });
  localStorage.setItem(KEY, '{"theme":"dark"}');
  run(followTheme(product));
  expect(stored()).toEqual({ theme: 'dark' });
});

it('leaves a product alone that follows the system already', () => {
  expect(followTheme({ app: {}, slug: 'support-desk' })).toBeNull();
});
