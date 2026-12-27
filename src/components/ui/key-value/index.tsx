import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type KeyValueItem = {
  label: ReactNode;
  value: ReactNode;
  /** The whole value, when it is drawn as a node (a link, a method beside a route): the row's title, so a value the row cuts can still be read. A value that is text titles itself. */
  title?: string;
  action?: ReactNode;
  mono?: boolean;
  /** A value read in full (a path, an address, a list of links): it wraps instead of ending in an ellipsis. */
  wrap?: boolean;
};

/**
 * Facts about one thing, label and value per row, divided by hairlines: a request's method and status, a key's
 * scope and last use. Labels are quiet, values carry the reading; numbers are tabular so a column lines up.
 *
 * `columns={3}` is for a card the width of the page: each fact is a cell, its label over its value, three to a row on
 * the page's columns with a hairline between cells (src/styles/base.css, `[data-cols]`); under a finger the cells are
 * rows. The list then pads itself, so it stands straight inside its card with no body around it. A value a row or a
 * cell cuts keeps the whole of itself in its title.
 */
export function KeyValue({ items, columns = 1, className }: { items: KeyValueItem[]; columns?: 1 | 3; className?: string }) {
  if (columns === 3) {
    return (
      <dl data-cols="3" className={cn('min-w-0 px-(--card-pad) touch:divide-y touch:divide-line', className)}>
        {items.map((it, i) => {
          const unknown = it.value === null || it.value === undefined || it.value === '';
          return (
            <div key={i} className="min-w-0 py-3">
              <dt className="truncate text-xs leading-5 text-ink-3">{it.label}</dt>
              <dd title={unknown ? undefined : (it.title ?? (typeof it.value === 'string' || typeof it.value === 'number' ? String(it.value) : undefined))} className={cn('t-num truncate text-sm leading-5 text-ink', it.mono && 'font-mono text-xs')}>
                {unknown ? <span className="text-ink-3">—</span> : it.value}
              </dd>
            </div>
          );
        })}
      </dl>
    );
  }
  return (
    <div className={cn('@container min-w-0', className)}>
      <dl className="grid min-w-0 grid-cols-1">
        {items.map((it, i) => {
          // An unknown value is a dash, never a blank row or a "0" that was not measured.
          const unknown = it.value === null || it.value === undefined || it.value === '';
          return (
            <div key={i} className="flex min-h-11 min-w-0 items-center gap-4 border-b border-line py-2.5 last:border-0">
              <dt className="w-32 shrink-0 text-sm text-ink-3">{it.label}</dt>
              {/* The row's action is part of its value's definition: a `dl` row group may hold only a `dt` and its
                  `dd`s, and the button sat beside the value as a third child of the row. */}
              <dd
                title={it.wrap || unknown ? undefined : (it.title ?? (typeof it.value === 'string' || typeof it.value === 'number' ? String(it.value) : undefined))}
                className="t-num flex min-w-0 flex-1 items-center gap-4 text-sm text-ink"
              >
                <span
                  className={cn(
                    'min-w-0 flex-1',
                    // A value the row cuts keeps its whole text in its title, which a pointer reads and a phone cannot (issue
                    // #89). Below the width where a sentence value cannot fit beside its label the row wraps instead, the way
                    // `wrap` asks for, so nothing is left unreadable behind a hover that does not exist there.
                    it.wrap ? '[overflow-wrap:anywhere]' : 'truncate @max-[26rem]:whitespace-normal @max-[26rem]:[overflow-wrap:anywhere]',
                    it.mono && 'font-mono text-xs',
                  )}
                >
                  {unknown ? <span className="text-ink-3">—</span> : it.value}
                </span>
                {it.action ? <span className="-my-1 shrink-0">{it.action}</span> : null}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
