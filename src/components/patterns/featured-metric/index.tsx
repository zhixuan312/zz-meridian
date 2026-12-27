'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format-date';
import { fitFigure, splitFigure } from '@/lib/format';
import { Delta } from '@/components/ui/delta';
import { DescribedTitle } from '@/components/ui/tooltip/described-title';
import { useMeridianIndex } from '@/components/charts/meridian';

/** One figure of the card: what it is, its value, its change, the line that makes it concrete, one fact and its chart. */
export type FeaturedFigure = {
  /** What the number is and over which period, as written: "Requests · last 30 days". */
  kicker: ReactNode;
  /** The period's figure; `null` when the period has no number: nothing was recorded, or the read was unavailable. */
  value: number | null;
  /**
   * The words in the figure's place when it has no number: "No words recorded", "Unavailable". Set at the figure's own
   * height, so a period with no number and one with a number draw the same card. "Not recorded" by default.
   */
  missing?: string;
  /**
   * One value a point of the page's Meridian, `null` where that point has no number. The figure reads the pointed point
   * only when it has one for each of the Meridian's dates.
   */
  points?: (number | null)[];
  format: (n: number) => string;
  delta?: number | null;
  intent?: 'up' | 'down' | 'neutral';
  /** What the change is against, in the words after it: "vs previous period" by default, "vs the week before". */
  compare?: string;
  /** One line under the figure that makes the period concrete, in words that stay true while a point is read: "The last 30 days averaged 99K a day. The busiest day was 1 Oct, with 128K." */
  caption?: ReactNode;
  /** One fact the figure does not say: "The highest 30 days yet". Counted by code, never typed in. Under a caption it is the quieter of the two lines. */
  finding?: { text: string };
  /** The chart, at `fill` height: a Trend chart, or a Column chart when the points are periods. */
  children?: ReactNode;
};

export type FeaturedMetricProps = FeaturedFigure & {
  /** A second figure of equal standing. The two are halves of the one card, the first figure first; never two cards. */
  peer?: FeaturedFigure;
  /** How the pill names the pointed point when a point is not a day: "Week of 14 Sept". By default the date. */
  pointLabel?: (date: string) => string;
  /** A band at the foot of the card, on the card's inset: its supporting figures (`FootFigures`). */
  foot?: ReactNode;
  actions?: ReactNode;
  className?: string;
};

/**
 * Two figures: one column until the card itself is 42rem wide (the `@2xl` step: 588px, a rem being the root's 14px),
 * then two, with the hairline between them turning from horizontal to vertical. Side by side, the halves share one set
 * of rows (kicker, figure, change, caption, finding, chart), so the two figures and the two changes stand on the same
 * lines whatever one half's kicker or caption runs to, and each chart takes what its half has left. A container query
 * and a subgrid decide it, so the server draws the layout the browser keeps. Literal strings, so Tailwind finds them.
 */
const FIGURES = 'grid min-h-0 flex-1 grid-cols-1 divide-y divide-line @2xl:grid-cols-2 @2xl:grid-rows-[auto_auto_auto_auto_auto_minmax(0,1fr)] @2xl:divide-x @2xl:divide-y-0';
const HALF = '@2xl:grid @2xl:grid-cols-[minmax(0,1fr)] @2xl:grid-rows-subgrid @2xl:row-span-6';

/** A supporting figure of the card's foot: its name, its value as it is drawn, one line, and how it is counted. */
export type FootFigure = { label: string; value: string; line?: ReactNode; hint?: string };

/**
 * The foot's figures: up to three, each a name, a figure and one line, as a cell of the page's figure band is. Under a
 * pointer they stand on the page's three columns with a hairline between them (src/styles/base.css, `[data-cols]`), so a
 * figure that supports the card's own is part of the card and not a card of its own.
 */
export function FootFigures({ figures }: { figures: FootFigure[] }) {
  return (
    <dl data-cols="3" className="touch:divide-y touch:divide-line">
      {figures.map((f) => (
        <div key={f.label} className="min-w-0 py-3.5">
          <dt title={f.label} className={cn('h-5 text-sm leading-5 font-medium text-ink-2', !f.hint && 'truncate')}>
            {f.hint ? <DescribedTitle description={f.hint} clip="truncate">{f.label}</DescribedTitle> : f.label}
          </dt>
          <dd className="t-figure t-num mt-1.5 text-ink touch:text-xl touch:leading-7">{f.value}</dd>
          <dd className="mt-0.5 h-5 truncate text-xs leading-5 text-ink-3 @max-[56rem]:h-auto @max-[56rem]:overflow-visible @max-[56rem]:text-balance @max-[56rem]:whitespace-normal">{f.line}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * One figure with everything that is its own. As a half it keeps the same parts; from the card's 42rem its figure and
 * its change take a row each, and the figure is set a size down until the card is 64rem wide (896px), so nine
 * characters of number fit half a card as they fit a whole one.
 */
function Figure({
  kicker,
  value,
  missing = 'Not recorded',
  points,
  format,
  delta,
  intent = 'up',
  compare = 'vs previous period',
  caption,
  finding,
  children,
  pointLabel = formatDate,
  actions,
  half,
  tight,
}: FeaturedFigure & { pointLabel?: (date: string) => string; actions?: ReactNode; half?: boolean; tight?: boolean }) {
  const { index, dates } = useMeridianIndex();
  // The page's cursor is this figure's only when the figure has a value for each of the page's dates: the rule a chart
  // joins the Meridian by. A figure with any other number of points keeps its period and its change.
  const point = index !== null && points && points.length === dates.length ? { value: points[index], date: dates[index] } : null;
  const shown = point ? point.value : value;
  // One parser, shared with the Metric tile: it never fails to match, so no formatter a product passes can
  // crash the figure — and the symbol may be any currency's, not a list of three.
  const parts = shown === null ? null : splitFigure(fitFigure(format(shown), shown));
  // The words after the change are the caller's and a point's name may be long: a pill grows a line rather than cutting one.
  const pill = 'inline-flex min-h-7 max-w-full items-center rounded-tag px-3 py-1 text-xs';
  return (
    <div data-figure className={cn('flex min-w-0 flex-col px-(--card-pad)', half ? HALF : 'min-h-0 flex-1')}>
      <div className={cn('flex items-start gap-4', tight ? 'pt-3' : 'pt-(--card-pad)', half && '@2xl:row-start-1')}>
        <p className="t-kicker min-w-0 flex-1 !font-medium !text-ink-2">{kicker}</p>
        {actions ? <div className="-my-1.5 flex shrink-0 items-center gap-1.5">{actions}</div> : null}
      </div>
      <div className={cn('flex flex-wrap items-end gap-x-5 gap-y-2 pt-4 desk:gap-x-4 desk:pt-3', half && '@2xl:contents')}>
        {/* With no number the words stand in the figure's line, a size down: the line keeps the figure's height, so the
            card is the same size for a period with a number and one without. */}
        <p data-value className={cn('t-hero t-num', half && '@2xl:row-start-2 @2xl:pt-4 @2xl:text-page @5xl:text-hero')}>
          {parts ? (
            <>
              {parts.pre ? <span className="unit pre">{parts.pre}</span> : null}
              {parts.int}
              {parts.frac ? <span className="frac">{parts.frac}</span> : null}
              {parts.unit ? <span className="unit">{parts.unit}</span> : null}
            </>
          ) : (
            <span data-missing className="text-2xl font-figure tracking-[calc(-0.02em+var(--track-figure))] text-ink-2">{missing}</span>
          )}
        </p>
        {/* A figure that can read a point keeps the pill's row whether or not one is pointed at, so pointing changes what
            the figure says and never where anything below it is. With no change pill to stand in for, the row is a line of
            its own: an empty place beside the figure could fit where the named point does not, and wrap when it arrives. */}
        {point || delta !== undefined || points ? (
          <div className={cn('pb-2.5 desk:pb-1', delta === undefined && 'w-full', half && '@2xl:row-start-3 @2xl:pt-3 @2xl:pb-0')}>
            {point ? (
              <span data-point className={cn(pill, 't-num bg-surface-inverse font-medium text-ink-inverse')}>{pointLabel(point.date)}</span>
            ) : delta !== undefined ? (
              <span data-change className={cn(pill, 'gap-1.5 !px-0 text-sm text-ink-2')}>
                <Delta value={delta ?? null} intent={intent} /> {compare}
              </span>
            ) : (
              <span aria-hidden className={cn(pill, 'invisible')}>{'\u00a0'}</span>
            )}
          </div>
        ) : null}
      </div>
      {/* The caption and the finding are one block, under the change or, on a phone, under the chart: the first line leads
          it in ink, and a finding under a caption is the quieter line, close beneath it. */}
      {caption ? <p className={cn('t-small pt-3 text-base font-medium text-ink max-sm:order-2 max-sm:pt-0', !finding && 'max-sm:pb-4', half && '@2xl:row-start-4')}>{caption}</p> : null}
      {finding ? (
        <p data-finding className={cn('t-small text-pretty max-sm:order-3 max-sm:pb-4', caption ? 'pt-1 text-ink-2' : 'pt-3 text-base font-medium text-ink', half && '@2xl:row-start-5')}>{finding.text}</p>
      ) : null}
      {children ? (
        <div className={cn('-mx-2 flex min-h-0 flex-1 flex-col pt-4 pb-3 max-sm:order-1 max-sm:pt-2 max-sm:pb-2 desk:mx-0 desk:pt-3', half && '@2xl:row-start-6')}>{children}</div>
      ) : (
        <div className={cn('h-(--card-pad)', half && '@2xl:row-start-6')} />
      )}
    </div>
  );
}

/**
 * The page's protagonist: the one number a dashboard leads with, at hero size, on the page's largest
 * card. Its chart sits inside it. A page has at most one; every other figure is a Metric tile.
 * When the Meridian points at a point, the figure reads that point and the pill names it.
 *
 * Two measures of equal standing that are never added together are still one card: `peer` is the second figure, and
 * the two are halves of the one card, divided by a hairline, each with its own kicker, figure, change, caption,
 * finding and chart. The card is a container, so it takes its cell's width; it never sizes itself from what it holds.
 */
export function FeaturedMetric({ peer, pointLabel, foot, actions, className, ...figure }: FeaturedMetricProps) {
  return (
    <section
      data-lead
      className={cn(
        '@container edge-lit relative isolate flex min-w-0 flex-col rounded-xl border border-line bg-surface shadow-halo',
        'before:absolute before:inset-0 before:-z-10 before:rounded-[inherit] before:bg-(image:--glow-feature)',
        className,
      )}
    >
      {peer ? (
        <>
          {/* The actions are the card's, not a figure's, so with two figures they head the card on a row of their own. Its
              height is a small control's whether or not the control has arrived, so one that renders late moves nothing. */}
          {actions ? <div className="flex min-h-7 items-center justify-end gap-1.5 px-(--card-pad) pt-[calc(var(--card-pad)-6px)]">{actions}</div> : null}
          <div data-figures className={FIGURES}>
            <Figure {...figure} pointLabel={pointLabel} half tight={Boolean(actions)} />
            <Figure {...peer} pointLabel={pointLabel} half tight={Boolean(actions)} />
          </div>
        </>
      ) : (
        <Figure {...figure} pointLabel={pointLabel} actions={actions} />
      )}
      {/* The inset is the foot's, so whatever stands in it starts on the card's text edge. `FootFigures` keeps its own
          room above and below, in its cells, since the hairlines between them run the foot's whole height. */}
      {foot ? <div data-foot className="border-t border-line px-(--card-pad) not-has-[>[data-cols]]:py-3.5">{foot}</div> : null}
    </section>
  );
}
