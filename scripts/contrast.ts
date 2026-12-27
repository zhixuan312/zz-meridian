/**
 * Contrast gate: every foreground the specifications put on a background, computed in every theme x accent
 * (WCAG 2.2 AA), the marks they mix from two colours, and the categorical chart palette held to the dataviz checks in
 * both themes.
 *
 *   node scripts/contrast.ts [--all]   prints failures (every pair with --all); exit 1 on any failure
 *
 * Text needs 4.5:1; focus rings, control outlines and chart marks need 3:1 (WCAG 1.4.11). Translucent colours
 * are composited over the background they sit on, which is itself composited over the ground.
 */
import { load, resolver, tokensOf, cssValue, worn, NS } from './tokens.ts';
import { parse, over, ratio, simulate, deltaE, oklchOf, hex, rgbToOklab, oklchToRgb } from '../src/lib/color.ts';
import { AVATARS, PAIRS, MIXES, SPARK, TEXT } from '../src/lib/contrast-pairs.ts';

/**
 * A token file, parsed once. Every theme x accent reads the same sets, so parsing them again for each of the eight was
 * the whole cost of this run: `load` re-reads and re-parses the JSON every time it is called.
 */
const files = new Map<string, ReturnType<typeof load>>();
const parsed = (f: string) => {
  if (!files.has(f)) files.set(f, load(f));
  return files.get(f)!;
};

/** Every custom property of one context, as raw CSS strings. `pointer` is 1 under a mouse or trackpad and 0 under a finger. */
export function context(theme: string, accent: string, pointer = 0): Record<string, string> {
  const { sets, mods } = resolver();
  const env: Record<string, string> = {};
  for (const f of sets) if (!f.startsWith('palette')) for (const t of tokensOf(parsed(f))) env[t.name] = cssValue(t);
  for (const t of tokensOf(parsed(mods.theme.contexts[theme]!))) env[t.name] = cssValue(t);
  const a = parsed(mods.accent.contexts[accent]!);
  for (const t of tokensOf(a)) env[t.name] = cssValue(t);
  Object.assign(env, Object.fromEntries(Object.entries(a.$extensions?.[NS]?.overrides?.[theme] ?? {}).map(([k, v]) => [k, String(v)])));
  env.pointer = String(pointer);
  return env;
}

/** A small arithmetic evaluator for the numbers a CSS custom property expresses with calc(). NaN on anything else. */
function evalCalc(expr: string): number {
  let i = 0;
  const ws = () => { while (/\s/.test(expr[i] ?? '')) i++; };
  const factor = (): number => {
    ws();
    if (expr[i] === '+') { i++; return factor(); }
    if (expr[i] === '-') { i++; return -factor(); }
    if (expr[i] === '(') { i++; const v = sum(); ws(); if (expr[i] === ')') i++; return v; }
    const m = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(expr.slice(i));
    if (!m) return NaN;
    i += m[0].length;
    return Number(m[0]);
  };
  const product = (): number => {
    let v = factor();
    for (ws(); expr[i] === '*' || expr[i] === '/'; ws()) {
      const op = expr[i++]!;
      const r = factor();
      v = op === '*' ? v * r : v / r;
    }
    return v;
  };
  const sum = (): number => {
    let v = product();
    for (ws(); expr[i] === '+' || expr[i] === '-'; ws()) {
      const op = expr[i++]!;
      const r = product();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  const v = sum();
  ws();
  return i === expr.length ? v : NaN;
}

/** Replace every calc() in a resolved CSS value, innermost first. */
function resolveCalc(v: string): string {
  let prev = '';
  for (let n = 0; n < 16 && v !== prev; n++) {
    prev = v;
    // A sum over a colour's own channels (`255 - r`) is `colour`'s to read.
    v = v.replace(/calc\(([^()]*)\)/g, (whole, e: string) => /\b[rgb]\b/.test(e) ? whole : evalCalc(e.replaceAll('%', '')) + (e.includes('%') ? '%' : ''));
  }
  return v;
}

function resolve(env: Record<string, string>, name: string, depth = 0): string {
  if (depth > 8) throw new Error(`cycle at --${name}`);
  let v = env[name];
  if (v === undefined) throw new Error(`--${name} is not defined`);
  v = v.replace(/var\(--([a-z0-9-]+)\)/g, (_, n) => resolve(env, n, depth + 1));
  return resolveCalc(v);
}

type Colour = [number, number, number, number];
/** Two colours mixed as `color-mix(in oklab, ...)` mixes opaque ones, `share` of the first. */
function inOklab(a: Colour, b: Colour, share: number): Colour {
  const [from, to] = [rgbToOklab(a), rgbToOklab(b)];
  const [L, x, y] = from.map((v, i) => v * share + to[i] * (1 - share));
  return [...oklchToRgb(L, Math.hypot(x, y), (Math.atan2(y, x) * 180) / Math.PI), 1];
}
/**
 * A colour as CSS writes it, with the two forms the look's own rules use: the inverse of another colour, and a
 * `color-mix(in srgb, ...)` of two, which counts each by its own opacity.
 */
function colour(css: string): Colour {
  const v = css.trim();
  if (v === 'transparent') return [0, 0, 0, 0];
  if (v === 'black') return [0, 0, 0, 1];
  const inverse = /^rgb\(from (.+) calc\(255 - r\) calc\(255 - g\) calc\(255 - b\)\)$/.exec(v);
  if (inverse) { const [r, g, b, a] = colour(inverse[1]!); return [1 - r, 1 - g, 1 - b, a]; }
  const mix = /^color-mix\(in srgb,(.*)\)$/.exec(v);
  const [first, second] = mix ? splitTop(mix[1]!, ',').map((x) => x.trim()) : [];
  const share = /^(.*\S)\s+([\d.]+)%$/.exec(first ?? '');
  if (!share || !second) return parse(v) as Colour;
  const p = Number(share[2]) / 100, a = colour(share[1]!), b = colour(second), alpha = a[3] * p + b[3] * (1 - p);
  const channel = (i: 0 | 1 | 2) => (alpha ? (a[i] * a[3] * p + b[i] * b[3] * (1 - p)) / alpha : 0);
  return [channel(0), channel(1), channel(2), alpha];
}
export const colorOf = (env: Record<string, string>, name: string) => colour(resolve(env, name));

/** Split a CSS value at top-level separators, leaving commas inside functions alone. */
function splitTop(s: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === sep && depth === 0) { out.push(s.slice(start, i)); start = i + 1; }
  }
  out.push(s.slice(start));
  return out;
}

/** The colours of a gradient's stops, or the single colour of a solid override. */
function gradientColours(css: string): string[] {
  const value = css.trim();
  if (!/(?:linear|radial|conic)-gradient\(/.test(value)) return [value];
  const open = value.indexOf('('), close = value.lastIndexOf(')');
  const inner = value.slice(open + 1, close);
  const out: string[] = [];
  for (const part of splitTop(inner, ',')) {
    const t = part.trim();
    if (/^(?:to\s|[+-]?[\d.]+(?:deg|rad|turn|grad)\b)/.test(t)) continue;
    const at = t.search(/(?:oklch|rgba?|hsla?|lab)\(|#/);
    if (at < 0) continue;
    if (t[at] === '#') {
      const m = /^#[0-9a-fA-F]{3,8}/.exec(t.slice(at));
      if (m) out.push(m[0]);
      continue;
    }
    const par = t.indexOf('(', at);
    let depth = 0, end = -1;
    for (let i = par; i < t.length; i++) {
      if (t[i] === '(') depth++;
      else if (t[i] === ')') { depth--; if (depth === 0) { end = i + 1; break; } }
    }
    if (end > 0) out.push(t.slice(at, end));
  }
  return out;
}

/** A colour measured on a background that is itself composited over the ground. */
function measureOn(env: Record<string, string>, fg: [number, number, number, number], bg: [number, number, number, number]) {
  const back = over(bg, colorOf(env, 'ground'));
  return ratio(over(fg, back), back);
}

function measure(env: Record<string, string>, fg: string, bg: string | string[]) {
  let back = colorOf(env, 'ground');
  for (const layer of Array.isArray(bg) ? bg : [bg]) back = over(colorOf(env, layer), back);
  return ratio(over(colorOf(env, fg), back), back);
}

/** A mixed mark on its background: both as they render over the ground, interpolated in OKLab as `color-mix(in oklab, ...)` does. */
function measureMix(env: Record<string, string>, fg: string, share: string, bg: string) {
  const back = over(colorOf(env, bg), colorOf(env, 'ground'));
  const p = Number(resolve(env, share));
  return ratio(inOklab(over(colorOf(env, fg), back) as Colour, back as Colour, p), back);
}

/** The light's heart on the Tile; the plain stroke in a look that gives off no light. */
function measureSpark(env: Record<string, string>) {
  const spark = colorOf(env, 'spark'), back = over(colorOf(env, SPARK.ground), colorOf(env, 'ground')) as Colour, { L, C } = oklchOf(back);
  if (/flat/.test(env.glow ?? '')) return ratio(over(spark, back) as Colour, back);
  const [, x, y] = rgbToOklab(back);
  const heart = L > SPARK.pale ? oklchToRgb(SPARK.dark, C, (Math.atan2(y, x) * 180) / Math.PI) : SPARK.lift.map((n, i) => Math.min(1, spark[i]! + n / 255));
  return ratio([...heart, 1] as Colour, back);
}

/** An avatar's initials on its own ground. */
function measureAvatar(env: Record<string, string>, tint: string) {
  const back = over(colorOf(env, 'surface'), colorOf(env, 'ground')) as Colour, hue = colorOf(env, tint);
  return ratio(inOklab(hue, colorOf(env, 'ink'), AVATARS.letters), inOklab(hue, back, AVATARS.ground));
}

/** The dataviz checks on the categorical slots: lightness band, chroma floor, adjacent CVD and normal-vision separation. */
function palette(theme: string) {
  const env = context(theme, resolver().mods.accent.default);
  const slots = [1, 2, 3, 4, 5, 6].map((i) => colorOf(env, `series-${i}`));
  const band = theme === 'light' ? [0.43, 0.77] : [0.48, 0.67];
  const fails: string[] = [];
  slots.forEach((c, i) => {
    const { L, C } = oklchOf(c);
    if (L < band[0] - 0.005 || L > band[1] + 0.005) fails.push(`series-${i + 1} ${hex(c)} lightness ${L.toFixed(3)} outside ${band.join('-')}`);
    // The first is the brand's own colour, and a grey brand is grey; the other five tell series apart.
    if (C < 0.1 && !(i === 0 && worn().name)) fails.push(`series-${i + 1} ${hex(c)} chroma ${C.toFixed(3)} under 0.10`);
  });
  let worstCvd = Infinity, worstNormal = Infinity;
  for (let i = 0; i < slots.length - 1; i++) {
    const [a, b] = [slots[i], slots[i + 1]];
    worstNormal = Math.min(worstNormal, deltaE(a, b));
    for (const k of ['protan', 'deutan'] as const) worstCvd = Math.min(worstCvd, deltaE(simulate(a, k), simulate(b, k)));
  }
  if (worstCvd < 8) fails.push(`adjacent CVD separation ${worstCvd.toFixed(1)} under 8`);
  if (worstNormal < 15) fails.push(`adjacent normal-vision separation ${worstNormal.toFixed(1)} under 15`);
  return { fails, worstCvd, worstNormal };
}

function main() {
  const all = process.argv.includes('--all');
  const { mods } = resolver();
  let fails = 0, count = 0;
  for (const theme of Object.keys(mods.theme.contexts)) {
    for (const accent of Object.keys(mods.accent.contexts)) {
      const env = context(theme, accent);
      const report = (r: number, min: number, what: string) => {
        count++;
        const ok = r >= min;
        if (!ok) fails++;
        if (all || !ok) console.log(`${ok ? 'ok  ' : 'FAIL'} ${theme.padEnd(5)} ${accent.padEnd(8)} ${r.toFixed(2).padStart(5)}:1 (needs ${min})  ${what}`);
      };
      for (const [fg, bg, min, what] of PAIRS) report(measure(env, fg, bg), min, `${fg} on ${[bg].flat().join('+')}: ${what}`);
      // What this look draws one way under a pointer and another under a finger is measured both ways.
      const pointing = context(theme, accent, 1);
      for (const [fg, bg, min, what] of PAIRS) if ([fg, bg].flat().some((n) => resolve(env, n) !== resolve(pointing, n))) report(measure(pointing, fg, bg), min, `${fg} on ${[bg].flat().join('+')} under a pointer: ${what}`);
      report(measureSpark(env), SPARK.min, 'spark on tile: the light on the Tile\'s scale');
      for (const tint of AVATARS.tints) report(measureAvatar(env, tint), AVATARS.min, `the initials on ${tint}`);
      for (const [fg, share, bg, min, what] of MIXES) report(measureMix(env, fg, share, bg), min, `${fg} at ${share} on ${bg}: ${what}`);
      // The label on the primary fill sits on a gradient: hold it to 4.5:1 at every stop, both ends included.
      // A preset marked legacy keeps its old values unchanged and is not held to this newer pair.
      if (!parsed(mods.accent.contexts[accent]!).$extensions?.[NS]?.legacy) {
        const fill = gradientColours(resolve(env, 'accent-fill'));
        const onFill = colorOf(env, 'on-fill');
        const fallback = resolve(env, 'on-fill') === resolve(env, 'on-accent') ? ' (on-accent on accent)' : '';
        fill.forEach((c, i) => {
          const where = fill.length === 2 ? (i === 0 ? 'top end' : 'bottom end') : `stop ${i + 1} of ${fill.length}`;
          report(measureOn(env, onFill, parse(c)), TEXT, `on-fill on accent-fill at the ${where}: primary button label${fallback}`);
        });
      }
    }
    const p = palette(theme);
    fails += p.fails.length;
    for (const f of p.fails) console.log(`FAIL ${theme} chart palette: ${f}`);
    if (all && !p.fails.length) console.log(`ok   ${theme} chart palette: worst adjacent CVD ${p.worstCvd.toFixed(1)}, normal ${p.worstNormal.toFixed(1)}`);
  }
  console.log(`contrast: ${count} pairs across every theme and accent, ${fails} failures`);
  process.exit(fails ? 1 : 0);
}

if (import.meta.main) main();
