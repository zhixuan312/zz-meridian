import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { StatusDot, TONE_WORD } from '@/components/ui/status-dot';

/**
 * A page head's one line when it reports what is not normal: the state's dot with its word for a reader who cannot see
 * the colour, the sentence, and an arrow to the page where it is handled. One line under a pointer; under a finger it
 * wraps rather than losing its end. Under a pointer it is a row of its own in the line, so the line is exactly one line
 * high: as an inline box it made the head one pixel taller than every other page's.
 */
export function HeadStatus({ href, children }: { href: string; children: ReactNode }) {
  return (
    // Not prefetched: the line stands in the first view of the page the product opens on, and a phone at rest fetches no
    // route before a press, as its bar's places do not.
    <Link href={href} prefetch={false} className="inline-flex max-w-full min-w-0 items-start gap-2 transition-colors duration-(--dur-hover) hover:text-ink desk:flex desk:w-fit">
      <StatusDot tone="warning" label={TONE_WORD.warning} className="mt-[0.55em]" />
      <span className="min-w-0 text-pretty desk:truncate">{children}</span>
      <ArrowRight aria-hidden className="mt-[0.4em] size-3.5 shrink-0" />
    </Link>
  );
}
