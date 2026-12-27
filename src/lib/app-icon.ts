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
import { tokenHex } from '@/lib/ground';
import { initialOf, logoSource } from '@/lib/logo';
import { BRAND, WORDMARK } from '@/styles/look';

const cfg: { name?: string; accent?: string; theme?: string; logo?: string; icon?: string; iconGround?: string } = app;

/** The install icons: 32 and 180 for the browser and iPhone, 192 and 512 for the manifest, 192 and 512 maskable. */
export const ICONS = ['any-32', 'any-180', 'any-192', 'any-512', 'maskable-192', 'maskable-512'] as const;

const readToken = (file: string) => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'tokens', file), 'utf8'));

/** The accent the project names, or the resolver's default when a caller gives none. No preset is named here. */
function accentName(): string {
  if (typeof cfg.accent === 'string' && cfg.accent.trim()) return cfg.accent.trim();
  const name = readToken('zz-meridian.resolver.json').modifiers?.accent?.default;
  if (typeof name !== 'string' || !name) throw new Error('no accent: app.accent is unset and the resolver names no default');
  return name;
}

/**
 * The installed fill and ink: the main button's colour and its words, as a brand's look or a project's own colour states
 * them, else worked out from the accent's numbers. Meridian's own look and a project's own colour are drawn from the dark
 * theme; a brand from the theme it starts in, which is the one it shows.
 */
export function accentColours() {
  const theme = BRAND && cfg.theme === 'light' ? 'light' : 'dark';
  const preset = readToken(`accent.${accentName()}.tokens.json`);
  const { accent } = readToken(`theme.${theme}.tokens.json`);
  const override = preset.$extensions?.['dev.zz.meridian']?.overrides?.[theme] ?? {};
  // A formula in the file is no colour here: what it is worked out from is.
  const stated = (name: string) => tokenHex(override[name] ?? (accent[name].$extensions ? null : accent[name].$value));
  const l = override['accent-l'] ?? accent['accent-l'].$value;
  const c = override['accent-c'] ?? preset.accent['accent-c'].$value;
  const h = override['accent-h'] ?? preset.accent['accent-h'].$value;
  const fill = stated('pigment') ?? hex(oklchToRgb(l, c, h));
  const ink = stated('on-pigment') ?? tokenHex(override['on-accent'] ?? accent['on-accent'].$value) ?? '#FFFFFF'; // allow-literal-colour: only if the on-accent token stops resolving
  return { fill, ink };
}

/** A theme's ground as its token file holds it now: the page behind the launch picture's icon. */
export function themeGround(theme: 'dark' | 'light'): string {
  const ground = tokenHex(readToken(`theme.${theme}.tokens.json`).surface?.ground?.$value);
  if (!ground) throw new Error(`tokens/theme.${theme}.tokens.json: surface.ground is not a colour`);
  return ground;
}

/**
 * The letter a brand's product stands on until it has a logo: the first of its name. The neutral mark is a drawing of
 * Meridian's, so it is Meridian's own look alone that falls back to it.
 */
export const markLetter = (): string | null => (BRAND ? initialOf(cfg.name ?? '') : null);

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

/**
 * The project's mark, where it is set and readable from `public/`: `app.logo`, or `app.icon` where the logo is a brand's
 * wordmark, which would be a line of dust in a square. Null draws the letter or the neutral mark.
 */
export function projectLogo(): string | null {
  return svgAt(WORDMARK ? cfg.icon : cfg.logo);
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
  const logo = projectLogo();
  const appIcon = svgAt(cfg.icon);
  let svg: string;
  let letter: { text: string; ink: string } | null = null;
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
    const text = logo ? null : markLetter();
    svg = logo ?? (text ? '' : neutralMark(accent.ink));
    if (text) letter = { text, ink: accent.ink };
    // 180 fills the whole square so iOS can cut its own corners; 192/512 keep the mark inside the central 80% so
    // every maskable crop keeps it; the maskable pair sits inside the 80% circle, where a 56% square's corners fall.
    inner = purpose === 'maskable' ? Math.round(size * 0.56) : purpose === 'any' && size === 180 ? Math.round(size * 0.68) : Math.round(size * 0.72);
    ground = background();
  }
  return { purpose, size, inner, ground, svg, letter, version: versionOf(letter ? JSON.stringify(letter) : svg, ground, inner) };
}

/** The same image element the install icon route renders, with optional style for the launch picture's rounded tile. */
export function iconElement(art: { inner: number; ground: string; svg: string; letter: { text: string; ink: string } | null }, style: CSSProperties = {}): ReactElement {
  const src = `data:image/svg+xml;base64,${Buffer.from(art.svg).toString('base64')}`;
  const box = { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: art.ground, ...style };
  if (art.letter) return createElement('div', { style: { ...box, color: art.letter.ink, fontSize: art.inner * 0.78, lineHeight: 1 } }, art.letter.text);
  return createElement(
    'div',
    { style: box },
    // satori's own image element, not a browser page
    createElement('img', { width: art.inner, height: art.inner, src, alt: '' }),
  );
}
