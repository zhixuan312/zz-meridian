import { DEMO_NOW, DEMO_UPDATED_AT } from '@/data/sample';
import { Row } from '@/components/base/shell';
import { Freshness } from '@/components/patterns/freshness';
import { LoadingPage, NotYet } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';

/**
 * Now's first screen, not yet there: the days inside the band, then the services beside the open incident, each a still
 * card at the height the part has (`NotYet`).
 */
export function NowSkeleton() {
  return (
    <>
      <NotYet h={378} hp={374} />
      <Row split="2/3">
        <NotYet h={467} hp={648} />
        <NotYet h={467} hp={465} />
      </Row>
    </>
  );
}

/**
 * Now on its way: the masthead as the page will have it (its kicker, the heading that holds "Now", the room of the
 * line under the title and the freshness; the page has no action), then the parts' shapes.
 */
export default function NowLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'now', title: 'Now' })} sentence lead meta={<Freshness updatedAt={DEMO_UPDATED_AT} now={DEMO_NOW} />}>
      <NowSkeleton />
    </LoadingPage>
  );
}
