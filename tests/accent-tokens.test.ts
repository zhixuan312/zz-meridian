// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { buildCss, buildTheme, cssValue, load, NS, resolver, tokensOf } from '../scripts/tokens';

const ROOT = path.resolve(import.meta.dirname, '..');
const css = buildCss();
const isRole = (t: { name: string; css?: string }) => t.name !== 'accent-fill' && /var\(--accent-[hc]\)/.test(t.css ?? '');
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Read `--name:value` pairs out of the first top-level rule with this exact selector and indent. */
function declsOf(selector: string, indent = '', after?: string): Record<string, string> {
  const lines = css.split('\n');
  const from = after ? lines.findIndex((l) => l.trimEnd() === after) + 1 : 0;
  if (after) expect(from, `missing ${after}`).toBeGreaterThan(0);
  const start = lines.findIndex((l, i) => i >= from && l.trimEnd() === `${indent}${selector}{`);
  expect(start, `missing block ${selector}`).toBeGreaterThan(-1);
  const out: Record<string, string> = {};
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]!;
    if (line === `${indent}}`) return out;
    const m = /--([\w-]+):(.*);$/.exec(line.trim());
    if (m) out[m[1]!] = m[2]!;
  }
  throw new Error(`unclosed block ${selector}`);
}

describe('the accent tokens written to src/styles/tokens.css', () => {
  it('are up to date with the generator', () => {
    expect(fs.readFileSync(path.join(ROOT, 'src/styles/tokens.css'), 'utf8')).toBe(css);
    expect(fs.readFileSync(path.join(ROOT, 'src/styles/theme.css'), 'utf8')).toBe(buildTheme());
  });

  const { mods } = resolver();
  const themes = Object.fromEntries(Object.entries(mods.theme.contexts).filter(([, f]) => f).map(([n, f]) => [n, tokensOf(load(f!))]));
  const first = mods.theme.default;
  const second = Object.keys(themes).find((n) => n !== first)!;
  const presets = Object.fromEntries(Object.entries(mods.accent.contexts).filter(([, f]) => f).map(([n, f]) => [n, load(f!)]));
  const defaultName = mods.accent.default;
  const baseKeys = [...new Set(Object.values(themes).flatMap((ts) => ts!.filter((t) => t.group === 'accent' && !isRole(t)).map((t) => t.name)))];

  const expected = (name: string, theme: string) => {
    const file = presets[name]!;
    const fromTheme = new Map(themes[theme]!.filter((t) => t.group === 'accent' && !isRole(t)).map((t) => [t.name, cssValue(t)]));
    const fromPreset = new Map(tokensOf(file).map((t) => [t.name, cssValue(t)]));
    const ov = (file.$extensions?.[NS]?.overrides?.[theme] ?? {}) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const k of new Set([...baseKeys, ...fromPreset.keys(), ...Object.keys(ov)])) {
      const v = has(ov, k) ? String(ov[k]) : fromPreset.get(k) ?? fromTheme.get(k);
      expect(v, `${name}/${theme} --${k}`).toBeDefined();
      out[k] = v!;
    }
    return out;
  };

  it('names the default preset first in the resolver and gives it its overrides in the root and theme scopes', () => {
    expect(Object.keys(presets)[0]).toBe(defaultName);
    const d = expected(defaultName, first);
    expect(Object.fromEntries(Object.entries(declsOf(':root')).filter(([k]) => k in d))).toEqual(d);
    expect(Object.fromEntries(Object.entries(declsOf(`[data-theme="${first}"]`)).filter(([k]) => k in d))).toEqual(d);
    const secondBlock = declsOf(`[data-theme="${second}"]`);
    const d2 = expected(defaultName, second);
    expect(Object.fromEntries(Object.entries(secondBlock).filter(([k]) => k in d2))).toEqual(d2);
    const systemBlock = declsOf(`:root:not([data-theme="${first}"])`, '  ');
    expect(Object.fromEntries(Object.entries(systemBlock).filter(([k]) => k in d2))).toEqual(d2);
    // The default preset's override wins over the theme's own number, not only the preset's base token.
    for (const theme of [first, second]) {
      const ov = (presets[defaultName]!.$extensions?.[NS]?.overrides?.[theme] ?? {}) as Record<string, unknown>;
      for (const [k, v] of Object.entries(ov)) expect(expected(defaultName, theme)[k]).toBe(String(v));
    }
  });

  it('declares every accent value for every preset in each theme, so a nested accent takes none of its parent', () => {
    for (const name of Object.keys(presets)) {
      const all = new Set([...Object.keys(expected(name, first)), ...Object.keys(expected(name, second))]);
      expect(Object.keys(declsOf(`[data-accent="${name}"]`)).sort()).toEqual([...all].sort());
      for (const k of all) expect(declsOf(`[data-accent="${name}"]`)[k], `${name}/--${k}`).toBeTypeOf('string');
      // Each theme decides its own values in the theme scopes and in the accent's own nested theme flip.
      const lines = css.split('\n');
      const base = lines.findIndex((l) => l.trimEnd() === `[data-accent="${name}"]{`);
      for (const t of [first, second]) {
        const scopeAt = lines.findIndex((l, i) => i > base && l.trimEnd() === `@scope ([data-theme="${t}"]){`);
        expect(scopeAt, `scope for ${name}/${t}`).toBeGreaterThan(-1);
        const self = `  :where(:scope)[data-accent="${name}"],[data-accent="${name}"]{`;
        const at = lines.findIndex((l, i) => i > scopeAt && l === self);
        expect(at, `inner scope for ${name}/${t}`).toBeGreaterThan(-1);
        const scoped: Record<string, string> = {};
        for (let i = at + 1; i < lines.length && lines[i] !== '  }'; i++) {
          const m = /--([\w-]+):(.*);$/.exec(lines[i]!.trim());
          if (m) scoped[m[1]!] = m[2]!;
        }
        expect(scoped).toEqual(expected(name, t));
      }
    }
  });

  it('repeats the accent roles under data-theme and data-accent so a subtree with either scope gets them', () => {
    const roles = declsOf('[data-theme],[data-accent]');
    for (const t of themes[first]!.filter((x) => x.group === 'accent' && isRole(x)).map((x) => x.name)) {
      expect(roles[t], `--${t}`).toBeTypeOf('string');
    }
    expect(declsOf('[data-accent="meridian"]')['accent-sweep']).toBe('0');
    expect(declsOf('[data-accent="indigo"]')['accent-sweep']).toBe('1');
  });

  it('lets a preset override accent-fill and on-fill per theme and repeats both in every accent and theme scope', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-accent-'));
    try {
      fs.cpSync(path.join(ROOT, 'tokens'), path.join(tmp, 'tokens'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
      fs.mkdirSync(path.join(tmp, 'scripts'), { recursive: true });
      fs.copyFileSync(path.join(ROOT, 'scripts/tokens.ts'), path.join(tmp, 'scripts/tokens.ts'));
      const file = path.join(tmp, 'tokens/accent.azurite.tokens.json');
      const tokenFile = JSON.parse(fs.readFileSync(file, 'utf8'));
      const overrides = tokenFile.$extensions[NS].overrides;
      overrides.light['accent-fill'] = [
        { color: '#112233', position: 0 },
        { color: '#445566', position: 1 },
      ];
      overrides.light['on-fill'] = '#F1F2F3';
      overrides.dark['accent-fill'] = 'linear-gradient(180deg, #778899 0%, #AABBCC 100%)';
      overrides.dark['on-fill'] = '#0A0B0C';
      fs.writeFileSync(file, JSON.stringify(tokenFile, null, 2));
      execFileSync(process.execPath, [path.join(tmp, 'scripts/tokens.ts')], { cwd: tmp, stdio: 'ignore' });
      const out = fs.readFileSync(path.join(tmp, 'src/styles/tokens.css'), 'utf8');
      const base = /\[data-accent="azurite"\]\{\n([\s\S]*?)\n\}/.exec(out)?.[1];
      expect(base).toContain('--accent-fill:linear-gradient(180deg, #778899 0%, #AABBCC 100%);');
      expect(base).toContain('--on-fill:#0A0B0C;');
      const lightScope = /@scope \(\[data-theme="light"\]\)\{\n  :where\(:scope\)\[data-accent="azurite"\],\[data-accent="azurite"\]\{\n([\s\S]*?)\n  \}/.exec(out)?.[1];
      expect(lightScope).toContain('--accent-fill:linear-gradient(180deg, #112233 0%, #445566 100%);');
      expect(lightScope).toContain('--on-fill:#F1F2F3;');
      const nested = /@scope \(\[data-accent="azurite"\]\) to [^\n]*\{\n([\s\S]*?)\n\}/.exec(out)?.[1];
      expect(nested).toContain('--accent-fill:linear-gradient(180deg, #778899 0%, #AABBCC 100%);');
      expect(nested).toContain('--accent-fill:linear-gradient(180deg, #112233 0%, #445566 100%);');
      expect(nested).toContain('--on-fill:#0A0B0C;');
      expect(nested).toContain('--on-fill:#F1F2F3;');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('lists every preset in the resolver and in the settings list, with no preset named elsewhere in the product', () => {
    const prefs = fs.readFileSync(path.join(ROOT, 'src/lib/preferences.ts'), 'utf8');
    const m = /PRESET_ACCENTS[^=]*= \[(.*?)\];/s.exec(prefs);
    expect(m).not.toBeNull();
    const entries = [...m![1]!.matchAll(/\{ id: '([^']+)', name: '([^']+)' \}/g)].map((x) => ({ id: x[1]!, name: x[2]! }));
    expect(entries.map((x) => x.id)).toEqual(Object.keys(presets));
    expect(entries.slice(0, 5)).toEqual([
      { id: 'meridian', name: 'Indigo' },
      { id: 'azurite', name: 'Azurite' },
      { id: 'verdigris', name: 'Verdigris' },
      { id: 'cobalt-violet', name: 'Cobalt violet' },
      { id: 'ink', name: 'Ink' },
    ]);
    expect(entries.find((x) => x.id === 'indigo')?.name).toBe('Indigo (old)');
    expect(/accent:\s*'([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'src/app.config.ts'), 'utf8'))?.[1]).toBe(defaultName);
    const sources: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
        const rel = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(rel);
        else if (/\.(ts|tsx)$/.test(e.name)) sources.push(rel);
      }
    };
    walk('src');
    walk('app');
    // The chart component is also named Meridian; its registry id is not the accent preset. `ink` is also a colour token.
    const allowed = new Set(['src/lib/preferences.ts', 'src/app.config.ts', 'src/system/registry.ts', 'src/lib/contrast-pairs.ts']);
    const names = Object.keys(presets);
    for (const rel of sources) {
      if (allowed.has(rel) || rel === 'src/lib/app-icon.ts') continue;
      const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      const hits = names.filter((n) => new RegExp(`['"\`]${n}['"\`]`).test(text));
      expect(hits, `${rel} names a preset`).toEqual([]);
    }
  });
});
