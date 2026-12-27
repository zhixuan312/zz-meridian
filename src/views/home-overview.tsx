'use client';

import { Tile } from '@/components/patterns/tile';
import { FORMATTERS, changeOf, formatCost, formatPercent } from '@/lib/format';
import { formatDay, formatShortDate } from '@/lib/format-date';
import type { Revisions } from '@/lib/live';
import { PERIOD_LABEL } from '@/lib/period';
import { HOME_METRICS, type HomeData } from '@/logic/home-context';
import { AskPeriod } from './ask-period';
import { HomeBody } from './home';
import { Unread } from './unread';

const costCompact = FORMATTERS['cost-compact'];

/**
 * The Tile: the product's overview opens on it. The period's revenue as the conclusion, the record as its one
 * sentence, two facts, and revenue a day as the scale, the day in progress last, under the light and read in its line.
 */
function HomeTile({ data }: { data: HomeData }) {
  const r = data.revenue;
  if (!r) return <Unread title={HOME_METRICS.revenue.label} what="the days" />;
  const period = PERIOD_LABEL[data.period].toLowerCase();
  const running = data.running;
  const days = data.series;
  const values = running ? [...r.points, running.revenue] : r.points;
  const change = changeOf(r.value, r.previous);
  // Two facts and no more (the Tile's rule): how the period moved, and what a day brings. The best day is Revenue's
  // to say, and today so far is the scale's own line, under the stroke it reads.
  const moved = change === null || change === undefined ? null : { value: `${change >= 0 ? '+' : '\u2212'}${formatPercent(Math.abs(change), 1)}`, label: 'on the period before' };
  const record = data.record ? `${data.record.replace(/: \S+?(?=, |$)/, '')}.` : null;
  // The Tile always says one sentence, so it is filled the same in every period: the record where the period set one,
  // and otherwise how the period moved, with the best day taking that fact's place under it.
  const movedSentence = moved ? `${change! >= 0 ? 'Up' : 'Down'} ${formatPercent(Math.abs(change!), 1)} on the ${period.replace(/^last /, '')} before.` : null;
  // With neither (every day kept has no period before it), what a day brings is the sentence.
  const sentence = record ?? movedSentence ?? `About ${costCompact(r.average)} a day.`;
  const facts = [
    record ? moved : null,
    record || movedSentence ? { value: costCompact(r.average), label: 'a day on average' } : null,
    !record && r.best ? { value: costCompact(r.best.value), label: `the best day, ${formatShortDate(r.best.date)}` } : null,
  ].filter((f): f is { value: string; label: string } => f !== null);
  const middle = days[Math.floor(days.length / 2)];
  return (
    <div data-protagonist="Revenue" className="min-w-0">
      <Tile
        kicker={<>{HOME_METRICS.revenue.label} · {period}</>}
        conclusion={costCompact(r.value)}
        sentence={sentence}
        facts={facts}
        scale={days.length ? {
          values,
          // An axis writes a day as every axis does, padded; the sentence beside it writes it as a sentence does.
          labels: [formatShortDate(days[0].date), middle ? formatShortDate(middle.date) : '', running ? 'Today' : formatShortDate(days[days.length - 1].date)],
          legend: 'Revenue a day',
          now: running ? `Today so far ${costCompact(running.revenue)}` : undefined,
          description: `Revenue a day, ${formatDay(days[0].date)} to ${running ? 'today' : formatDay(days[days.length - 1].date)}: ${formatCost(r.value)} in all`,
        } : undefined}
      />
      <AskPeriod period={period} what="revenue" onDay={(day) => `Why does revenue on ${day} look the way it does?`} />
    </div>
  );
}

/** The console's Home: its nine parts, opening on the Tile. The embed leads with the revenue card and never loads the Tile. */
export function HomeOverview(data: HomeData & { revisions?: Revisions; canOpenKeys?: boolean }) {
  return <HomeBody {...data} lead={<HomeTile data={data} />} />;
}
