import { DEMO_NOW, DEMO_UPDATED_AT } from '@/data/sample';
import { Freshness } from '@/components/patterns/freshness';
import { LoadingPage, NotYet } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';

/** The room Services' sentence takes, in pixels as a still card's height is said: under a pointer, and on a phone. */
export const SERVICES_SENTENCE = { h: 24, hp: 48 };

/**
 * Services' first screen, not yet there: the uptime card and each service's 90 days, each a still card at the height
 * the part has (`NotYet`).
 */
export function ServicesSkeleton() {
  return (
    <>
      <NotYet h={378} hp={397} />
      <NotYet h={800} hp={1166} />
    </>
  );
}

/**
 * Services on its way: the masthead as the page will have it (its kicker, the heading that holds "Services", the room
 * of its sentence and the freshness; the page has no action), then the parts' shapes.
 */
export default function ServicesLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'services', title: 'Services' })} sentence sentenceRoom={SERVICES_SENTENCE} meta={<Freshness updatedAt={DEMO_UPDATED_AT} now={DEMO_NOW} />}>
      <ServicesSkeleton />
    </LoadingPage>
  );
}
