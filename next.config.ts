import type { NextConfig } from 'next';

// Next.js's anonymous usage telemetry is off for `next dev` and `next build`; delete this line to send it.
process.env.NEXT_TELEMETRY_DISABLED ??= '1';

const config: NextConfig = {
  reactStrictMode: true,
  cacheComponents: true,
  partialPrefetching: true,
  devIndicators: false,
  // Smaller chunks are shared between pages instead of copied into each: with Turbopack's defaults every route's first
  // load carried a second copy of the shell and the shared UI. A chunk is also a script tag in the page's HTML, so the
  // size trades first-load JS against HTML; `node scripts/sizes.ts` measures both, and a product whose pages differ may tune it.
  experimental: {
    turbopackChunking: { minChunkSize: 35000, maxChunkCountPerGroup: 80 },
    // Offline detection and refusal of writes that cannot be sent: the worker answers a failed Server Action with 503
    // at once (public/sw.js), so Next never holds it and sends it after reconnection.
    useOffline: true,
    // A visited page is reused from the client cache for five minutes instead of being read again on every visit; the
    // live layer still replaces it when its data or a grant changes. A kept page is the worker's own copy (src/lib/kept.ts).
    staleTimes: { dynamic: 300, static: 300 },
  },
  // `pnpm test:release` sets MERIDIAN_TYPES_CHECKED for its one build, only after its own `tsc --noEmit` has
  // type-checked this tree with the same tsconfig, so the build does not check it twice. Every other `next build`
  // checks the types itself.
  typescript: { ignoreBuildErrors: process.env.MERIDIAN_TYPES_CHECKED === '1' },
  // Card specifications (README.md next to each component) are read at build time by the Design Atlas.
  outputFileTracingIncludes: {
    '/system/**': ['./src/**/*.md', './app/**/*.md', './docs/**/*.md', './decisions/**/*.md', './*.md', './tokens/**/*.json'],
    '/icon': ['./tokens/**/*.json'],
    '/icons/[icon]': ['./tokens/**/*.json', './public/**/*'],
    '/api/assistant': ['./docs/brief.md'],
  },
};

export default config;
