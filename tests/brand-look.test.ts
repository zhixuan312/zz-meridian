// @vitest-environment node
// `scripts/brand.ts --look <folder>`: a copy of the template wears a brand's folder, whole, the same bytes each time; a flag
// beside it wins; and a folder with a fault writes nothing.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { faceModule, shapeOf } from '../scripts/learn/wear.ts';
import { fill } from '../scripts/learn/rules.ts';
import { solve } from '../scripts/learn/solve.ts';
import { writeSystem, type BrandSystem, type Value, readList } from '../scripts/learn/system.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const made: string[] = [];
const folder = (name: string) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), `zz-look-${name}-`)); made.push(d); return d; };
afterAll(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

const WIDE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 30"><path d="M0 0h120v30H0z"/></svg>\n';
const SQUARE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>\n';
const given = (value: string | number): Value => ({ value, from: 'given' });
/** A finished folder: a warm paper, a green, square corners, a serif, and the brand's drawings. */
function brand(change: (s: BrandSystem) => void = () => {}): string {
  const at = folder('brand');
  const { system } = solve(fill({
    version: 1, names: readList().version, brand: 'Gadget', source: [{ kind: 'words', ref: 'a test', read: '2026-12-28' }],
    themes: { default: 'light', shown: ['light'], why: 'worked out from the light one' },
    light: { ground: given('#FBF7EF'), pigment: given('#0B6B4F'), accent: given('#0B6B4F') }, dark: {},
    both: { 'radius-control': given(2), 'radius-card': given(4), 'weight-title': given(700), tag: given('outlined') },
    face: { name: 'Gadget Serif', from: 'given', standIn: 'Source Serif 4' },
    assets: { logo: 'logo.svg', logoDark: 'logo-dark.svg', icon: 'icon.svg', iconGround: '#0B6B4F' },
  }));
  change(system);
  writeSystem(at, system);
  fs.writeFileSync(path.join(at, 'BRAND.md'), '# Gadget\n');
  for (const [name, text] of [['logo.svg', WIDE], ['logo-dark.svg', WIDE.replace('path', 'path fill="#fff"')], ['icon.svg', SQUARE]] as const) fs.writeFileSync(path.join(at, name), text);
  return at;
}
function project(): string {
  const at = folder('project');
  for (const d of ['scripts', 'src/lib', 'src/styles', 'src/data', 'tokens', 'public']) fs.cpSync(path.join(ROOT, d), path.join(at, d), { recursive: true });
  for (const f of ['src/app.config.ts', 'package.json']) fs.copyFileSync(path.join(ROOT, f), path.join(at, f));
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(at, 'node_modules'));
  return at;
}
const wear = (at: string, ...args: string[]) => new Promise<{ failed: boolean; out: string }>((done) => { execFile(process.execPath, ['scripts/brand.ts', '--existing', ...args], { cwd: at }, (e, stdout, stderr) => done({ failed: Boolean(e), out: `${stdout}${stderr}` })); });
/** Every file of a project that a look may write, by its bytes. */
const bytes = (at: string) => Object.fromEntries(['src/styles', 'src/app.config.ts', 'tokens', 'public'].flatMap((p) => {
  const full = path.join(at, p);
  return fs.statSync(full).isFile() ? [p] : fs.readdirSync(full, { recursive: true, encoding: 'utf8' }).map((f) => path.join(p, f)).filter((f) => fs.statSync(path.join(at, f)).isFile());
}).sort().map((f) => [f, fs.readFileSync(path.join(at, f)).toString('base64')]));
const json = (at: string, file: string) => JSON.parse(fs.readFileSync(path.join(at, file), 'utf8'));
const read = (at: string, file: string) => fs.readFileSync(path.join(at, file), 'utf8');

type Worn = { at: string; run: { failed: boolean; out: string } };
let worn: Worn & { first: Record<string, string>; second: Record<string, string> }, flagged: Worn, coloured: Worn, filed: Worn, several: Worn & { fonts: string[]; face: string }, older: Worn, faulty: Worn & { before: Record<string, string>; after: Record<string, string> };
beforeAll(async () => {
  const go = async (dir: string, ...args: string[]) => { const at = project(); return { at, run: await wear(at, '--look', dir, ...args) }; };
  const logo = path.join(folder('flag'), 'mine.svg'); fs.writeFileSync(logo, SQUARE);
  await Promise.all([
    (async () => { const dir = brand(), w = await go(dir), first = bytes(w.at); await wear(w.at, '--look', dir); worn = { ...w, first, second: bytes(w.at) }; })(),
    (async () => { flagged = await go(brand(), '--accent', 'azurite', '--logo', logo, '--theme', 'dark'); })(),
    (async () => {
      const dir = brand((s) => { s.face = { name: "Gadget's Own", from: 'given', files: [{ file: 'fonts/own.woff2', weights: [100, 900] }], licence: 'fonts/own.txt' }; });
      fs.mkdirSync(path.join(dir, 'fonts'));
      for (const [from, to] of [['Inter.woff2', 'own.woff2'], ['Inter-OFL.txt', 'own.txt']] as const) fs.copyFileSync(path.join(ROOT, 'scripts/learn/fonts', from), path.join(dir, 'fonts', to));
      filed = await go(dir);
    })(),
    (async () => {
      const dir = brand((s) => { s.face = { name: 'Gadget Four', from: 'read', kind: 'serif', files: [400, 500, 600, 700].map((w) => ({ file: `fonts/four-${w}.woff2`, weights: [w, w] })), licence: 'fonts/four.txt' }; });
      fs.mkdirSync(path.join(dir, 'fonts'));
      for (const [from, to] of [...[400, 500, 600, 700].map((w) => ['Inter.woff2', `four-${w}.woff2`]), ['Inter-OFL.txt', 'four.txt']]) fs.copyFileSync(path.join(ROOT, 'scripts/learn/fonts', from!), path.join(dir, 'fonts', to!));
      const w = await go(dir), fonts = fs.readdirSync(path.join(w.at, 'src/styles/fonts')).sort(), face = read(w.at, 'src/styles/face.ts');
      several = { at: w.at, fonts, face, run: w.run.failed ? w.run : await wear(w.at, '--look', brand()) };
    })(),
    (async () => { coloured = await go(brand(), '--hex', '#8A2BE2'); })(),
    (async () => {
      // A list that grew after this brand was made: the name it lacks has a rule.
      const at = project(), list = json(at, 'tokens/look.schema.json') as { version: number; names: { name: string; since?: number }[] };
      list.version += 1; list.names.find((n) => n.name === 'link')!.since = list.version;
      fs.writeFileSync(path.join(at, 'tokens/look.schema.json'), JSON.stringify(list));
      older = { at, run: await wear(at, '--look', brand((s) => { delete s.light.link; delete s.dark.link; })) };
    })(),
    (async () => { const at = project(), before = bytes(at), run = await wear(at, '--name', 'Never', '--look', brand((s) => { s.light.ink = { value: null, from: 'derived', why: 'nobody said' }; s.both['radius-card'] = { value: 'round', from: 'given' }; })); faulty = { at, run, before, after: bytes(at) }; })(),
  ]);
}, 120_000);

describe('a brand folder is worn', () => {
  it('writes its values as they are given, and the rest by rule', () => {
    expect(worn.run.out).toMatch(/contrast: \d+ pairs across every theme and accent, 0 failures/);
    const light = json(worn.at, 'tokens/theme.light.tokens.json'), look = json(worn.at, 'tokens/look.tokens.json');
    expect(light.surface.ground.$value.hex).toBe('#FBF7EF');
    expect(light.accent.pigment).toMatchObject({ $value: { hex: '#0B6B4F' } });
    expect(light.accent.pigment.$extensions).toBeUndefined();
    expect(look.radius['radius-control'].$value).toEqual({ value: 2, unit: 'px' });
    expect(look.radius['radius-sm'].$value).toEqual({ value: 0, unit: 'px' });
    expect(look.type['weight-title'].$value).toBe(700);
    expect(look.type['font-sans'].$value).toEqual(['Source Serif 4', 'ui-serif', 'Georgia', 'Times New Roman', 'serif']);
    const css = read(worn.at, 'src/styles/tokens.css');
    expect(css).toContain('--ground:#FBF7EF;');
    expect(css).toContain('--tag-line:1px;');
    expect(css).not.toMatch(/data-accent="(?:meridian|azurite|ink)"/);
  });

  it('has one accent, its own', () => {
    expect(Object.keys(json(worn.at, 'tokens/zz-meridian.resolver.json').modifiers.accent.contexts)).toEqual(['brand']);
    expect(fs.readdirSync(path.join(worn.at, 'tokens')).filter((f) => f.startsWith('accent.'))).toEqual(['accent.brand.tokens.json']);
    expect(read(worn.at, 'src/app.config.ts')).toContain("accent: 'brand' as const");
  });

  it('loads its typeface, with the licence beside it, and no other', () => {
    expect(fs.readdirSync(path.join(worn.at, 'src/styles/fonts')).sort()).toEqual(['SourceSerif4-OFL.txt', 'SourceSerif4.woff2']);
    const face = read(worn.at, 'src/styles/face.ts');
    expect(face).toContain("src: './fonts/SourceSerif4.woff2', weight: '200 900', variable: '--font-face-sans'");
    expect(face).toContain('fonts/SourceSerif4-OFL.txt');
    // Prose runs narrower in it than in Sora, and charts are told so.
    expect(json(worn.at, 'tokens/look.tokens.json').type['face-width'].$value).toBeLessThan(0.95);
  });

  it('loads a typeface that was given as a file, and reads from it how wide it runs', () => {
    expect(filed.run.failed, filed.run.out).toBe(false);
    expect(fs.readdirSync(path.join(filed.at, 'src/styles/fonts')).sort()).toEqual(['own.txt', 'own.woff2']);
    expect(read(filed.at, 'src/styles/face.ts')).toContain("src: './fonts/own.woff2', weight: '100 900'");
    const { type } = json(filed.at, 'tokens/look.tokens.json');
    expect(type['font-sans'].$value[0]).toBe('Gadgets Own');
    // Inter beside Sora, as Chrome measures the two at 400: 0.495 of an em to 0.516.
    expect(type['face-width'].$value).toBeCloseTo(0.96, 2);
  });

  it('loads a typeface of four files, and leaves none of them behind when the next look is worn', () => {
    expect(several.run.failed, several.run.out).toBe(false);
    expect(several.fonts).toEqual(['four-400.woff2', 'four-500.woff2', 'four-600.woff2', 'four-700.woff2', 'four.txt']);
    expect(several.face.match(/\{ path: '\.\/fonts\/four-(\d00)\.woff2', weight: '\1', style: 'normal' \}/g)).toHaveLength(4);
    expect(fs.readdirSync(path.join(several.at, 'src/styles/fonts')).sort()).toEqual(['SourceSerif4-OFL.txt', 'SourceSerif4.woff2']);
  });

  it('brings its drawings and starts in its theme', () => {
    const config = read(worn.at, 'src/app.config.ts');
    for (const line of ["theme: 'light'", "logo: '/logo.svg'", "logoDark: '/logo-dark.svg'", "icon: '/app-icon.svg'", "iconGround: '#0B6B4F'"]) expect(config).toContain(`\n  ${line},`);
    expect(read(worn.at, 'public/logo.svg')).toBe(WIDE);
    expect(read(worn.at, 'public/app-icon.svg')).toBe(SQUARE);
    const look = read(worn.at, 'src/styles/look.ts');
    expect(look).toContain('BRAND: string = "Gadget"');
    expect(look).toContain('WORDMARK: number = 4;');
  });

  it('writes the same bytes the second time', () => { expect(worn.second).toEqual(worn.first); });

  it('can still be told what only a release holds', async () => {
    const run = await wear(worn.at, '--look', 'ours');
    expect(run.failed).toBe(true);
    expect(run.out).toContain('this project wears Gadget');
  });
});

describe('a flag beside a look', () => {
  it('wins for what it names, and nothing else', () => {
    expect(flagged.run.failed, flagged.run.out).toBe(false);
    expect(Object.keys(json(flagged.at, 'tokens/zz-meridian.resolver.json').modifiers.accent.contexts)).toEqual(['azurite']);
    const light = json(flagged.at, 'tokens/theme.light.tokens.json'), config = read(flagged.at, 'src/app.config.ts');
    expect(light.accent.accent.$extensions['dev.zz.meridian'].css).toContain('var(--accent-h)');
    expect(light.surface.ground.$value.hex).toBe('#FBF7EF');
    expect(read(flagged.at, 'public/logo.svg')).toBe(SQUARE);
    // The brand's other drawing is of its own logo, which this product does not show.
    expect(config).not.toMatch(/^ {2}logoDark: /m);
    expect(fs.existsSync(path.join(flagged.at, 'public/logo-dark.svg'))).toBe(false);
    expect(config).toContain("theme: 'dark'");
    expect(read(flagged.at, 'src/styles/look.ts')).toContain('WORDMARK: number = 0;');
  });
  it('may be a colour, solved on the brand\'s papers', () => {
    expect(coloured.run.failed, coloured.run.out).toBe(false);
    expect(json(coloured.at, 'tokens/accent.brand.tokens.json').$extensions['dev.zz.meridian'].overrides.light.pigment).toBe('#8A2BE2');
    expect(json(coloured.at, 'tokens/theme.light.tokens.json').surface.ground.$value.hex).toBe('#FBF7EF');
  });
});

describe('a folder that is not the list\'s', () => {
  it('is filled by rule where it is older, and says which names', () => {
    expect(older.run.failed, older.run.out).toBe(false);
    expect(older.run.out).toMatch(/filled by rule, .*: link$/m);
    expect(json(older.at, 'tokens/theme.light.tokens.json').ink.link.$value.hex).toMatch(/^#[0-9A-F]{6}$/);
  });
  it('is refused where it has a fault, by name, before anything is written', () => {
    expect(faulty.run.failed).toBe(true);
    expect(faulty.run.out).toMatch(/light ink: is unset/);
    expect(faulty.run.out).toMatch(/radius-card: is not a length/);
    expect(faulty.after).toEqual(faulty.before);
  });
});

describe('Meridian\'s own', () => {
  it('has the face module the command writes', () => {
    expect(read(ROOT, 'src/styles/face.ts')).toBe(faceModule({ name: 'Sora', files: [{ name: 'Sora-Variable.woff2', weights: [100, 800] }], licence: 'fonts/LICENSE.txt' }));
  });
  it('is what `ours` leaves as it is', async () => {
    const at = project(), before = bytes(at), run = await wear(at, '--look', 'ours');
    expect(run.failed, run.out).toBe(false);
    expect(bytes(at)).toEqual(before);
  });
  it('reads a drawing\'s shape from its box, then from its sides', () => {
    expect(shapeOf(WIDE)).toBe(4);
    expect(shapeOf('<svg width="40px" height="20"/>')).toBe(2);
    expect(shapeOf('<svg/>')).toBeNull();
  });
});

describe('what cannot read a stylesheet', () => {
  it('takes the ground in any form a token file holds', async () => {
    const { tokenHex } = await import('../src/lib/ground.ts');
    expect(tokenHex({ colorSpace: 'srgb', components: [1, 0, 0], hex: '#FF0000' })).toBe('#FF0000');
    expect(tokenHex('oklch(1 0 0)')).toBe('#FFFFFF');
    expect(tokenHex('#abc')).toBe('#AABBCC');
    expect(tokenHex('{palette.neutral.100}')).toBe('#FFFFFF');
    expect(tokenHex('{palette.none.1}')).toBeNull();
    expect(tokenHex(4)).toBeNull();
  });
  it('offers no accent but the brand\'s, and applies none that was stored before', async () => {
    vi.resetModules();
    vi.doMock('@/styles/look', async (original) => ({ ...(await original<object>()), BRAND: 'Gadget' }));
    vi.doMock('@/app.config', async (original) => { const real = await original<typeof import('../src/app.config.ts')>(); return { ...real, app: { ...real.app, accent: 'brand' } }; });
    const { ACCENTS, PREPAINT } = await import('../src/lib/preferences.ts');
    expect(ACCENTS).toEqual(['brand']);
    expect(PREPAINT).not.toContain('data-accent');
    expect(PREPAINT).toContain('data-density');
    vi.doUnmock('@/styles/look'); vi.doUnmock('@/app.config'); vi.resetModules();
    expect((await import('../src/lib/preferences.ts')).PREPAINT).toContain('data-accent');
  });
});
