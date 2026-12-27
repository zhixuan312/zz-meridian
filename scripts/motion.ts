/**
 * What moves between two states of a page: a change of place, the assistant opening, and a change of period.
 *
 *   node scripts/motion.ts [--base http://localhost:3100] [--as <persona>] [--route /] [--period-route /usage]
 *
 * Each is one of the browser's view transitions. This presses the control and samples, frame by frame, the animations
 * the browser runs on the transition's own images (`::view-transition-old`, `-new` and `-group`), then says what it saw:
 *
 *   a place      a press on a place in the rail: the page area's old and new images each run `m-fade` for 240 ms, and
 *                the root's images run nothing;
 *   reduced      the same press with reduced motion asked for: nothing runs for any time at all;
 *   the panel    a press on the assistant's launcher: the page area's group runs for 240 ms from one width to another,
 *                so the page is seen to narrow (a group whose two widths are the same moves nothing). Without a
 *                launcher (no assistant on the server) the step is `not run`, never ok;
 *   the period   a press on another period on `--period-route`: the page area's old and new images each run `m-fade`
 *                for 240 ms. Without a period control there the step is `not run`.
 *
 * It is a measurement (Tier 2): one line a step and a closing line. It exits 1 when a step that ran did not show what it
 * should, 2 when every step that ran passed and one could not run (or the app did not answer), and 0 only when all four
 * ran and passed, so the suite that runs it can tell reported from not run. It measures a production build that is
 * already running; pressing a place, the launcher and a period changes no data.
 */
import { holdArgs } from './lib/args.ts';
import { launch, type Page } from './lib/chrome.ts';
import { personaCookie } from './lib/team-config.ts';

const args = process.argv.slice(2);
holdArgs('motion', args, ['--as', '--base', '--route', '--period-route']);
const opt = (k: string, d: string) => {
  const i = args.indexOf(k);
  if (i < 0) return d;
  const v = args.splice(i, 2)[1];
  if (v === undefined || v.startsWith('--')) { console.error(`motion: ${k} needs a value`); process.exit(1); }
  return v;
};
const base = opt('--base', process.env.BASE ?? 'http://localhost:3100');
const cookie = personaCookie('motion', opt('--as', ''));
const route = opt('--route', '/');
const periodRoute = opt('--period-route', '/usage');

const TEMPO = 240;
const WATCH = 2500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One animation seen on one of a transition's images: which image, the keyframes' name, how long it runs, and the widths
 *  its first and last keyframes hold (a group's; 0 where a keyframe names no width). */
type Seen = { image: string; of: string; name: string; ms: number; from: number; to: number };

/** Starts sampling the view transition's animations in the page, every frame, for `WATCH` ms. */
const SAMPLE = `(() => {
  window.__motion = new Set();
  const from = performance.now();
  const tick = () => {
    for (const a of document.getAnimations()) {
      const effect = a.effect;
      const pseudo = effect && effect.pseudoElement;
      if (pseudo && pseudo.indexOf('::view-transition') === 0) {
        const frames = effect.getKeyframes();
        const width = (f) => Math.round(parseFloat((f && f.width) || '') || 0);
        window.__motion.add([pseudo, a.animationName || '', Math.round(Number(effect.getComputedTiming().duration) || 0), width(frames[0]), width(frames[frames.length - 1])].join('|'));
      }
    }
    if (performance.now() - from < ${WATCH}) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return true;
})()`;
const READ = `[...(window.__motion || [])]`;

/** Presses the first drawn element of `selector`; false when none is drawn. */
const press = (selector: string) => `(() => {
  const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }); });
  if (!el) return false;
  el.click();
  return true;
})()`;

function parse(lines: string[]): Seen[] {
  return lines.map((line) => {
    const [pseudo = '', name = '', ms = '0', from = '0', to = '0'] = line.split('|');
    const m = /^::view-transition-(old|new|group|image-pair)\((.*)\)$/.exec(pseudo);
    return { image: m?.[1] ?? pseudo, of: m?.[2] ?? '', name, ms: Number(ms), from: Number(from), to: Number(to) };
  });
}

/** Opens `at`, starts sampling, presses `selector`, and returns what ran; null when the control is not drawn. */
async function watch(page: Page, at: string, selector: string, reduced = false): Promise<Seen[] | null> {
  await page.open(base + at, { width: 1440, height: 900, theme: 'light', reduced, wait: 2000, cookie });
  // A server that is not there answers nothing, and nothing can be measured: say so and stop, as not run.
  if (page.status() < 200 || page.status() >= 400) { console.error(`motion: not run, ${base + at} answered ${page.status() || 'nothing'}`); process.exit(2); }
  await page.eval(SAMPLE);
  if (!(await page.eval<boolean>(press(selector)))) return null;
  await sleep(WATCH + 200);
  return parse(await page.eval<string[]>(READ));
}

let failures = 0;
let unrun = 0;
const said = (seen: Seen[]) => (seen.length ? seen.map((s) => `${s.image}(${s.of}) ${s.name || 'unnamed'} ${s.ms} ms${s.image === 'group' ? ` ${s.from} to ${s.to} wide` : ''}`).join(', ') : 'nothing ran');
const line = (ok: boolean, what: string, seen: Seen[]) => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok     ' : 'FAIL   '} ${what}: ${said(seen)}`);
};
const notRun = (what: string, why: string) => {
  unrun += 1;
  console.log(`not run ${what}: ${why}`);
};

const fades = (seen: Seen[], image: 'old' | 'new') => seen.some((s) => s.image === image && s.of !== 'root' && s.name === 'm-fade' && s.ms === TEMPO);
const rootStill = (seen: Seen[]) => !seen.some((s) => s.of === 'root' && s.ms > 0);
const PLACE = 'aside[aria-label="Primary"] nav a[href]:not([aria-current])';

const page = await launch();
try {
  const place = await watch(page, route, PLACE);
  if (place === null) notRun('a place', `no place to press in the rail on ${route}`);
  else {
    line(fades(place, 'old') && fades(place, 'new'), `a place: the page area's old and new images run m-fade for ${TEMPO} ms`, place);
    line(rootStill(place), "a place: the root's images run nothing", place.filter((s) => s.of === 'root'));
  }

  const reduced = await watch(page, route, PLACE, true);
  if (reduced === null) notRun('reduced', `no place to press in the rail on ${route}`);
  else line(!reduced.some((s) => s.ms > 0), 'reduced: under reduced motion nothing runs for any time', reduced.filter((s) => s.ms > 0));

  const panel = await watch(page, route, '[data-assistant-launcher]');
  if (panel === null) notRun('the panel', `no launcher is drawn on ${route}: the server has no assistant`);
  else line(panel.some((s) => s.image === 'group' && s.of !== 'root' && s.ms === TEMPO && Math.abs(s.from - s.to) >= 1), `the panel: the page area's group runs for ${TEMPO} ms from one width to another`, panel);

  const period = await watch(page, periodRoute, 'header [role="radio"][aria-checked="false"]');
  if (period === null) notRun('the period', `no other period to press on ${periodRoute}`);
  else line(fades(period, 'old') && fades(period, 'new'), `the period: the page area's old and new images run m-fade for ${TEMPO} ms`, period);
} finally {
  page.close();
}
console.log(`motion: ${failures} ${failures === 1 ? 'failure' : 'failures'}, ${unrun} not run`);
process.exit(failures > 0 ? 1 : unrun > 0 ? 2 : 0);
