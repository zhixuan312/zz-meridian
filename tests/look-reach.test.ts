import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { compile } from 'tailwindcss';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Avatar } from '@/components/ui/avatar';
import { Providers } from '@/components/base/providers';
import { PREVIEW_LOADERS } from '@/system/preview-loaders';

/**
 * Whether what a look sets is drawn. A value is planted in the token files under each name, the generator writes the
 * stylesheets from them, every card's preview is rendered, and the planted value is looked for in what a rule or an
 * inline style gives an element of those previews. The cascade is not run: a rule that another one overrides counts.
 */
vi.mock('next/navigation', () => ({
  usePathname: () => '/', useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {}, refresh: () => {}, back: () => {} }),
  useSearchParams: () => new URLSearchParams(), useSelectedLayoutSegments: () => [], useParams: () => ({}), redirect: () => {}, notFound: () => {},
}));

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
type Name = { name: string; group: 'theme' | 'accent' | 'look'; type: string; by: 'set' | 'computed'; words?: string[] };
const names = (JSON.parse(read('tokens/look.schema.json')) as { names: Name[] }).names;
const NS = 'dev.zz.meridian';

type Rule = { selector: string; property: string; value: string };
/** The declarations of a stylesheet, each with the selector it stands under; a condition (`@media`) is let through. */
function rulesOf(css: string): Rule[] {
  const out: Rule[] = [], text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const walk = (from: number, selector: string): number => {
    let start = from, depth = 0;
    for (let i = from; i < text.length; i++) {
      const c = text[i];
      if (c === '(' || c === '[') depth++;
      else if (c === ')' || c === ']') depth--;
      else if (depth) continue;
      else if (c === '{') {
        const head = text.slice(start, i).trim();
        const inner = head.startsWith('@') ? (/^@(media|supports|layer|container)/.test(head) ? selector : '@none') : selector && head.includes('&') ? head.replaceAll('&', selector) : selector ? `${selector} ${head}` : head;
        i = walk(i + 1, inner);
        start = i + 1;
      } else if (c === ';' || c === '}') {
        const m = /^([\w-]+)\s*:\s*([\s\S]+)$/.exec(text.slice(start, i).trim());
        if (m && selector) out.push({ selector, property: m[1]!, value: m[2]! });
        start = i + 1;
        if (c === '}') return i;
      }
    }
    return text.length;
  };
  walk(0, '');
  return out;
}

/** A copy of what the generator reads, in a folder of its own, changed by `edit`, and the stylesheet it then writes. */
function generate(edit: (tokens: string) => void): string {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'zz-look-reach-'));
  try {
    fs.cpSync(path.join(ROOT, 'tokens'), path.join(copy, 'tokens'), { recursive: true });
    fs.mkdirSync(path.join(copy, 'scripts'));
    fs.copyFileSync(path.join(ROOT, 'scripts/tokens.ts'), path.join(copy, 'scripts/tokens.ts'));
    fs.writeFileSync(path.join(copy, 'package.json'), '{"type":"module"}');
    edit(path.join(copy, 'tokens'));
    execFileSync(process.execPath, ['scripts/tokens.ts'], { cwd: copy, stdio: 'pipe' });
    return fs.readFileSync(path.join(copy, 'src/styles/tokens.css'), 'utf8');
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
}
type TokenFile = Record<string, Record<string, { $type?: string; $value: unknown; $extensions?: Record<string, unknown> }>>;
function setIn(tokens: string, file: string, values: Record<string, { value: unknown; css?: string }>) {
  const at = path.join(tokens, file), json = JSON.parse(fs.readFileSync(at, 'utf8')) as TokenFile;
  for (const group of Object.values(json)) for (const [name, token] of Object.entries(group)) {
    const v = typeof token === 'object' && Object.hasOwn(values, name) ? values[name] : undefined;
    if (v) Object.assign(token, { $value: v.value, $extensions: v.css ? { [NS]: { css: v.css } } : undefined });
  }
  fs.writeFileSync(at, JSON.stringify(json));
}

/** Each set name's planted value, found in no other value: a colour of its own, a weight, a length. */
const planted = new Map(names.filter((n) => n.by === 'set' && !n.words).map((n, i) => {
  const hex = `#0A${(i + 16).toString(16).toUpperCase()}FE`;
  return [n.name, n.type === 'color' ? { value: { hex }, css: undefined, seek: hex }
    : n.type === 'fontWeight' ? { value: 301 + i, css: undefined, seek: String(301 + i) }
      : { value: { value: 0, unit: 'px' }, css: `${7000 + i}${n.name.startsWith('track') ? 'em' : 'px'}`, seek: `${7000 + i}` }];
}));

/** What the parts draw: every declaration a preview's element gets, and every custom property any of them may read. */
let drawn: string[] = [];
let locals = new Map<string, string[]>();

/** A value with its custom properties read: by the stylesheet's root, else by every rule that sets one. */
function resolved(value: string, root: Map<string, string>, seen: string[] = []): string {
  return value.replace(/var\(--([\w-]+)/g, (whole, name: string) => {
    if (seen.includes(name)) return whole;
    const own = [...(root.has(name) ? [root.get(name)!] : []), ...(locals.get(name) ?? [])];
    return `(${own.map((v) => resolved(v, root, [...seen, name])).join(' ')} /*${name}*/`;
  });
}
const rootOf = (css: string) => new Map(rulesOf(css).filter((r) => /^:root(?::not\(\[data-density="comfortable"\]\))?$/.test(r.selector) && r.property.startsWith('--')).map((r) => [r.property.slice(2), r.value] as const));
const drawnWith = (css: string) => { const root = rootOf(css); return drawn.map((d) => resolved(d, root)).join('\n'); };

beforeAll(async () => {
  // A person's tint is chosen by their name, so six names stand here for the six.
  const six = [...'abcdef'].map((name) => renderToStaticMarkup(createElement(Avatar, { name })));
  const markup = [...six, ...(await Promise.all(Object.values(PREVIEW_LOADERS).map(async (load) => renderToStaticMarkup(createElement(Providers, null, createElement((await load()).default))))))].join('\n');
  document.body.innerHTML = markup;
  const classes = new Set([...document.querySelectorAll('[class]')].flatMap((el) => [...el.classList]));
  const styles = ['theme', 'tokens', 'base', 'motion'].map((f) => read(`src/styles/${f}.css`)).join('\n').replace('@import "./forms.css";', '');
  const sheet = await compile(`@import "tailwindcss";\n${styles}`, {
    base: ROOT,
    loadStylesheet: async (id) => ({ path: id, base: ROOT, content: read(`node_modules/tailwindcss/${id === 'tailwindcss' ? 'index' : id.replace('./', '').replace(/\.css$/, '')}.css`) }),
  });
  const present = new Map<string, boolean>();
  const inPage = (selector: string) => {
    if (selector.startsWith(':root') || /^(html|body)\b/.test(selector)) return true;
    // A utility's rule stands on the class that asked for it, and only classes of the page were asked for.
    const first = /^\.((?:\\.|[\w-])+)/.exec(selector);
    if (first && (first[0] === selector || first[1]!.includes('\\'))) return classes.has(first[1]!.replace(/\\(.)/g, '$1'));
    if (!present.has(selector)) {
      // A state (`:hover`) is one the element may be in; a selector jsdom cannot read is asked for by its class alone.
      const still = selector.replace(/(?<!\\)::?(?:hover|focus-visible|focus-within|focus|active|disabled|before|after|placeholder|marker|selection|-webkit-[\w-]+)\b|\[data-held\]/g, '').replace(/(^|[\s>+~,(])(?=[,)]|$)/g, '$1*');
      let found = false;
      try { found = document.querySelector(still) !== null; } catch { found = [...selector.matchAll(/\.((?:\\.|[\w-])+)/g)].some((m) => classes.has(m[1]!.replace(/\\(.)/g, '$1'))); }
      present.set(selector, found);
    }
    return present.get(selector)!;
  };
  const rules = rulesOf(sheet.build([...classes])).filter((r) => r.selector !== '@none' && inPage(r.selector));
  drawn = [...rules.filter((r) => !r.property.startsWith('--')).map((r) => r.value), ...[...markup.matchAll(/ (?:style|fill|stroke|stop-color)="([^"]+)"/g)].map((m) => m[1]!)];
  locals = new Map();
  for (const r of rules) if (r.property.startsWith('--') && !r.selector.startsWith(':root')) locals.set(r.property.slice(2), [...(locals.get(r.property.slice(2)) ?? []), r.value]);
}, 60_000);

describe('every name of the look reaches a part', () => {
  it('a value planted under each name a brand sets is in what a part draws', () => {
    const css = generate((tokens) => {
      const values = Object.fromEntries([...planted].map(([name, p]) => [name, p]));
      for (const file of ['theme.dark.tokens.json', 'theme.light.tokens.json', 'look.tokens.json']) setIn(tokens, file, values);
      // The presets are Meridian's: what they put in place of a theme's value would stand over the planted one.
      for (const file of fs.readdirSync(tokens).filter((f) => f.startsWith('accent.'))) {
        const at = path.join(tokens, file), preset = JSON.parse(fs.readFileSync(at, 'utf8')) as { $extensions?: unknown };
        delete preset.$extensions;
        fs.writeFileSync(at, JSON.stringify(preset));
      }
    });
    const out = drawnWith(css);
    // A switch draws its chosen option once it has been measured, which no static page is: that its part asks for the two names is read in the source.
    const measured = ['chosen', 'chosen-line'], source = read('src/components/ui/segmented/index.tsx');
    expect(source).toMatch(/\bbg-chosen\b[^']*\bring-chosen-line\b/);
    expect([...planted].filter(([, p]) => !out.includes(p.seek)).map(([name]) => name)).toEqual(measured);
  });

  it('each word of a form changes what a part draws', () => {
    const own = JSON.parse(read('tokens/look.tokens.json')) as TokenFile;
    const now = drawnWith(read('src/styles/tokens.css'));
    // How a page is arranged is a sheet of its own for each word, held in tests/look-arrange.test.ts.
    for (const form of names.filter((n) => n.words && !['shell', 'hold', 'scale', 'trend'].includes(n.name))) {
      for (const word of form.words!.filter((w) => w !== own.form![form.name]!.$value)) {
        expect(drawnWith(generate((tokens) => setIn(tokens, 'look.tokens.json', { [form.name]: { value: word } }))) === now, `${form.name}: ${word}`).toBe(false);
      }
    }
    expect(() => generate((tokens) => setIn(tokens, 'look.tokens.json', { tag: { value: 'dotted' } }))).toThrow(/tag is "dotted", and is one of quiet, marked, outlined, filled/);
  });

  it('every name the engine works out is read by a part, by another name or by a chart', () => {
    const out = drawnWith(read('src/styles/tokens.css'));
    // A chart draws itself once it has been measured, and the rail its marker: what only those read is looked for in their source.
    const parts = fs.readdirSync(path.join(ROOT, 'src/components'), { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('preview.tsx')).map((f) => read(`src/components/${f}`)).join('\n') + read('src/styles/motion.css');
    const reads = (n: Name) => out.includes(`/*${n.name}*/`) || new RegExp(`(?:--|shadow-)${n.name.replace(/^shadow-/, '')}\\b`).test(parts) || (n.name === 'face-width' && parts.includes('FACE_WIDTH'));
    // Read by nothing in this look: the strengths of the glows it has none of, and what the phone's glass is only measured against.
    const unread = ['accent-a-feature', 'accent-a-glow', 'accent-a-halo', 'glass-under'];
    expect(names.filter((n) => n.by === 'computed' && !reads(n)).map((n) => n.name).sort()).toEqual(unread);
  });
});
