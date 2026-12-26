'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Row, Stack } from '@/components/base/shell';
import { useShareView } from '@/components/base/use-share-view';
import { useLive, type Revisions } from '@/lib/live';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ColumnChart } from '@/components/charts/column-chart';
import { Meridian, useMeridianIndex } from '@/components/charts/meridian';
import { TrendChart } from '@/components/charts/trend-chart';
import { FeaturedMetric } from '@/components/patterns/featured-metric';
import { SentenceRows } from '@/components/patterns/sentence-rows';
import { FigureRows } from '@/components/patterns/figure-rows';
import { MetricTile } from '@/components/patterns/metric-tile';
import { Tile } from '@/components/patterns/tile';
import { AXIS_FORMATTERS, FORMATTERS, changeOf, formatCompact, formatCost, formatPercent } from '@/lib/format';
import { formatDate, formatDay, formatShortDate } from '@/lib/format-date';
import { PERIOD_DAYS, PERIOD_LABEL } from '@/lib/period';
import { AskPeriod } from './ask-period';
import { COMPANY_METRICS, HOME_METRICS, homeContext, type HomeData } from '@/logic/home-context';
import { Unread, unreadTile } from './unread';

/** Tells both agents what the Home shows, and which day the Meridian points at (decision 0011). Inside `Meridian`. */
export function ShareHome({ data }: { data: HomeData }) {
  const { index } = useMeridianIndex();
  useShareView(homeContext(data, index));
  return null;
}

const linkClass = 'row-link inline-flex items-center gap-1 font-medium text-ink hover:text-accent-ink';
const share = (n: number) => formatPercent(n, 1);
const costCompact = FORMATTERS['cost-compact'];

/**
 * The revenue card, the page's one Featured metric: the period's revenue, its change, a day's average and the best day,
 * and revenue a day with the day in progress drawn running. The day in progress is the
 * Meridian's last date, so pointing at it reads it, and its pill says "so far". It is the page's protagonist, marked on
 * a wrapper that is itself the row's first grid item, its card stretched to fill it: a wrapper whose display is
 * `contents` draws no box, so the row's two columns would land on nothing.
 *
 * It carries a finding only where the surface around it has no headline of its own to state the period's record: the
 * console's page title says it, figure and run together, and the card would state it again one screen below. An embed
 * is framed by the view's name and period alone, so there the card carries it. `finding` is that line.
 */
export function RevenueCard({ data, dates, finding, inline }: { data: HomeData; dates: string[]; finding?: string | null; /** In an agent's card: the chart keeps a short, fixed height, so the card and the figures under it fit what a card may take. */ inline?: boolean }) {
  const r = data.revenue;
  if (!r) return <Unread title={HOME_METRICS.revenue.label} what="the days" />;
  const period = PERIOD_LABEL[data.period].toLowerCase();
  const running = data.running;
  const points = running ? [...r.points, running.revenue] : r.points;
  return (
    <div data-protagonist="Revenue" className="flex min-w-0 flex-col *:flex-1">
      <FeaturedMetric
        kicker={<>{HOME_METRICS.revenue.label} · {period}</>}
        actions={<AskPeriod period={period} what="revenue" onDay={(day) => `Why does revenue on ${day} look the way it does?`} />}
        value={r.value}
        points={points}
        format={formatCost}
        delta={changeOf(r.value, r.previous) ?? undefined}
        intent="up"
        caption={r.best ? `About ${formatCost(r.average)} a day. The best day was ${formatDay(r.best.date)}, with ${formatCost(r.best.value)}` : undefined}
        finding={finding ? { text: finding } : undefined}
        pointLabel={(date) => (running && date === running.date ? `${formatDate(date)} · so far` : formatDate(date))}
      >
        <TrendChart
          height={inline ? 132 : 'fill'}
          label="Revenue per day"
          format="cost"
          dates={dates}
          running={running !== null}
          series={[{ key: 'revenue', label: HOME_METRICS.revenue.label, values: points, kind: 'area' }]}
        />
      </FeaturedMetric>
    </div>
  );
}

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

/**
 * The company's figures for the period: the customers, the tokens served, the requests, and gross margin for a person
 * who may read what compute cost. An array, so a row of tiles counts them.
 */
export function companyTiles(data: HomeData): ReactNode[] {
  const { customers, tokens, requests } = data;
  const C = COMPANY_METRICS;
  return [
    customers ? (
      <MetricTile
        key="customers"
        label={C.customers.label}
        hint={C.customers.hint}
        value={customers.count}
        // One line in a tile a third of a 720px reply wide: the three counts in the fewest words.
        note={`${customers.active} active · ${customers.trial} on trial · ${customers.pastDue} past due`}
      />
    ) : unreadTile(C.customers.label, C.customers.hint),
    tokens ? (
      <MetricTile key="tokens" label={C.tokens.label} hint={C.tokens.hint} value={tokens.value} format={formatCompact} note={`In ${formatCompact(tokens.requests)} requests`} />
    ) : unreadTile(C.tokens.label, C.tokens.hint),
    requests ? (
      <MetricTile key="requests" label={HOME_METRICS.requests.label} hint={HOME_METRICS.requests.hint} value={requests.value} delta={changeOf(requests.value, requests.previous)} points={requests.points} format={formatCompact} />
    ) : unreadTile(HOME_METRICS.requests.label, HOME_METRICS.requests.hint),
  ];
}

/** Gross margin, a key of the data only for a person who may read what compute cost: the company's fourth figure. */
function marginTile(data: HomeData): ReactNode[] {
  if (!('grossMargin' in data)) return [];
  const C = COMPANY_METRICS;
  return [data.grossMargin
    ? <MetricTile key="margin" label={C.grossMargin.label} hint={C.grossMargin.hint} value={data.grossMargin.value} format="percent" note={points(data.grossMargin.value, data.grossMargin.previous)} />
    : unreadTile(C.grossMargin.label, C.grossMargin.hint)];
}

/**
 * Running it: the services, the days inside the band, compute in use, and compute cost for a person who may read it.
 * The services' figure is a count of a count, so it is a word, and its line counts by state those that are not operational.
 */
/**
 * How many services are down and how many degraded, from the line that names them. The page's head already names each
 * one, as its one line, so this card counts them by state and says no name a second time.
 */
function stateCount(unwell: string | null): string {
  if (!unwell) return 'All operational';
  const down = unwell.split(' is down').length - 1;
  const degraded = unwell.split(' is degraded').length - 1;
  return [down ? `${down} down` : null, degraded ? `${degraded} degraded` : null].filter(Boolean).join(' · ') || unwell;
}

function operatingTiles(data: HomeData): ReactNode[] {
  const { band, compute, services } = data;
  const C = COMPANY_METRICS;
  return [
    services ? (
      <MetricTile key="services" label="Services operational" hint="The services whose state now is operational, of every service." value={`${services.operational} of ${services.of}`} note={stateCount(services.unwell)} />
    ) : unreadTile('Services operational'),
    band ? <MetricTile key="band" label={C.band.label} hint={C.band.hint} value={band.inside} note={`of ${band.of} complete days`} /> : unreadTile(C.band.label, C.band.hint),
    compute ? (
      <MetricTile
        key="compute"
        label={C.compute.label}
        hint={C.compute.hint}
        value={compute.value}
        format="percent"
        note={compute.fullest ? `The fullest is ${compute.fullest.region}, at ${share(compute.fullest.value)}` : points(compute.value, compute.previous)}
      />
    ) : unreadTile(C.compute.label, C.compute.hint),
    ...('computeCost' in data ? [data.computeCost
      ? <MetricTile key="cost" label={C.computeCost.label} hint={C.computeCost.hint} value={data.computeCost.value} delta={changeOf(data.computeCost.value, data.computeCost.previous)} intent="neutral" format={costCompact} />
      : unreadTile(C.computeCost.label, C.computeCost.hint)] : []),
  ];
}

/**
 * A share's change against the period before, in points, said as every tile says its change: "up 0.3 points vs
 * previous period". It is a tile's one line, so it is held to what a phone's tile beside its Sparkline has room for
 * (about 200px of the line at 390px, in Geist at 12px): a move of two digits, "down 12.3 points vs previous period",
 * is 194px, where the context's "vs the previous 30 days" cut the line at 205px.
 */
function points(now: number, before: number | null): string {
  if (before === null) return 'No earlier period to compare';
  const by = Math.abs(now - before) * 100;
  return by < 0.05 ? 'unchanged vs previous period' : `${now > before ? 'up' : 'down'} ${by.toFixed(1)} points vs previous period`;
}

/** What one window of the year covers, in words, for a card's line. */
const windowWords = (data: HomeData) => {
  const n = PERIOD_DAYS[data.period];
  return n ? `${n} days a column, counted back from yesterday, the latest highlighted` : 'Every complete day kept, as one column';
};

/**
 * The year: requests a window, the latest highlighted, and the median day's p95 a window with the windows' median as
 * its baseline. Two charts on one cursor, the windows' own, each from zero, under the sentence that states them.
 */
function YearCard({ data, keys }: { data: HomeData; keys: string[] }) {
  const year = data.year;
  if (!year) return <Unread title="Requests and latency, a period at a time" what="the history" />;
  return (
    <Card>
      <CardHeader title={year.title} wrap description={windowWords(data)} />
      <CardBody>
        <ColumnChart
          label="Requests a window"
          columns={year.windows.map((w) => ({ key: w.to, label: formatShortDate(w.to), value: w.requests }))}
          highlight={keys.at(-1)}
          highlightLabel="The latest window"
          dates={keys}
          format={formatCompact}
          axisFormat={AXIS_FORMATTERS.compact}
          height={168}
        />
      </CardBody>
    </Card>
  );
}

/** The facts of a year, each in its rule's own line under its kind: the same line the context carries. */
function YearCounted({ data }: { data: HomeData }) {
  const title = 'A year, counted';
  if (!data.year) return <Unread title={title} what="the history" />;
  const facts = data.head.facts;
  return (
    <Card>
      <CardHeader title={title} description="Over every complete day kept, whatever the period" />
      <CardBody>
        {facts.length ? (
          <SentenceRows rows={facts.map((f) => ({ key: f.text, label: `${f.kind[0].toUpperCase()}${f.kind.slice(1)}`, text: f.text }))} />
        ) : (
          <p className="py-2.5 text-sm text-ink-2">No total, record or first holds yet.</p>
        )}
      </CardBody>
    </Card>
  );
}

/** At most four lines, each opening the page where it is handled; one line when there is nothing to say. A line's link is a flex item, laid out as a box, so it carries `hit`: a finger's 44px whatever its own height. */
function WorthKnowing({ data }: { data: HomeData }) {
  const title = 'Worth knowing';
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody>
        {data.worth.length ? (
          <SentenceRows narrow rows={data.worth.map((w) => ({ key: w.text, text: w.href ? <Link href={w.href} title={w.text} className="row-link hit hover:text-accent-ink">{w.text}</Link> : <span title={w.text}>{w.text}</span> }))} />
        ) : (
          <EmptyState kind="error" layout="inline" title="What it comes from could not be read">The incidents, the customers or the releases did not answer. The rest of the page is unaffected.</EmptyState>
        )}
      </CardBody>
    </Card>
  );
}

/** No complete day is kept yet: the days were read and hold none. A read that failed is not this; its parts say so. */
export const isEmpty = (data: HomeData) => data.revenue !== null && data.series.length === 0;

/** The days the page's Meridian holds: the period's complete days, then the day in progress when there is one. */
export const meridianDates = (data: HomeData) => [...data.series.map((d) => d.date), ...(data.running ? [data.running.date] : [])];

/**
 * The Home's nine parts, in order: the console page and the MCP view in fullscreen. The head is the page frame's. Each
 * part draws what the read handed it and works nothing out; a part whose read failed says so in its own place.
 *
 * `finding` is the record line the revenue card states, and is passed only by a surface with no headline above it to
 * state that record itself. `data.record` is not it: the read always hands the line over, and the surface decides.
 */
export function HomeBody(data: HomeData & { finding?: string | null; lead?: 'card'; revisions?: Revisions; canOpenKeys?: boolean }) {
  // Exactly the feature's needs (FEATURES.home): /api/live refuses a name the caller may not read, so `costs` is left out.
  useLive(['days', 'usage', 'models', 'compute', 'incidents', 'customers', 'services', 'tickets', 'tests', 'releases'], data.revisions);
  // No complete day kept: one card says nothing has arrived, and no figure is drawn as if it had.
  if (isEmpty(data)) {
    // The day in progress is in no series, but it can still hold traffic: "nothing has arrived" was false while today did.
    const running = data.running?.requests ?? 0;
    // The way to make data arrive is a key, which a Viewer may not open: the link would land on a refusal, so it is
    // offered only to someone who may read the keys.
    const keyLink = data.canOpenKeys === false ? undefined : <Link href="/keys" className={linkClass}>API keys <ArrowRight className="size-3.5" /></Link>;
    return (
      <Stack>
        <Card>
          <ShareHome data={data} />
          <EmptyState title={running > 0 ? 'Today is still in progress' : 'No requests have arrived yet'} action={running > 0 ? undefined : keyLink} className="py-16">
            {running > 0
              ? `${formatCompact(running)} requests so far on ${formatDay(data.running!.date)}. Revenue, customers and the year's facts appear once a day is complete.`
              : "Revenue, customers and the year's facts appear here once a key makes its first call and a day is complete."}
          </EmptyState>
        </Card>
      </Stack>
    );
  }
  const dates = meridianDates(data);
  const keys = data.year?.windows.map((w) => w.to) ?? [];
  return (
    <Meridian dates={dates} day={data.day}>
      <ShareHome data={data} />
      <Stack>
        {/* The product's overview opens on the Tile, the one part on the pigment. A guest in a host leads with the card on
            paper, as an agent's surface never carries the light. Then three parts of four rows each, on the page's three
            columns: the company's figures, the running of it, and what is worth knowing. Then the year. What we sell and
            revenue a period are Revenue's, and are read there. */}
        {data.lead === 'card' ? <RevenueCard data={data} dates={dates} finding={data.finding} /> : <HomeTile data={data} />}
        <Row split="thirds">
          <FigureRows title={`The company, ${PERIOD_LABEL[data.period].toLowerCase()}`}>{[...companyTiles(data), ...marginTile(data)]}</FigureRows>
          <FigureRows title="Running it">{operatingTiles(data)}</FigureRows>
          <WorthKnowing data={data} />
        </Row>
        {/* The year's windows are a cursor of their own. */}
        <Meridian dates={keys}>
          <YearCard data={data} keys={keys} />
        </Meridian>
        <YearCounted data={data} />
      </Stack>
    </Meridian>
  );
}

