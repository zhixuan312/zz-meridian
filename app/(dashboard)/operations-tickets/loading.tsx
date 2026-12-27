import { LoadingPage } from '@/components/patterns/page-loading';
import { Skeleton } from '@/components/ui/skeleton';
import { gatedLoading } from '@/data/refusal';
import { RecordsSkeleton } from '@/components/templates/records';

/**
 * Tickets on its way: the tiles, then the table at the height its first page of rows has, and where New ticket stands. Who
 * may press it is not known here, so the place is held for everyone.
 */
export default function TicketsLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'tickets', title: 'Tickets' })} primary={<Skeleton className="h-(--control-md) w-31 rounded-md" />}>
      <RecordsSkeleton tiles={3} h={639} hp={1429} />
    </LoadingPage>
  );
}
