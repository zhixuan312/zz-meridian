import { ImageResponse } from 'next/og';
import { ICONS, iconElement, installIcon } from '@/lib/app-icon';

/** The install icons: 32 and 180 for the browser and iPhone, 192 and 512 for the manifest, 192 and 512 maskable. */
export { ICONS };

export function generateStaticParams() {
  return ICONS.map((icon) => ({ icon }));
}

export async function GET(_: Request, { params }: { params: Promise<{ icon: string }> }) {
  const { icon } = await params;
  const drawn = installIcon(icon);
  if (!drawn) return new Response('Not found', { status: 404 });
  return new ImageResponse(iconElement(drawn), { width: drawn.size, height: drawn.size });
}
