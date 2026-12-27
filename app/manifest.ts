import type { MetadataRoute } from 'next';
import { app } from '@/app.config';
import { installIcon } from '@/lib/app-icon';
import { groundOf } from '@/lib/ground';

/**
 * The installed app: its name, description and start address come from `app.config.ts`; its ground colour is the
 * theme's ground token (the app's chosen theme, dark by default). The icons are drawn by `app/icons/[icon]`.
 */
export default function manifest(): MetadataRoute.Manifest {
  const surface = groundOf((app as { theme?: string }).theme === 'light' ? 'light' : 'dark');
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
