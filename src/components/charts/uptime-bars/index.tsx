'use client';

import { useId, useState, type PointerEvent } from 'react';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format-date';
import { plural } from '@/lib/format';

export type DayState = 'operational' | 'degraded' | 'outage' | 'none';
/* Healthy days are the baseline, one quiet rect across the period, so the eye lands on the days something happened.
   A day with no data is left out of the baseline, so its mark never shows the operational fill beneath it. */
const MARK: Record<Exclude<DayState, 'operational'>, string> = { degraded: 'fill-warning', outage: 'fill-critical', none: 'fill-line-strong' };
/** 99.994%, 99.81%, 100%: as many decimals as the number needs, never trailing zeros. */
const pct = (u: number) => `${Number((u * 100).toFixed(u >= 0.9999 ? 3 : 2))}%`;
const WORD: Record<DayState, string> = { operational: 'Operational', degraded: 'Degraded', outage: 'Outage', none: 'No data' };
/** The drawing's height in viewBox units; the width is one unit per day, so a narrow container scales every day down together. */
const H = 10;

/**
 * A service's recent history as one SVG, oldest day on the left. Healthy days are a quiet positive baseline; a bad day
 * is a mark in warning or critical, and a day with no data a neutral one, so the eye finds incidents first. A narrow
 * container keeps every day by scaling the drawing.
 */
export function UptimeBars({
  days,
  uptime,
  end,
  endLabel = 'Today',
  label,
  measure = 'uptime',
  size = 'md',
  bare = false,
  className,
  'data-preview-index': previewIndex,
}: {
  /** v3: draw the strip alone, without the line under it that says its span and its share; the row beside it says the share. */
  bare?: boolean;
  /** One state per day, oldest first, ending on `end`. */
  days: DayState[];
  /** The uptime over the days shown, as a fraction. */
  uptime: number;
  /** The last day's date: today, or the latest complete day. */
  end: Date;
  /** The caption's right end: "Today" by default; a strip of complete days names the day it ends on ("02 Oct 2026"). */
  endLabel?: string;
  label: string;
  /** The word after the percentage: "uptime" for services, "on time" for a warehouse's days. */
  measure?: string;
  /** `lg` (56px) when the strip is a card's protagonist, as Now's days inside the band. */
  size?: 'md' | 'lg';
  className?: string;
  /** A day drawn as pointed at in the Atlas, with its tooltip; real strips take theirs from the pointer and the keys. */
  'data-preview-index'?: number;
}) {
  const summaryId = useId();
  const [pointed, setHover] = useState<number | null>(null);
  const hover = previewIndex ?? pointed;
  // Every day, always: the figure and the label describe all of them. A narrow strip scales the drawing instead.
  const shown = days;
  const dateOf = (i: number) => new Date(end.getTime() - (shown.length - 1 - i) * 86_400_000);
  /** The day under the pointer, from where it is across the strip. */
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (r.width > 0) setHover(Math.min(shown.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * shown.length))));
  };
  const marked = shown.flatMap((d, i) => (d === 'operational' ? [] : [{ d, i }]));
  // The baseline's runs: every day between two days with no data, so a period with data on every day is one rect.
  const runs = shown.reduce<{ x: number; width: number }[]>((all, d, i) => {
    if (d === 'none') return all;
    const last = all.at(-1);
    if (last && last.x + last.width === i) last.width++;
    else all.push({ x: i, width: 1 });
    return all;
  }, []);
  // No days yet: a plot of nothing would name a period between two invented dates.
  if (!shown.length) return <figure aria-label={label} className={cn('min-w-0', className)}><p className="t-caption">No history yet</p></figure>;
  return (
    <figure aria-label={label} className={cn('relative min-w-0', className)} onPointerLeave={() => setHover(null)}>
      <div
        role="group"
        tabIndex={0}
        aria-label={`${label}. Use the arrow keys to read one day.`}
        onKeyDown={(e) => {
          const last = shown.length - 1;
          const next = e.key === 'ArrowLeft' ? Math.max(0, (hover ?? last + 1) - 1) : e.key === 'ArrowRight' ? Math.min(last, (hover ?? last - 1) + 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : null;
          if (e.key === 'Escape') return setHover(null);
          if (next === null) return;
          e.preventDefault();
          setHover(next);
        }}
        onBlur={() => setHover(null)}
        className={cn('rounded-xs', size === 'lg' ? 'h-14' : bare ? 'h-5' : 'h-8', 'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent')}
      >
        <svg
          role="img"
          aria-labelledby={summaryId}
          viewBox={`0 0 ${shown.length} ${H}`}
          preserveAspectRatio="none"
          className="block size-full overflow-visible"
          onPointerMove={point}
          // A tap sends a press and no move, so on a phone the day is read from the press.
          onPointerDown={point}
        >
          {runs.map((r) => <rect key={`run-${r.x}`} x={r.x} y={0} width={r.width} height={H} className="fill-accent/16" />)}
          {marked.map(({ d, i }) => (
            <rect key={i} data-day={i} data-state={d} x={i} width={1} height={H} className={MARK[d as Exclude<DayState, 'operational'>]} />
          ))}
          {hover !== null ? <rect data-focus x={hover} y={0} width={1} height={H} className="fill-ink/25" /> : null}
        </svg>
      </div>
      <figcaption className={cn('mt-2 flex items-center gap-3 text-2xs text-ink-3', bare && 'sr-only')}>
        <span>{shown.length} {plural(shown.length, 'day')} ago</span>
        <span aria-hidden className="h-px flex-1 bg-line" />
        <span className="t-num font-medium text-ink-2">{pct(uptime)} {measure}</span>
        <span aria-hidden className="h-px flex-1 bg-line" />
        <span>{endLabel}</span>
      </figcaption>
      {hover !== null ? (
        <div
          aria-hidden
          className="pointer-events-none absolute bottom-full z-10 mb-2 rounded-sm bg-surface-inverse px-2 py-1.5 text-xs whitespace-nowrap text-ink-inverse shadow-overlay"
          // Moved back by the same share of its own width as the day's share of the strip: centred mid-strip, flush with
          // the figure's edge at either end, so a card that clips its content never cuts the first or last day's off.
          style={{ left: `${((hover + 0.5) / shown.length) * 100}%`, transform: `translateX(-${((hover + 0.5) / shown.length) * 100}%)` }}
        >
          <span className="font-medium">{WORD[shown[hover]]}</span>
          <span className="opacity-70"> · {formatDate(dateOf(hover))}</span>
        </div>
      ) : null}
      <p className="sr-only" aria-live="polite">{hover !== null ? `${formatDate(dateOf(hover))}: ${WORD[shown[hover]]}` : ''}</p>
      {/* Referenced by the SVG's aria-labelledby, so it names the figure; hidden here so it is not read a second time as
          ordinary content. Accessible-name computation includes a hidden node named by a reference. */}
      <p id={summaryId} aria-hidden="true" className="sr-only">
        {`${label}: ${pct(uptime)} ${measure} over ${shown.length} ${plural(shown.length, 'day')}, ${formatDate(dateOf(0))} to ${formatDate(dateOf(shown.length - 1))}.`}
        {marked.length === 0 ? ' No incidents.' : marked.map(({ d, i }) => ` ${formatDate(dateOf(i))}: ${WORD[d]}.`).join('')}
      </p>
    </figure>
  );
}
