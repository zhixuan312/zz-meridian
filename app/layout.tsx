import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import { app } from '@/app.config';
import { groundOf } from '@/lib/ground';
import { PREPAINT } from '@/lib/preferences';
import { KeptRuntime } from '@/lib/kept';
import { startupImages } from '@/lib/launch';
import { Providers } from '@/components/base/providers';
import { face } from '@/styles/face';
import './globals.css';

export const metadata: Metadata = {
  title: { default: app.name, template: `%s · ${app.name}` },
  description: `${app.name}: ${app.description}`,
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: app.name, statusBarStyle: 'default', startupImage: startupImages() },
  // Next maps appleWebApp.capable to the generic tag only; iOS reads its startup images with the Apple-named tag.
  other: { 'apple-mobile-web-app-capable': 'yes' },
};

/* The browser chrome's colour is a meta tag, which cannot read a CSS variable: each scheme's ground, from the tokens. */
export const viewport: Viewport = {
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: groundOf('light') },
    { media: '(prefers-color-scheme: dark)', color: groundOf('dark') },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-accent={app.accent}
      className={face.variable}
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
