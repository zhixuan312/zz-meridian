'use client';

import { Stack } from '@/components/base/shell';
import { ShareContext } from '@/components/base/use-share-view';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { TrendChart } from '@/components/charts/trend-chart';
import { FeaturedMetric } from '@/components/patterns/featured-metric';
import { IncidentCard } from '@/components/patterns/incident-card';
import { StatusList } from '@/components/patterns/status-list';
import { SERVICE_NOUN } from '@/logic/service-facts';
import { unpackServices, type PackedService } from '@/logic/summarise';
import { AskAbout } from '@/components/patterns/ask-about';
import { formatUptime, lastedOf, meanUptime, operationalShare, servicesContext, stripDates, type ServicesData } from '@/logic/services-context';
import { Unread } from './unread';

/** The page's two parts after its Featured metric, by the titles the page and its specification name them with. */
const PARTS = { services: 'Each service, 90 days', incidents: 'Incidents' } as const;

/**
 * The lowest level the uptime chart asks its axis to start at. Uptime is 100% on almost every day of a healthy period
 * and never near zero, so an axis from zero spent 82% of the plot on a range no day reached and left the days that
 * mattered — the whole of what the card is about — as shallow dents. The chart holds the floor at or under the lowest
 * day it is given, so the caption names the rule rather than a number the next bad day would make wrong.
 */
const FLOOR = 0.7;

/**
 * The page's protagonist, its one Featured metric: the uptime the title states, written as the title writes it, the
 * longest run as its finding, and the share of the services operational on each day of their strips, the last the day
 * in progress, drawn running. Its mark is a wrapper whose display is `contents`, so the stack's layout is unchanged.
 */
function Uptime({ services, end }: { services: ServicesData['services']; end: Date }) {
  const share = operationalShare(services);
  const n = share.length;
  // The strips end today: the dates count back from it.
  const dates = stripDates(n, end);
  return (
    <div data-protagonist="Uptime" className="contents">
      {/* The page's head states the page's one sentence. The card's one caption stands because the line under an uptime
          figure is not uptime, and nothing else on the face says so. */}
      <FeaturedMetric
        className="w-full"
        kicker={`Uptime · last ${n} days`}
        actions={<AskAbout question={`Which service is hurting uptime over the last ${n} days, and why?`} />}
        value={meanUptime(services)}
        format={formatUptime}
        caption="The line is the share of the services operational each day."
      >
        {/* A line on a floored axis, not an area from zero: uptime lives between 86% and 100%, where an area's height
            says nothing a reader can use and its fill is the whole plot. Every value is still drawn. */}
        <TrendChart height="fill" floor={FLOOR} label="Share of the services operational, a day" format="percent" dates={dates} running series={[{ key: 'operational', label: 'Operational', values: share, kind: 'line' }]} />
      </FeaturedMetric>
    </div>
  );
}

/**
 * Incidents: one list, the open ones first, newest first, each in the Incident card's card form with its owner, its
 * ticket and how long it has lasted so far; then the resolved ones, newest first, in its row form, each with how long
 * it lasted. The open cards are cards of their own, as on Now, so the part's title stands above them and the resolved
 * rows share one card under them.
 */
function Incidents({ incidents, end }: { incidents: NonNullable<ServicesData['incidents']>; end: Date }) {
  const { open, resolved } = incidents;
  return (
    // v5: one card with its title inside: the open incidents, then the resolved ones as rows under a hairline.
    <section aria-label={PARTS.incidents}>
      <Card className="overflow-hidden">
        <CardHeader title={PARTS.incidents} description="The open ones first, then the resolved, newest first" />
        <div className="divide-y divide-line">
          {open.map((i) => (
            <div key={i.id}>
              {/* The margin takes back what the padding adds, so the line costs its own height and no more. */}
              <p className="t-caption -mb-1 px-(--card-pad) pt-1">Open for <span className="t-num font-medium text-ink-2">{lastedOf(i, end)}</span> so far</p>
              <IncidentCard incident={i} now={end} variant="bare" />
            </div>
          ))}
          {open.length ? null : <p className="px-(--card-pad) py-3 text-sm text-ink-2">No incident is open.</p>}
          {resolved.map((i) => <IncidentCard key={i.id} incident={i} now={end} variant="row" />)}
          {resolved.length ? null : <p className="t-caption px-(--card-pad) py-3">No incident has been resolved yet.</p>}
        </div>
      </Card>
    </section>
  );
}

/** What the body draws: the page's data. */
export type ServicesBodyData = ServicesData;

/**
 * The Services page's body: its Featured metric, the uptime over the services' days, then each service, the worst first and the rest in the team's
 * order, with its strip and how long it has run, then every incident. Incidents that could not be read leave their part saying so, and every service stands. With no service
 * yet one card says so and nothing else is drawn.
 */
export function ServicesBody(data: ServicesBodyData) {
  const { services, incidents } = data;
  const end = new Date(data.now);
  if (!services.length) {
    return (
      <Stack>
        <ShareContext context={servicesContext(data)} />
        <Card>
          <EmptyState title="No services yet" className="py-16">Every service you monitor appears here with its state now, its last 90 days and its incidents.</EmptyState>
        </Card>
      </Stack>
    );
  }
  // In a list of states the worst come first (the family's rule 100): a service that is not operational heads the list
  // its heading counts it in, and the rest keep the team's own order.
  const worstFirst = [...services].sort((x, y) => Number(x.status === 'operational') - Number(y.status === 'operational'));
  return (
    <Stack>
      <ShareContext context={servicesContext(data)} />
      <Uptime services={services} end={end} />
      {/* v5: the services, then the incidents, each the page's width: beside each other the shorter stood half empty. */}
      <Card className="overflow-hidden">
        <CardHeader title={PARTS.services} description="The worst first, then in the order the team reads its stack: the state now, p95, every day's mark and how long each has run" divided />
        <StatusList services={worstFirst} end={end} run noun={SERVICE_NOUN} />
      </Card>
      {incidents ? <Incidents incidents={incidents} end={end} /> : <Unread title={PARTS.incidents} what="the incidents" />}
    </Stack>
  );
}

/** The console route's body: the histories arrive packed, one character a day, and are unpacked here where the strips are drawn. */
export function PackedServicesBody({ services, ...rest }: Omit<ServicesBodyData, 'services'> & { services: PackedService[] }) {
  return <ServicesBody services={unpackServices(services)} {...rest} />;
}
