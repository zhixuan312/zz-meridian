import { Row } from '@/components/base/shell';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadingPage, NotYet } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';
import { CustomerTrail, FactsRoom } from '@/views/customer-trail';

/**
 * A customer on its way: the masthead as the page will have it (its trail, the block its title's sentence will take
 * and the room of its line of figures), then its parts as still cards at their heights: its three figures, where it stands, and what
 * it asks for beside its latest requests. Its name is not known yet, so the heading says what the page is.
 */
export default function CustomerLoading() {
  return (
    <LoadingPage
      {...gatedLoading({ name: 'customer', title: 'Customer', kicker: <CustomerTrail /> })}
      sentence
      description={<FactsRoom><Skeleton className="my-[0.3lh] h-[0.4lh] w-96 max-w-full" /></FactsRoom>}
    >
      <NotYet h={106} hp={194} />
      <NotYet h={183} hp={443} />
      <Row split="1/3">
        <NotYet h={310} hp={291} />
        <NotYet h={310} hp={449} />
      </Row>
    </LoadingPage>
  );
}
