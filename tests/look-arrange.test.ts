import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..'), SHEETS = path.join(ROOT, 'src/styles/forms');
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
type Name = { name: string; words?: string[] };
const ARRANGE = (JSON.parse(read('tokens/look.schema.json')) as { names: Name[] }).names.filter((n) => ['shell', 'hold', 'scale', 'trend'].includes(n.name)) as Required<Name>[];
const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'look-arrange-')));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

/** What the generator writes for a look that chooses these words. */
function generated(words: Record<string, string>): { forms: string; look: string; tokens: string } {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'tokens'), path.join(dir, 'tokens'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'scripts')); fs.mkdirSync(path.join(dir, 'src/styles'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'scripts/tokens.ts'), path.join(dir, 'scripts/tokens.ts')); fs.writeFileSync(path.join(dir, 'package.json'), '{ "type": "module" }\n');
  const file = path.join(dir, 'tokens/look.tokens.json'), look = JSON.parse(fs.readFileSync(file, 'utf8')) as { form: Record<string, { $value: string }> };
  for (const [name, word] of Object.entries(words)) look.form[name]!.$value = word;
  fs.writeFileSync(file, JSON.stringify(look));
  execFileSync(process.execPath, [path.join(dir, 'scripts/tokens.ts')], { cwd: dir, stdio: 'pipe' });
  const of = (f: string) => fs.readFileSync(path.join(dir, 'src/styles', f), 'utf8');
  return { forms: of('forms.css'), look: of('look.ts'), tokens: of('tokens.css') };
}

describe('the words that arrange a page', () => {
  it("bring in nothing for Meridian's own look, which base.css draws", () => {
    expect(read('src/styles/forms.css')).not.toContain('@import');
  });
  it('bring in the chosen sheets alone, and say each word to the parts whose elements differ', () => {
    const { forms, look } = generated({ shell: 'top', hold: 'bands', scale: 'loud', trend: 'bars' });
    expect([...forms.matchAll(/@import "([^"]+)"/g)].map((m) => m[1])).toEqual(['./forms/shell-top.css', './forms/hold-bands.css', './forms/scale-loud.css', './forms/trend-bars.css']);
    for (const [name, word] of [['SHELL', 'top'], ['HOLD', 'bands'], ['SCALE', 'loud'], ['TREND', 'bars']]) expect(look).toMatch(new RegExp(`export const ${name}: [^=]+ = '${word}';`));
  });
  it('have a sheet for every word but the first, and no sheet that no word asks for', () => {
    const wanted = ARRANGE.flatMap((n) => n.words.slice(1).map((w) => `${n.name}-${w}.css`)), there = fs.readdirSync(SHEETS);
    expect(there).toEqual(expect.arrayContaining(wanted));
    const shared = there.filter((f) => !wanted.includes(f)), all = there.map((f) => fs.readFileSync(path.join(SHEETS, f), 'utf8')).join('\n');
    for (const f of shared) expect(all, f).toContain(`@import "./${f}"`);
  });
  it('refuse a word the list does not hold', () => {
    expect(() => generated({ hold: 'tiles' })).toThrow(/hold is "tiles", and is one of cards, open, bands, rows/);
  });
  it('address only parts that say so in their own markup', () => {
    const source = (fs.readdirSync(path.join(ROOT, 'src'), { recursive: true, encoding: 'utf8' })).filter((f) => f.endsWith('.tsx') && !f.endsWith('preview.tsx')).map((f) => read(`src/${f}`)).join('\n');
    const hooks = new Set(fs.readdirSync(SHEETS).flatMap((f) => [...fs.readFileSync(path.join(SHEETS, f), 'utf8').matchAll(/\[(data-[a-z-]+)/g)].map((m) => m[1]!)));
    expect([...hooks].filter((h) => !new RegExp(`${h}(?:[=\\s>/]|$)`, 'm').test(source))).toEqual([]);
  });
  it('leave an embed as it is: every rule stands inside the frame of the console', () => {
    // An embed is drawn in a host's frame, and has no shell around it.
    for (const f of fs.readdirSync(SHEETS)) {
      const css = fs.readFileSync(path.join(SHEETS, f), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/@import[^;]*;/g, '').trim();
      let depth = 0, tops = 0;
      for (const c of css) { if (c === '{' && depth++ === 0) tops++; if (c === '}') depth--; }
      expect([f, css.startsWith('[data-shell] {'), tops, depth]).toEqual([f, true, 1, 0]);
    }
    expect(read('src/components/base/shell/index.tsx').match(/data-shell /g)).toHaveLength(1);
  });
});
