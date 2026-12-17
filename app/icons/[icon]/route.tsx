import fs from 'node:fs';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { app } from '@/app.config';
import { hex, oklchToRgb, parse } from '@/lib/color';
import { logoSource } from '@/lib/logo';
import palette from '../../../tokens/palette.tokens.json';
import darkTheme from '../../../tokens/theme.dark.tokens.json';

const cfg: { name: string; accent: string; logo?: string; iconGround?: string } = app;

/** The install icons: 32 and 180 for the browser and iPhone, 192 and 512 for the manifest, 192 and 512 maskable. */
export const ICONS = ['any-32', 'any-180', 'any-192', 'any-512', 'maskable-192', 'maskable-512'] as const;

export function generateStaticParams() {
  return ICONS.map((icon) => ({ icon }));
}

function paletteHex(ref: string): string | null {
  const m = ref.match(/^\{palette\.([^.]+)\.([^.]+)\}$/);
  if (!m) return null;
  const group = (palette.palette as unknown as Record<string, Record<string, { $value?: { hex?: string } } | undefined>>)[m[1]!];
  return group?.[m[2]!]?.$value?.hex ?? null;
}

function accentColours() {
  const accent = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'tokens', `accent.${cfg.accent}.tokens.json`), 'utf8'));
  const override = accent.$extensions?.['dev.zz.meridian']?.overrides?.dark ?? {};
  const l = override['accent-l'] ?? (darkTheme.accent as unknown as Record<string, { $value: number }>)['accent-l']!.$value;
  const c = accent.accent['accent-c'].$value as number;
  const h = accent.accent['accent-h'].$value as number;
  const fill = hex(oklchToRgb(l, c, h));
  const inkToken = darkTheme.accent['on-accent'].$value as string;
  const ink = paletteHex(inkToken) ?? '#FFFFFF'; // allow-literal-colour: only if the on-accent token stops resolving
  return { fill, ink };
}

/** The template's neutral mark: the trend crossed by the line that reads it, drawn in the ink colour. */
function neutralMark(ink: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <path d="M3.2 15.9 7.7 11.1l3.6 2.8 4.9-6.5 4.6 4.2" fill="none" stroke="${ink}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M17.4 2.8v18.4" stroke="${ink}" stroke-opacity=".55" stroke-width="1.5" stroke-linecap="round"/>
  <circle cx="17.4" cy="7.2" r="2.3" fill="${ink}"/>
</svg>`;
}

function logoSvg(): string | null {
  const source = logoSource(cfg.logo);
  if (!source) return null;
  try {
    const file = path.join(process.cwd(), 'public', source.replace(/^\/+/, ''));
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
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

export async function GET(_: Request, { params }: { params: Promise<{ icon: string }> }) {
  const { icon } = await params;
  if (!(ICONS as readonly string[]).includes(icon)) return new Response('Not found', { status: 404 });
  const [purpose, sizeText] = icon.split('-');
  const size = Number(sizeText);
  const accent = accentColours();
  const svg = logoSvg() ?? neutralMark(accent.ink);
  // 180 fills the whole square so iOS can cut its own corners; 192/512 keep the mark inside the central 80% so
  // every maskable crop keeps it; the maskable pair sits inside the 80% circle, where a 56% square's corners fall.
  const inner = purpose === 'maskable' ? Math.round(size * 0.56) : purpose === 'any' && size === 180 ? Math.round(size * 0.68) : Math.round(size * 0.72);
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: background() }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- satori's own image element, not a browser page */}
        <img width={inner} height={inner} src={src} alt="" />
      </div>
    ),
    { width: size, height: size },
  );
}
