import { ImageResponse } from 'next/og';
import { app } from '@/app.config';
import { iconElement, installIcon, themeGround } from '@/lib/app-icon';
import { LAUNCH_IMAGES, launchImage } from '@/lib/launch';

const cfg = app as typeof app & { theme?: 'dark' | 'light' };

/** One PNG per iPhone screen and theme, built statically at build time. */
export function generateStaticParams() {
  return LAUNCH_IMAGES.map((image) => ({ image }));
}

export async function GET(_: Request, { params }: { params: Promise<{ image: string }> }) {
  const { image } = await params;
  const spec = launchImage(image);
  if (!spec) return new Response('Not found', { status: 404 });
  const art = installIcon('any-512', 48 * spec.ratio);
  if (!art) return new Response('Not found', { status: 404 });
  const fixed = cfg.theme === 'dark' || cfg.theme === 'light' ? cfg.theme : null;
  const ground = themeGround(fixed ?? spec.theme);
  const side = 48 * spec.ratio;
  const tile = iconElement(art, { width: side, height: side, borderRadius: side * 0.225, overflow: 'hidden' });
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: ground }}>
      {tile}
    </div>,
    { width: spec.width, height: spec.height },
  );
}
