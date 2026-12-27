import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
type Token = { $type?: string; $value?: unknown };
type TokenFile = Record<string, Record<string, Token>> & { $extensions?: Record<string, { overrides?: Record<string, Record<string, unknown>> }> };
const load = (file: string) => JSON.parse(read(`tokens/${file}`)) as TokenFile;
/** Every token of a file, by name, whatever its group. */
function tokens(file: string): Map<string, Token> {
  const out = new Map<string, Token>();
  for (const [group, g] of Object.entries(load(file))) {
    if (group.startsWith('$') || typeof g !== 'object') continue;
    for (const [name, t] of Object.entries(g)) if (!name.startsWith('$')) out.set(name, t);
  }
  return out;
}
const sorted = (names: Iterable<string>) => [...names].sort();

type Entry = { name: string; group: 'theme' | 'accent' | 'look'; type: string; by: 'set' | 'computed'; words?: string[] };
const schema = JSON.parse(read('tokens/look.schema.json')) as { version: number; names: Entry[] };
const of = (group: Entry['group']) => schema.names.filter((n) => n.group === group).map((n) => n.name);
const accentFiles = fs.readdirSync(path.join(ROOT, 'tokens')).filter((f) => /^accent\..+\.tokens\.json$/.test(f));
const THEMES = ['theme.dark.tokens.json', 'theme.light.tokens.json'];

describe('the names a look may set are one frozen list', () => {
  it('is version 3, and names nothing twice', () => {
    expect(schema.version).toBe(3);
    const names = schema.names.map((n) => n.name);
    expect(new Set(names).size).toBe(names.length);
    for (const n of schema.names) expect(['theme', 'accent', 'look'], n.name).toContain(n.group);
  });

  it('says of each name whether a brand sets it or the engine works it out', () => {
    for (const n of schema.names) expect(['set', 'computed'], n.name).toContain(n.by);
    const set = schema.names.filter((n) => n.by === 'set');
    // Colours are given for each theme and everything else once.
    for (const n of set) expect(n.group, n.name).toBe(n.type === 'color' ? 'theme' : 'look');
    expect(set.length).toBe(87);
  });

  it('holds each form to its words', () => {
    const look = tokens('look.tokens.json');
    const forms = schema.names.filter((n) => n.words);
    expect(forms.map((n) => n.name)).toEqual(['shade', 'glow', 'tag', 'rules', 'density', 'scale', 'hold', 'shell', 'trend']);
    expect(forms.map((n) => look.get(n.name)!.$value)).toEqual(['soft', 'lit', 'quiet', 'lines', 'comfortable', 'even', 'cards', 'side', 'pen']);
    for (const n of forms) expect(n.words, n.name).toContain(look.get(n.name)!.$value);
  });

  it('holds exactly the names the theme files define, the same in both', () => {
    for (const file of THEMES) expect(sorted(tokens(file).keys()), file).toEqual(sorted(of('theme')));
  });

  it('holds exactly the names every accent file defines', () => {
    expect(accentFiles.length).toBeGreaterThan(0);
    for (const file of accentFiles) expect(sorted(tokens(file).keys()), file).toEqual(sorted(of('accent')));
  });

  it('holds exactly the names of look.tokens.json', () => {
    expect(sorted(tokens('look.tokens.json').keys())).toEqual(sorted(of('look')));
  });

  it('gives each name the type its token has in every home file', () => {
    const homes = { theme: THEMES, accent: accentFiles, look: ['look.tokens.json'] };
    for (const n of schema.names) for (const file of homes[n.group]) expect(tokens(file).get(n.name)?.$type, `${n.name} in ${file}`).toBe(n.type);
  });

  it('lets an accent file override only names on the list', () => {
    const listed = new Set(schema.names.map((n) => n.name));
    for (const file of accentFiles) {
      const overrides = load(file).$extensions?.['dev.zz.meridian']?.overrides ?? {};
      for (const [theme, o] of Object.entries(overrides)) for (const key of Object.keys(o)) expect(listed.has(key), `${file} ${theme} ${key}`).toBe(true);
    }
  });

  it('is defined by no hand-written stylesheet', () => {
    const listed = new Set(schema.names.map((n) => n.name));
    const styles = fs.readdirSync(path.join(ROOT, 'src/styles')).filter((f) => f.endsWith('.css') && f !== 'tokens.css' && f !== 'theme.css').map((f) => `src/styles/${f}`);
    for (const file of [...styles, 'app/globals.css']) {
      const css = read(file).replace(/\/\*[\s\S]*?\*\//g, '');
      const declared = [...css.matchAll(/(?:^|[;{\s])--([a-z0-9-]+)\s*:/g)].map((m) => m[1]!);
      expect(declared.filter((d) => listed.has(d)), file).toEqual([]);
    }
  });

  it('is all in the generated stylesheet', () => {
    const css = read('src/styles/tokens.css');
    for (const n of schema.names) expect(css.includes(`--${n.name}:`), n.name).toBe(true);
  });
});
