'use client';

import type { ReactNode } from 'react';
import { demoSeries, demoTotals } from '@/system/fixtures/company';
import { AXIS_FORMATTERS, FORMATTERS, formatCompact, formatCost, formatDuration, formatPercent } from '@/lib/format';
import { formatDay } from '@/lib/format-date';
import { SurfaceOverride } from '@/components/base/surface';
import { Meridian } from '@/components/charts/meridian';
import { ColumnChart } from '@/components/charts/column-chart';
import { TrendChart } from '@/components/charts/trend-chart';
import { AskAbout } from '@/components/patterns/ask-about';
import { Plane, Specimen, State } from '@/system/specimen';
import { TOOLTIP_CONTENT } from '@/components/ui/tooltip';
import { FeaturedMetric, FootFigures, type FeaturedFigure, type FootFigure } from '.';

const s = demoSeries('30d').current;
const dates = s.map((d) => d.date);
const total = s.reduce((a, d) => a + d.requests, 0);
const before = demoSeries('30d').previous;
const { current: month, previous: monthBefore } = demoTotals('30d');
/** The month's three supporting figures, each with the same figure of the 30 days before in its line. */
const monthFoot: FootFigure[] = [
  { label: 'Error rate', value: formatPercent(month.errorRate, 2), line: monthBefore ? `${formatPercent(monthBefore.errorRate, 2)} the period before` : undefined },
  { label: 'Latency p95', value: formatDuration(month.p95), line: monthBefore ? `${formatDuration(monthBefore.p95)} the period before` : undefined },
  { label: 'Revenue', value: FORMATTERS['cost-compact'](month.revenue), line: monthBefore ? `${FORMATTERS['cost-compact'](monthBefore.revenue)} the period before` : undefined },
];

/** A fact counted from the same days as the figure: how many of them were above an average day of the period before. */
const usual = before.reduce((a, d) => a + d.requests, 0) / before.length;
const above = s.filter((d) => d.requests > usual).length;
const monthFinding = { text: `${above} of the last ${s.length} days were above the average day of the ${before.length} before` };
/** The caption, computed from the same days. It names its period and its day, so it is still true while the figure above it reads another day. */
const peak = s.reduce((m, d) => (d.requests > m.requests ? d : m), s[0]);
const monthCaption = <>The last {s.length} days averaged {formatCompact(Math.round(total / s.length))} a day. The busiest day was {formatDay(peak.date)}, with {formatCompact(peak.requests)}.</>;

/**
 * The sample keeps days, so the specimens whose points are weeks add them up: every whole week of the last ninety
 * days, Monday first, named by its Monday. The week still running is left out, as a period in progress is from any total.
 */
const quarter = demoSeries('90d').current;
const monday = quarter.findIndex((d) => new Date(`${d.date}T00:00:00Z`).getUTCDay() === 1);
const weeks = Array.from({ length: Math.floor((quarter.length - monday) / 7) }, (_, w) => quarter.slice(monday + w * 7, monday + w * 7 + 7)).map((days) => ({
  date: days[0].date,
  requests: days.reduce((a, d) => a + d.requests, 0),
  errors: days.reduce((a, d) => a + d.errors, 0),
  revenue: days.reduce((a, d) => a + d.revenue, 0),
  p95: [...days.map((d) => d.p95)].sort((a, b) => a - b)[3],
}));
const weekDates = weeks.map((w) => w.date);
const last = weeks[weeks.length - 1];
const prior = weeks[weeks.length - 2];
const week = (date: string) => `Week of ${formatDay(date)}`;
const earlier = weeks.slice(0, -1);
// A caption and a finding stay while another point is read, so each names the period it is about and is true under any week's figure.
const weekFinding = { text: `Last week was above ${earlier.filter((w) => w.requests < last.requests).length} of the ${earlier.length} weeks before it` };

/** Ask about draws its button in an embed whose host listens, so a specimen that shows the card's actions stands in one. */
const Asking = ({ children }: { children: ReactNode }) => <SurfaceOverride surface={{ kind: 'embed', connected: true, ask: () => {} }}>{children}</SurfaceOverride>;

const Chart = () => (
  <TrendChart height="fill" label="Requests per day" dates={dates} series={[{ key: 'r', label: 'Requests', values: s.map((d) => d.requests), kind: 'area' }]} />
);

/** A week a column, the latest highlighted: the featured chart when the points are periods. Its axis is a scale, so it takes the axis's own formatter: "$75", not "$75.00". */
const Weeks = ({ label, value, format, axisFormat }: { label: string; value: (w: (typeof weeks)[number]) => number; format: (n: number) => string; axisFormat: (n: number) => string }) => (
  <ColumnChart height="fill" label={label} dates={weekDates} highlight={last.date} format={format} axisFormat={axisFormat} columns={weeks.map((w) => ({ key: w.date, label: formatDay(w.date), value: value(w) }))} />
);

const requestsByWeek: FeaturedFigure = {
  kicker: 'Requests · last week',
  value: last.requests,
  points: weeks.map((w) => w.requests),
  format: formatCompact,
  delta: last.requests / prior.requests - 1,
  compare: 'vs the week before',
  caption: <>Last week averaged {formatCompact(Math.round(last.requests / 7))} a day.</>,
  finding: weekFinding,
};
const revenueByWeek: FeaturedFigure = {
  kicker: 'Revenue · last week',
  value: last.revenue,
  points: weeks.map((w) => w.revenue),
  format: formatCost,
  delta: last.revenue / prior.revenue - 1,
  intent: 'neutral',
  compare: 'vs the week before',
  caption: <>Last week averaged {formatCost(last.revenue / 7)} a day.</>,
};

/** Two measures of equal standing that are never added together: requests answered and the revenue they brought, a week a point. */
const TwoFigures = ({ className, actions }: { className?: string; actions?: ReactNode }) => (
  <Meridian dates={weekDates}>
    <FeaturedMetric
      className={className}
      actions={actions}
      {...requestsByWeek}
      pointLabel={week}
      peer={{ ...revenueByWeek, children: <Weeks label="Revenue per week" value={(w) => w.revenue} format={formatCost} axisFormat={AXIS_FORMATTERS.cost} /> }}
      foot={<FootFigures figures={[
        { label: 'Error rate', value: formatPercent(last.errors / last.requests, 2), line: `${formatPercent(prior.errors / prior.requests, 2)} the week before` },
        { label: 'Latency p95', value: formatDuration(last.p95), line: `${formatDuration(prior.p95)} the week before` },
        { label: 'Revenue per 1K', value: formatCost((last.revenue / last.requests) * 1000), line: `${formatCost((prior.revenue / prior.requests) * 1000)} the week before` },
      ]} />}
    >
      <Weeks label="Requests per week" value={(w) => w.requests} format={formatCompact} axisFormat={AXIS_FORMATTERS.count} />
    </FeaturedMetric>
  </Meridian>
);

export default function FeaturedMetricPreview() {
  return (
    <>
      <Specimen label="With its chart" note="The page's protagonist: one per page, at hero size on flat paper. Point at the chart to read a day. Its action is Ask about, drawn here as an embed draws it: on the console the card draws no button and leaves its question for the assistant's panel.">
        <Asking>
          <Meridian dates={dates}>
            <FeaturedMetric
              className="h-130 w-full"
              kicker="Requests · last 30 days"
              value={total}
              points={s.map((d) => d.requests)}
              format={formatCompact}
              delta={0.057}
              caption={monthCaption}
              actions={<AskAbout question="What stands out in requests over the last 30 days, and why?" />}
            >
              <Chart />
            </FeaturedMetric>
          </Meridian>
        </Asking>
      </Specimen>
      <Specimen label="States">
        {/* One page, pointed at one day: the card whose points are the page's days reads it, and the card whose points are weeks does not. */}
        <Meridian dates={dates} day={dates[21]}>
          <State label="Reading a day" className="w-full max-w-110">
            <FeaturedMetric className="w-full" kicker="Requests · last 30 days" value={total} points={s.map((d) => d.requests)} format={formatCompact} delta={0.057} />
          </State>
          <State label="Points that are not the page's: the same page reads that day, and a card whose points are weeks keeps its period and its change" className="w-full max-w-110">
            <FeaturedMetric className="w-full" {...requestsByWeek} />
          </State>
          <State label="Reading a day with no number: the words in the figure's place" className="w-full max-w-110">
            <FeaturedMetric className="w-full" kicker="Requests · last 30 days" value={total} points={s.map((d, i) => (i === 21 ? null : d.requests))} missing="Not recorded" format={formatCompact} />
          </State>
        </Meridian>
        <State label="Points and no change: the pill's row is held empty at rest, so reading a day moves nothing below the figure" className="w-full max-w-110">
          <FeaturedMetric className="w-full" kicker="Requests · last 30 days" value={total} points={s.map((d) => d.requests)} format={formatCompact} caption={monthCaption} />
        </State>
        <State label="No number for the period: the words stand in the figure's line, at its height" className="w-full max-w-110">
          <FeaturedMetric className="w-full" kicker="Requests · this week" value={null} missing="Unavailable" format={formatCompact} delta={null} />
        </State>
        <State label="Nothing to compare: a dash before the comparison's words" className="w-full max-w-110">
          <FeaturedMetric className="w-full" kicker="Requests · last 30 days" value={total} format={formatCompact} delta={null} />
        </State>
        <State label="Extreme: billions" className="w-full max-w-110">
          <FeaturedMetric className="w-full" kicker="Requests · last 30 days" value={9_876_543_210} format={formatCompact} delta={4.37} />
        </State>
        <State label="Extreme: an enterprise month of spend" className="w-full max-w-110">
          <FeaturedMetric className="w-full" kicker="Spend · this month" value={1_234_567.89} format={formatCost} delta={-0.081} intent="down" />
        </State>
        <State label="Without a chart; a fall that is good" className="w-full max-w-110">
          <FeaturedMetric className="w-full" kicker="Spend · this month" value={298.43} format={(n) => `$${n.toFixed(2)}`} delta={-0.081} intent="down" caption="Credits cover the rest until 1 Nov." />
        </State>
      </Specimen>
      <Specimen label="A finding" note="finding: one fact the figure does not say, under the change and the caption, in words alone. It is counted from the same data as the figure. It stays while a day is read, as the caption does, so both name what they are about.">
        <State label="At rest" className="w-full max-w-110">
          <FeaturedMetric className="w-full" kicker="Requests · last 30 days" value={total} format={formatCompact} delta={0.057} caption={monthCaption} finding={monthFinding} />
        </State>
        <State label="No caption: the finding sits under the change" className="w-full max-w-110">
          <FeaturedMetric className="w-full" kicker="Requests · last 30 days" value={total} format={formatCompact} delta={0.057} finding={monthFinding} />
        </State>
      </Specimen>
      <Specimen label="A foot" wide note="foot: a band inside the card, under the chart and divided from it by a hairline. It holds FootFigures: up to three supporting figures, each a label, a figure and one line, in cells with a hairline between them. Under a finger the cells are rows.">
        <FeaturedMetric
          className="min-h-130 w-full"
          kicker="Requests · last 30 days"
          value={total}
          format={formatCompact}
          delta={0.057}
          caption={monthCaption}
          finding={monthFinding}
          foot={<FootFigures figures={monthFoot} />}
        >
          <Chart />
        </FeaturedMetric>
        <State label="Narrow: under a pointer a figure's line wraps under it, and under a finger the cells are rows" className="w-full max-w-120">
          <FeaturedMetric
            className="w-full"
            kicker="Requests · last 30 days"
            value={total}
            format={formatCompact}
            delta={0.057}
            foot={<FootFigures figures={monthFoot} />}
          />
        </State>
      </Specimen>
      <Specimen label="A foot figure with a hint" note="Nothing is drawn for it. A press on the label shows it; a second press, Escape or focus leaving hides it.">
        <State label="Rest" className="w-full max-w-110">
          <FeaturedMetric className="w-full" kicker="Requests · last 30 days" value={total} format={formatCompact} delta={0.057} foot={<FootFigures figures={[{ ...monthFoot[0], hint: 'Share of requests answered with a 5xx or a 429.' }]} />} />
        </State>
        <State label="Open" className="w-full max-w-110">
          <div className={`w-fit ${TOOLTIP_CONTENT}`}>Share of requests answered with a 5xx or a 429.</div>
          <FeaturedMetric className="w-full" kicker="Requests · last 30 days" value={total} format={formatCompact} delta={0.057} foot={<FootFigures figures={[monthFoot[0]]} />} />
        </State>
      </Specimen>
      <Specimen label="Points that are weeks" note="points need not be days. compare says what the change is against, in the caller's words, and pointLabel names the pointed point, here a week by its Monday. Without pointLabel the pill gives the date.">
        <State label="At rest: vs the week before" className="w-full max-w-110">
          <Meridian dates={weekDates}>
            <FeaturedMetric className="w-full" {...requestsByWeek} pointLabel={week} />
          </Meridian>
        </State>
        <State label="Reading a week" className="w-full max-w-110">
          <Meridian dates={weekDates} day={weekDates[weekDates.length - 3]}>
            <FeaturedMetric className="w-full" {...requestsByWeek} pointLabel={week} />
          </Meridian>
        </State>
      </Specimen>
      <Specimen label="Two figures" wide note="peer: two measures of equal standing, never added together, as two halves of the one card: one edge, a hairline between. Each half has its own kicker, figure, change, caption, finding and chart; the foot and the actions are the card's, and the actions head it on a row of their own. From 42rem of the card's own width (588px) the halves stand side by side on shared lines.">
        <Asking>
          <TwoFigures className="min-h-140 w-full" actions={<AskAbout question="What moved requests and revenue last week, and why?" />} />
        </Asking>
      </Specimen>
      <Specimen label="Two figures, narrow" note="Under 42rem of its own width the same card is one column: the first figure, a hairline, the second, each chart at least 220px tall. Nothing is cut.">
        <Plane className="max-w-132">
          <TwoFigures className="w-full" />
        </Plane>
      </Specimen>
    </>
  );
}
