/**
 * A part stands where its still card stood: every page's still cards against the parts that replace them.
 *
 *   node scripts/arrival.ts [--base http://localhost:3100] [--as <persona>] [--routes /,/usage] [--width 1440,390]
 *
 * A page that waits for its data draws still cards in its parts' places (`[data-not-yet]`). When the data arrives, a part
 * that is not where its still card was makes the page jump. For each route and width this loads the page twice: once
 * with script execution off, so the page stays as the server first sent it and the still cards can be measured, and once
 * as a person gets it, to measure what stands there after. A still card in the first screen passes when some element of
 * the page then has its left, top, width and height, each within 1 px. The other way round is counted and never judged:
 * a card of the page that begins in the first screen and lies inside no still card's box is named as `bare`, since a
 * part with no still card arrives from nothing.
 *
 * With no `--routes` it measures the pages the rail leads to (`nav` in `src/app.config.ts`) and one record of each kind:
 * the first address `detailRoutes` lists under each parent. A still card's height is found for one record, so a second
 * record of a kind is measured only when it is named.
 *
 * It is a measurement (Tier 2): it prints one line per page and width and a closing line. It exits 1 when a still card
 * has nothing standing where it stood, 2 when it could not measure (the app did not answer, or the rail could not be
 * read), and 0 otherwise, so the suite that runs it can tell reported from not run. A page with no still card is named
 * as such, and so is a page that keeps every still card it was sent: it draws them as its content (a specimen of the
 * still state), and nothing arrives to compare. It measures a production build that is already running; it changes no
 * data.
 */
import { holdArgs } from './lib/args.ts';
import { launch } from './lib/chrome.ts';
import { railRoutes } from './lib/routes.ts';
import { detailRoutes, personaCookie } from './lib/team-config.ts';

const args = process.argv.slice(2);
holdArgs('arrival', args, ['--as', '--base', '--routes', '--width']);
const opt = (k: string, d: string) => {
  const i = args.indexOf(k);
  if (i < 0) return d;
  const v = args.splice(i, 2)[1];
  if (v === undefined || v.startsWith('--')) { console.error(`arrival: ${k} needs a value`); process.exit(1); }
  return v;
};
const base = opt('--base', process.env.BASE ?? 'http://localhost:3100');
const cookie = personaCookie('arrival', opt('--as', ''));
const given = opt('--routes', '');
/** The pages the rail leads to, then the first record `detailRoutes` lists under each parent address. */
async function consolePages(): Promise<string[]> {
  let rail: string[];
  try {
    rail = (await railRoutes()).routes;
  } catch (e) {
    console.error(`arrival: not run, ${(e as Error).message}`);
    process.exit(2);
  }
  const first = new Map<string, string>();
  for (const r of detailRoutes) {
    const parent = r.slice(0, r.lastIndexOf('/'));
    if (!first.has(parent)) first.set(parent, r);
  }
  return [...new Set([...rail, ...first.values()])];
}
const routes = given ? given.split(',').filter(Boolean) : await consolePages();
const widths = opt('--width', '1440,390').split(',').map(Number).filter((w) => w > 0);
const TOLERANCE = 1;

type Box = { left: number; top: number; width: number; height: number };

/** How many still cards the page holds in all. */
const COUNT = `document.querySelectorAll('[data-not-yet]').length`;

/** The still cards drawn in the first screen, as boxes. */
const STILL = `(() => [...document.querySelectorAll('[data-not-yet]')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top < window.innerHeight && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }); }).map((el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; }))()`;

/** Every drawn element of the page's content that begins in the first screen, as boxes; its outermost cards among them
 *  (`.card` and the overview's Tile); and how many still cards are left. */
const ARRIVED = `(() => {
  const page = document.querySelector('[data-page-width]');
  const drawn = (r) => r.width > 0 && r.height > 0 && r.top >= 0 && r.top < window.innerHeight;
  const box = (r) => ({ left: r.left, top: r.top, width: r.width, height: r.height });
  const all = page ? [...page.querySelectorAll('*')].filter((el) => !el.closest('[data-not-yet]')) : [];
  const boxes = all.map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0 && r.top < window.innerHeight).map(box);
  const cards = all.filter((el) => el.matches('.card, [data-tile]') && !el.parentElement.closest('.card, [data-tile]')).map((el) => el.getBoundingClientRect()).filter(drawn).map(box);
  return { boxes, cards, still: document.querySelectorAll('[data-not-yet]').length };
})()`;

const near = (a: number, b: number) => Math.abs(a - b) <= TOLERANCE;
const same = (a: Box, b: Box) => near(a.left, b.left) && near(a.top, b.top) && near(a.width, b.width) && near(a.height, b.height);
/** Whether `inner` lies inside `outer`, each edge within the tolerance. */
const inside = (inner: Box, outer: Box) => inner.left >= outer.left - TOLERANCE && inner.top >= outer.top - TOLERANCE && inner.left + inner.width <= outer.left + outer.width + TOLERANCE && inner.top + inner.height <= outer.top + outer.height + TOLERANCE;
/** How far the nearest box that starts at a still card's left edge and has its width is from it, in top and height. */
function nearest(card: Box, boxes: Box[]): string {
  const column = boxes.filter((b) => near(b.left, card.left) && near(b.width, card.width));
  if (!column.length) return 'nothing has its left edge and width';
  const best = column.reduce((x, y) => (Math.abs(x.top - card.top) + Math.abs(x.height - card.height) <= Math.abs(y.top - card.top) + Math.abs(y.height - card.height) ? x : y));
  const signed = (n: number) => `${n >= 0 ? '+' : ''}${Math.round(n * 10) / 10}`;
  return `the nearest is ${signed(best.top - card.top)} px in top and ${signed(best.height - card.height)} px in height`;
}

let off = 0;
let measured = 0;
let bare = 0;
const page = await launch();
try {
  for (const route of routes) {
    for (const width of widths) {
      const height = width < 600 ? 844 : 900;
      // The server's first answer, kept as it is: with scripts off nothing swaps a still card for its part.
      await page.send('Emulation.setScriptExecutionDisabled', { value: true });
      await page.open(base + route, { width, height, theme: 'light', wait: 1200, cookie });
      // A server that is not there answers nothing, and every page would read as having no still card: say so and stop.
      if (page.status() < 200 || page.status() >= 500) { console.error(`arrival: not run, ${base + route} answered ${page.status() || 'nothing'}`); process.exit(2); }
      const still = await page.eval<Box[]>(STILL);
      const sent = await page.eval<number>(COUNT);
      await page.send('Emulation.setScriptExecutionDisabled', { value: false });
      await page.open(base + route, { width, height, theme: 'light', wait: 2500, cookie });
      const arrived = await page.eval<{ boxes: Box[]; cards: Box[]; still: number }>(ARRIVED);
      const where = `${route} @${width}`;
      if (!still.length) { console.log(`none    ${where}: no still card in the first screen`); continue; }
      if (arrived.still === sent) { console.log(`none    ${where}: the page keeps its ${sent} still cards as its content`); continue; }
      measured += 1;
      if (arrived.still > 0) { off += 1; console.log(`off     ${where}: ${arrived.still} still ${arrived.still === 1 ? 'card is' : 'cards are'} left after the page arrived`); continue; }
      const missing = still.filter((card) => !arrived.boxes.some((b) => same(card, b)));
      if (!missing.length) console.log(`ok      ${where}: ${still.length} still ${still.length === 1 ? 'card' : 'cards'}, a part where each stood`);
      else {
        off += 1;
        console.log(`off     ${where}: ${missing.length} of ${still.length} still cards have no part where they stood`);
        for (const card of missing) console.log(`          a still card at top ${Math.round(card.top)}, ${Math.round(card.height)} high: ${nearest(card, arrived.boxes)}`);
      }
      // Counted, never judged: a card of the page that no still card stood for.
      const alone = arrived.cards.filter((c) => !still.some((s) => inside(c, s)));
      bare += alone.length;
      for (const c of alone) console.log(`bare    ${where}: a card at top ${Math.round(c.top)}, ${Math.round(c.height)} high, lies inside no still card`);
    }
  }
} finally {
  await page.send('Emulation.setScriptExecutionDisabled', { value: false }).catch(() => {});
  page.close();
}
console.log(`arrival: ${measured} page states measured, ${off} with a part away from its still card, ${bare} ${bare === 1 ? 'card' : 'cards'} with no still card`);
process.exit(off > 0 ? 1 : 0);
