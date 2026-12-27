'use client';

import Link from 'next/link';
import { cn } from '@/lib/cn';
import { FORMATTERS } from '@/lib/format';
import { heldTicks } from '@/components/charts/scale';
import { useSize } from '@/components/charts/use-size';
import { FACE_WIDTH } from '@/styles/look';

export type RangeItem = { key: string; label: React.ReactNode; from: number | null; to: number | null; href?: string };

/** About the width of one character of a row's figure (`text-2xs`), in px, and the space between a word and its neighbour. */
const CH = 7.5 * FACE_WIDTH, GAP = 4;
/** One character of a word under the plot: "350ms" has no narrow letters or spaces to even it out, as a row's figure has. */
const WORD_CH = 8 * FACE_WIDTH;
/** How far an end mark reaches past the value it stands at: half its 8px and its 1px ring. */
const MARK = 5;
/** The plot's width in px taken until it is measured: a phone's, so a word drawn at first is never taken away at a wider one. */
const NARROW = 72;
/** The strip's row height and the segment's own height inside it. */
const ROW = 20, SEGMENT = 8;

type Word = { key: string; text: string; at: number; reference: boolean };

/**
 * The words under a plot `width` px wide: which are drawn, and where each starts, as CSS that holds at any width. Every
 * word is centred on its level and kept inside the plot. A reference is what the rows are read against, so it keeps its
 * word: two that would touch stand side by side in their order, and only where the plot cannot hold both does the last
 * one given go. A level is drawn when it is clear of every reference and of the levels drawn before it, the two ends
 * first.
 */
function wordsUnder(levels: Word[], references: Word[], width: number) {
  // A point or a comma takes about half a character, so "1.2s" is not left out of a phone's plot that has room for it.
  const wide = (w: Word) => (w.text.length - (w.text.match(/[.,]/g)?.length ?? 0) / 2) * WORD_CH + GAP;
  const room = (ws: Word[]) => ws.reduce((sum, w) => sum + wide(w) + GAP, -GAP);
  let named = references;
  while (named.length > 1 && room(named) > width) named = named.slice(0, -1);
  named = [...named].sort((a, b) => a.at - b.at);
  const drawn: (Word & { wide: number; from: number; left: string })[] = [];
  // Starts no earlier than `from`, in px and as CSS, and leaves `keep` px for itself and the words that follow it.
  const place = (w: Word, from: number, css: string, keep: number) => ({
    ...w,
    wide: wide(w),
    from: Math.max(from, Math.min((w.at / 100) * width - wide(w) / 2, width - keep)),
    left: `max(${css}, min(${w.at}% - ${wide(w) / 2}px, 100% - ${keep}px))`,
  });
  named.forEach((w, i) => {
    const before = drawn.at(-1);
    const step = before ? before.wide + GAP : 0;
    drawn.push(place(w, before ? before.from + step : 0, before ? `${before.left} + ${step}px` : '0px', room(named.slice(i))));
  });
  for (const l of [levels[0], levels[levels.length - 1], ...levels.slice(1, -1)]) {
    const w = place(l, 0, '0px', wide(l));
    if (drawn.every((d) => w.from >= d.from + d.wide + GAP || w.from + w.wide + GAP <= d.from)) drawn.push(w);
  }
  return drawn;
}

/**
 * A range per row, on one shared scale: each row's own span from `from` to `to`, with both ends marked, against one or
 * two reference levels drawn as lines across every row. It answers "each endpoint's lowest and median latency for the
 * day, against the 350 ms ceiling" — a form the catalogue's other charts lose: grouped columns show the two values and
 * not the range, Bar list draws one value, and Diverging bars is signed about zero.
 *
 * A missing end is drawn as missing, never as zero: a row with only a `to` has a segment that starts at the plot's edge
 * with an open end, and the table says which end is absent. A `domain` holds the scale so charts side by side compare
 * row by row; a value outside it widens the scale rather than being clipped, and the chart says so.
 */
export function RangeStrip({
  items,
  label,
  format = FORMATTERS.count,
  references = [],
  domain,
  highlight,
  highlightLabel,
  className,
}: {
  items: RangeItem[];
  label: string;
  format?: (n: number) => string;
  /** One or two levels every row is read against: the ceiling, the target, last week's median. */
  references?: { value: number; label: string }[];
  /** A stated range the scale includes, so charts side by side share their levels. */
  domain?: [number, number];
  /** The key of the one row worth pointing at. Omit it and every strip is neutral. */
  highlight?: string;
  /** What makes that row the one worth pointing at, in a word: "The widest range". Said on its row. */
  highlightLabel?: string;
  className?: string;
}) {
  const [ref, { width }] = useSize<HTMLDivElement>();
  const values = items.flatMap((r) => [r.from, r.to]).filter((v): v is number => v !== null);
  const held = domain && domain[1] > domain[0] ? domain : null;
  const lowest = Math.min(...values, ...references.map((r) => r.value), held ? held[0] : Infinity);
  const highest = Math.max(...values, ...references.map((r) => r.value), held ? held[1] : -Infinity);
  // The scale is the held range while every value is inside it; otherwise the lowest and highest levels that take them
  // all, and the line above the rows says the held range was widened.
  const widened = Boolean(held && (lowest < held[0] || highest > held[1]));
  const levels = held && !widened ? [held[0], held[1]] : ((): number[] => {
    const got = heldTicks(Number.isFinite(lowest) ? lowest : 0, Number.isFinite(highest) ? highest : 1);
    return got.length >= 2 ? got : [got[0] ?? 0, (got[0] ?? 0) + 1];
  })();
  const [low, top] = [levels[0], levels[levels.length - 1]];
  const span = top - low || 1;
  const at = (v: number) => ((v - low) / span) * 100;
  const named = (r: RangeItem) => (typeof r.label === 'string' || typeof r.label === 'number' ? String(r.label) : null);
  const ends = (r: RangeItem) => (r.from === null ? (r.to === null ? 'no value' : `up to ${format(r.to)}`) : r.to === null ? `from ${format(r.from)}` : `${format(r.from)} to ${format(r.to)}`);
  // The figures stand in one column at the right, as wide as the widest of them, and the plot ends before it: every part
  // drawn on the scale takes this one inset, with room at each end for a mark that stands at it.
  const plot = { paddingLeft: MARK, paddingRight: Math.max(...items.map((r) => ends(r).length), 1) * CH + GAP + MARK };
  const words = wordsUnder(
    levels.map((t) => ({ key: `level ${t}`, text: format(t), at: at(t), reference: false })),
    references.map((r) => ({ key: `reference ${r.label}`, text: format(r.value), at: at(r.value), reference: true })),
    width || NARROW,
  );

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {widened ? <p data-widened className="text-2xs text-ink-3">{`Scale widened from ${format(held![0])}–${format(held![1])} to ${format(low)}–${format(top)}`}</p> : null}
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-4 gap-y-2">
        {/* The reference lines cross every row, not the first one only: `row-span-full` reaches from the first row to the
            last, and the rows behind it are transparent, so one element per level covers the whole plot. */}
        <div aria-hidden className="pointer-events-none col-start-2 row-span-full row-start-1" style={plot}>
          <div className="relative h-full">
            {references.map((r) => (
              <span key={r.label} data-reference-line className="absolute inset-y-0 w-px bg-chart-axis" style={{ left: `${at(r.value)}%` }} />
            ))}
          </div>
        </div>
        <ul aria-label={label} className="col-span-2 col-start-1 row-start-1 grid grid-cols-subgrid gap-y-3">
          {items.map((r, n) => {
            const hot = r.key === highlight;
            // A missing end reaches the plot's edge on that side: a segment from zero would claim a measured zero. Only a
            // row with neither end draws no strip.
            const missing = r.from === null && r.to === null;
            const left = r.from === null ? 0 : at(r.from);
            const right = r.to === null ? 100 : at(r.to);
            return (
              <li key={r.key} data-row={r.key} className="group/row col-span-2 grid grid-cols-subgrid items-center" title={[named(r), ends(r), hot ? highlightLabel : null].filter(Boolean).join(' · ')}>
                {r.href ? (
                  <Link href={r.href} className={cn('hit row-link flex min-w-0 text-sm hover:text-link-hover', hot ? 'font-medium text-ink' : 'text-ink-2')}>
                    <span className="truncate">{r.label}</span>
                  </Link>
                ) : (
                  <span className={cn('min-w-0 truncate text-sm', hot ? 'font-medium text-ink' : 'text-ink-2')}>{r.label}</span>
                )}
                <div className="relative" style={{ height: ROW }}>
                  <div className="relative h-full" style={plot}>
                    <div className="relative h-full">
                      {!missing ? (
                        <div
                          data-strip
                          className={cn('grow-x absolute top-1/2 -translate-y-1/2 rounded-mark', hot ? 'bg-accent' : 'bg-chart-neutral group-hover/row:bg-chart-neutral-strong')}
                          style={{ left: `${left}%`, width: `${Math.max(0.5, right - left)}%`, height: SEGMENT, ['--i' as string]: n }}
                        />
                      ) : null}
                      {/* Both ends marked: an end that is missing gets no mark, so a range with one end still reads as one. */}
                      {r.from !== null ? <span aria-hidden data-end="from" className={cn('absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1', hot ? 'bg-accent ring-accent' : 'bg-chart-neutral-strong ring-line-strong')} style={{ left: `${at(r.from)}%` }} /> : null}
                      {r.to !== null ? <span aria-hidden data-end="to" className={cn('absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1', hot ? 'bg-accent ring-accent' : 'bg-chart-neutral-strong ring-line-strong')} style={{ left: `${at(r.to)}%` }} /> : null}
                    </div>
                  </div>
                  <span data-figure className={cn('t-num absolute top-1/2 -translate-y-1/2 text-2xs leading-5 whitespace-nowrap', hot ? 'font-medium text-ink' : 'text-ink-2')} style={{ right: 0 }}>{ends(r)}</span>
                </div>
              </li>
            );
          })}
        </ul>
        <div aria-hidden className="col-start-2" style={plot}>
          <div ref={ref} className="relative h-4">
            {words.map((w) => (
              <span key={w.key} data-level={w.reference ? undefined : ''} data-reference={w.reference ? '' : undefined} className={cn('t-num absolute text-center text-2xs leading-4 whitespace-nowrap', w.reference ? 'text-ink-2' : 'text-ink-3')} style={{ left: w.left, width: w.wide }}>{w.text}</span>
            ))}
          </div>
        </div>
      </div>
      {references.length ? (
        <p className="text-2xs text-ink-3">{references.map((r) => `${r.label} at ${format(r.value)}`).join(' · ')}</p>
      ) : null}
    </div>
  );
}
