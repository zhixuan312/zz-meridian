'use client';

import { useId } from 'react';
import { app } from '@/app.config';
import { cn } from '@/lib/cn';
import { initialOf, logoSource } from '@/lib/logo';
import { BRAND, WORDMARK } from '@/styles/look';

const cfg: { name: string; logo?: string; logoDark?: string; icon?: string } = app;

/**
 * A drawing from `public/` at a fixed size, so nothing moves when it arrives; with a `dark` one, the ground it stands on
 * shows the one made for it (`.on-light` and `.on-dark` in src/styles/base.css), in any theme scope and before a script runs.
 */
export function Drawing({ src, dark, width, height, label, className }: { src: string; dark?: string | null; width: number; height: number; label?: string; className?: string }) {
  const one = (from: string, on?: string) => (
    // eslint-disable-next-line @next/next/no-img-element -- a local SVG from public/ at a fixed size; next/image adds nothing for it.
    <img src={from} width={width} height={height} alt={label ?? ''} className={cn('shrink-0', on, className)} />
  );
  return dark ? <>{one(src, 'on-light')}{one(dark, 'on-dark')}</> : one(src);
}

/**
 * The product's mark: `app.logo` when it is a root-relative local SVG path (with `app.logoDark` on a dark ground), or
 * `app.icon` where the logo is a brand's wordmark, which a square cannot hold; in a brand's look with neither, the name's
 * first letter on the brand's main colour; otherwise the neutral mark, an accent tile
 * holding a meridian, a trend crossed by the line that reads it. Beside the app name it is decorative (no `label`); on
 * its own, pass the app name as `label`. Sizes are 20, 24, 28 and 32.
 */
export function AppMark({ size = 24, className, label }: { size?: 20 | 24 | 28 | 32; className?: string; label?: string }) {
  // The sheen is one gradient per mark, and a page holds more than one mark: the Atlas draws one in the phone's bar and
  // one in the shelf, and both are mounted at every width, so a fixed id was a duplicate on every one of its pages and
  // `url(#am-sheen)` named two elements. Read before the logo branch, since a hook cannot come after an early return.
  // The id is cut to letters, digits, `-` and `_`: React's own ids carry punctuation that a `url(#…)` in a fill would
  // have to escape.
  const sheen = `am-sheen-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
  const logo = logoSource(WORDMARK ? cfg.icon : cfg.logo);
  // A finished icon is drawn to its edges, so its corners are the mark's to cut.
  if (logo) return <Drawing src={logo} dark={WORDMARK ? null : logoSource(cfg.logoDark)} width={size} height={size} label={label} className={cn(WORDMARK > 0 && 'rounded-sm', className)} />;
  if (BRAND) {
    return (
      <span {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} data-mark-letter className={cn('grid shrink-0 place-items-center rounded-sm bg-pigment leading-none text-on-pigment', className)} style={{ width: size, height: size, fontSize: size * 0.53, fontWeight: 'max(600, var(--weight-title))' }}>
        <span className="[text-box:trim-both_cap_alphabetic]">{initialOf(cfg.name)}</span>
      </span>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} className={cn('shrink-0', className)}>
      <rect width="24" height="24" rx="6.5" fill="var(--accent)" />
      <rect width="24" height="24" rx="6.5" fill={`url(#${sheen})`} />
      <path d="M4.5 15.5 8.2 11.6l3.1 2.4 4.2-5.6 4 3.6" fill="none" stroke="var(--on-accent)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M15.5 4.6v14.8" stroke="var(--on-accent)" strokeOpacity=".55" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="15.5" cy="8.4" r="1.9" fill="var(--on-accent)" />
      <defs>
        <linearGradient id={sheen} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--on-accent)" stopOpacity=".18" />
          <stop offset="1" stopColor="var(--on-accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
    </svg>
  );
}
