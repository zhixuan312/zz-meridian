import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const bare = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
/** The custom properties a stylesheet declares. */
const declared = (css: string) => new Set([...bare(css).matchAll(/(?:^|[;{\s])--([a-z0-9-]+)\s*:/g)].map((m) => m[1]!));
/** Every token name a token file defines, whatever its group. */
const names = (file: string) => Object.entries(JSON.parse(read(`tokens/${file}`)) as Record<string, Record<string, unknown>>)
  .filter(([g]) => !g.startsWith('$')).flatMap(([, g]) => Object.keys(g).filter((k) => !k.startsWith('$')));

describe('the look reaches a page through generated files only', () => {
  it('the prototype layer is gone', () => {
    expect(fs.existsSync(path.join(ROOT, 'src/styles/v7.css'))).toBe(false);
  });

  it('app/globals.css defines no variant and imports no layer', () => {
    const globals = bare(read('app/globals.css'));
    expect(globals).not.toContain('@custom-variant');
    expect(globals).not.toContain('v7.css');
  });

  it('base.css defines the two pointer variants', () => {
    const base = read('src/styles/base.css');
    expect(base).toMatch(/^@custom-variant desk /m);
    expect(base).toMatch(/^@custom-variant touch /m);
  });

  it('no hand-written stylesheet defines a name the look owns', () => {
    const look = new Set([...names('theme.dark.tokens.json'), ...names('theme.light.tokens.json'), ...names('accent.meridian.tokens.json'), ...names('look.tokens.json')]);
    for (const file of ['src/styles/base.css', 'src/styles/motion.css', 'app/globals.css']) {
      const hits = [...declared(read(file))].filter((n) => look.has(n));
      expect(hits, file).toEqual([]);
    }
  });
});
