import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type SentenceRow = { key: string; label?: string; text: ReactNode };

/**
 * A list of sentences, each a fact the records show: one row a sentence, a hairline between rows, every row of a list
 * one height. A list the width of the page is one line a row; `narrow`, for a list in one column of three, gives each
 * row two lines, and a third to a sentence that needs it. A row may open with a short `label` saying what kind of fact it is, in a column of its own.
 */
export function SentenceRows({ rows, narrow, className }: { rows: SentenceRow[]; narrow?: boolean; className?: string }) {
  return (
    <ul data-sentence-rows className={cn('flex flex-col', className)}>
      {rows.map((r) => (
        <li key={r.key} className={cn('flex min-w-0 items-center gap-4 border-t border-line py-2 text-sm first:border-0', narrow ? 'min-h-16' : 'min-h-11')}>
          {r.label ? <span className="t-eyebrow w-16 shrink-0">{r.label}</span> : null}
          <span className={cn('min-w-0 text-pretty text-ink', narrow && 'line-clamp-3')}>{r.text}</span>
        </li>
      ))}
    </ul>
  );
}
