import { Row } from '@/components/base/shell';
import { Freshness } from '@/components/patterns/freshness';
import { LoadingPage, NotYet } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';
import { DEMO_NOW, DEMO_UPDATED_AT } from '@/data/sample';
import { PeriodRoom } from '@/views/period-actions';

/** The room Home's sentence takes, in pixels as a still card's height is said: under a pointer, and on a phone. */
export const HOME_SENTENCE = { h: 24, hp: 25 };

/**
 * Home's first screen, not yet there: the Tile on its pigment, the three cards of one row, and the year's chart, each a
 * still card at the height the part has (`NotYet`). The page streams its parts in behind its masthead in these places,
 * and a cold load shows them under the masthead's.
 */
export function HomeSkeleton() {
  return (
    <>
      <NotYet pigment h={220} hp={405} />
      <Row split="thirds">
        <NotYet h={330} hp={331} />
        <NotYet h={330} hp={331} />
        <NotYet h={330} hp={331} />
      </Row>
      <NotYet h={292} hp={315} />
    </>
  );
}

/**
 * Home on its way: the masthead as the page will have it (its kicker, the room of its sentence, the
 * freshness and where the period control stands), then the first screen's parts.
 */
export default function HomeLoading() {
  return (
    <LoadingPage
      {...gatedLoading({ name: 'home', title: 'Home' })}
      sentence
      sentenceRoom={HOME_SENTENCE}
      meta={<Freshness updatedAt={DEMO_UPDATED_AT} now={DEMO_NOW} />}
      actions={<PeriodRoom />}
    >
      <HomeSkeleton />
    </LoadingPage>
  );
}
