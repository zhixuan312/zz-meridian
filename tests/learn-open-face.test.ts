// @vitest-environment node
// The brand's own typeface, found by its name in a registry served here: what is taken, and all that is refused. The real
// registry is never asked.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http, { type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Evidence, Face } from '../scripts/learn/evidence.ts';
import { emptyEvidence } from '../scripts/learn/evidence.ts';
import { chooseFace, drawnAs, drawnUnder } from '../scripts/learn/faces.ts';
import { findOpenFace, keepOpenFace, openFaceFor, slugsOf } from '../scripts/learn/open-face.ts';
import { checkSystem, faultLines, writeSystem } from '../scripts/learn/system.ts';
import { designSystem } from '../scripts/learn/values.ts';
import { faceModule } from '../scripts/learn/wear.ts';
import { fontWeights, evenDigits } from '../scripts/lib/font-width.ts';

const FONTS = path.resolve(import.meta.dirname, '../scripts/learn/fonts');
const inter = fs.readFileSync(path.join(FONTS, 'Inter.woff2')), figtree = fs.readFileSync(path.join(FONTS, 'Figtree.woff2'));
const TERMS = Buffer.from('Copyright 2020 The Halyard Project Authors\n\nSIL Open Font License, Version 1.1.\n');

type Entry = [name: string, bytes: Buffer, kind?: string];
function tar(entries: Entry[]): Buffer {
  return Buffer.concat([...entries.flatMap(([name, bytes, kind = '0']) => {
    const head = Buffer.alloc(512);
    head.write(name, 0, 100, 'latin1'); head.write('0000644\0', 100); head.write(`${bytes.length.toString(8).padStart(11, '0')}\0`, 124); head.write('        ', 148); head.write(kind, 156); head.write('ustar\x0000', 257, 'latin1');
    head.write(`${head.reduce((n, b) => n + b, 0).toString(8).padStart(6, '0')}\0 `, 148);
    return [head, bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512)];
  }), Buffer.alloc(1024)]);
}
const pack = (...entries: Entry[]) => zlib.gzipSync(tar(entries));
const fixed = (slug: string, weights: number[], bytes = figtree): Entry[] => weights.map((w) => [`package/files/${slug}-latin-${w}-normal.woff2`, bytes]);
const terms: Entry = ['package/LICENSE', TERMS];

type Published = { tgz: Buffer; about?: Record<string, unknown>; dist?: Record<string, unknown>; send?: (res: ServerResponse) => void; sendAbout?: (res: ServerResponse) => void };
const shelf = new Map<string, Published>(), asked: string[] = [];
let registry = '';
const server = http.createServer((req, res) => {
  asked.push(req.url!);
  const [, id, file] = /^\/(@fontsource(?:-variable)?(?:\/|%2f)[^/]+)\/(.+)$/.exec(req.url!) ?? [], it = shelf.get(String(id).replace('%2f', '/'));
  if (!it) { res.writeHead(404).end('"Not Found"'); return; }
  if (file !== 'latest') { if (it.send) it.send(res); else res.end(it.tgz); return; }
  if (it.sendAbout) { it.sendAbout(res); return; }
  const name = id!.replace('%2f', '/');
  res.end(JSON.stringify({ name, version: '6.0.0', license: 'OFL-1.1', ...it.about, dist: { integrity: `sha512-${createHash('sha512').update(it.tgz).digest('base64')}`, unpackedSize: 100_000, tarball: 'http://127.0.0.1:1/elsewhere.tgz', ...it.dist } }));
});
const made = fs.mkdtempSync(path.join(os.tmpdir(), 'open-face-'));
beforeAll(async () => { await new Promise<void>((done) => server.listen(0, '127.0.0.1', done)); registry = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(async () => { server.closeAllConnections(); await new Promise((done) => server.close(done)); fs.rmSync(made, { recursive: true, force: true }); });
beforeEach(() => { shelf.clear(); asked.length = 0; });
const find = (name: string, ms = 5000) => findOpenFace(name, { registry, ms });
const put = (id: string, entries: Entry[], more: Omit<Published, 'tgz'> = {}) => shelf.set(id, { tgz: pack(...entries), ...more });

describe('an open typeface', () => {
  it('that varies is one file, with the weights it says it holds, and its licence', async () => {
    put('@fontsource-variable/halyard-sans', [['package/package.json', Buffer.from('{}')], ['package/files/halyard-sans-latin-wght-italic.woff2', figtree], ['package/files/halyard-sans-latin-wght-normal.woff2', inter], terms]);
    const { face, said } = await find('Halyard Sans Variable');
    expect(face).toMatchObject({ name: 'Halyard Sans Variable', source: '@fontsource-variable/halyard-sans 6.0.0', licence: { name: 'halyard-sans-LICENSE.txt', id: 'OFL-1.1', bytes: TERMS } });
    expect(face!.files).toEqual([{ name: 'halyard-sans.woff2', weights: [100, 900], bytes: inter }]);
    expect(said).toBe('Halyard Sans Variable is an open typeface (OFL-1.1), so its own files are used, from @fontsource-variable/halyard-sans 6.0.0.');
    // Only the name is asked for, and the address is made here, whatever the registry's answer says.
    expect(asked).toEqual(['/@fontsource-variable%2fhalyard-sans/latest', '/@fontsource-variable/halyard-sans/-/halyard-sans-6.0.0.tgz']);
  });
  it('that does not is one file for each weight a page needs', async () => {
    put('@fontsource/halyard', [...fixed('halyard', [100, 400, 500, 600, 700, 900]), ['package/files/halyard-latin-400-italic.woff2', inter], ['package/files/halyard-latin-ext-400-normal.woff2', inter], terms], { about: { license: 'Apache-2.0' } });
    const { face } = await find('Halyard');
    expect(face!.files.map((f) => [f.name, f.weights])).toEqual([400, 500, 600, 700].map((w) => [`halyard-${w}.woff2`, [w, w]]));
    expect(face!.files.every((f) => f.bytes.equals(figtree))).toBe(true);
  });
  it('is known by its words however they are joined, and by no other name', () => {
    expect(['Inter Variable', 'sohne-var', 'Söhne', 'IBM Plex Sans', 'IBMPlexSans', 'DM_Sans', 'OpenSans', 'Source Sans 3', 'Varela'].map(slugsOf)).toEqual([['inter'], ['sohne'], ['sohne'], ['ibm-plex-sans'], ['ibmplexsans', 'ibm-plex-sans'], ['dm-sans'], ['opensans', 'open-sans'], ['source-sans-3'], ['varela']]);
  });
});

describe('what is not taken, and what is said', () => {
  const refused = async (name: string, why: RegExp, ms?: number) => { const r = await find(name, ms); expect(r.face).toBeNull(); expect(r.said).toMatch(why); expect(r.said).toMatch(/: the nearest of the typefaces we hold stands in for it\.$/); };
  it('a name nobody publishes', () => refused('sohne-var', /^sohne-var is not among the open typefaces/));
  it('a file that is not the one the registry describes', async () => { put('@fontsource/halyard', [...fixed('halyard', [400, 700]), terms], { dist: { integrity: `sha512-${createHash('sha512').update('another').digest('base64')}` } }); await refused('Halyard', /the registry's own sum/); });
  it('a file with no sum, or an old one', async () => { put('@fontsource/halyard', [...fixed('halyard', [400, 700]), terms], { dist: { integrity: 'sha1-AAAA' } }); await refused('Halyard', /no sum to check it by/); expect(asked).not.toContain('/@fontsource/halyard/-/halyard-6.0.0.tgz'); });
  it.each(['UNLICENSED', 'SEE LICENSE IN LICENSE', 'OFL-1.1 OR Proprietary', undefined])('a licence of another kind: %s', async (license) => { put('@fontsource/halyard', [...fixed('halyard', [400, 700]), terms], { about: { license } }); await refused('Halyard', /its licence is not one/); });
  it('a package with no licence in it', async () => { put('@fontsource/halyard', fixed('halyard', [400, 700])); await refused('Halyard', /its licence is not in it/); });
  it('a version that would be an address', async () => { put('@fontsource/halyard', [...fixed('halyard', [400, 700]), terms], { about: { version: '../../x' } }); await refused('Halyard', /which version/); expect(asked).toHaveLength(2); });
  it('one weight only, or no bold one', async () => { for (const w of [[400], [400, 500], [700]]) { put('@fontsource/halyard', [...fixed('halyard', w), terms]); await refused('Halyard', /both a plain and a bold weight/); } });
  it('a file that is not a font', async () => {
    put('@fontsource/halyard', [...fixed('halyard', [400, 700], Buffer.from('<html>')), terms]); await refused('Halyard', /not a font this reads/);
    put('@fontsource/halyard', [...fixed('halyard', [400, 700], Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(400, 7)])), terms]); await refused('Halyard', /not a font this reads/);
  });
  it('more than a typeface needs to be', async () => {
    put('@fontsource/halyard', [...fixed('halyard', [400, 700]), terms], { dist: { unpackedSize: 58_747_876 } }); await refused('Halyard', /larger than/);
    expect(asked).not.toContain('/@fontsource/halyard/-/halyard-6.0.0.tgz');
    // A small file that unpacks to a large one.
    shelf.set('@fontsource/halyard', { tgz: zlib.gzipSync(Buffer.alloc(40 * 1024 * 1024)) }); await refused('Halyard', /archive cannot be read/);
  });

  it('entries that lead out of the archive, are links, or come twice', async () => {
    const mine = fixed('halyard', [400, 700]), [plain, bold] = mine as [Entry, Entry];
    put('@fontsource/halyard', [['../../../../evil.woff2', inter], ['/etc/evil', inter], ['package/files/../../evil', inter], ...mine, terms]);
    const { face } = await find('Halyard'), to = path.join(made, 'deep/brand');
    keepOpenFace(to, face!);
    expect(fs.readdirSync(made, { recursive: true, encoding: 'utf8' }).filter((f) => /\./.test(f)).sort()).toEqual(['halyard-400.woff2', 'halyard-700.woff2', 'halyard-LICENSE.txt'].map((f) => `deep/brand/fonts/${f}`));
    put('@fontsource/halyard', [[plain[0], Buffer.alloc(0), '2'], bold, terms]); await refused('Halyard', /both a plain and a bold/);
    put('@fontsource/halyard', [plain, plain, bold, terms]); await refused('Halyard', /archive cannot be read/);
  });
  it('an archive that is broken', async () => {
    const whole = tar([...fixed('halyard', [400, 700]), terms]), sized = Buffer.from(whole);
    sized.write('77777777777\0', 124);
    for (const bytes of [whole.subarray(0, 3000), sized, Buffer.from('not a tar at all'.repeat(100))]) { shelf.set('@fontsource/halyard', { tgz: zlib.gzipSync(bytes) }); await refused('Halyard', /archive cannot be read/); }
    shelf.set('@fontsource/halyard', { tgz: Buffer.from('not packed') }); await refused('Halyard', /archive cannot be read/);
  });

  it('a name that is an address, a command or nothing: letters, digits and hyphens are all that is asked for', async () => {
    for (const name of ['../../etc/passwd', '@evil/pkg', 'a%2f..%2fb', 'x?y=1#z', '$(id)', 'http://evil.example/x', '思源黑体', '', '--', 'Halyard\r\nHost: evil']) { const r = await find(name); expect(r.face, name).toBeNull(); }
    for (const url of asked) expect(url).toMatch(/^\/@fontsource(?:-variable)?%2f[a-z0-9]+(?:-[a-z0-9]+)*\/latest$/);
    asked.length = 0;
    for (const name of ['思源黑体', '', '--', '...']) await find(name);
    expect(asked).toEqual([]);
  });

  it('an answer that is slow or has no end: one time for all of it', async () => {
    const began = performance.now();
    shelf.set('@fontsource/halyard', { tgz: pack(), sendAbout: () => {} });
    await refused('Halyard', /^npm's registry did not answer, so it is not known whether Halyard is open/, 300);
    put('@fontsource/halyard', [terms], { send: (res) => { const drip = setInterval(() => res.write('x'), 20); res.on('close', () => clearInterval(drip)); } });
    await refused('Halyard', /did not answer/, 300);
    expect(performance.now() - began).toBeLessThan(3000);
    put('@fontsource/halyard', [terms], { send: (res) => { const pour = () => { while (res.write(Buffer.alloc(1024 * 1024))); }; res.on('drain', pour); pour(); } });
    await refused('Halyard', /larger than/);
  });
  it('an answer that sends elsewhere, one that is an error, and no registry at all', async () => {
    shelf.set('@fontsource/halyard', { tgz: pack(), sendAbout: (res) => { res.writeHead(302, { location: `${registry}/elsewhere` }).end(); } });
    await refused('Halyard', /did not answer/); expect(asked).not.toContain('/elsewhere');
    shelf.set('@fontsource/halyard', { tgz: pack(), sendAbout: (res) => { res.writeHead(500).end(); } });
    await refused('Halyard', /did not answer/);
    const none = await findOpenFace('Halyard', { registry: 'http://127.0.0.1:1', ms: 2000 });
    expect(none).toMatchObject({ face: null, said: expect.stringMatching(/did not answer/) as string });
  });
});

const row = (over: Partial<Face> = {}): Face => ({ name: 'Halyard', drawn: 'Halyard SemiBold', loaded: true, kind: 'sans', role: 'title', declared: 600, darkness: 0.32, widthPerEm: 0.5, measuredOn: 'sample', size: 40, track: 0, caps: false, letters: 100, seen: { file: null, theme: 'light' }, ...over });
const page = (...faces: Face[]): Evidence => ({ ...emptyEvidence('site', 'https://halyard.example/'), themes: { light: { ground: '#FFFFFF', answers: ['light'], picture: null } }, faces });

describe('a brand set in an open typeface', () => {
  it('wears its own files at the weights it declares, and the finished folder has no fault', async () => {
    put('@fontsource/halyard', [...fixed('halyard', [400, 500, 600, 700]), terms]);
    const evidence = page(row(), row({ role: 'text', declared: 400, letters: 500 }), row({ role: 'tag', declared: 600, size: 12 }), row({ role: 'main-button', declared: 800, size: 16 }));
    const { face } = await openFaceFor([evidence], {}, { registry }), { system } = designSystem([evidence], { brand: 'Halyard', light: { ground: '#FFFFFF', pigment: '#0B5FFF' }, found: face });
    expect(system.face).toMatchObject({ name: 'Halyard', from: 'read', kind: 'sans', files: [400, 500, 600, 700].map((w) => ({ file: `fonts/halyard-${w}.woff2`, weights: [w, w] })), licence: 'fonts/halyard-LICENSE.txt' });
    expect(system.face.standIn).toBeUndefined();
    const weights = ['weight-title', 'weight-action', 'weight-label', 'weight-card', 'weight-head'].map((n) => Number(system.both[n]!.value));
    // A tag carries 500 at most, and every weight that stands there is one of the files'.
    expect(weights.slice(0, 3)).toEqual([600, 600, 500]);
    expect(weights.every((w) => [400, 500, 600, 700].includes(w))).toBe(true);
    const at = fs.mkdtempSync(path.join(made, 'brand-'));
    fs.writeFileSync(path.join(at, 'BRAND.md'), '# Halyard\n'); writeSystem(at, system);
    expect(faultLines(checkSystem(at).faults)).toContain('face: names a font file that is not in fonts/ here (or is a link, or over 4 MB)');
    keepOpenFace(at, face!);
    expect(faultLines(checkSystem(at).faults)).toEqual([]);
  });
  it('asks nobody about a typeface we hold, one that was given, or none', async () => {
    const said = async (...a: Parameters<typeof openFaceFor>) => (await openFaceFor(a[0], a[1], { registry })).said;
    expect(await said([page(row({ name: 'Inter Variable' }))])).toBe('Inter is an open typeface, and one we hold.');
    expect(await said([page(row())], { face: { name: 'Halyard', files: [{ file: 'fonts/a.woff2', weights: [400, 700] }] } })).toMatch(/said already/);
    expect(await said([page()])).toMatch(/No typeface was seen/);
    expect(asked).toEqual([]);
  });
  it('is not drawn in the files of another', async () => {
    put('@fontsource/other', [...fixed('other', [400, 700]), terms]);
    const { face } = await find('Other');
    expect(chooseFace([row()], face)).toMatchObject({ own: false, open: null });
  });
});

describe('digits that stand under each other', () => {
  it('are told from the font file: every face we hold has them', () => {
    const dir = path.join(import.meta.dirname, '../scripts/learn/fonts');
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.woff2'))) expect(evenDigits(fs.readFileSync(path.join(dir, f))), f).toBe(true);
  });
});

describe('a stand-in for a typeface people know', () => {
  const standsFor = (name: string, over: Partial<Face> = {}) => chooseFace([row({ name, drawn: null, widthPerEm: 0.46, darkness: 0.21, ...over })])!;
  it('is of its kind, before width and darkness are asked', () => {
    expect(['sohne-var', 'Söhne', 'HelveticaNeue', 'Neue Haas Unica', 'SF Pro Display', 'Segoe UI', 'Roboto', 'Arial', 'Suisse Intl', '-apple-system'].map((n) => standsFor(n, { widthPerEm: 0.5 }).standIn)).toEqual(Array(10).fill('Inter'));
    // A narrow one of the kind (Söhne runs at 0.457 em) is nearer to Geist.
    expect(standsFor('sohne-var', { widthPerEm: 0.457 }).standIn).toBe('Geist');
    expect(['Myriad Pro', 'Frutiger LT', 'Calibri', 'Lucida Grande'].map((n) => standsFor(n).standIn)).toEqual(Array(4).fill('Source Sans 3'));
    expect(['Circular Std', 'Gotham', 'Avenir Next', 'Proxima Nova'].map((n) => standsFor(n).standIn)).toEqual(Array(4).fill('Figtree'));
    expect(standsFor('Gotham', { widthPerEm: 0.53 }).standIn).toBe('Sora');
    expect(['Georgia', 'Tiempos Text'].map((n) => standsFor(n, { kind: null })).map((c) => [c.standIn, c.kind])).toEqual([['Source Serif 4', 'serif'], ['Source Serif 4', 'serif']]);
    expect(standsFor('Helvetica Neue', { widthPerEm: 0.5 }).why).toBe('Helvetica Neue is a neutral grotesque, and Inter is the nearer to it of the two we hold');
    expect(standsFor('Avenir Next').why).toBe('Avenir Next is a geometric face, and Figtree is the nearer to it of the two we hold');
  });
  it('is decided by width and darkness where the name says nothing, or a serif shares it', () => {
    expect(standsFor('Halyard').standIn).toBe('Figtree');
    expect(standsFor('Roboto Slab', { kind: 'serif' }).standIn).toBe('Source Serif 4');
  });
});

describe('the weights of a face', () => {
  it('are read from its file, and a weight between two files is the one a browser draws', () => {
    expect([inter, figtree].map(fontWeights)).toEqual([[100, 900], [300, 900]]);
    const four = [400, 500, 600, 700].map((w) => ({ weights: [w, w] as [number, number] })), two = [four[0]!, four[3]!];
    expect([300, 440, 500, 520, 660, 900].map((w) => drawnAs(four, w))).toEqual([400, 500, 500, 600, 700, 700]);
    expect([500, 600].map((w) => drawnAs(two, w))).toEqual([400, 700]);
    expect([drawnUnder(four, 700, 660), drawnUnder(four, 700, 460), drawnUnder([{ weights: [100, 900] }], 700, 660)]).toEqual([600, 400, 660]);
  });
  it('are handed to the build as literals: one file, or a list', () => {
    const one = faceModule({ name: 'Halyard', files: [{ name: 'halyard.woff2', weights: [100, 900] }], licence: 'fonts/halyard-LICENSE.txt' });
    expect(one).toContain("localFont({ src: './fonts/halyard.woff2', weight: '100 900', variable: '--font-face-sans', display: 'swap' });");
    // A face whose digits are of many widths lends a table's digits from another, and still hands over one `face.variable`.
    // The words of a licence are somebody else's: none of them ends the comment they stand in, however they are written.
    for (const words of ['OFL **// ;run(); /*', 'OFL */ ;run(); /*', '***///*/run()']) expect(faceModule({ name: 'Halyard', files: [{ name: 'halyard.woff2', weights: [100, 900] }], licence: words }).split('*/')).toHaveLength(2);
    const lent = faceModule({ name: 'Halyard', files: [{ name: 'halyard.woff2', weights: [100, 900] }], licence: null, figures: { name: 'Figtree', file: 'Figtree.woff2', licence: 'fonts/Figtree-OFL.txt', weights: [300, 900] } });
    expect(lent).toMatch(/const figures = localFont\(\{ src: '\.\/fonts\/Figtree\.woff2'.*adjustFontFallback: false.*U\+0030-0039/); expect(lent).toContain('export const face = { variable: `${own.variable} ${figures.variable}` };');
    expect(one).not.toContain('const figures');
    const four = faceModule({ name: 'Halyard', files: [400, 500, 600, 700].map((w) => ({ name: `halyard-${w}.woff2`, weights: [w, w] })), licence: null });
    expect(four).toContain("localFont({ src: [\n  { path: './fonts/halyard-400.woff2', weight: '400', style: 'normal' },\n");
    expect(four.match(/path: '\.\/fonts\/halyard-\d00\.woff2'/g)).toHaveLength(4);
    expect(four).toContain("], variable: '--font-face-sans', display: 'swap' });");
  });
});
