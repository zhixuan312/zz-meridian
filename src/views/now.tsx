'use client';

import Link from 'next/link';
import { Row, Stack } from '@/components/base/shell';
import { ShareContext } from '@/components/base/use-share-view';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader, CardLink } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusDot } from '@/components/ui/status-dot';
import { BarList } from '@/components/charts/bar-list';
import { TrendChart } from '@/components/charts/trend-chart';
import { ActivityFeed } from '@/components/patterns/activity-feed';
import { DataTable, type Column } from '@/components/patterns/data-table';
import { FeaturedMetric } from '@/components/patterns/featured-metric';
import { IncidentCard } from '@/components/patterns/incident-card';
import { StatusList } from '@/components/patterns/status-list';
import { SERVICE_NOUN } from '@/logic/service-facts';
import { AskAbout } from '@/components/patterns/ask-about';
import { facts as rules } from '@/app.config';
import type { Endpoint } from '@/data/sample';
import { formatCompact, formatDuration, formatPercent, inWords, plural } from '@/lib/format';
import { formatDate, formatDay, shiftDay } from '@/lib/format-date';
import { useLive, type Revisions } from '@/lib/live';
import {
  MONTH, NOW_METRICS, NOW_PARTS as P, nothingArrived, nowContext, servicesShown, unpackNow,
  type NowData, type NowModel, type PackedNowData,
} from '@/logic/now-context';
import { Unread } from './unread';

const PRIORITY = { high: 'High', normal: 'Normal', low: 'Low' } as const;

/**
 * The page's protagonist, its one Featured metric: the days inside the band over every complete day kept, the steady
 * fact as its finding (the line the context carries), and each of the strip's days' p95 a day. Its mark is a wrapper
 * whose display is `contents`, so the stack's layout is unchanged.
 *
 * The card is named for the band, so the chart draws it: the region under the ceiling, and a dot on each day the band
 * left out. The dots come from the strip's own states, which are the same membership the figure above counts — the day
 * that left the band on its error rate rather than its p95 is marked too, and the chart never says three days are
 * outside while showing two.
 */
function DaysInside({ band }: { band: NonNullable<NowData['band']> }) {
  const n = band.p95.length;
  // The strip ends on the latest complete day: the dates count back from it.
  const dates = band.p95.map((_, i) => shiftDay(band.end, i - (n - 1)));
  const outside = band.days.flatMap((d, i) => (d === 'operational' ? [] : [dates[i]]));
  return (
    <div data-protagonist="Days inside the band" className="contents">
      <FeaturedMetric
        className="w-full"
        kicker={`Days inside the band · of ${band.of} complete days kept`}
        actions={<AskAbout question={`What stands out in the days inside the band over the last ${band.of} complete days, and why?`} />}
        value={band.inside}
        format={String}
        // One sentence: the days that left the band, named, or that none did.
        caption={outside.length ? `Outside it on ${inWords(outside.map((d) => formatDay(d)))}` : `Every complete day kept, to ${formatDate(band.end)}`}
      >
        <TrendChart
          height="fill"
          label={`p95 a day, the last ${n} complete days`}
          format="duration"
          dates={dates}
          series={[{ key: 'p95', label: 'p95', values: band.p95, kind: 'line' }]}
          band={{ value: rules.band.p95Under, label: `Band: p95 under ${rules.band.p95Under}ms` }}
          marks={{ dates: outside, tone: 'warning', label: `${outside.length} ${plural(outside.length, 'day')} outside the band` }}
        />
      </FeaturedMetric>
    </div>
  );
}

/**
 * "Services, now" with no list to draw: the services could not be read, or none is monitored yet; null when there is a
 * list. The embed's inline view draws it in its list's place too, so neither says the services are operational when it
 * does not know.
 */
export function NoServices({ data }: { data: NowData }) {
  if (data.unread.includes('the services')) return <Unread title={P.services} what="the services" />;
  if (data.services.length) return null;
  return (
    <Card>
      <CardHeader title={P.services} />
      <CardBody>
        <EmptyState layout="inline" title="No service is monitored yet">Every service you monitor appears here with its state now and how long it has run.</EmptyState>
      </CardBody>
    </Card>
  );
}

/** Services, now: every service with its run, or past eight the ones not operational and the three longest runs; always the way to every one. */
function Services({ data, end }: { data: NowData; end: Date }) {
  const { services } = data;
  if (!services.length || data.unread.includes('the services')) return <NoServices data={data} />;
  // The worst first: a service that is not operational heads the list, the rest in their own order.
  const shown = [...servicesShown(services)].sort((x, y) => Number(x.status === 'operational') - Number(y.status === 'operational'));
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title={P.services}
        count={services.length}
        description={shown.length < services.length ? 'The services not operational, then the three that have run longest' : 'State now, the last 90 days, uptime and p95'}
        actions={<><AskAbout question="Which service needs attention now, and why?" /><CardLink href="/services" label="All services" /></>}
        divided
      />
      {/* Every service on one line. The page's head already says what is not operational, so the list keeps no summary row. */}
      <StatusList services={shown} end={end} compact summary={false} noun={SERVICE_NOUN} />
    </Card>
  );
}

/**
 * The open incident, its updates timed from its start, its owner and its ticket; several are one list, the most
 * severe first; with none the part stays and says when the last one was resolved and how long it lasted. The card is
 * a card of its own, so the part's title stands above it.
 */
function Incidents({ incidents, end }: { incidents: NonNullable<NowData['incidents']>; end: Date }) {
  const { open, latest } = incidents;
  return (
    // v5: the title is the card's own, so the part starts and ends on the band's lines as the card beside it does.
    <Card>
      <CardHeader title={open.length > 1 ? P.incidents : P.incident} />
      {open.length ? (
        <div className="divide-y divide-line">{open.map((i) => <IncidentCard key={i.id} incident={i} now={end} variant="bare" newest={3} />)}</div>
      ) : (
        <CardBody>
          <p className="py-2 text-sm text-pretty text-ink-2">No incident is open{latest ? `; ${latest.text}` : ''}.</p>
        </CardBody>
      )}
    </Card>
  );
}


const MODEL_COLUMNS: Column<NowModel>[] = [
  // What the model serves follows its name on the same line, quiet: a row of this table is one line, as every row of a
  // table of figures is, and a sixth column cut the errors off at 1440px.
  {
    key: 'model', header: 'Model', grow: true, mobile: 'title', title: (m) => `${m.label}, ${m.serves}`, mobileCell: (m) => m.label,
    cell: (m) => <span className="block truncate">{m.label}<span className="t-caption ml-2 font-mono">{m.serves}</span></span>,
  },
  { key: 'requests', header: 'Requests', numeric: true, mobile: 'fact', cell: (m) => formatCompact(m.requests), mobileCell: (m) => `${formatCompact(m.requests)} requests` },
  { key: 'p95', header: NOW_METRICS.p95.label, numeric: true, mobile: 'fact', cell: (m) => formatDuration(m.p95), mobileCell: (m) => `p95 ${formatDuration(m.p95)}` },
  { key: 'ttft', header: 'First token', numeric: true, muted: true, hideBelow: 'md', cell: (m) => formatDuration(m.ttft), title: (m) => (m.ttft === null ? 'No first token: the model streams none' : `${formatDuration(m.ttft)} to the first token on the median day`) },
  { key: 'errors', header: NOW_METRICS.errors.label, numeric: true, mobile: 'fact', cell: (m) => `${formatCompact(m.errors)} · ${formatPercent(m.errorRate, 2)}`, mobileCell: (m) => `${formatPercent(m.errorRate, 2)} errors` },
];

/** Models, now: a row a model over the last 30 complete days, its columns named for their windows. */
function Models({ models }: { models: NonNullable<NowData['models']> }) {
  return (
    <DataTable
      title={P.models}
      description={`Each model over the ${MONTH}, the most requested first`}
      caption={`Each model over the ${MONTH}`}
      noun="models"
      rows={models}
      columns={MODEL_COLUMNS}
      rowKey={(m) => m.id}
      pageSize={Math.max(1, models.length)}
      pageSizes={[Math.max(1, models.length)]}
      empty={{ title: 'No model has answered a request yet' }}
    />
  );
}

/** Compute in use on the latest complete day: a row a region, the fullest highlighted, each with the GPUs provisioned. */
function Compute({ compute }: { compute: NonNullable<NowData['compute']> }) {
  return (
    <Card>
      <CardHeader title={P.compute} description={`GPU-hours used of those provisioned, ${formatDate(compute.day)}`} />
      <CardBody>
        <BarList
          label={`Compute in use by region, ${formatDate(compute.day)}`}
          total={1}
          format={(n) => formatPercent(n, 1)}
          highlight={compute.fullest ?? undefined}
          highlightLabel="The fullest region"
          items={compute.regions.map((r) => ({ key: r.region, label: <span className="font-mono text-xs">{r.region}</span>, value: r.share, meta: `${r.gpus} GPUs provisioned` }))}
        />
      </CardBody>
    </Card>
  );
}

/** Compute in use, read and holding no complete day yet: the part says so, and nothing is drawn as if it were zero. */
function NoCompute() {
  return (
    <Card>
      <CardHeader title={P.compute} />
      <CardBody>
        <EmptyState layout="inline" title="No complete day of compute is recorded yet">The GPU-hours used of those provisioned appear here, a row a region, once a day of compute is complete.</EmptyState>
      </CardBody>
    </Card>
  );
}

/** Shipping: the releases in testing with what holds each, the ready ones, the live versions and the required checks counted. */
function Shipping({ shipping }: { shipping: NonNullable<NowData['shipping']> }) {
  const { testing, ready, live, checks } = shipping;
  const group = 't-eyebrow mb-2';
  return (
    <Card>
      <CardHeader title={P.shipping} description={`${checks.passed} of ${checks.required} required checks passed over the releases not yet out`} actions={<CardLink href="/releases" label="All releases" />} />
      <CardBody className="flex flex-col gap-5">
        <div>
          <p className={group}>In testing · {testing.length}</p>
          {testing.length ? (
            <ul className="flex flex-col">
              {testing.map((r) => (
                <li key={r.id} className="border-b border-line py-2.5 last:border-0">
                  <p className="flex items-center gap-2 text-sm"><StatusDot tone="warning" /><span className="t-num font-medium text-ink">{r.version}</span><span className="text-ink-2">{r.service}</span></p>
                  {r.holds.length ? <p className="t-caption mt-0.5 pl-[18px] text-pretty">Held by {r.holds.join('; ')}</p> : null}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-2">No release is in testing.</p>}
        </div>
        <div>
          <p className={group}>Ready · {ready.length}</p>
          {ready.length ? (
            <ul className="flex flex-col">
              {ready.map((r) => (
                <li key={r.id} className="flex items-center gap-2 py-1.5 text-sm"><StatusDot tone="positive" /><span className="t-num font-medium text-ink">{r.version}</span><span className="text-ink-2">{r.service}</span></li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-2">No release has passed every required check.</p>}
        </div>
        <div>
          <p className={group}>Live · {live.length}</p>
          {live.length ? (
            <ul className="flex flex-col">
              {live.map((r) => (
                <li key={`${r.service}:${r.environment}`} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                  <span className="min-w-0 text-ink-2">{r.service}</span>
                  <span className="t-num shrink-0 font-medium text-ink">{r.version}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-2">No version is live yet.</p>}
        </div>
      </CardBody>
    </Card>
  );
}

/** Work: the tickets in play, high priority first and then those nobody owns, the reader's own marked, and the way to all. */
function Work({ work }: { work: NonNullable<NowData['work']> }) {
  return (
    <Card>
      <CardHeader title={P.work} description="Open and waiting tickets: high priority first, then those nobody owns" count={work.tickets.length + work.more} actions={<CardLink href={work.href} label="All tickets" />} />
      <CardBody>
        {work.tickets.length ? (
          <ul className="flex flex-col">
            {work.tickets.map((t) => (
              <li key={t.id} className="border-b border-line py-2.5 last:border-0">
                <p className="flex min-w-0 items-start gap-2">
                  <Link href={t.href} className="row-link hit min-w-0 text-sm font-medium text-pretty text-ink hover:text-accent-ink">{t.title}</Link>
                  {t.mine ? <Badge tone="accent" className="ml-auto shrink-0">Yours</Badge> : null}
                </p>
                <p className="t-caption mt-0.5">{PRIORITY[t.priority]} priority · {t.state === 'waiting' ? 'Waiting' : 'Open'} · {t.owner ?? 'Nobody owns it'}</p>
              </li>
            ))}
          </ul>
        ) : <p className="py-2 text-sm text-ink-2">No ticket is open or waiting.</p>}
      </CardBody>
    </Card>
  );
}

const ENDPOINT_COLUMNS: Column<Endpoint>[] = [
  { key: 'endpoint', header: 'Endpoint', grow: true, truncate: true, mobile: 'title', cell: (e) => <span className="font-mono text-xs"><span className="text-ink-3">{e.method}</span> {e.route}</span>, title: (e) => `${e.method} ${e.route}` },
  { key: 'p95', header: 'p95', numeric: true, mobile: 'fact', cell: (e) => formatDuration(e.p95), mobileCell: (e) => `p95 ${formatDuration(e.p95)}` },
  { key: 'requests', header: 'Requests', numeric: true, mobile: 'fact', cell: (e) => formatCompact(e.requests), mobileCell: (e) => `${formatCompact(e.requests)} requests` },
  { key: 'errors', header: 'Error rate', numeric: true, mobile: 'fact', cell: (e) => formatPercent(e.errorRate, 2), mobileCell: (e) => `${formatPercent(e.errorRate, 2)} errors` },
];

/** Slowest endpoints: every endpoint by p95, the slowest first, over the 30 days the endpoints cover. */
function Endpoints({ endpoints }: { endpoints: NonNullable<NowData['endpoints']> }) {
  return (
    <DataTable
      title={P.endpoints}
      description="Each endpoint by p95 over the last 30 days, the slowest first"
      caption="Each endpoint by p95, the slowest first"
      noun="endpoints"
      // v5: the slowest six, as tall as the changes beside them, so the band closes level.
      rows={endpoints.slice(0, 6)}
      columns={ENDPOINT_COLUMNS}
      rowKey={(e) => `${e.method} ${e.route}`}
      pageSize={6}
      pageSizes={[6]}
      empty={{ title: 'No endpoint has been called yet' }}
    />
  );
}



/** Changes: the latest events, newest first, kept live by the page. */
function Changes({ events, end }: { events: NonNullable<NowData['activity']>; end: Date }) {
  return (
    <Card>
      <CardHeader title={P.changes} />
      <CardBody>
        {events.length ? <ActivityFeed events={events} now={end} /> : <p className="py-2 text-sm text-ink-2">No change is recorded yet.</p>}
      </CardBody>
    </Card>
  );
}

/**
 * Now's body: thirteen parts, in order, the head being the page frame's and the Featured metric leading the rest. Each part draws what the read handed it and
 * works nothing out; a part whose read failed says so in its own place, and the rest stands. With nothing arrived yet
 * one card says so and no part is drawn. The changes are kept live: a change the product records redraws the page.
 * The embed's fullscreen view draws it too.
 */
export function NowBody(data: NowData & { revisions?: Revisions }) {
  useLive(['services', 'incidents', 'releases', 'tests', 'days', 'usage', 'models', 'compute', 'endpoints', 'tickets', 'activity'], data.revisions);
  const end = new Date(data.now);
  if (nothingArrived(data)) {
    return (
      <Stack>
        <ShareContext context={nowContext(data)} />
        <Card>
          <EmptyState title="No services yet" className="py-16">
            The services, their incidents and what ships appear here once the first service is monitored.
          </EmptyState>
        </Card>
      </Stack>
    );
  }
  const { incidents, band, models, compute, shipping, work, endpoints, activity } = data;
  return (
    <Stack>
      <ShareContext context={nowContext(data)} />
      {band ? <DaysInside band={band} /> : data.unread.includes('the days') ? <Unread title={P.band} what="the days" /> : null}
      <Row split="2/3">
        <Services data={data} end={end} />
        {incidents ? <Incidents incidents={incidents} end={end} /> : <Unread title={P.incident} what="the incidents" />}
      </Row>
      <Row split="2/3">
        {models ? <Models models={models} /> : <Unread title={P.models} what={inWords(['the usage', 'the models'].filter((n) => data.unread.includes(n)))} />}
        {compute ? <Compute compute={compute} /> : data.unread.includes('the compute') ? <Unread title={P.compute} what="the compute" /> : <NoCompute />}
      </Row>
      <Row split="2/3">
        {work ? <Work work={work} /> : <Unread title={P.work} what="the tickets" />}
        {shipping ? <Shipping shipping={shipping} /> : <Unread title={P.shipping} what="the releases" />}
      </Row>
      {/* v2's subtraction, kept: the second band card, the month's four tiles and the runs a day leave this page. */}
      <Row split="2/3">
        {endpoints ? <Endpoints endpoints={endpoints} /> : <Unread title={P.endpoints} what="the endpoints" />}
        {activity ? <Changes events={activity} end={end} /> : <Unread title={P.changes} what="the changes" />}
      </Row>
    </Stack>
  );
}

/** The console route's body: the strips arrive packed, one character a day, and are unpacked here where they are drawn. */
export function PackedNowBody(data: PackedNowData & { revisions?: Revisions }) {
  return <NowBody {...unpackNow(data)} revisions={data.revisions} />;
}
