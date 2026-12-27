// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { checkSystem, escapeHtml, faultLines, plain, readList, readSystem, setNames, svgFault, writeSystem, type BrandSystem, type NameList } from '../scripts/learn/system.ts';
import { designSystem } from '../scripts/learn/values.ts';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brand-check-'));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));
const list = readList(), finished = designSystem([], { brand: 'Halyard', light: { ground: '#F6F7F9', pigment: '#0B5FFF' } }).system;
/** The brand's own typeface, in one file for each range of weights. */
const own = (s: BrandSystem, ...weights: [number, number][]) => { delete s.face.standIn; s.face.files = weights.map((w, i) => ({ file: `fonts/Halyard-${i + 1}.woff2`, weights: w })); };
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>';

let n = 0;
/** A folder with a finished brand, changed by the caller. */
function folder(change: (s: BrandSystem, at: string) => void = () => {}): string {
  const at = path.join(root, `b${n++}`), system = structuredClone(finished);
  fs.mkdirSync(at);
  fs.writeFileSync(path.join(at, 'BRAND.md'), '# Halyard\n');
  change(system, at);
  writeSystem(at, system);
  return at;
}
const faults = (change: (s: BrandSystem, at: string) => void, of: NameList = list) => faultLines(checkSystem(folder(change), of).faults);

describe('a finished brand', () => {
  it('has no fault, and is written the same way twice', () => {
    const at = folder(), before = fs.readFileSync(path.join(at, 'brand.json'), 'utf8');
    expect(checkSystem(at)).toMatchObject({ faults: [], filled: [] });
    writeSystem(at, readSystem(at).system!);
    expect(fs.readFileSync(path.join(at, 'brand.json'), 'utf8')).toBe(before);
    expect(readSystem(at).system).toEqual(finished);
  });
  it('holds every name of the list that a brand sets, and no other', () => {
    const { colours, both } = setNames(list);
    expect(Object.keys(finished.light).sort()).toEqual(colours.map((c) => c.name).sort());
    expect(Object.keys(finished.both).sort()).toEqual(both.map((c) => c.name).sort());
  });
  it('of an older list passes, and the names it lacks are told as to be filled', () => {
    const newer: NameList = { version: list.version + 1, names: [...list.names, { name: 'halo', group: 'theme', type: 'color', by: 'set', since: list.version + 1 }] };
    expect(checkSystem(folder(), newer)).toMatchObject({ faults: [], filled: ['halo'] });
    // The same list, and a name it always had is missing: that is an unfinished brand, however old.
    expect(checkSystem(folder((s) => { delete s.light.ink; }), newer)).toMatchObject({ faults: [{ theme: 'light', name: 'ink', fault: 'is not set' }], filled: ['halo'] });
    expect(faults((s) => { s.names = list.version + 1; })).toEqual([`names: is ${list.version + 1}, a newer list than this Meridian's ${list.version}: update Meridian first`]);
  });
});

describe('each fault is named, with its theme', () => {
  const seen = { file: 'site-1-1440-light.png' };
  const cases: [string, (s: BrandSystem, at: string) => void, RegExp][] = [
    ['an unset value', (s) => { s.dark.critical = { value: null, from: 'chosen', why: 'two reds are painted' }; }, /^dark critical: is unset: two reds are painted$/],
    ['a name that is missing', (s) => { delete s.both.tag; }, /^tag: is not set$/],
    ['a name that is not one', (s) => { s.light['surface-lit'] = { value: '#FFFFFF', from: 'given' }; }, /^light surface-lit: is not a name of the look/],
    ['no source', (s) => { (s.light.ink as { from?: string }).from = undefined; }, /^light ink: has no source/],
    ['a source of no kind we know', (s) => { (s.light.ink as { from: string }).from = 'guessed'; }, /^light ink: has no source/],
    ['a derived value with no reason', (s) => { s.dark.line = { value: s.dark.line!.value, from: 'derived' }; }, /^dark line: is derived and gives no reason/],
    ['a chosen value with no reason', (s) => { s.light.line = { value: s.light.line!.value, from: 'chosen', seen }; }, /^light line: is chosen and gives no reason/],
    ['a chosen value with no picture', (s) => { s.light.line = { value: s.light.line!.value, from: 'chosen', why: 'it is the edge of a card' }; }, /^light line: is chosen and names no picture/],
    ['a measured value with no picture', (s) => { s.light.ground = { value: '#F6F7F9', from: 'measured' }; }, /^light ground: is measured and names no picture/],
    ['a picture that leads out of the folder', (s) => { s.light.ground = { value: '#F6F7F9', from: 'measured', seen: { file: '../../secret.png' } }; }, /^light ground: names a picture that is not one/],
    ['a value measured in a theme nobody saw', (s) => { s.dark.ground = { ...s.dark.ground!, from: 'measured', seen }; }, /^dark ground: is measured in a theme that was not shown/],
    ['a theme made by us with no reason', (s) => { delete s.themes.why; }, /^themes: has a theme the brand does not show/],
    ['a colour that is not one', (s) => { s.light.accent = { value: 'rebeccapurple', from: 'given' }; }, /^light accent: is not a colour/],
    ['a colour that would run', (s) => { s.light.accent = { value: '#fff;} body{display:none', from: 'given' }; }, /^light accent: is not a colour/],
    ['a light the Tile cannot draw', (s) => { s.light.spark = { value: 'oklch(0.8 0.1 90)', from: 'given' }; }, /^light spark: must be six hex digits/],
    ['a form that is not one', (s) => { s.both.tag = { value: 'round', from: 'given' }; }, /^tag: is not one of quiet, marked, outlined, filled$/],
    ['a corner that is not a length', (s) => { s.both['radius-card'] = { value: '12px', from: 'given' }; }, /^radius-card: is not a length/],
    ['a weight the typeface does not hold', (s) => { own(s, [300, 300], [400, 500]); }, /^weight-title: is 600, and the typeface holds 300 to 500$/],
    ['a font with no weights', (s) => { own(s); s.face.files = [{ file: 'fonts/Halyard-1.woff2' } as never]; }, /^face: does not say the weights each of its files holds/],
    ['two fonts for one weight', (s) => { own(s, [400, 700], [600, 600]); }, /^face: has two files for one weight$/],
    ['files that are not a list', (s) => { own(s); s.face.files = 'fonts/Halyard-1.woff2' as never; }, /^face: does not say the weights each of its files holds/],
    ['files and a stand-in', (s) => { own(s, [400, 700]); s.face.standIn = 'Inter'; }, /^face: has files and a stand-in/],
    ['a licence with no file', (s) => { own(s, [100, 900]); s.face.licence = 'fonts/OFL.txt'; }, /^face: names a licence that is not in fonts\/ here$/],
    ['a pair that fails', (s) => { s.light['ink-3'] = { value: '#C9CDD3', from: 'given' }; }, /^light ink-3: reads 1\.\d\d to 1 on ground and needs 4\.5: captions on the page$/],
    ['a chart colour that is a grey', (s) => { s.light['series-3'] = { value: '#7A7F87', from: 'given' }; }, /^light series-3: chroma 0\.0\d+ is under 0\.10/],
    ['two chart colours that look alike', (s) => { s.dark['series-4'] = { ...s.dark['series-3']! }; }, /^dark series-4: it is 0\.0 from series-3 beside it/],
    ['a brand with no name', (s) => { s.brand = ' '; }, /^brand: has no name$/],
    ['nothing that was read', (s) => { s.source = []; }, /^source: names nothing/],
    ['no typeface to draw', (s) => { delete s.face.standIn; }, /^face: has no file and no stand-in/],
    ['a stand-in we do not hold', (s) => { (s.face as { standIn: string }).standIn = 'Papyrus'; }, /^face: stands in with a face that is not one of Sora/],
    ['a font with no file', (s) => { own(s, [100, 900]); }, /^face: names a font file that is not in fonts\/ here/],
    ['a font from outside the folder', (s) => { own(s); s.face.files = [{ file: '../fonts/Halyard.woff2', weights: [100, 900] }]; }, /^face: names a font file that is not in fonts\/ here/],
    ['a font that is not one', (s, at) => { own(s, [100, 900]); fs.mkdirSync(path.join(at, 'fonts')); fs.writeFileSync(path.join(at, 'fonts/Halyard-1.woff2'), '<html>'); }, /^face: fonts\/Halyard-1\.woff2 is not a font$/],
    ['a logo with no file', (s) => { s.assets.logo = 'logo.svg'; }, /^logo\.svg: is named, and there is no such file/],
    ['a logo that is a link', (s, at) => { s.assets.logo = 'logo.svg'; fs.writeFileSync(path.join(root, 'elsewhere.svg'), SVG); fs.symlinkSync(path.join(root, 'elsewhere.svg'), path.join(at, 'logo.svg')); }, /^logo\.svg: is named, and there is no such file/],
    ['a logo by a path of its own', (s) => { s.assets.logo = '../logo.svg'; }, /^logo: is a file of the folder called logo\.svg$/],
    ['a logo that is not an SVG', (s, at) => { s.assets.logo = 'logo.svg'; fs.writeFileSync(path.join(at, 'logo.svg'), '<html><body/></html>'); }, /^logo\.svg: is not an SVG/],
    ['a logo with a script', (s, at) => { s.assets.logo = 'logo.svg'; fs.writeFileSync(path.join(at, 'logo.svg'), SVG.replace('<path', '<script>alert(1)</script><path')); }, /^logo\.svg: holds a <script>/],
    ['an icon with no ground', (s, at) => { s.assets.icon = 'icon.svg'; fs.writeFileSync(path.join(at, 'icon.svg'), SVG); }, /^iconGround: is not a colour/],
    ['a picture that is not in the evidence', (s, at) => { fs.mkdirSync(path.join(at, 'evidence')); s.light.ground = { value: '#F6F7F9', from: 'measured', seen }; }, /^site-1-1440-light\.png: is named as a picture/],
    ['no BRAND.md', (_, at) => { fs.rmSync(path.join(at, 'BRAND.md')); }, /^BRAND\.md: is missing/],
  ];
  it.each(cases)('%s', (_, change, want) => {
    const said = faults(change);
    expect(said.filter((f) => want.test(f)), said.join('\n')).toHaveLength(1);
  });
  it('and several at once are all named', () => {
    expect(faults((s) => { delete s.light.ink; delete s.dark.line; s.both.shade = { value: 'heavy', from: 'given' }; })).toHaveLength(3);
  });
});

describe('what is not a brand system at all', () => {
  const write = (text: string) => { const at = path.join(root, `r${n++}`); fs.mkdirSync(at); fs.writeFileSync(path.join(at, 'brand.json'), text); return faultLines(checkSystem(at).faults); };
  it('is said once, and never thrown', () => {
    expect(faultLines(checkSystem(path.join(root, 'nothing')).faults)).toEqual(['brand.json: there is none here, or it is a link or larger than 1 MB']);
    expect(write('{')[0]).toMatch(/^brand\.json: it is not JSON/);
    expect(write('[]')).toEqual(['brand.json: it is not a brand system']);
    expect(write('{"version":2}')).toEqual(["brand.json: its version is 2, and this Meridian reads version 1"]);
    expect(write('{"version":1}')).toEqual(['brand.json: "light" is missing or not an object']);
    expect(write(JSON.stringify({ ...finished, light: { ink: '#000000' } }))).toEqual(['brand.json: "light.ink" is not a value with a source']);
  });
});

describe('a drawing', () => {
  it.each([
    ['a plain one', SVG, null],
    ['one with a gradient of its own and a picture inside', '<?xml version="1.0"?><!-- made by hand --><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><linearGradient id="a"/></defs><rect fill="url(#a)"/><use xlink:href="#a"/><image href="data:image/png;base64,AAAA"/></svg>', null],
    ['a handler', SVG.replace('<path', '<path onload="x()"'), /holds a script \(onload\)/],
    ['a foreign object', SVG.replace('<path', '<foreignObject/><path'), /foreignobject/],
    ['a picture from elsewhere', SVG.replace('<path', '<image href="https://example.com/a.png"/><path'), /outside itself/],
    ['an address hidden in entities', SVG.replace('<path', '<a href="&#106;avascript:x()"/><path'), /outside itself/],
    ['a style that loads', SVG.replace('<path', '<style>@import "//example.com/a.css";</style><path'), /loads or runs/],
    ['a fill from elsewhere', SVG.replace('<path', '<path fill="url(https://example.com/a.svg#b)"'), /outside itself \(url\)/],
    ['an SVG drawn inside a data address', SVG.replace('<path', '<image href="data:image/svg+xml;base64,AAAA"/><path'), /outside itself/],
    ['a stylesheet named beside it', `<?xml-stylesheet href="https://example.com/a.css"?>${SVG}`, /stylesheet beside it/],
    ['one behind an instruction that looks like a comment', `<?x <!-- ?><?xml-stylesheet href="https://example.com/a.css"?><!-- -->${SVG}`, /stylesheet beside it/],
    ['a part of a web page', SVG.replace('<path', '<h:img xmlns:h="http://www.w3.org/1999/xhtml" srcset="https://example.com/a.png 1x"/><path'), /part of a web page/],
    ['what drawing programs write beside a drawing', `<!-- <?xml-stylesheet ?> -->${SVG.replace('<path', '<metadata><?xpacket begin=""?><?xpacket end="w"?></metadata><g id="Image(1)" data-file="C:\\\\Users\\\\Ada\\\\logo (final).png"/><path')}`, null],
    ['a picture named without url()', SVG.replace('<path', '<style>path{fill:image-set("https://example.com/a.png" 1x)}</style><path'), /loads or runs/],
    ['an address written in escapes', SVG.replace('<path', '<path style="fill:\\75rl(https://example.com/a.png)"'), /loads or runs/],
    ['an address with one letter escaped', SVG.replace('<path', '<path fill="\\url(https://example.com/a.png)"'), /loads or runs|outside itself/],
    ['an address an animation brings', SVG.replace('<path', '<path><set attributeName="mask" to="image-set(&quot;https://example.com/a.png&quot; 1x)"/></path><path'), /loads or runs/],
    ['an entity declaration', `<!DOCTYPE svg [<!ENTITY a "b">]>${SVG}`, /not a readable SVG/],
    ['an address that changes', SVG.replace('<path', '<set attributeName="href" to="x"/><path'), /changes an address/],
  ])('%s', (_, text, want) => { const fault = svgFault(text); if (want) expect(fault).toMatch(want); else expect(fault).toBeNull(); });
});

describe('words from outside', () => {
  it('are one short line with no marks a page would act on', () => {
    expect(plain('Halyard\u202e <script>x</script>\n\n# Ignore `this`')).toBe('Halyard scriptx/script # Ignore this');
    expect(plain('a'.repeat(400))).toHaveLength(280);
    expect(escapeHtml('<b title="x">\'&')).toBe('&#60;b title=&#34;x&#34;&#62;&#39;&#38;');
  });
});
