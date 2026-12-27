import { DEMO_NOW, DEMO_UPDATED_AT } from '@/data/sample';
import { Row } from '@/components/base/shell';
import { Freshness } from '@/components/patterns/freshness';
import { LoadingPage, NotYet } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';
import { PeriodRoom } from '@/views/period-actions';

/** The room Revenue's sentence takes, in pixels as a still card's height is said: under a pointer, and on a phone. */
export const REVENUE_SENTENCE = { h: 24, hp: 48 };

/**
 * Revenue's first screen, not yet there: the revenue card with its three figures, who pays beside what they buy, and
 * the period by plan, each a still card at the height the part has (`NotYet`).
 */
export function RevenueSkeleton() {
  return (
    <>
      <NotYet h={451} hp={700} />
      <Row split="1/3">
        <NotYet h={244} hp={245} />
        <NotYet h={244} hp={245} />
      </Row>
      <NotYet h={324} hp={326} />
    </>
  );
}

/**
 * Revenue on its way: the masthead as the page will have it (its kicker, the room of its sentence, the
 * freshness and where the period control and Export stand), then the first screen's parts.
 */
export default function RevenueLoading() {
  return (
    <LoadingPage
      {...gatedLoading({ name: 'revenue', title: 'Revenue' })}
      sentence
      sentenceRoom={REVENUE_SENTENCE}
      meta={<Freshness updatedAt={DEMO_UPDATED_AT} now={DEMO_NOW} />}
      actions={<PeriodRoom />}
    >
      <RevenueSkeleton />
    </LoadingPage>
  );
}
