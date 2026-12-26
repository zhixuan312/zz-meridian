import { DEMO_NOW, DEMO_UPDATED_AT } from '@/data/sample';
import { Freshness } from '@/components/patterns/freshness';
import { LoadingPage, NotYet } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';
import { SERVICES_LINE } from '@/logic/services-context';

/**
 * Services' first screen, not yet there: the uptime card and each service's 90 days, each a still card at the height
 * the part has (`NotYet`).
 */
export function ServicesSkeleton() {
  return (
    <>
      <NotYet h={346} hp={337} />
      <NotYet h={800} hp={1154} />
    </>
  );
}

/**
 * Services on its way: the masthead as the page will have it (its kicker, the heading that holds "Services", its one
 * sentence and the freshness; the page has no action), then the parts' shapes.
 */
export default function ServicesLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'services', title: 'Services', description: SERVICES_LINE })} sentence meta={<Freshness updatedAt={DEMO_UPDATED_AT} now={DEMO_NOW} />}>
      <ServicesSkeleton />
    </LoadingPage>
  );
}
