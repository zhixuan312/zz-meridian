// @vitest-environment node
// Named deep-* so the payload leaves it out: it renders the generated tokens.css in a real Chrome, because the rule under
// test is the cascade's scope proximity, which no DOM emulation implements.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { launch, type Page } from '../scripts/lib/chrome.ts';

const CSS = path.resolve(import.meta.dirname, '../src/styles/tokens.css');

/**
 * A preset whose values differ by theme (graphite; jade in dark) must take the nearest theme scope's values, whichever
 * way the theme and the accent are nested: [attributes on <html>, the markup holding #t, accent-l, on-accent, OS scheme].
 */
const CASES: [string, string, string, string, 'dark' | 'light'][] = [
  ['data-theme="light"', '<div id="t" data-theme="dark" data-accent="graphite"></div>', '0.95', '#0B0C12', 'dark'],
  ['data-theme="light"', '<div data-theme="dark"><div id="t" data-accent="graphite"></div></div>', '0.95', '#0B0C12', 'dark'],
  ['data-theme="dark" data-accent="graphite"', '<div id="t" data-theme="light"></div>', '0.22', '#FFFFFF', 'dark'],
  ['data-theme="dark"', '<div data-theme="light"><div id="t" data-accent="graphite"></div></div>', '0.22', '#FFFFFF', 'dark'],
  ['data-theme="light" data-accent="graphite"', '<div id="t" data-theme="dark" data-accent="indigo"></div>', '0.56', '#FFFFFF', 'dark'],
  ['data-accent="graphite"', '<div id="t"></div>', '0.95', '#0B0C12', 'dark'],
  ['data-theme="light" data-accent="graphite"', '<div id="t" data-theme="dark"></div>', '0.95', '#0B0C12', 'dark'],
  ['data-theme="dark" data-accent="jade"', '<div id="t" data-theme="light"></div>', '0.52', '#FFFFFF', 'dark'],
  ['data-theme="light"', '<div data-theme="dark" data-accent="graphite"><div data-theme="light"><div id="t" data-accent="graphite"></div></div></div>', '0.22', '#FFFFFF', 'dark'],
  ['data-accent="graphite"', '<div id="t"></div>', '0.22', '#FFFFFF', 'light'],
  ['data-accent="graphite"', '<div id="t" data-theme="dark"></div>', '0.95', '#0B0C12', 'light'],
  ['', '<div id="t" data-accent="graphite"></div>', '0.22', '#FFFFFF', 'light'],
  ['', '<div data-theme="dark"><div id="t" data-accent="graphite"></div></div>', '0.95', '#0B0C12', 'light'],
  ['data-accent="jade"', '<div id="t"></div>', '0.52', '#FFFFFF', 'light'],
];

let page: Page;
let dir = '';
beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-scope-'));
  fs.copyFileSync(CSS, path.join(dir, 'tokens.css'));
  page = await launch();
}, 60_000);
afterAll(() => { page?.close(); if (dir) fs.rmSync(dir, { recursive: true, force: true }); });

describe('a preset takes the nearest theme scope, nested either way', () => {
  it.each(CASES.map((c, i) => [i + 1, ...c] as const))('case %i: <html %s> %s', async (i, html, inner, l, on, scheme) => {
    const file = path.join(dir, `case-${i}.html`);
    fs.writeFileSync(file, `<!doctype html><html ${html}><head><link rel="stylesheet" href="tokens.css"></head><body>${inner}</body></html>`);
    await page.open(`file://${file}`, { width: 400, theme: scheme, wait: 100 });
    const got = await page.eval<string>(`(() => { const s = getComputedStyle(document.getElementById('t')); return s.getPropertyValue('--accent-l').trim() + ' ' + s.getPropertyValue('--on-accent').trim(); })()`);
    expect(got).toBe(`${l} ${on}`);
  }, 30_000);
});

// ── Every preset computes to its own values, in both themes, at the root and nested in any accent, theme or embed ──
const token = (file: string) => JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../tokens', file), 'utf8'));
const palette = token('palette.tokens.json').palette as Record<string, Record<string, { $value?: { hex?: string } }>>;
const resolver = token('zz-meridian.resolver.json');
const PRESETS: string[] = Object.keys(resolver.modifiers.accent.contexts);
const DEFAULT_ACCENT: string = resolver.modifiers.accent.default;
const THEMES = ['dark', 'light'] as const;

/** The decided numbers for the five presets, exactly as the colour decisions state them. */
const AGREED: Record<string, Record<"dark" | "light", Record<string, string>>> = {
  meridian: {
    light: { "accent-h": "277", "accent-c": "0.105", "accent-l": "0.52", "accent-l-hover": "0.46", "accent-l-ink": "0.503", "accent-k-ink": "1", "accent-sweep": "0", "on-accent": "#FFFFFF", "accent-a-tint": "0.13", "accent-a-feature": "0.036", "accent-a-glow": "0.097", "accent-a-halo": "0.097" },
    dark: { "accent-h": "277", "accent-c": "0.145", "accent-l": "0.565", "accent-l-hover": "0.505", "accent-l-ink": "0.8", "accent-k-ink": "0.71", "accent-sweep": "0", "on-accent": "#FFFFFF", "accent-a-glow": "0.147", "accent-a-feature": "0.103", "accent-a-halo": "0.138" },
  },
  azurite: {
    light: { "accent-h": "241", "accent-c": "0.105", "accent-l": "0.52", "accent-l-hover": "0.46", "accent-l-ink": "0.498", "accent-k-ink": "1", "accent-sweep": "0", "on-accent": "#FFFFFF", "accent-a-tint": "0.13", "accent-a-feature": "0.036", "accent-a-glow": "0.097", "accent-a-halo": "0.097" },
    dark: { "accent-h": "241", "accent-c": "0.132", "accent-l": "0.555", "accent-l-hover": "0.495", "accent-l-ink": "0.8", "accent-k-ink": "0.75", "accent-sweep": "0", "on-accent": "#FFFFFF", "accent-a-glow": "0.161", "accent-a-feature": "0.114", "accent-a-halo": "0.152" },
  },
  verdigris: {
    light: { "accent-h": "192", "accent-c": "0.09", "accent-l": "0.52", "accent-l-hover": "0.46", "accent-l-ink": "0.488", "accent-k-ink": "0.944", "accent-sweep": "0", "on-accent": "#FFFFFF", "accent-a-tint": "0.13", "accent-a-feature": "0.043", "accent-a-glow": "0.113", "accent-a-halo": "0.113" },
    dark: { "accent-h": "192", "accent-c": "0.096", "accent-l": "0.55", "accent-l-hover": "0.49", "accent-l-ink": "0.8", "accent-k-ink": "0.75", "accent-sweep": "0", "on-accent": "#FFFFFF", "accent-a-glow": "0.17", "accent-a-feature": "0.12", "accent-a-halo": "0.16" },
  },
  'cobalt-violet': {
    light: { "accent-h": "330", "accent-c": "0.13", "accent-l": "0.52", "accent-l-hover": "0.46", "accent-l-ink": "0.503", "accent-k-ink": "1", "accent-sweep": "0", "on-accent": "#FFFFFF", "accent-a-tint": "0.13", "accent-a-feature": "0.029", "accent-a-glow": "0.078", "accent-a-halo": "0.078" },
    dark: { "accent-h": "330", "accent-c": "0.165", "accent-l": "0.565", "accent-l-hover": "0.505", "accent-l-ink": "0.8", "accent-k-ink": "0.752", "accent-sweep": "0", "on-accent": "#FFFFFF", "accent-a-glow": "0.129", "accent-a-feature": "0.091", "accent-a-halo": "0.121" },
  },
  ink: {
    light: { "accent-h": "275", "accent-c": "0.012", "accent-l": "0.26", "accent-l-hover": "0.36", "accent-l-ink": "0.26", "accent-k-ink": "1", "accent-sweep": "0", "on-accent": "#FFFFFF", "accent-a-tint": "0.07", "accent-a-glow": "0.05", "accent-a-feature": "0.03", "accent-a-halo": "0.06" },
    dark: { "accent-h": "275", "accent-c": "0.012", "accent-l": "0.93", "accent-l-hover": "0.85", "accent-l-ink": "0.93", "accent-k-ink": "1", "accent-sweep": "0", "on-accent": "#0B0C12", "accent-a-tint": "0.1", "accent-a-glow": "0.07", "accent-a-feature": "0.07", "accent-a-halo": "0.07" },
  },
};
const VALUE_KEYS = [
  '--accent-l', '--accent-l-hover', '--accent-l-ink', '--accent-k-ink', '--accent-sweep',
  '--accent-a-tint', '--accent-a-line', '--accent-a-glow', '--accent-a-feature', '--accent-a-halo', '--accent-a-edge',
  '--accent-h', '--accent-c', '--on-accent', '--on-fill',
];

function expectedAccent(theme: string, accent: string): Record<string, string> {
  const themeAccent = token(`theme.${theme}.tokens.json`).accent;
  const preset = token(`accent.${accent}.tokens.json`);
  const override = preset.$extensions?.['dev.zz.meridian']?.overrides?.[theme] ?? {};
  const out: Record<string, string> = {};
  const raw = (key: string): unknown => {
    const agreed = AGREED[accent]?.[theme as 'dark' | 'light']?.[key];
    if (agreed !== undefined) return agreed;
    if (key in override) return override[key];
    if (key === 'accent-h' || key === 'accent-c') return preset.accent[key].$value;
    const value = themeAccent[key]?.$value;
    if (typeof value === 'string') {
      const alias = value.match(/^\{accent\.([^.]+)\}$/);
      if (alias) return raw(alias[1]!);
    }
    return value;
  };
  for (const cssKey of VALUE_KEYS) {
    const key = cssKey.slice(2);
    let value = raw(key);
    if (typeof value === 'string') {
      const m = value.match(/^\{palette\.([^.]+)\.([^.]+)\}$/);
      if (m) value = palette[m[1]!]?.[m[2]!]?.$value?.hex;
    }
    out[cssKey] = String(value);
  }
  return out;
}

type Probe = { id: string; html: string; expected: Record<string, string> };
type Scenario = { name: string; htmlAttrs: string; scheme: 'dark' | 'light'; probes: Probe[] };

const htmlOf = (probes: Probe[]) => probes.map((p) => p.html).join('\n');

/** The scenarios: root values, every accent nested in the default page, and every accent nested in every other accent. */
function scenarios(): Scenario[] {
  const out: Scenario[] = [];
  for (const scheme of THEMES) {
    const probes: Probe[] = [
      { id: 'default', html: `<div data-probe="default" id="default"></div>`, expected: expectedAccent(scheme, DEFAULT_ACCENT) },
    ];
    for (const accent of PRESETS) {
      const p: Probe = { id: `page/${accent}`, html: `<div data-accent="${accent}" data-probe="page/${accent}" id="p-${accent}"></div>`, expected: expectedAccent(scheme, accent) };
      probes.push(p);
    }
    out.push({ name: `a page with no data-accent, system ${scheme}`, htmlAttrs: '', scheme, probes });
    // Nested accent combinations and theme flips inside each accent, in both themes.
    const nested: Probe[] = [];
    const tag = (s: string) => s.replace(/[^a-z0-9]+/gi, '-');
    for (const outer of PRESETS) for (const inner of PRESETS) {
      const id = `nested/${outer}/${inner}`;
      nested.push({ id, html: `<div data-accent="${outer}"><div data-accent="${inner}" data-probe="${id}" id="${tag(id)}"></div></div>`, expected: expectedAccent(scheme, inner) });
    }
    for (const outer of PRESETS) for (const other of THEMES) {
      const id = `theme/${outer}/${other}`;
      nested.push({ id, html: `<div data-accent="${outer}"><div data-theme="${other}" data-probe="${id}" id="${tag(id)}"></div></div>`, expected: expectedAccent(other, outer) });
      const innerId = `theme-accent/${outer}/${other}/${DEFAULT_ACCENT}`;
      nested.push({ id: innerId, html: `<div data-accent="${outer}"><div data-theme="${other}"><div data-accent="${DEFAULT_ACCENT}" data-probe="${innerId}" id="${tag(innerId)}"></div></div></div>`, expected: expectedAccent(other, DEFAULT_ACCENT) });
    }
    for (const outer of PRESETS) {
      const id = `embed/${outer}`;
      nested.push({ id, html: `<div data-surface="embed" data-accent="${outer}"><div data-probe="${id}" id="${tag(id)}"></div></div>`, expected: expectedAccent(scheme, outer) });
    }
    out.push({ name: `nested accents and theme flips in ${scheme}`, htmlAttrs: `data-theme="${scheme}"`, scheme, probes: nested });
  }
  for (const theme of THEMES) for (const accent of PRESETS) {
    const id = `root/${theme}/${accent}`;
    out.push({
      name: `root ${theme} ${accent}`,
      htmlAttrs: `data-theme="${theme}" data-accent="${accent}"`,
      scheme: theme === 'dark' ? 'light' : 'dark',
      probes: [{ id, html: `<div data-probe="${id}" id="root-probe"></div>`, expected: expectedAccent(theme, accent) }],
    });
  }
  return out;
}

describe('every accent computes to its own values, in both themes and every nesting', () => {
  it('matches the token files for every scenario', async () => {
    for (const [n, scenario] of scenarios().entries()) {
      const file = path.join(dir, `values-${n}.html`);
      fs.writeFileSync(file, `<!doctype html><html ${scenario.htmlAttrs}><head><link rel="stylesheet" href="tokens.css"></head><body>${htmlOf(scenario.probes)}</body></html>`);
      await page.open(`file://${file}`, { width: 400, theme: scenario.scheme, wait: 100 });
      const got = await page.eval<Record<string, Record<string, string>>>(`(() => {
        const keys = ${JSON.stringify(VALUE_KEYS)};
        const out = {};
        for (const el of document.querySelectorAll('[data-probe]')) {
          const s = getComputedStyle(el);
          const row = {};
          for (const k of keys) row[k] = s.getPropertyValue(k).trim();
          out[el.getAttribute('data-probe')] = row;
        }
        return out;
      })()`);
      expect(Object.keys(got).sort(), scenario.name).toEqual(scenario.probes.map((p) => p.id).sort());
      for (const probe of scenario.probes) expect(got[probe.id], `${scenario.name} · ${probe.id}`).toEqual(probe.expected);
    }
  }, 120_000);
});
