/* eslint-disable @typescript-eslint/no-explicit-any -- DTCG token JSON files have no types; this file runs in Node, never in a page. */
/**
 * Generate the CSS of Layer 0 from the DTCG 2025.10 token files in tokens/.
 *
 *   node scripts/tokens.ts           write src/styles/tokens.css, theme.css, forms.css and look.ts
 *   node scripts/tokens.ts --check   exit 1 if any of them is out of date
 *
 * tokens.css holds the custom properties: core and the default theme (dark) on :root, the other theme under its
 * prefers-color-scheme query and under its [data-theme], each accent preset under [data-accent], and the
 * compact density under [data-density="compact"]. theme.css maps them into Tailwind v4 (`@theme inline`), after
 * resetting Tailwind's own scales, so a utility can only ever name a Meridian value. forms.css brings in the sheets of the look's
 * arrangement (src/styles/forms), and look.ts holds the few values of the
 * look that code reads.
 * Values DTCG cannot type (clamp(), oklch() built from variables, em tracking) keep their nearest typed value in
 * $value and the exact CSS in $extensions["dev.zz.meridian"].css.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const T = path.join(ROOT, 'tokens');
export const NS = 'dev.zz.meridian';

type Json = Record<string, any>;
type Token = { name: string; group: string; type: string; value: any; description: string; css?: string; raw: Json };

export function load(file: string): Json {
  return JSON.parse(fs.readFileSync(path.join(T, file), 'utf8'));
}

/** The resolver: the always-on sets, and each modifier's default and contexts. */
export function resolver() {
  const r = load('zz-meridian.resolver.json');
  const sets: string[] = Object.values(r.sets as Json).map((s: any) => s.sources[0].$ref);
  const mods: Record<string, { default: string; contexts: Record<string, string | null> }> = {};
  for (const [name, m] of Object.entries(r.modifiers as Json)) {
    mods[name] = { default: m.default, contexts: Object.fromEntries(Object.entries(m.contexts as Json).map(([k, v]: [string, any]) => [k, v[0]?.$ref ?? null])) };
  }
  return { sets, mods };
}

/** The brand this project wears (`scripts/brand.ts --look` writes it); an empty name is Meridian's own look. */
export const worn = (): { name: string; wordmark: number } => load('look.tokens.json').$extensions?.[NS]?.brand ?? { name: '', wordmark: 0 };

/** Tokens of a file, in file order, one level of groups deep (group -> token). */
export function tokensOf(file: Json): Token[] {
  const out: Token[] = [];
  for (const [group, g] of Object.entries(file)) {
    if (group.startsWith('$') || typeof g !== 'object') continue;
    for (const [name, t] of Object.entries(g as Json)) {
      if (name.startsWith('$')) continue;
      out.push({ name, group, type: t.$type, value: t.$value, description: t.$description ?? '', css: t.$extensions?.[NS]?.css, raw: t });
    }
  }
  return out;
}

function lookup(alias: string): any {
  const pal = load('palette.tokens.json');
  let node: any = pal;
  for (const part of alias.slice(1, -1).split('.')) node = node[part];
  return node.$value;
}

const num = (x: number) => (Number.isInteger(x) ? String(x) : String(Math.round(x * 10000) / 10000));
const dim = (d: { value: number; unit: string }) => (d.value === 0 ? '0' : num(d.value) + d.unit);

function color(v: any): string {
  if (typeof v === 'string') v = lookup(v);
  if (v.alpha !== undefined && v.alpha < 1) {
    const h = v.hex;
    return `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${num(v.alpha)})`;
  }
  return v.hex;
}

export function cssValue(t: Token): string {
  // No shade is a shade nobody sees, never `none`: a utility lists it beside a ring, and one `none` in a list voids the whole of it.
  if (t.type === 'shadow' && t.css === 'none') return '0 0 #0000';
  if (t.css) return t.css;
  const v = t.value;
  switch (t.type) {
    case 'color': return color(v);
    case 'dimension': return dim(v);
    case 'duration': return num(v.value) + v.unit;
    case 'string': return v;
    case 'cubicBezier': return `cubic-bezier(${v.map(num).join(',')})`;
    case 'fontFamily': return v.map((f: string) => (/\s/.test(f) ? `"${f}"` : f)).join(',');
    case 'fontWeight': case 'number': return num(v);
    case 'shadow': return (Array.isArray(v) ? v : [v]).map((s: any) =>
      [s.inset ? 'inset' : '', dim(s.offsetX), dim(s.offsetY), dim(s.blur), s.spread?.value ? dim(s.spread) : '', color(s.color)].filter(Boolean).join(' ')).join(',');
  }
  throw new Error(`cannot write a ${t.type} token (${t.name})`);
}

/**
 * A name and its value as CSS declares them. The Tile's light is lit channel by channel, and CSS cannot take a colour
 * apart in every browser, so `spark` is written with its three channels beside it.
 */
function declare(name: string, value: string): string[] {
  if (name !== 'spark') return [`--${name}:${value};`];
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
  if (!hex) throw new Error(`--spark is "${value}": write it as six hex digits, such as #E3B56D`);
  const [red, green, blue] = hex.slice(1).map((x) => parseInt(x, 16));
  return [`--spark:${value};`, `--spark-r:${red};`, `--spark-g:${green};`, `--spark-b:${blue};`];
}

const decls = (ts: Token[], indent: string) => {
  const out: string[] = [];
  let group = '';
  for (const t of ts) {
    if (t.group !== group) { group = t.group; out.push(`${indent}/* ${group} */`); }
    out.push(...declare(t.name, cssValue(t)).map((d) => indent + d));
  }
  return out;
};
/** Beside a theme's scheme, which of a logo's two drawings its ground shows (`.on-light` and `.on-dark` in base.css). */
const block = (sel: string, body: string[], scheme?: string) => [`${sel}{`, ...(scheme ? [`  color-scheme:${scheme};`, `  --on-light:${scheme === 'light' ? 'block' : 'none'};--on-dark:${scheme === 'light' ? 'none' : 'block'};`] : []), ...body, '}'];
/**
 * What each word of the look's `form` group stands for: the values the parts read. A word is a choice between ways of
 * drawing the engine already has, so a look picks one and adds none.
 *
 * Three are switches (1 or 0): with `tag-marked` a state that wants a look is a dot and a word too, and with `tag-quiet` a normal state under a pointer is a dot and a word and not a tag, and with
 * `tag-edge` a code in a chip has its edge and no fill. A length of 0 draws nothing: no edge on a tag, no line between rows.
 */
const FORMS: Record<string, Record<string, Record<string, string>>> = {
  tag: {
    quiet: { 'tag-quiet': '1', 'tag-edge': '0', 'tag-line': '0px', 'tag-dot': 'inline-block', 'tag-marked': '0' },
    marked: { 'tag-quiet': '1', 'tag-edge': '0', 'tag-line': '0px', 'tag-dot': 'inline-block', 'tag-marked': '1' },
    outlined: { 'tag-quiet': '0', 'tag-edge': '1', 'tag-line': '1px', 'tag-dot': 'none', 'tag-marked': '0' },
    filled: { 'tag-quiet': '0', 'tag-edge': '0', 'tag-line': '0px', 'tag-dot': 'none', 'tag-marked': '0' },
  },
  glow: { lit: { glow: '1' }, flat: { glow: '0' } },
  rules: { lines: { 'row-line': '1px' }, room: { 'row-line': '0px' } },
  density: { compact: { room: '0' }, comfortable: { room: '0' }, roomy: { room: '1' } },
};
/**
 * The words that arrange a page: where the navigation stands, what holds a part, how far the large words stand from the
 * small ones, and how the leading figure's days are drawn. Each word but the first has a sheet in `src/styles/forms`,
 * `<form>-<word>.css`, and `src/styles/forms.css` brings in the chosen ones alone, so a look pays for what it wears. The
 * first word is what base.css draws. The parts whose elements differ read the word itself (`buildLook`).
 */
const ARRANGE: Record<string, string[]> = { shell: ['side', 'top', 'inset'], hold: ['cards', 'open', 'bands', 'rows'], scale: ['even', 'fine', 'loud', 'small'], trend: ['pen', 'bars', 'line'] };
const chosen = (core: Token[]) => Object.entries(ARRANGE).map(([form, words]) => [form, wordOf(core, form, Object.fromEntries(words.map((w) => [w, w])))] as const);
/**
 * What `shade` puts in place of the theme files' own shades, which are `soft`. The scrim is dark in both themes, so a
 * shade is the scrim, thinned; a menu with no shade keeps the hairline that tells it from the card under it.
 */
const scrim = (share: number) => `color-mix(in srgb, var(--scrim) ${share}%, transparent)`;
const SHADES: Record<string, Record<string, string>> = {
  none: {
    'edge-lit': 'none', 'shadow-halo': 'none', 'glow-ground': 'none', 'glow-feature': 'none', 'shadow-card': 'none', 'shadow-raise': 'none',
    'shadow-overlay': '0 0 0 1px var(--line-strong)', 'shadow-control': 'none', 'shadow-accent': 'none', 'shadow-tile': 'none', 'shadow-marker': 'none',
  },
  soft: {},
  lifted: {
    'shadow-card': `0 1px 2px ${scrim(12)}, 0 10px 24px -14px ${scrim(36)}`,
    'shadow-control': `0 1px 2px ${scrim(14)}`,
    'shadow-accent': `0 1px 2px ${scrim(24)}`,
  },
};
/** What `glow` puts in place of the light and the glass: nothing shines, and the phone's bar is the paper of a menu with the rail's place on it. */
const GLOWS: Record<string, Record<string, string>> = {
  lit: {},
  flat: {
    'chart-glow-a': '0', 'glass-in': 'var(--on-place)', 'glass-in2': 'var(--ink-2)', 'glass-ac': 'var(--on-place)', 'glass-face': 'var(--surface-raised)', 'glass-face-bottom': 'var(--surface-raised)',
    'glass-blur': 'none', 'glass-edge': 'none', 'glass-shade': 'inset 0 0 0 1px var(--line)', 'glass-cast': 'var(--shadow-overlay)', 'glass-lens': 'var(--place)', 'glass-lens-shade': 'none', 'glass-held': 'var(--place)',
  },
};
/** The word a form is set to; a word the list does not hold stops the run, by name. */
function wordOf(core: Token[], form: string, words: object): string {
  const word = String(core.find((t) => t.name === form)?.value);
  if (!Object.hasOwn(words, word)) throw new Error(`tokens/look.tokens.json: ${form} is "${word}", and is one of ${Object.keys(words).join(', ')}`);
  return word;
}
/** The names every page may use from the engine and the look, in the resolver's order. */
const always = () => resolver().sets.flatMap((f) => (f.startsWith('palette') ? [] : tokensOf(load(f))));

/**
 * The embed bridge: on the MCP Apps surface, Meridian's neutral roles take the host's standard style variables, with
 * Meridian's own value for the theme as the fallback. Accent, status and chart colours never bridge: they carry meaning.
 */
const BRIDGE: Record<string, string> = {
  surface: '--color-background-primary',
  'surface-sunk': '--color-background-secondary',
  'surface-raised': '--color-background-primary',
  ink: '--color-text-primary',
  'ink-2': '--color-text-secondary',
  'ink-3': '--color-text-tertiary',
  line: '--color-border-primary',
  'line-strong': '--color-border-secondary',
  'radius-card': '--border-radius-lg',
  'radius-control': '--border-radius-md',
};

/**
 * A value that reads the accent or the pigment resolves against the scope that declares it, so it is repeated in every
 * scope that can change either, and so is a value that reads one of those. accent-fill, on-fill and on-pigment read them
 * too, and are declared per accent with the accent values.
 */
function rolesOf(themes: Token[][]): Set<string> {
  const reads = (t: Token) => [...(t.css ?? '').matchAll(/var\(--([a-z0-9-]+)/g)].map((m) => m[1]!);
  const roles = new Set<string>();
  for (const ts of themes) for (const t of ts) if (t.name !== 'accent-fill' && reads(t).some((n) => /^(?:accent-[hc]|pigment)$/.test(n))) roles.add(t.name);
  const moves = new Set([...roles, ...themes.flatMap((ts) => ts.filter((t) => t.group === 'accent').map((t) => t.name))]);
  for (let size = -1; size !== roles.size;) {
    size = roles.size;
    for (const ts of themes) for (const t of ts) if (t.group !== 'accent' && reads(t).some((n) => moves.has(n))) { roles.add(t.name); moves.add(t.name); }
  }
  // They are repeated once, for either theme.
  const [a, b] = themes.map((ts) => new Map(ts.map((t) => [t.name, t.css])));
  for (const n of roles) if (a!.get(n) !== b!.get(n)) throw new Error(`--${n} follows the accent in one theme file and not in the other: give both the same value, or both a colour of their own`);
  return roles;
}

/**
 * The generated file's header. It is written into a project's own `src/styles/tokens.css`, so it names only what holds in
 * every project: the layers by their folders, and the modifiers as this project's `tokens/` declares them.
 */
function header(mods: ReturnType<typeof resolver>['mods']): string {
  const modifier = (name: string) => {
    const m = mods[name]!;
    const others = Object.keys(m.contexts).filter((n) => n !== m.default);
    // A theme left unset follows the operating system, which may ask for the other one; the rest just fall back.
    const fallback = name === 'theme' ? `${m.default} on :root; unset, the operating system may ask for ${others.join(' or ')}` : `${m.default} by default`;
    return `data-${name}="${Object.keys(m.contexts).join('|')}"   ${fallback}`;
  };
  return `/* ZZ Meridian · Layer 0 · Tokens
 *
 * GENERATED by scripts/tokens.ts from tokens/*.tokens.json (W3C DTCG 2025.10). Edit the token files, not this one.
 *
 * Six layers, each using only the layers beneath it:
 *   0 Tokens      this file: values only, no selectors but the theme, accent and density scopes
 *   1 Base        src/styles/base.css and src/components/base: the ground, text roles, the shell and the grid
 *   2 Components  src/components/ui: single-purpose parts that never know which page they are on
 *   3 Patterns    src/components/patterns and charts: components composed for one dashboard job
 *   4 Pages       the app's routes, each an arrangement of patterns, with no styling of their own
 *   5 Product workspaces   src/app.config.ts: how a product is assembled from its pages, declared in the configuration;
 *                 not a folder of components
 *
 * Three independent modifiers, each settable on the root or on any subtree:
 *   ${modifier('theme')}
 *   ${modifier('accent')}
 *   ${modifier('density')}
 */
`;
}

export function buildCss(): string {
  const { mods } = resolver();
  const core = always();
  const shades = { ...SHADES[wordOf(core, 'shade', SHADES)]!, ...GLOWS[wordOf(core, 'glow', GLOWS)]! };
  const theme = (n: string) => tokensOf(load(mods.theme.contexts[n]!)).map((t) => (t.name in shades ? { ...t, css: shades[t.name] } : t));
  const first = mods.theme.default;
  const second = Object.keys(mods.theme.contexts).find((n) => n !== first)!;
  const themes: Record<string, Token[]> = { [first]: theme(first), [second]: theme(second) };
  const main = themes[first]!, other = themes[second]!;
  const named = rolesOf([main, other]);
  const isRole = (t: Token) => named.has(t.name);
  const roles = main.filter(isRole);
  const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
  const accents = Object.entries(mods.accent.contexts).map(([n, f]) => {
    const file = load(f!);
    return {
      n, file, tokens: tokensOf(file),
      overrides: Object.fromEntries([first, second].map((t) => [t, (file.$extensions?.[NS]?.overrides?.[t] ?? {}) as Json])),
    };
  });
  const def = accents.find((a) => a.n === mods.accent.default)!;

  // Every accent scope owns every accent value, not only the ones it changes: custom properties inherit from the
  // ancestor that declared them, so an accent nested in another would otherwise keep its neighbour's lightness,
  // opacity, sweep or on-accent. The values are merged per theme, with the preset's overrides winning over its own
  // tokens and the theme's values.
  const accentValues = (ts: Token[]) => ts.filter((t) => t.group === 'accent' && !isRole(t));
  const keys = [...new Set([
    ...Object.values(themes).flatMap((ts) => accentValues(ts).map((t) => t.name)),
    ...accents.flatMap((a) => a.tokens.map((t) => t.name)),
    ...accents.flatMap((a) => [first, second].flatMap((t) => Object.keys(a.overrides[t] ?? {}))),
  ])];
  const valueCache = new Map<string, Record<string, string>>();
  // An override is either a CSS value (a number, a hex colour, a gradient string) or, for accent-fill, the token's own
  // DTCG gradient: a list of colour stops. Both reduce to the CSS the custom property holds.
  // A solid accent-fill (an exact brand colour) is written as a gradient of that one colour: the button draws the fill
  // as an image, and a bare colour is not one.
  const overrideValue = (k: string, v: unknown): string => {
    if (typeof v === 'string') return k === 'accent-fill' && !v.includes('gradient(') ? `linear-gradient(180deg, ${v}, ${v})` : v;
    if (k === 'accent-fill' && Array.isArray(v)) {
      const stops = v.map((s: Json) => {
        const raw = s.color;
        const c = typeof raw === 'string' && !raw.startsWith('{') ? raw : color(raw);
        return typeof s.position === 'number' ? `${c} ${num(s.position * 100)}%` : c;
      });
      return `linear-gradient(180deg, ${stops.join(', ')})`;
    }
    return String(v);
  };
  const values = (a: (typeof accents)[number], t: string): Record<string, string> => {
    const id = `${a.n}\0${t}`;
    const cached = valueCache.get(id);
    if (cached) return cached;
    const fromTheme = new Map(themes[t]!.map((x) => [x.name, cssValue(x)]));
    const fromPreset = new Map(a.tokens.map((x) => [x.name, cssValue(x)]));
    const ov = a.overrides[t] ?? {};
    const out: Record<string, string> = {};
    for (const k of keys) {
      const v = hasOwn(ov, k) ? overrideValue(k, ov[k]) : fromPreset.get(k) ?? fromTheme.get(k);
      if (v === undefined) throw new Error(`accent "${a.n}" has no value for --${k} in the ${t} theme`);
      out[k] = v;
    }
    valueCache.set(id, out);
    return out;
  };

  // The root and the theme scopes carry the default accent's values: a page without data-accent must get all of them,
  // including the default preset's per-theme overrides.
  const themeWithDefault = (t: string): Token[] => {
    const vals = values(def, t);
    const seen = new Set<string>();
    const out = themes[t]!.map((tok) => {
      if (!isRole(tok) && hasOwn(vals, tok.name)) {
        seen.add(tok.name);
        return { ...tok, css: vals[tok.name] };
      }
      return tok;
    });
    const extra: Token[] = Object.keys(vals).filter((k) => !seen.has(k)).map((k) => ({
      name: k, group: 'accent', type: 'number', value: vals[k], description: '', css: vals[k], raw: {},
    }));
    if (extra.length) {
      const at = out.findIndex((tok) => tok.group === 'accent' && isRole(tok));
      out.splice(at < 0 ? out.length : at, 0, ...extra);
    }
    return out;
  };

  const L: string[] = [header(mods)];

  const forms = Object.entries(FORMS).flatMap(([form, words]) => Object.entries(words[wordOf(core, form, words)]!)).map(([k, v]) => `  --${k}:${v};`);
  L.push(...block(':root', [...decls(core, '  '), '  /* what the words of form stand for */', ...forms, ...decls(themeWithDefault(first), '  ')], first), '');
  L.push(`/* The ${second} theme, when the operating system asks for it and the page has not chosen. */`);
  L.push(`@media (prefers-color-scheme:${second}){`, ...block(`:root:not([data-theme="${first}"])`, decls(themeWithDefault(second), '    '), second).map((l) => '  ' + l), '}');
  L.push('/* A theme chosen explicitly, on the root or on any subtree. */');
  L.push(...block(`[data-theme="${second}"]`, decls(themeWithDefault(second), '  '), second));
  L.push(...block(`[data-theme="${first}"]`, decls(themeWithDefault(first), '  '), first), '');

  L.push('/* Accent presets. Each scope declares every accent value and repeats the roles, because a custom property');
  L.push('   resolves its var() where it is declared, not where it is used. */');
  for (const a of accents) {
    const body = (t: string) => Object.entries(values(a, t)).flatMap(([k, v]) => declare(k, v).map((d) => `  ${d}`));
    const s = `[data-accent="${a.n}"]`, sys = `:root:not([data-theme="${first}"])`;
    const at = (sel: string, t: string) => block(sel, body(t)).map((l) => '  ' + l);
    // A preset's values differ by theme, and both are set on any subtree, so the nearest theme scope must decide.
    // Ancestor selectors cannot say "nearest"; @scope can, by proximity. The unscoped rules first, all at the
    // specificity of one attribute so proximity outranks them, are what a browser without @scope gets.
    L.push(...block(s, body(first)));
    // The root itself keeps the full selector: it must outrank the system theme's own `${sys}` block, and can
    // match nothing nested.
    L.push(`@media (prefers-color-scheme:${second}){`, ...at(`${sys}${s},:where(${sys}) ${s}`, second), '}');
    L.push(...block(`:where([data-theme="${second}"])${s},:where([data-theme="${second}"]) ${s}`, body(second)));
    // A scoped selector matches the scope's root only through :scope; :where() keeps it at one attribute.
    const self = (sel: string) => `:where(:scope)${sel},${sel}`;
    for (const t of [first, second]) L.push(`@scope ([data-theme="${t}"]){`, ...at(self(s), t), '}');
    L.push(`@media (prefers-color-scheme:${second}){`, `  @scope (${sys}){`, ...at(self(s), second).map((l) => '  ' + l), '  }', '}');
    L.push(`@scope (${s}) to ([data-accent]:not(${s})){`, ...at(self(`[data-theme="${first}"]`), first), ...at(self(`[data-theme="${second}"]`), second), '}');
  }
  L.push(...block('[data-theme],[data-accent]', decls(roles, '  ')), '');

  L.push('/* The embed surface (MCP Apps): transparent planes, and the host\'s neutrals with Meridian\'s as the fallback. */');
  const bridge = (ts: Token[]) => ['  --frame:transparent;', '  --ground:transparent;', ...Object.entries(BRIDGE).map(([k, v]) => {
    const t = ts.find((x) => x.name === k) ?? core.find((x) => x.name === k)!;
    return `  --${k}:var(${v}, ${cssValue(t)});`;
  })];
  L.push(...block('[data-surface="embed"]', bridge(main)));
  L.push(`@media (prefers-color-scheme:${second}){`, ...block(`[data-surface="embed"]:not([data-theme="${first}"])`, bridge(other)).map((l) => '  ' + l), '}');
  L.push(...block(`[data-surface="embed"][data-theme="${first}"]`, bridge(main)));
  L.push(...block(`[data-surface="embed"][data-theme="${second}"]`, bridge(other)), '');

  L.push('/* Density. */');
  for (const [n, f] of Object.entries(mods.density.contexts)) if (f) L.push(...block(`[data-density="${n}"]`, decls(tokensOf(load(f)), '  ')));
  // A look that starts compact is compact before a script runs, until the person asks for the other one.
  if (wordOf(core, 'density', FORMS.density!) === 'compact') L.push(...block(':root:not([data-density="comfortable"])', decls(tokensOf(load(mods.density.contexts.compact!)), '  ')));
  return L.join('\n') + '\n';
}

/** Tailwind v4 bridge: reset Tailwind's scales, then expose only Meridian's names as utilities. */
export function buildTheme(): string {
  const { mods } = resolver();
  const core = always();
  const light = tokensOf(load(mods.theme.contexts.light!));
  const colors = light.filter((t) => t.type === 'color').map((t) => t.name);
  const by = (g: string) => core.filter((t) => t.group === g);
  const L = [
    '/* ZZ Meridian · the Tailwind v4 bridge. GENERATED by scripts/tokens.ts. Edit tokens/, not this file.',
    ' *',
    ' * Tailwind\'s own palette, type scale, radii, shadows and curves are reset, so a utility can only name a',
    ' * Meridian value: `bg-surface`, `text-ink-2`, `border-line`, `rounded-lg`, `text-sm`, `shadow-overlay`.',
    ' * Spacing is Tailwind\'s 4px multiplier (`p-6` is 24px), which is the Meridian scale. */',
    '@theme {',
    '  --color-*: initial;', '  --font-*: initial;', '  --text-*: initial;', '  --radius-*: initial;', '  --shadow-*: initial;',
    '  --inset-shadow-*: initial;', '  --drop-shadow-*: initial;', '  --ease-*: initial;', '  --tracking-*: initial;', '  --leading-*: initial;',
    '  --font-weight-*: initial;', '  --blur-*: initial;', '  --animate-*: initial;',
    '  --spacing: 4px;',
    '  --breakpoint-sm: 640px;', '  --breakpoint-md: 768px;', '  --breakpoint-lg: 1024px;', '  --breakpoint-xl: 1280px;', '  --breakpoint-2xl: 1600px;',
    '}',
    '@theme inline {',
    '  --color-transparent: transparent;', '  --color-current: currentColor;',
    ...colors.map((c) => `  --color-${c}: var(--${c});`),
    '  --font-sans: var(--font-sans);', '  --font-mono: var(--font-mono);',
    ...by('type').filter((t) => t.name.startsWith('text-')).map((t) => `  --${t.name}: var(--${t.name});`),
    ...by('type').filter((t) => t.name.startsWith('weight-')).map((t) => `  --font-weight-${t.name.slice(7)}: var(--${t.name});`),
    ...by('type').filter((t) => t.name.startsWith('leading-')).map((t) => `  --${t.name}: var(--${t.name});`),
    ...by('type').filter((t) => t.name.startsWith('tracking-')).map((t) => `  --${t.name}: var(--${t.name});`),
    ...by('radius').map((t) => `  --${t.name}: var(--${t.name});`),
    ...by('blur').map((t) => `  --${t.name}: var(--${t.name});`),
    ...light.filter((t) => t.type === 'shadow').map((t) => `  --${t.name}: var(--${t.name});`),
    ...by('motion').filter((t) => t.type === 'cubicBezier').map((t) => `  --${t.name}: var(--${t.name});`),
    '}',
  ];
  return L.join('\n') + '\n';
}

/** The values of the look that code reads: a chart fits its words and draws its paths itself, and a person starts at a density. */
export function buildLook(): string {
  const core = always();
  const of = (name: string) => core.find((t) => t.name === name)!.value;
  return [
    '/** GENERATED by scripts/tokens.ts from tokens/look.tokens.json. Edit that file, not this one. */',
    '',
    "/** How wide the face's words run beside Sora's, which every width counted in characters was measured on. */",
    `export const FACE_WIDTH = ${num(of('face-width'))};`,
    '/** The corner of a mark, in pixels, for a chart that draws its columns as one path. */',
    `export const RADIUS_MARK = ${num(of('radius-mark').value)};`,
    '/** The density a person who has not chosen one starts from. */',
    `export const START_DENSITY: 'comfortable' | 'compact' = '${wordOf(core, 'density', FORMS.density!) === 'compact' ? 'compact' : 'comfortable'}';`,
    "/** The brand whose look this is, as it writes itself; empty in Meridian's own. */",
    `export const BRAND: string = ${JSON.stringify(worn().name)};`,
    "/** How many times as wide as high the brand's logo is, where it is a wordmark; 0 where it is a square mark or there is none. */",
    `export const WORDMARK: number = ${num(worn().wordmark)};`,
    '/** How the look arranges a page, for the parts whose elements differ; everything else is a sheet in src/styles/forms. */',
    ...chosen(core).filter(([form]) => form === 'shell' || form === 'trend').map(([form, word]) => `export const ${form.toUpperCase()}: ${ARRANGE[form]!.map((w) => `'${w}'`).join(' | ')} = '${word}';`),
    '',
  ].join('\n');
}

/** The sheets of the look's arrangement: one for each word that is not the engine's own first. */
export function buildForms(): string {
  const sheets = chosen(always()).filter(([form, word]) => word !== ARRANGE[form]![0]).map(([form, word]) => `@import "./forms/${form}-${word}.css";`);
  return ['/* GENERATED by scripts/tokens.ts from tokens/look.tokens.json. Edit that file, not this one. */', ...sheets, ''].join('\n');
}

function main() {
  const out = { 'src/styles/tokens.css': buildCss(), 'src/styles/theme.css': buildTheme(), 'src/styles/look.ts': buildLook(), 'src/styles/forms.css': buildForms() };
  let stale = 0;
  for (const [file, css] of Object.entries(out)) {
    const p = path.join(ROOT, file);
    if (process.argv.includes('--check')) {
      if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== css) { console.log(`${file} is out of date: run node scripts/tokens.ts`); stale++; }
    } else {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, css);
      console.log(`${file}: ${css.length} bytes`);
    }
  }
  if (process.argv.includes('--check')) { console.log(stale ? '' : 'tokens: up to date'); process.exit(stale ? 1 : 0); }
}

if (import.meta.main) main();
