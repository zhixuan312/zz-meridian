import { LoadingPage } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';
import { RecordsSkeleton } from '@/components/templates/records';

/** Customers' first screen, not yet there: the tiles, then the table at the height its first page of rows has. The page's own fallback is the same. */
export function CustomersSkeleton() {
  return <RecordsSkeleton tiles={3} h={1019} hp={1820} />;
}

/** Customers on its way: the masthead by its name, then the first screen's parts. */
export default function CustomersLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'customers', title: 'Customers' })}>
      <CustomersSkeleton />
    </LoadingPage>
  );
}
