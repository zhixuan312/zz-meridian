'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Row, Stack } from '@/components/base/shell';
import { useShareView } from '@/components/base/use-share-view';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useLive, type Revisions } from '@/lib/live';
import { Card, CardBody, CardHeader, CardLink } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import { BarList } from '@/components/charts/bar-list';
import { ColumnChart } from '@/components/charts/column-chart';
import { CompositionBar } from '@/components/charts/composition-bar';
import { Meridian } from '@/components/charts/meridian';
import { TrendChart } from '@/components/charts/trend-chart';
import { SentenceRows } from '@/components/patterns/sentence-rows';
import { FeaturedMetric, FootFigures, type FootFigure } from '@/components/patterns/featured-metric';
import { MetricTile } from '@/components/patterns/metric-tile';
import { PLANS } from '@/data/sample';
import { AXIS_FORMATTERS, FORMATTERS, changeOf, formatCost, formatPercent } from '@/lib/format';
import { formatDate, formatShortDate } from '@/lib/format-date';
import { PERIOD_DAYS, PERIOD_LABEL } from '@/lib/period';
import { REVENUE_METRICS, WALL_ORDERS, revenueContext, signed, yearAgoNote, type RevenueData, type WallOrder, type WorthLine } from '@/logic/revenue-context';
import { AskPeriod } from './ask-period';
import { Unread } from './unread';
import { customerAddress } from '@/logic/customer-context';

const M = REVENUE_METRICS;
const linkClass = 'row-link inline-flex items-center gap-1 font-medium text-ink hover:text-accent-ink';
const costCompact = FORMATTERS['cost-compact'];
/** The wall stands on the page's three columns: two rows of three. */
const WALL_SHOWN = 6;

type Days = NonNullable<RevenueData['days']>;
type Customers = NonNullable<RevenueData['customers']>;

/** A part about the days when none is kept yet: its card says so, and nothing is drawn as if a day were. */
function NoDays({ title }: { title: string }) {
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody>
        <EmptyState layout="inline" title="No complete day is kept yet">The first complete day appears here the day after it ends.</EmptyState>
      </CardBody>
    </Card>
  );
}

/**
 * The page's protagonist, its one Featured metric: the period's revenue, its change, the record as its finding and
 * revenue a day with the day in progress drawn running. The hero rounds a figure past nine characters ("$3.3M"), so the
 * caption states it in full, about the period it names, which stays true while a day is read. Its mark is a wrapper
 * that is itself the row's first grid item, its card stretched to fill it, so the row's two columns are its.
 */
function RevenueFigure({ days, dates, period, foot }: { days: Days; dates: string[]; period: RevenueData['period']; foot: FootFigure[] }) {
  const { revenue, running, series } = days;
  const label = PERIOD_LABEL[period].toLowerCase();
  const points = [...series.map((d) => d.revenue), ...(running ? [running.revenue] : [])];
  return (
    <div data-protagonist="Revenue" className="flex min-w-0 flex-col *:flex-1">
      <FeaturedMetric
        kicker={<>{M.revenue.label} · {label}</>}
        actions={<AskPeriod period={label} what="revenue" onDay={(day) => `Why does revenue on ${day} look the way it does?`} />}
        value={revenue.value}
        points={points}
        format={formatCost}
        delta={changeOf(revenue.value, revenue.previous) ?? undefined}
        foot={<FootFigures figures={foot} />}
        pointLabel={(date) => (running && date === running.date ? `${formatDate(date)} · so far` : formatDate(date))}
      >
        {series.length ? (
          <TrendChart height="fill" label="Revenue a day, the period" format="cost" dates={dates} running={running !== null} series={[{ key: 'revenue', label: M.revenue.label, values: points, kind: 'area' }]} />
        ) : null}
      </FeaturedMetric>
    </div>
  );
}

/**
 * The three figures that support the period's revenue, in the leading card's foot: the period against a year ago with
 * the window it is against named, the best day yet, and who is past due as a count and a share, naming no customer.
 */
function supporting(data: RevenueData): FootFigure[] {
  const { days, customers, period } = data;
  const unread = (m: { label: string; hint: string }): FootFigure => ({ label: m.label, hint: m.hint, value: '—', line: 'Could not be read' });
  return [
    days && data.history
      ? { label: M.yearAgo.label, hint: M.yearAgo.hint, value: days.yearAgo ? signed(days.yearAgo.change) : '—', line: yearAgoNote(days.yearAgo ?? null, period) }
      : unread(M.yearAgo),
    days && data.history
      ? days.best
        ? { label: M.best.label, hint: M.best.hint, value: costCompact(days.best.value), line: `${formatShortDate(days.best.date)} · ${days.best.inPeriod} of the ${days.best.of} best days` }
        : { label: M.best.label, hint: M.best.hint, value: '—', line: days.series.length ? 'Too few days kept for a record' : 'No complete day is kept yet' }
      : unread(M.best),
    customers
      ? { label: M.pastDue.label, hint: M.pastDue.hint, value: String(customers.pastDue.count), line: `${formatPercent(customers.pastDue.share, 1)} of 30 days' revenue` }
      : unread(M.pastDue),
  ];
}

/** Who pays: the period's revenue by the plan of who paid, with how many customers each plan has. Parts of one whole, so one stacked bar in the one hue. */
function WhoPays({ data }: { data: RevenueData }) {
  const { days, customers } = data;
  const total = days ? days.byPlan.reduce((n, p) => n + p.revenue, 0) : 0;
  return (
    <Card>
      <CardHeader title={M.whoPays.label} description={`${PERIOD_LABEL[data.period]}: revenue by the plan of who paid, with how many customers each plan has, trials included`} />
      <CardBody>
        {days?.series.length && total > 0 ? (
          <CompositionBar label="Revenue by plan" format={costCompact} stacked rows parts={days.byPlan.map((p) => ({ label: customers ? `${p.plan} · ${customers.byPlan[p.plan]}` : p.plan, value: p.revenue }))} />
        ) : (
          <p className="py-1 text-sm text-ink-2">{days ? 'No complete day is kept yet.' : 'The days could not be read.'}</p>
        )}
      </CardBody>
    </Card>
  );
}

/** What they buy: the period's revenue by the model bought, the largest first. */
function Sold({ data }: { data: RevenueData }) {
  if (!data.sold) return <Unread title={M.sold.label} what={['the usage by model', 'the models'].filter((n) => data.unread.includes(n)).join(' and ')} />;
  return (
    <Card>
      <CardHeader title={M.sold.label} description={`${PERIOD_LABEL[data.period]}: revenue by the model bought`} />
      <CardBody>
        <BarList label="Revenue by model" format={costCompact} items={data.sold.map((m) => ({ key: m.key, label: m.label, value: m.value }))} />
      </CardBody>
    </Card>
  );
}

/** Revenue a period, by plan: one column a whole window of the period's length kept, its total at rest above it. */
function ByWindow({ period, history }: { period: RevenueData['period']; history: NonNullable<RevenueData['history']> }) {
  const n = PERIOD_DAYS[period];
  const keys = history.windows.map((w) => w.to);
  return (
    <Card>
      <CardHeader title={M.byWindow.label} description={n ? `${n} days a column, counted back from yesterday` : 'Every complete day kept, as one column'} />
      <CardBody>
        {keys.length ? (
          // The windows are a cursor of their own, as Home's year is.
          <Meridian dates={keys}>
            <ColumnChart
              label="Revenue a window, by plan"
              parts={PLANS.map((p) => ({ key: p, label: p }))}
              columns={history.windows.map((w) => ({ key: w.to, label: formatShortDate(w.to), values: w.byPlan }))}
              dates={keys}
              format={costCompact}
              axisFormat={AXIS_FORMATTERS['cost-compact']}
              height={200}
            />
          </Meridian>
        ) : (
          <EmptyState layout="inline" title={`No whole ${n} days are kept yet`}>A column appears once as many complete days are kept.</EmptyState>
        )}
      </CardBody>
    </Card>
  );
}

/**
 * Every customer, the last 14 days: the eight the chosen order picks, each a compact tile inside one link to the
 * customer's page, then how many of every customer sent more this week than last, and the way to every customer.
 */
function Wall({ customers, order, onOrder }: { customers: Customers; order: WallOrder; onOrder: (o: WallOrder) => void }) {
  const { orders, sentMore, of } = customers.wall;
  const shown = orders[order];
  return (
    <Card>
      <CardHeader title={M.wall.label} description="What each paid in 30 days and its plan, and its requests this week against last" count={of} actions={<CardLink href="/customers" label="All customers" />} />
      <CardBody className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Segmented label="Order of the customers" size="sm" value={order} onChange={onOrder} options={WALL_ORDERS.map((o) => ({ value: o.value, label: o.label }))} />
          <p className="text-sm text-ink-2">{sentMore} of {of} sent more this week than last</p>
        </div>
        {shown.length ? (
          // One wall, so its cells are divided by hairlines on the page's three columns and none is a box of its own.
          <ul data-cols="3" data-wall className="touch:grid touch:grid-cols-2 touch:gap-3">
            {shown.slice(0, WALL_SHOWN).map((t) => (
              <li key={t.id} className="min-w-0">
                <Link href={customerAddress(t.id)} className="block rounded-lg [&:hover_h2]:text-accent-ink">
                  <MetricTile size="compact" label={t.name} value={t.revenue} format={costCompact} note={t.plan} delta={t.week} compare="vs last week" points={t.trend} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-2 text-sm text-ink-2">No customer {order === 'fell' ? 'sent less' : 'sent more'} this week than last.</p>
        )}
      </CardBody>
    </Card>
  );
}

/** A line worth a look: where it names a customer, the name is the link to its page and the rest of the line is text. */
function WorthText({ line }: { line: WorthLine }) {
  const at = line.customer ? line.text.indexOf(line.customer.name) : -1;
  if (!line.customer || at < 0) return <>{line.text}</>;
  return (
    <>
      {line.text.slice(0, at)}
      <Link href={line.customer.href} className="row-link font-medium text-ink">{line.customer.name}</Link>
      {line.text.slice(at + line.customer.name.length)}
    </>
  );
}

function WorthALook({ customers }: { customers: Customers }) {
  return (
    <Card>
      <CardHeader title={M.worth.label} />
      <CardBody>
        <SentenceRows rows={customers.worth.map((w) => ({ key: w.text, text: <WorthText line={w} /> }))} />
      </CardBody>
    </Card>
  );
}

/** Nothing has arrived: the days and the customers were read and hold none. A read that failed is not this; its parts say so. */
const isEmpty = (data: RevenueData) => data.days !== null && data.days.series.length === 0 && data.history?.count === 0 && data.customers !== null && data.customers.count === 0;

/**
 * Revenue's six parts, in order: the head is the page frame's, and the Featured metric leads the body. Each part draws what the read handed it and works
 * nothing out; a part whose read failed says so in its own place. The wall's order is the person's, and the context
 * follows it.
 */
export function RevenueBody(data: RevenueData & { revisions?: Revisions; canOpenKeys?: boolean }) {
  // The wall's order is view state, and every view's state is in its address (`docs/surfaces.md`, "Addressable"): a link
  // opens the same order, a reload keeps it, and an agent can name it. It was local state, so it survived neither.
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const asked = params.get('order');
  const order: WallOrder = WALL_ORDERS.some((o) => o.value === asked) ? (asked as WallOrder) : 'largest';
  const setOrder = (next: WallOrder) => {
    const q = new URLSearchParams(params);
    q.set('order', next);
    router.replace(`${path}?${q}`, { scroll: false });
  };
  useShareView(revenueContext(data, order));
  // Exactly the feature's needs (FEATURES.revenue): /api/live refuses a name the caller may not read.
  useLive(['customers', 'days', 'usage', 'models', 'regions'], data.revisions);
  if (isEmpty(data)) {
    return (
      <Stack>
        <Card>
          <EmptyState title="Nothing has arrived yet" action={data.canOpenKeys === false ? undefined : <Link href="/keys" className={linkClass}>API keys <ArrowRight className="size-3.5" /></Link>} className="py-16">
            Revenue, customers and what they buy appear here once a customer makes its first call and a day is complete.
          </EmptyState>
        </Card>
      </Stack>
    );
  }
  const { days, customers } = data;
  const dates = days ? [...days.series.map((d) => d.date), ...(days.running ? [days.running.date] : [])] : [];
  return (
    <Meridian dates={dates}>
      <Stack>
        {/* The leading card takes the page's width, and the three figures that support it are its foot: one card, not two. */}
        {days ? <RevenueFigure days={days} dates={dates} period={data.period} foot={supporting(data)} /> : <Unread title={M.revenue.label} what="the days" />}
        {/* Two questions, so two cards: who pays, and what they buy. */}
        <Row split="1/3">
          <WhoPays data={data} />
          <Sold data={data} />
        </Row>
        {data.history?.count ? <ByWindow period={data.period} history={data.history} /> : data.history ? <NoDays title={M.byWindow.label} /> : <Unread title={M.byWindow.label} what="the day history" />}
        {customers ? <Wall customers={customers} order={order} onOrder={setOrder} /> : <Unread title={M.wall.label} what="the customers" />}
        {customers ? <WorthALook customers={customers} /> : <Unread title={M.worth.label} what="the customers" />}
      </Stack>
    </Meridian>
  );
}
