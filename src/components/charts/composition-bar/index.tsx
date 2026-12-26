import { cn } from '@/lib/cn';
import { FORMATTERS } from '@/lib/format';
import { SERIES_SLOTS, SERIES_VAR, stackPart, type SeriesSlot } from '@/components/charts/scale';
import { compositionTotal, MOST_PARTS } from '@/logic/derivations';

export type Part = { label: string; value: number; color?: SeriesSlot | 'accent' | 'neutral' | 'neutral-ink' | 'positive' | 'warning' | 'critical' };

const fill = (c: Part['color'], i: number, stack: number | null) =>
  c === 'positive' || c === 'warning' || c === 'critical' ? `var(--${c})` : c === 'neutral-ink' ? 'var(--ink-2)' : c === undefined && stack !== null ? stackPart(i, stack) : SERIES_VAR(c ?? ((i + 1) as SeriesSlot));

/**
 * The parts drawn: as given up to the palette's six, and past it the first five and "Other", the sum of the rest above
 * zero, in the neutral: a part below zero is no share of the whole, folded or not. A seventh slot names no colour
 * (`--series-7`), and its part drew transparent: its share gone from the bar and its swatch blank in the key. A stacked
 * bar folds as the stacked Column chart does, past four, and its Other takes the stack's colour for its place.
 */
function drawn(parts: Part[], stacked: boolean): Part[] {
  const most = stacked ? MOST_PARTS : SERIES_SLOTS;
  if (parts.length <= most) return parts;
  const rest = parts.slice(most - 1);
  return [...parts.slice(0, most - 1), { label: 'Other', value: rest.reduce((n, p) => n + Math.max(0, p.value), 0), color: stacked ? undefined : 'neutral' }];
}

/** A part's share of the whole: to one decimal under 10%, so a small part is not rounded to zero, and a part above none
 *  too small for that decimal reads `<0.1%`; a part of none reads `0%`. */
const share = (value: number, total: number) => {
  const pct = (Math.max(0, value) / total) * 100;
  if (pct > 0 && pct < 0.05) return '<0.1%';
  return `${pct.toFixed(pct > 0 && Number(pct.toFixed(1)) < 10 ? 1 : 0)}%`;
};

/** One whole split into its parts: a single bar with a 2px gap between segments, and a legend that carries the numbers. */
export function CompositionBar({
  parts: given,
  format = FORMATTERS.count,
  label,
  legend = true,
  stacked = false,
  rows = false,
  className,
}: {
  parts: Part[];
  format?: (n: number) => string;
  label: string;
  /** The key under the bar. Off where the bar is a mark inside a tile: hover names each part, and the key stays for screen readers. */
  legend?: boolean;
  /** The parts are the parts a stacked chart on the same page draws: a part with no colour takes the one-hue stack by
   *  its place, as the stacked Trend and Column charts draw it, so a part is one colour wherever it is drawn. */
  stacked?: boolean;
  /** The key as rows, a part a row with its share and its value at the row's end: for a bar that stands beside a list and is as tall as it. */
  rows?: boolean;
  className?: string;
}) {
  const parts = drawn(given, stacked);
  const total = compositionTotal(parts);
  const stack = stacked ? parts.length : null;
  return (
    <figure aria-label={label} className={cn('@container min-w-0', rows && 'flex flex-col', className)}>
      <div className="reveal-x flex h-2.5 gap-0.5 overflow-hidden rounded-full">
        {parts.map((p, i) => (
          <div key={i} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(Math.max(0, p.value) / total) * 100}%`, minWidth: 3, background: fill(p.color, i, stack) }} title={`${p.label}: ${format(p.value)}`} />
        ))}
      </div>
      {rows ? (
        <figcaption className="mt-5.5 flex flex-col">
          {parts.map((p, i) => (
            <div key={i} className="flex h-11.5 min-w-0 items-center gap-2 border-b border-line text-sm last:border-0">
              <span aria-hidden className={cn('size-2 shrink-0 rounded-xs', stacked && 'ring-1 ring-ink-3')} style={{ background: fill(p.color, i, stack) }} />
              <span className="min-w-0 flex-1 truncate text-ink-2">{p.label}</span>
              <span className="t-num t-caption">{share(p.value, total)}</span>
              <span className="t-num w-16 text-right font-medium">{format(p.value)}</span>
            </div>
          ))}
        </figcaption>
      ) : (
      // The key is one line of words that wraps, as every chart's key is: columns of its own would be lines the page does not have.
      <figcaption className={legend ? 'mt-3 flex flex-wrap items-center gap-x-8 gap-y-1.5' : 'sr-only'}>
        {parts.map((p, i) => (
          <div key={i} className="flex min-w-0 items-center gap-1.5 text-xs text-ink-2">
            {/* A stacked part fades toward the surface, so its swatch is drawn on a hairline, as the stacked charts' are. */}
            <span aria-hidden className={cn('size-2 rounded-xs', stacked && 'ring-1 ring-ink-3')} style={{ background: fill(p.color, i, stack) }} />
            {p.label}
            <span className="t-num ml-1 text-sm font-medium text-ink">{share(p.value, total)}</span>
            <span className="t-num t-caption">{format(p.value)}</span>
          </div>
        ))}
      </figcaption>
      )}
    </figure>
  );
}
