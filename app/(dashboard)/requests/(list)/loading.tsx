import { nav } from '@/app.config';
import { DEMO_NOW, DEMO_UPDATED_AT } from '@/data/sample';
import { Freshness } from '@/components/patterns/freshness';
import { navTrail } from '@/components/patterns/rail/trail';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { LoadingPage } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';
import { RecordsSkeleton } from '@/components/templates/records';

/** Requests' first screen, not yet there: the tiles, then the table at the height its first page of rows has. The page's own fallback is the same. */
export function RequestsSkeleton() {
  return <RecordsSkeleton tiles={3} h={1019} hp={1740} />;
}

/** Requests on its way: the masthead by its name and its freshness, then the first screen's parts. */
export default function RequestsLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'requests', title: 'Requests', kicker: <Breadcrumb items={navTrail('/requests', nav)} /> })} meta={<Freshness updatedAt={DEMO_UPDATED_AT} now={DEMO_NOW} />}>
      <RequestsSkeleton />
    </LoadingPage>
  );
}
