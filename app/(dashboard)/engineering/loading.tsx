import { DEMO_NOW, DEMO_UPDATED_AT } from '@/data/sample';
import { Row } from '@/components/base/shell';
import { Freshness } from '@/components/patterns/freshness';
import { LoadingPage, NotYet } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';

/** The room Now's sentence takes, in pixels as a still card's height is said: under a pointer, and on a phone. */
export const NOW_SENTENCE = { h: 24, hp: 49 };

/**
 * Now's first screen, not yet there: the days inside the band, then the services beside the open incident, each a still
 * card at the height the part has (`NotYet`).
 */
export function NowSkeleton() {
  return (
    <>
      <NotYet h={378} hp={376} />
      <Row split="2/3">
        <NotYet h={467} hp={649} />
        <NotYet h={467} hp={465} />
      </Row>
    </>
  );
}

/**
 * Now on its way: the masthead as the page will have it (its kicker, the heading that holds "Now", the room of its
 * sentence and the freshness; the page has no action), then the parts' shapes.
 */
export default function NowLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'now', title: 'Now' })} sentence sentenceRoom={NOW_SENTENCE} meta={<Freshness updatedAt={DEMO_UPDATED_AT} now={DEMO_NOW} />}>
      <NowSkeleton />
    </LoadingPage>
  );
}
