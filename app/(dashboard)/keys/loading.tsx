import { LoadingPage } from '@/components/patterns/page-loading';
import { Skeleton } from '@/components/ui/skeleton';
import { gatedLoading } from '@/data/refusal';
import { RecordsSkeleton } from '@/components/templates/records';

/**
 * API keys on its way: the table of keys, at the height its rows have, and where Create key stands. Who may press it is
 * not known here, so the place is held for everyone.
 */
export default function KeysLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'API keys', title: 'API keys' })} primary={<Skeleton className="h-(--control-md) w-30.5 rounded-md" />}>
      <RecordsSkeleton h={315} hp={502} />
    </LoadingPage>
  );
}
