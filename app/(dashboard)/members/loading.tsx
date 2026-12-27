import { LoadingPage } from '@/components/patterns/page-loading';
import { Skeleton } from '@/components/ui/skeleton';
import { gatedLoading } from '@/data/refusal';
import { RecordsSkeleton } from '@/components/templates/records';

/**
 * Members on its way: the table of people, at the height its first page of rows has, and where Invite member stands. Who
 * may press it is not known here, so the place is held for everyone. The roles under the table stand below the first screen.
 */
export default function MembersLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'members', title: 'Members' })} primary={<Skeleton className="h-(--control-md) w-37 rounded-md" />}>
      <RecordsSkeleton h={1039} hp={1954} />
    </LoadingPage>
  );
}
