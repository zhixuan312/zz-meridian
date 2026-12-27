// @vitest-environment node
// `learn`: a brand from its material to a folder (scripts/learn/index.ts), and the command line around it (cli/src/learn.ts).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Evidence } from '../scripts/learn/evidence.ts';
import { main, nameFrom } from '../scripts/learn/index.ts';
import { checkSystem, faultLines, readSystem, TO_WRITE, writeSystem, type Value } from '../scripts/learn/system.ts';
import { brandFolder, bytesIn, packageCopy, said } from './cli-package-copy.ts';
import { picture, pptx } from './fixtures/learn/make.ts';
import { noSandbox, serveSite } from './fixtures/learn/serve.ts';

// The fixture site is on this computer, which a real address may not be; and no typeface is asked of a registry here.
vi.mock('../scripts/learn/read-site.ts', async (load) => { const real = await load<typeof import('../scripts/learn/read-site.ts')>(); return { ...real, readSite: (a: string, o: object) => real.readSite(a, { ...o, local: true, more: 0 } as never) }; });
vi.mock('../scripts/learn/open-face.ts', () => ({ openFaceFor: async () => ({ face: null, said: 'No typeface was looked for.' }), keepOpenFace: () => {} }));

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'learn-command-')));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));
const file = (name: string, body: Buffer | string) => { const at = path.join(root, name); fs.writeFileSync(at, body); return at; };
let printed = '';
beforeEach(() => { printed = ''; vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => { printed += `${a.join(' ')}\n`; }); return () => vi.restoreAllMocks(); });
const learn = async (...args: string[]) => { printed = ''; const code = await main(args); return { code, out: printed }; };
const json = (at: string) => readSystem(at).system!;

describe('the name of a brand nobody named', () => {
  it.each([['https://stripe.com/', 'Stripe'], ['https://www.singpass.gov.sg/main', 'Singpass'], ['https://linear.app/x', 'Linear'], ['https://docs.acme.co.uk/', 'Acme']])('is read from %s', (ref, name) => { expect(nameFrom({ ref, what: 'site' })).toBe(name); });
  it('is read from a file', () => { expect(nameFrom({ ref: '/a/Acme-brand_guide.pdf', what: 'pdf' })).toBe('Acme brand guide'); });
});

describe('what is refused before anything is read or written', () => {
  const out = path.join(root, 'refused'), svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`;
  it.each<[string, () => string[], RegExp]>([
    ['no folder', () => ['a.example'], /--out names the folder/],
    ['nothing to read', () => ['--out', out], /name an address or a file/],
    ['a file that is not there', () => ['guide.pdf', '--out', out], /is neither a file here nor an address|could be read/],
    ['a kind it cannot read', () => [file('a.key', 'x'), '--out', out], /cannot be read: give/],
    ['a drawing among the files', () => [file('a.svg', svg('')), '--out', out], /give a logo with --logo/],
    ['a logo that runs something', () => [file('a.pptx', pptx()), '--out', out, '--logo', file('bad.svg', svg('<script>1</script>'))], /--logo .* holds a <script>/],
    ['a font that is none', () => [file('b.pptx', pptx()), '--out', out, '--font', `Acme=${file('a.woff2', 'x')}@400`], /cannot be read as a font/],
    ['a font with no weights', () => [file('c.pptx', pptx()), '--out', out, '--font', 'Acme=a.woff2'], /write it as/],
    ['a flag it does not know', () => [file('d.pptx', pptx()), '--out', out, '--colour', 'red'], /Unknown option/],
  ])('%s', async (_, args, why) => { await expect(main(args())).rejects.toThrow(why); expect(fs.existsSync(out)).toBe(false); });
  it('a folder that holds something else', async () => {
    const home = path.join(root, 'documents'); fs.mkdirSync(home); fs.writeFileSync(path.join(home, 'letter.txt'), 'dear');
    await expect(main([file('e.pptx', pptx()), '--out', home])).rejects.toThrow(/holds other files and no brand/);
    expect(fs.readdirSync(home)).toEqual(['letter.txt']);
  });
});

describe('a folder that is learned into again', () => {
  const at = path.join(root, 'again'), quietly = async (...args: string[]) => { const log = vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => { printed += `${a.join(' ')}\n`; }); printed = ''; try { return await main(args); } finally { log.mockRestore(); } };
  const deck = (folder: string) => { fs.mkdirSync(path.join(root, folder), { recursive: true }); return file(`${folder}/deck.pptx`, pptx()); };
  it('keeps the files somebody put beside its typeface, and reads two files of one name as two', async () => {
    const both = [deck('one'), deck('two')];
    expect(await quietly(...both, '--out', at)).toBe(0);
    fs.mkdirSync(path.join(at, 'fonts'), { recursive: true }); fs.writeFileSync(path.join(at, 'fonts/Licensed.woff2'), 'paid for');
    expect(await quietly(...both, '--out', at)).toBe(0);
    expect(fs.readFileSync(path.join(at, 'fonts/Licensed.woff2'), 'utf8')).toBe('paid for');
    expect(fs.readdirSync(path.join(at, 'evidence')).filter((f) => f.endsWith('.json')).sort()).toEqual(['deck-2.json', 'deck.json']);
    expect(printed.split('in place of the earlier reading of that name').length - 1).toBe(2);
  }, 60_000);
  it('is no folder of somebody else’s that happens to hold evidence', async () => {
    const court = path.join(root, 'court'); fs.mkdirSync(path.join(court, 'evidence'), { recursive: true }); fs.mkdirSync(path.join(court, 'fonts'));
    fs.writeFileSync(path.join(court, 'evidence/exhibit.txt'), 'a'); fs.writeFileSync(path.join(court, 'fonts/precious.txt'), 'b');
    await expect(main([deck('three'), '--out', court])).rejects.toThrow(/holds other files and no brand/);
    expect(fs.readFileSync(path.join(court, 'fonts/precious.txt'), 'utf8')).toBe('b');
  });
});

describe('a website and a PowerPoint file, read at once', () => {
  const at = path.join(root, 'acme');
  let first = '', refused = '', url = '', before: ReturnType<typeof json>;
  beforeAll(async () => {
    const served = await serveSite(), log = vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => { first += `${a.join(' ')}\n`; });
    url = served.url;
    try { expect(await main([served.url, file('deck.pptx', pptx()), '--out', at, '--brand', 'Acme'])).toBe(0); before = json(at); } catch (e) { if (!noSandbox(e)) throw e; refused = `not run: ${(e as Error).message}`; } finally { served.close(); log.mockRestore(); }
  }, 50_000);
  const read = (name: string, run: () => void | Promise<void>, ms?: number) => it(name, async (context) => { if (refused) context.skip(refused); await run(); }, ms);

  read('leaves the values, the outline, a reading of each source and the page', () => {
    expect(fs.readdirSync(at).sort()).toEqual(['BRAND.md', 'brand.json', 'evidence']);
    const kept = fs.readdirSync(path.join(at, 'evidence'));
    expect(kept).toEqual(expect.arrayContaining(['127-0-0-1.json', 'deck.json', 'brand.html', 'outline.md']));
    expect(kept.filter((f) => !/\.(json|png|html|md)$/.test(f))).toEqual([]);
    expect(before.source.map((s) => s.kind).sort()).toEqual(['pptx', 'site']);
    expect([...before.themes.shown].sort()).toEqual(['dark', 'light']);
    // Only the outline is left for somebody to finish.
    expect(checkSystem(at).faults.map((f) => f.name)).toEqual(['BRAND.md']);
  });
  read('answers the five questions of BRAND.md, and marks what is left', () => {
    const words = fs.readFileSync(path.join(at, 'BRAND.md'), 'utf8');
    expect([...words.matchAll(/^## (.*)$/gm)].map((m) => m[1])).toEqual(['The main colour', 'How much of it a page carries', 'Type', 'Corners and lines', 'What was not in the material']);
    expect(words).toContain(`\`${before.light.pigment!.value}\``);
    expect(words.split(TO_WRITE).length).toBeGreaterThan(2);
  });
  read('says what was read, what was moved, what to look at and what comes next', () => {
    for (const part of ['Acme: 2 sources, ', '\nRead\n', '\nWritten\n', '\nLook at\n', '\nNext\n', 'brand.html', TO_WRITE]) expect(first).toContain(part);
    for (const [name, v] of Object.entries(before.light)) if (v.stated) expect(first, name).toContain(`${v.stated} to ${v.value}`);
  });
  read('keeps what was chosen and what was written when it is asked again, and works the rest out anew', async () => {
    const chosen: Value = { value: '#7A1FA2', from: 'chosen', why: 'the button of its console', seen: { file: before.light.pigment!.seen!.file } }, next = structuredClone(before);
    next.light.pigment = chosen; writeSystem(at, next); fs.writeFileSync(path.join(at, 'BRAND.md'), '# Acme\n\nWritten by hand.\n');
    const { code, out } = await learn('--out', at), now = json(at);
    expect(code).toBe(0);
    expect(now.light.pigment).toEqual(chosen);
    expect(now.light['pigment-hover']!.value).not.toBe(before.light['pigment-hover']!.value);
    expect(out).toMatch(/Kept, since it was given or chosen before\n {2}light pigment\n/);
    expect([fs.readFileSync(path.join(at, 'BRAND.md'), 'utf8'), out.includes('as you wrote it')]).toEqual(['# Acme\n\nWritten by hand.\n', true]);
    expect(now.source).toEqual(before.source);
    expect(checkSystem(at).faults).toEqual([]);
    // Its own reading takes the place of the earlier one, and nothing is read twice.
    expect(fs.readdirSync(path.join(at, 'evidence')).filter((f) => f.endsWith('.json'))).toHaveLength(2);
    expect(url).toContain('127.0.0.1');
  }, 30_000);
});

describe('a picture alone', () => {
  it('leaves each name it cannot decide as a clear choice, and fills the rest once they are made', async (context) => {
    const at = path.join(root, 'picture');
    let one: { code: number; out: string };
    try { one = await learn(file('Screen.png', picture()), '--product', file('console.png', picture()), '--out', at); } catch (e) { if (noSandbox(e)) context.skip((e as Error).message); throw e; }
    expect(one.out).toMatch(/To choose: the check refuses the brand until each is set in brand\.json\n {2}Page, light theme: the paper under everything {3}\["light"\."ground"\]/);
    expect(one.out).toMatch(/more values wait for these/);
    const lines = [...one.out.matchAll(/write: "([\w-]+)": (\{.*\})/g)].map((m) => [m[1]!, JSON.parse(m[2]!) as Value] as const);
    // Where the navigation stands is worth a look and holds nothing up: the two colours are what the check waits for.
    expect(lines.map(([n]) => n)).toEqual(['ground', 'pigment', 'shell']);
    expect(faultLines(checkSystem(at).faults).join('\n')).toMatch(/light ground: is unset/);
    // The line it prints is a value the folder takes as it is.
    const system = json(at); for (const [n, v] of lines) (n === 'shell' ? system.both : system.light)[n] = v;
    writeSystem(at, system); fs.writeFileSync(path.join(at, 'BRAND.md'), '# Screen\n');
    const two = await learn('--out', at);
    expect(two.out).not.toContain('To choose');
    expect(checkSystem(at).faults).toEqual([]);
    const product = JSON.parse(fs.readFileSync(path.join(at, 'evidence/console.json'), 'utf8')) as { as: string; evidence: Evidence };
    expect([product.as, two.out.indexOf('console.png') < two.out.indexOf('screen.png')]).toEqual(['product', true]);
  }, 40_000);
});

describe('with no Chrome', () => {
  const run = (...args: string[]) => said(process.execPath, ['scripts/learn/index.ts', ...args], process.cwd(), { ...process.env, CHROME: '/does/not/exist', npm_config_offline: 'true' });
  it('says that it cannot read an address, and writes nothing', async () => {
    const at = path.join(root, 'blind'), { code, out } = await run('https://a.example.com', '--out', at);
    expect([code, fs.existsSync(at)]).toEqual([1, false]);
    expect(out).toMatch(/nothing could be read, and nothing was written/);
  }, 20_000);
});

describe('the command line', () => {
  // A temporary folder of its own: other runs on this computer use the shared one.
  const temp = path.join(root, 'temp');
  let cli = '', home = '';
  const run = (...args: string[]) => said(process.execPath, [cli, 'learn', ...args], root, { ...process.env, MERIDIAN_HOME: home, TMPDIR: temp });
  beforeAll(() => { fs.mkdirSync(temp); const pkg = packageCopy(path.join(root, 'npx'), '1.10.0'); fs.cpSync('cli/specimen', path.join(pkg, 'specimen'), { recursive: true }); cli = path.join(pkg, 'dist/cli.js'); home = path.join(root, 'home'); }, 40_000);

  it('names its commands, and what each needs', async () => {
    const [help, bare, folder, name] = await Promise.all([run('--help'), run(), run('check', 'nowhere'), run('use')]);
    expect(help.code).toBe(0);
    for (const c of ['check <folder>', 'show <folder>', 'use <folder>', 'list', '--product']) expect(help.out).toContain(c);
    expect([bare.code, folder.code, name.code]).toEqual([1, 1, 1]);
    expect([folder.out, name.out]).toEqual([expect.stringContaining('nowhere is not a folder here'), expect.stringContaining('use needs the folder of a brand')]);
  }, 20_000);
  it('refuses to keep an unfinished brand, keeps a finished one, and makes it the default', async () => {
    const good = path.join(root, 'gadget'), bad = path.join(root, 'half');
    for (const at of [good, bad]) { fs.mkdirSync(at); brandFolder(at, at === bad ? (s) => { s.light.ground = { value: null, from: 'chosen', why: 'nobody chose' }; } : undefined); }
    const [none, half, checked] = await Promise.all([run('list'), run('use', bad), run('check', good)]);
    expect(none).toMatchObject({ code: 0, out: expect.stringContaining('No brand is kept on this computer') });
    expect([half.code, half.out.includes('light ground: is unset: nobody chose'), half.out.includes('was not kept'), fs.existsSync(path.join(home, 'brands'))]).toEqual([1, true, true, false]);
    expect([checked.code, checked.out.trim()]).toEqual([0, 'no fault']);
    const use = await run('use', 'gadget'), again = await run('use', 'gadget', '--as', 'gadget-two'), list = await run('list');
    expect([use.code, again.code]).toEqual([0, 0]);
    expect(use.out).toContain('Gadget is kept as gadget, in ');
    expect(list.out.trim().split('\n').map((l) => [l.split(/\s+/)[0], l.includes('a new dashboard wears it')])).toEqual([['gadget', false], ['gadget-two', true]]);
    const plainly = (at: string) => Object.keys(bytesIn(at)).filter((f) => !f.startsWith('.'));
    expect(plainly(path.join(home, 'brands/gadget'))).toEqual(plainly(good));
    expect((await run('use', 'gadget', '--as', 'ours')).out).toMatch(/choose another name/);
    // A name with no letter a to z is asked for: under one name, the second such brand took the place of the first.
    const far = path.join(root, 'far'); fs.mkdirSync(far); brandFolder(far, (s) => { s.brand = '\u661f\u5df4\u514b'; });
    const asked = await run('use', 'far'), told = await run('use', 'far', '--as', 'coffee');
    expect([asked.code, told.code]).toEqual([1, 0]);
    expect(asked.out).toContain('--as');
  }, 40_000);
  it('learns and draws from where npx keeps it, with nothing left behind', async (context) => {
    const at = path.join(root, 'deck'), sora = path.resolve('src/styles/fonts/Sora-Variable.woff2');
    const r = await run(file('Deck.pptx', pptx()), '--out', 'deck', '--font', `Acme Sans=${sora}@100-800`);
    if (/sandbox/i.test(r.out) && process.platform === 'linux') context.skip(r.out);
    expect(r).toMatchObject({ code: 0, out: expect.stringContaining('npx zz-meridian@1.10.0 learn check deck') });
    expect(json(at).face).toMatchObject({ name: 'Acme Sans', from: 'given', files: [{ file: 'fonts/AcmeSans-100-800.woff2', weights: [100, 800] }] });
    const show = await run('show', 'deck', '--out', 'deck.html');
    expect(show).toMatchObject({ code: 0, out: expect.stringMatching(/^deck\.html {3}[\d.]+ MB\. Open it in a browser/) });
    expect(fs.readFileSync(path.join(root, 'deck.html'), 'utf8')).toContain('No picture of the brand');
    // Chrome's own profile is taken away by a shell that outlives the run; the folders of ours go with it.
    expect(fs.readdirSync(temp).filter((f) => /^(?:zz-meridian-tool|meridian-show)-/.test(f))).toEqual([]);
  }, 40_000);
  it('is in the help of the whole command line', () => { expect(execFileSync(process.execPath, [cli, '--help'], { encoding: 'utf8' })).toContain('learn <address or file>'); });
});
