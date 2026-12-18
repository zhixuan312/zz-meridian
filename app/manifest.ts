import type { MetadataRoute } from 'next';
import { app } from '@/app.config';
import { installIcon } from '@/lib/install-icon';
import dark from '../tokens/theme.dark.tokens.json';
import light from '../tokens/theme.light.tokens.json';
import palette from '../tokens/palette.tokens.json';

/** Resolve a token reference such as `{palette.neutral.14-5}` to the hex the palette writes beside its value. */
function ground(theme: typeof dark | typeof light): string {
  const ref = String(theme.surface.ground.$value).match(/^\{palette\.([^.]+)\.([^.]+)\}$/);
  if (!ref) return '#000000'; // allow-literal-colour: only reached when a token no longer names a palette colour
  const group = (palette.palette as unknown as Record<string, Record<string, { $value?: { hex?: string } } | undefined>>)[ref[1]!];
  return group?.[ref[2]!]?.$value?.hex ?? '#000000'; // allow-literal-colour: token without a hex fallback
}

/**
 * The installed app: its name, description and start address come from `app.config.ts`; its ground colour is the
 * theme's ground token (the app's chosen theme, dark by default). The icons are drawn by `app/icons/[icon]`.
 */
export default function manifest(): MetadataRoute.Manifest {
  const surface = ground((app as { theme?: string }).theme === 'light' ? light : dark);
  return {
    id: '/',
    name: app.name,
    short_name: app.name,
    description: app.description,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: surface,
    theme_color: surface,
    icons: [192, 512].flatMap((size) =>
      (['any', 'maskable'] as const).map((purpose) => ({
        src: `/icons/${purpose}-${size}?v=${installIcon(`${purpose}-${size}`)!.version}`,
        sizes: `${size}x${size}`,
        type: 'image/png',
        purpose,
      })),
    ),
  };
}
