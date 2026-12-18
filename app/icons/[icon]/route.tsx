import { ImageResponse } from 'next/og';
import { ICONS, installIcon } from '@/lib/install-icon';

/** The install icons: 32 and 180 for the browser and iPhone, 192 and 512 for the manifest, 192 and 512 maskable. */
export { ICONS };

export function generateStaticParams() {
  return ICONS.map((icon) => ({ icon }));
}

export async function GET(_: Request, { params }: { params: Promise<{ icon: string }> }) {
  const { icon } = await params;
  const drawn = installIcon(icon);
  if (!drawn) return new Response('Not found', { status: 404 });
  const { svg, inner, ground, size } = drawn;
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: ground }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- satori's own image element, not a browser page */}
        <img width={inner} height={inner} src={src} alt="" />
      </div>
    ),
    { width: size, height: size },
  );
}
