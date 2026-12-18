/**
 * Drawing shared by the install icons (`app/icons/[icon]`), the browser tab (`app/icon.ts`) and the iPhone launch
 * pictures (`app/launch/[image]`): the accent's fill and ink, the neutral mark, the project's logo or finished icon,
 * and the theme's ground. One copy, so the launch picture is the any-512 icon drawn on the page's ground rather than a
 * second drawing that can drift from it.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createElement, type CSSProperties, type ReactElement } from 'react';
import { app } from '@/app.config';
import { hex, oklchToRgb, parse } from '@/lib/color';
import { logoSource } from '@/lib/logo';

const cfg: { name?: string; accent?: string; logo?: string; icon?: string; iconGround?: string } = app;

/** The install icons: 32 and 180 for the browser and iPhone, 192 and 512 for the manifest, 192 and 512 maskable. */
export const ICONS = ['any-32', 'any-180', 'any-192', 'any-512', 'maskable-192', 'maskable-512'] as const;

type Palette = Record<string, Record<string, { $value?: { hex?: string } } | undefined>>;

const readToken = (file: string) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'tokens', file), 'utf8'));
let paletteCache: Palette | null = null;
const palette = (): Palette => (paletteCache ??= readToken('palette.tokens.json').palette as Palette);

function paletteHex(ref: string): string | null {
  const m = ref.match(/^\{palette\.([^.]+)\.([^.]+)\}$/);
  if (!m) return null;
  return palette()[m[1]!]?.[m[2]!]?.$value?.hex ?? null;
}

/** A token's colour value: a palette reference, or a literal colour a brand wrote (hex, oklch, rgb). */
function colour(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const mapped = paletteHex(value);
  if (mapped) return mapped;
  return value.startsWith('{') ? null : value;
}

/** The accent the project names, or the resolver's default when a caller gives none. No preset is named here. */
function accentName(): string {
  if (typeof cfg.accent === 'string' && cfg.accent.trim()) return cfg.accent.trim();
  const name = readToken('zz-meridian.resolver.json').modifiers?.accent?.default;
  if (typeof name !== 'string' || !name) throw new Error('no accent: app.accent is unset and the resolver names no default');
  return name;
}

/**
 * The accent's installed fill and ink: the dark theme's values with the preset's own overrides (lightness, chroma,
 * ink and the rest) applied, so a preset that fixes any of them draws them here too.
 */
export function accentColours() {
  const preset = readToken(`accent.${accentName()}.tokens.json`);
  const dark = readToken('theme.dark.tokens.json');
  const override = preset.$extensions?.['dev.zz.meridian']?.overrides?.dark ?? {};
  const l = override['accent-l'] ?? dark.accent['accent-l'].$value;
  const c = override['accent-c'] ?? preset.accent['accent-c'].$value;
  const h = preset.accent['accent-h'].$value;
  const fill = hex(oklchToRgb(l, c, h));
  const ink = colour(override['on-accent'] ?? dark.accent['on-accent'].$value) ?? '#FFFFFF'; // allow-literal-colour: only if the on-accent token stops resolving
  return { fill, ink };
}

/** A theme's ground token, resolved through the palette: the page behind the launch picture's icon. */
export function themeGround(theme: 'dark' | 'light'): string {
  const token = readToken(`theme.${theme}.tokens.json`).surface?.ground?.$value;
  const value = colour(token);
  if (!value) throw new Error(`tokens/theme.${theme}.tokens.json: surface.ground does not resolve to a colour`);
  return value;
}

/** The neutral mark, drawn when `logo` is unset: the trend crossed by the line that reads it, in the ink colour. */
function neutralMark(ink: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <path d="M3.2 15.9 7.7 11.1l3.6 2.8 4.9-6.5 4.6 4.2" fill="none" stroke="${ink}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M17.4 2.8v18.4" stroke="${ink}" stroke-opacity=".55" stroke-width="1.5" stroke-linecap="round"/>
  <circle cx="17.4" cy="7.2" r="2.3" fill="${ink}"/>
</svg>`;
}

function svgAt(value: string | undefined): string | null {
  const source = logoSource(value);
  if (!source) return null;
  try {
    const file = path.join(process.cwd(), 'public', source.replace(/^\/+/, ''));
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

/** The project's `app.logo` drawing when it is set and readable from `public/`, otherwise null. */
export function projectLogo(): string | null {
  return svgAt(cfg.logo);
}

function background(): string {
  const value = typeof cfg.iconGround === 'string' && cfg.iconGround.trim() ? cfg.iconGround.trim() : null;
  if (value) {
    try {
      const [r, g, b] = parse(value);
      return hex([r, g, b]);
    } catch {
      return value;
    }
  }
  return accentColours().fill;
}

/** First eight hex digits of a SHA-256 over the inputs the picture is drawn from. */
function versionOf(svg: string, ground: string, inner: number): string {
  return crypto.createHash('sha256').update(JSON.stringify([svg, ground, inner])).digest('hex').slice(0, 8);
}

/**
 * One install icon's drawing and its version, at the named size or at `sizeOverride` pixels for the same drawing
 * scaled (the launch picture asks for `any-512` at 48 points times its pixel ratio). Null for a name outside `ICONS`.
 */
export function installIcon(name: string, sizeOverride?: number) {
  if (!(ICONS as readonly string[]).includes(name)) return null;
  const [purpose, sizeText] = name.split('-');
  const size = sizeOverride ?? Number(sizeText);
  const logo = svgAt(cfg.logo);
  const appIcon = svgAt(cfg.icon);
  let svg: string;
  let inner: number;
  let ground: string;
  if (appIcon) {
    // A finished square icon brings its own ground: the any sizes show it at 100%, the maskable pair keeps it inside
    // the central 80% on iconGround (or the accent) so every mask crops ground, and the 32 is the small logo on a
    // transparent ground (or the icon itself when there is no logo).
    if (purpose === 'maskable') {
      svg = appIcon;
      inner = Math.round(size * 0.8);
      ground = background();
    } else if (size === 32) {
      svg = logo ?? appIcon;
      inner = size;
      ground = 'transparent';
    } else {
      svg = appIcon;
      inner = size;
      ground = 'transparent';
    }
  } else {
    const accent = accentColours();
    svg = logo ?? neutralMark(accent.ink);
    // 180 fills the whole square so iOS can cut its own corners; 192/512 keep the mark inside the central 80% so
    // every maskable crop keeps it; the maskable pair sits inside the 80% circle, where a 56% square's corners fall.
    inner = purpose === 'maskable' ? Math.round(size * 0.56) : purpose === 'any' && size === 180 ? Math.round(size * 0.68) : Math.round(size * 0.72);
    ground = background();
  }
  return { purpose, size, inner, ground, svg, version: versionOf(svg, ground, inner) };
}

/** The same image element the install icon route renders, with optional style for the launch picture's rounded tile. */
export function iconElement(art: { inner: number; ground: string; svg: string }, style: CSSProperties = {}): ReactElement {
  const src = `data:image/svg+xml;base64,${Buffer.from(art.svg).toString('base64')}`;
  return createElement(
    'div',
    { style: { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: art.ground, ...style } },
    // satori's own image element, not a browser page
    createElement('img', { width: art.inner, height: art.inner, src, alt: '' }),
  );
}
