import dark from '../../tokens/theme.dark.tokens.json';
import light from '../../tokens/theme.light.tokens.json';
import palette from '../../tokens/palette.tokens.json';
import { hex, parse } from './color.ts';

const THEMES = { dark, light };
const PALETTE = palette.palette as unknown as Record<string, Record<string, { $value?: unknown } | undefined> | undefined>;

/**
 * A token's colour as six hex digits, in any of the forms a token file can hold it: a reference into the palette, a colour
 * of the token format (its `hex`), or a colour as CSS writes it. Null for a value that is none of them.
 */
export function tokenHex(value: unknown): string | null {
  if (typeof value === 'object' && value !== null) return tokenHex((value as { hex?: unknown }).hex);
  if (typeof value !== 'string') return null;
  const ref = /^\{palette\.([^.]+)\.([^.}]+)\}$/.exec(value);
  if (ref) return tokenHex(PALETTE[ref[1]!]?.[ref[2]!]?.$value);
  try { return hex(parse(value)); } catch { return null; }
}

/** The hex of a theme's ground. For what cannot read a CSS variable: a meta tag, the manifest, a launch picture. */
export function groundOf(theme: 'dark' | 'light'): string {
  const ground = tokenHex(THEMES[theme].surface.ground.$value);
  if (!ground) throw new Error(`tokens/theme.${theme}.tokens.json: surface.ground is not a colour`);
  return ground;
}
