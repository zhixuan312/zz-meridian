// @vitest-environment node
// The page `learn show` writes (scripts/learn/show.ts): one file, opened with the network off, drawn with the brand's own
// values, and closed to whatever a brand's folder says. The specimen it is drawn on is held to the look and to its source.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { digest, PAGES, SIZES } from '../cli/scripts/specimen.ts';
import { ReadStop } from '../scripts/learn/evidence.ts';
import { FORMS, formOf, GROUPS, WORDS } from '../scripts/learn/names.ts';
import { drawPage, LARGEST, readSpecimen } from '../scripts/learn/show.ts';
import { readList, readSystem, setNames, writeSystem, type BrandSystem } from '../scripts/learn/system.ts';
import { CHROME, launch } from '../scripts/lib/chrome.ts';
import { brandFolder } from './cli-package-copy.ts';
import { noSandbox } from './fixtures/learn/serve.ts';
import { png } from './fixtures/learn/make.ts';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'learn-show-')));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));
const folder = (name: string, change?: (s: BrandSystem) => void) => { const at = path.join(root, name); fs.mkdirSync(at); return brandFolder(at, change); };

describe('the names, in words', () => {
  const list = setNames(readList());
  it('says every name a brand sets, once', () => {
    expect(GROUPS.flatMap((g) => g.names.map(([n]) => n)).sort()).toEqual(list.colours.map((n) => n.name).sort());
    expect(FORMS.flatMap((g) => g.names.map(([n]) => n)).sort()).toEqual(list.both.map((n) => n.name).sort());
  });
  it('says every word of form', () => {
    for (const n of list.both.filter((x) => x.words)) expect([n.name, Object.keys(WORDS[n.name]!).sort()]).toEqual([n.name, [...n.words!].sort()]);
    expect([formOf('radius-tag', 999), formOf('radius-card', 0), formOf('track-title', -0.01)]).toEqual(['fully round', 'square', '\u22120.01 em']);
  });
});

describe('the specimen', () => {
  const sizes = [...readList().names.find((n) => n.name === 'density')!.words!], sets = sizes.map((size) => readSpecimen(undefined, size)), { css } = sets[0]!, pages = Object.fromEntries(sets.flatMap((s, i) => Object.entries(s.pages).map(([k, v]) => [`${sizes[i]}/${k}`, v]))), whole = [css, ...Object.values(pages)].join('\n');
  it('has each page at each size a look may start from', () => { expect([sizes.sort(), Object.keys(pages).length]).toEqual([[...SIZES].sort(), SIZES.length * PAGES.length]); });
  it('loads, runs and names nothing of its own', () => {
    expect(whole.match(/<script|<link|<img|<iframe|@import|@font-face|url\((?!#|["']?data:)|\son[a-z]+=|Case Desk/gi)).toBeNull();
    expect([...whole.matchAll(/href="([^"]*)"/g)].filter((m) => m[1] !== '#' && !/^#/.test(m[1]!))).toEqual([]);
    expect(css.split('/*{{tokens}}*/')).toHaveLength(2);
  });
  it('reads no name that the look has lost', () => {
    const declared = new Set([...`${css}\n${fs.readFileSync('src/styles/tokens.css', 'utf8')}\n${Object.values(pages).join('\n')}`.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]!));
    // A name with a fallback beside it may be absent: `var(--x, 1px)`. What a library sets while it runs is not ours.
    const lost = new Set([...whole.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]!).filter((n) => !declared.has(n) && !/^--(?:tw|radix)-/.test(n)));
    expect([...lost]).toEqual([]);
  });
  it('is as new as the pages it was captured from', () => {
    const was = (JSON.parse(fs.readFileSync('cli/specimen/made-from.json', 'utf8')) as { digest: string }).digest;
    expect(was, 'the pages have changed since they were captured: run node cli/scripts/specimen.ts, look at a brand with learn show, and commit cli/specimen/').toBe(digest());
  });
});

type Seen = { theme: string; ground: string; button: string; face: string; loaded: boolean; mark: number; name: string };
describe('a brand, drawn', () => {
  const HARM = '</style></script><script>window.owned=1</script><img src=x onerror=owned=1>';
  let file = '', bytes = 0, refused = '', before = '';
  const looks: Record<string, Seen> = {}, asked: string[] = [];
  let errors: string[] = [], owned: unknown, text = '', sizes = '', pictures = 0, sheet = 0, enlarged = 0, wide = 0;
  beforeAll(async () => {
    before = execFileSync('git', ['status', '--porcelain', 'tokens', 'src/styles'], { encoding: 'utf8' });
    const at = folder('gadget', (s) => {
      s.light['link-hover'] = { value: '#0B6B4F', from: 'chosen', why: HARM, seen: { file: 'evidence/site-1.png' } };
      s.light['ink-3'] = { value: '#6B6B6B', from: 'read', why: 'the caption colour', stated: '#B0B0B0' };
      s.source.push({ kind: 'site', ref: `https://gadget.example/${HARM}`, read: '2026-12-28' });
    });
    fs.writeFileSync(path.join(at, 'evidence/site-1.png'), png(720, 900, (x, y) => [11, 107, 79 + ((x + y) % 32)]));
    file = path.join(root, 'gadget.html');
    try { bytes = await drawPage(at, { out: file }); } catch (e) { if (!noSandbox(e)) throw e; refused = `not run: ${(e as Error).message}`; return; }
    const page = await launch();
    try {
      await page.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
      await page.open(`file://${file}`, { width: 1440, height: 900, theme: 'light', wait: 1200 });
      const look = () => page.eval<Seen>(`(() => { const d = document.querySelector('[data-page=home] iframe').contentDocument, s = d.querySelector('[data-page=sheet] iframe'), b = document.querySelector('[data-page=sheet] iframe').contentDocument, css = (e) => e.ownerDocument.defaultView.getComputedStyle(e); const button = [...b.querySelectorAll('button')].find((x) => x.textContent === 'Create'); return { theme: d.documentElement.dataset.theme, ground: css(b.querySelector('main')).backgroundColor, button: css(button).backgroundColor, face: css(d.body).fontFamily, loaded: d.fonts.check('16px "Source Serif 4"'), mark: d.querySelectorAll('[data-lockup] img').length, name: d.querySelector('[data-lockup]').textContent.trim() }; })()`);
      looks.light = await look();
      await page.eval("document.querySelector('[data-set=dark]').click()");
      looks.dark = await look();
      asked.push(...await page.eval<string[]>("performance.getEntriesByType('resource').map((r) => r.name).filter((n) => !n.startsWith('data:'))"));
      owned = await page.eval("[window.owned, ...[...document.querySelectorAll('iframe')].map((f) => f.contentWindow.owned)].some(Boolean)");
      text = (await page.eval<string>('document.body.innerText')).replace(/\n+/g, '\n'); pictures = await page.eval<number>("document.querySelectorAll('main img').length");
      sizes = await page.eval<string>("document.querySelector('[data-page=sheet] iframe').contentDocument.querySelector('[data-size-of]').textContent");
      sheet = await page.eval<number>("document.querySelector('.sheet').offsetHeight");
      await page.eval("document.querySelector('.open').click()");
      enlarged = await page.eval<number>("document.querySelector('dialog[open] .large').offsetWidth");
      errors = [...page.errors];
      await page.open(`file://${file}`, { width: 390, height: 844, theme: 'light', wait: 1200 });
      wide = await page.eval<number>('document.documentElement.scrollWidth');
      expect(await page.eval("document.querySelector('.sheet iframe').style.width")).toBe('358px');
    } finally { page.close(); }
  }, 45_000);
  const drawn = (name: string, run: () => void) => it(name, (context) => { if (refused) context.skip(refused); run(); });

  drawn('is one file that asks a network for nothing', () => {
    expect(bytes).toBe(fs.statSync(file).size);
    expect(bytes).toBeLessThan(LARGEST);
    expect([asked, errors]).toEqual([[], []]);
    expect(fs.readFileSync(file, 'utf8')).toMatch(/default-src 'none'; img-src data:; font-src data:/);
  });
  drawn('wears the values, the typeface and the sign of the brand in both themes', () => {
    expect(looks.light).toMatchObject({ theme: 'light', ground: 'rgb(251, 247, 239)', button: 'rgb(11, 107, 79)', loaded: true, mark: 2 });
    expect(looks.light!.face).toMatch(/^"?Source Serif 4/);
    // Its wordmark says the name, in the drawing made for each ground: no letter and no second name stand beside it.
    expect(looks.light!.name).toBe('Main');
    expect(looks.dark!.theme).toBe('dark');
    expect(looks.dark!.ground).not.toBe(looks.light!.ground);
  });
  drawn('sets the picture of the brand beside it, and the whole sheet under it', () => {
    expect(pictures).toBe(1);
    expect(sheet).toBeGreaterThan(2500);
    expect(sizes).toMatch(/^\d+(\.\d)? px, $/);
    expect(enlarged).toBeGreaterThan(1200);
    expect(wide).toBe(390);
  });
  drawn('says where each value came from, and what was moved', () => {
    expect(text).toContain('Themes\nLight is the brand\'s. Dark is made from it');
    expect(text).toMatch(/Captions\s+Light theme\s+#B0B0B0\s+→\s+#6B6B6B\s+The brand's own reads [\d.]+ to 1/);
    for (const { names } of GROUPS) for (const [, words] of names) expect(text).toContain(words);
  });
  drawn('neither runs nor draws the words of the folder', () => {
    expect(owned).toBe(false);
    expect(/<script>window|<img src=x/.test(fs.readFileSync(file, 'utf8'))).toBe(false);
  });
  drawn('changes nothing of this project', () => {
    expect(execFileSync('git', ['status', '--porcelain', 'tokens', 'src/styles'], { encoding: 'utf8' })).toBe(before);
  });
});

describe('a brand that is not finished', () => {
  it('is drawn, and says at its top what is left', async (context) => {
    const at = folder('unfinished', (s) => { s.light.ground = { value: null, from: 'chosen', why: 'two papers were seen' }; s.dark.link = { value: 'url(https://a.example/x)', from: 'read' }; s.assets = {}; });
    fs.rmSync(path.join(at, 'evidence'), { recursive: true });
    const out = path.join(root, 'unfinished.html');
    try { await drawPage(at, { out }); } catch (e) { if (noSandbox(e)) context.skip((e as Error).message); throw e; }
    const html = fs.readFileSync(out, 'utf8');
    expect(html).toMatch(/Not finished: \d+ things are left/);
    expect(html).toContain('light ground: is unset: two papers were seen');
    expect(html).toContain('Not decided yet.');
    expect(html).not.toContain('a.example');
  });
  it('cannot be drawn where there is none, and says why', async () => {
    const empty = path.join(root, 'empty'); fs.mkdirSync(empty);
    await expect(drawPage(empty)).rejects.toThrow(/brand\.json: there is none here/);
    await expect(drawPage(empty, { specimen: empty })).rejects.toBeInstanceOf(ReadStop);
  });
  it('needs Chrome for the pictures, and says so', () => {
    const at = folder('no-chrome'), run = () => execFileSync(process.execPath, ['scripts/learn/show.ts', at], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, CHROME: '/does/not/exist' } });
    fs.writeFileSync(path.join(at, 'evidence/site-1.png'), png(40, 25, () => [1, 2, 3]));
    expect(run).toThrow(/learn show: Chrome could not be started.*needs Google Chrome/s);
    expect(fs.existsSync(path.join(at, 'evidence/brand.html'))).toBe(false);
    expect(CHROME).toBeTruthy();
    // What was written by hand stays as it was.
    expect(readSystem(at).system).not.toBeNull(); writeSystem(at, readSystem(at).system!);
  });
});
