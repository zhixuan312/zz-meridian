import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type Tone = 'neutral' | 'accent' | 'positive' | 'warning' | 'critical';

/** `well` is a state that is as it should be ("Active", "200 OK"): neutral where the look keeps normal states quiet, positive where it draws every state as a tag. */
export type BadgeTone = Tone | 'well';

/** Each tone as a solid fill, for the dot beside a state's word. `accent` is a state that is only news, so it is `info`. */
export const TONE_FILL: Record<BadgeTone, string> = { neutral: 'bg-ink-3', well: 'dot-well', accent: 'bg-info', positive: 'bg-positive', warning: 'bg-warning', critical: 'bg-critical' };

/**
 * A short label for a state or a category. A status badge always says its state in words; the colour only repeats it. How
 * it is drawn is the look's word `tag`, read by `.tag` in src/styles/base.css.
 */
export function Badge({ tone = 'neutral', dot, className, children, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone; dot?: boolean }) {
  return (
    <span
      data-tone={tone}
      className={cn('tag text-xs', className)}
      {...rest}
    >
      {dot ? <span aria-hidden className={cn('tag-dot size-1.5 rounded-full', TONE_FILL[tone])} /> : null}
      {children}
    </span>
  );
}
