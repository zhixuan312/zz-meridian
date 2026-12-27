import dark from '../../tokens/theme.dark.tokens.json';
import light from '../../tokens/theme.light.tokens.json';
import palette from '../../tokens/palette.tokens.json';

const THEMES = { dark, light };
const PALETTE = palette.palette as unknown as Record<string, Record<string, { $value?: { hex?: string } } | undefined> | undefined>;

/**
 * The hex of a theme's ground as the palette writes it: the theme's `surface.ground` reference, such as
 * `{palette.neutral.15-5}`, resolved in the palette. For what cannot read a CSS variable: a meta tag, the manifest.
 */
export function groundOf(theme: 'dark' | 'light'): string {
  const ref = /^\{palette\.([^.]+)\.([^.}]+)\}$/.exec(String(THEMES[theme].surface.ground.$value));
  const hex = ref ? PALETTE[ref[1]!]?.[ref[2]!]?.$value?.hex : undefined;
  if (!hex) throw new Error(`tokens/theme.${theme}.tokens.json: surface.ground names no palette colour`);
  return hex;
}
