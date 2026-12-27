import { DEMO_NOW, DEMO_UPDATED_AT } from '@/data/sample';
import { Freshness } from '@/components/patterns/freshness';
import { LoadingPage, NotYet } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';
import { PeriodRoom } from '@/views/period-actions';

/** The room Usage's sentence takes, in pixels as a still card's height is said: under a pointer, and on a phone. */
export const USAGE_SENTENCE = { h: 24, hp: 24 };

/**
 * Usage's first screen, not yet there: the requests card, the year a day a cell, and the period counted, each a still
 * card at the height the part has (`NotYet`).
 */
export function UsageSkeleton() {
  return (
    <>
      <NotYet h={346} hp={339} />
      <NotYet h={268} hp={257} />
      <NotYet h={206} hp={305} />
    </>
  );
}

/**
 * Usage on its way: the masthead as the page will have it (its kicker, the room of its sentence, the
 * freshness and where the period control and Export stand), then the parts' shapes.
 */
export default function UsageLoading() {
  return (
    <LoadingPage
      {...gatedLoading({ name: 'usage', title: 'Usage' })}
      sentence
      sentenceRoom={USAGE_SENTENCE}
      meta={<Freshness updatedAt={DEMO_UPDATED_AT} now={DEMO_NOW} />}
      actions={<PeriodRoom />}
    >
      <UsageSkeleton />
    </LoadingPage>
  );
}
