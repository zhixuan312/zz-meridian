import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import localFont from 'next/font/local';
import { app } from '@/app.config';
import { PREPAINT } from '@/lib/preferences';
import { KeptRuntime } from '@/lib/kept';
import { startupImages } from '@/lib/launch';
import { Providers } from '@/components/base/providers';
import './globals.css';

/* The faces ship with the template (src/styles/fonts, Geist and Geist Mono from geist@1.8.2, under their licence there),
   so a build fetches nothing; next/font hands them to the tokens as --font-face-sans and --font-face-mono. Each file is
   the variable face cut to Latin and Latin Extended plus the arrows, minus and command key the product draws, with every
   axis and feature kept: the whole face is twice the size, and the preloaded file competes with a phone's first bytes.
   Another script falls back to the system face. The cut: fontTools' pyftsubset with --layout-features='*' and those
   ranges, as the 0.37.0 changelog lists them. */
// v3 prototype: the family's face, Sora (latin cut, from the family's own client build), in place of Geist.
const sans = localFont({ src: '../src/styles/fonts/Sora-Variable.woff2', weight: '100 800', variable: '--font-face-sans', display: 'swap' });
// v10 prototype: one face. The family has no monospace (an ID, a key and a line of code are the sans with tabular
// figures, src/styles/v7.css), so no second file is preloaded on any page.

export const metadata: Metadata = {
  title: { default: app.name, template: `%s · ${app.name}` },
  description: `${app.name}: ${app.description}`,
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: app.name, statusBarStyle: 'default', startupImage: startupImages() },
  // Next maps appleWebApp.capable to the generic tag only; iOS reads its startup images with the Apple-named tag.
  other: { 'apple-mobile-web-app-capable': 'yes' },
};

/* The browser chrome's colour is a meta tag, which cannot read a CSS variable: these are the two grounds, by hand. */
export const viewport: Viewport = {
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#EDF0F8' }, // allow-literal-colour: ground, light
    { media: '(prefers-color-scheme: dark)', color: '#090A0F' }, // allow-literal-colour: ground, dark
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-accent={app.accent}
      className={sans.variable}
      suppressHydrationWarning
      style={
        {
          '--safe-top': 'env(safe-area-inset-top, 0px)',
          '--safe-right': 'env(safe-area-inset-right, 0px)',
          '--safe-bottom': 'env(safe-area-inset-bottom, 0px)',
          '--safe-left': 'env(safe-area-inset-left, 0px)',
        } as React.CSSProperties
      }
    >
      <head>
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/any-180" />
        <script dangerouslySetInnerHTML={{ __html: PREPAINT }} />
      </head>
      <body>
        <Providers>
          {children}
          {/* KeptRuntime reads the address (usePathname) and the offline API: behind its own boundary, that read stays
              out of the page's shell, so a parameter the build did not know still prerenders the page around it. */}
          <Suspense fallback={null}>
            <KeptRuntime />
          </Suspense>
        </Providers>
      </body>
    </html>
  );
}
