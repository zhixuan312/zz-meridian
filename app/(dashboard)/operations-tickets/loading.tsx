import { LoadingPage } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';
import { RecordsSkeleton } from '@/components/templates/records';

/** Tickets on its way: the tiles, then the table at the height its first page of rows has. */
export default function TicketsLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'tickets', title: 'Tickets' })}>
      <RecordsSkeleton tiles={3} h={639} hp={1417} />
    </LoadingPage>
  );
}
