import { LoadingPage } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';
import { RecordsSkeleton } from '@/components/templates/records';

/** Members on its way: the table of people, at the height its first page of rows has. The roles under it stand below the first screen. */
export default function MembersLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'members', title: 'Members' })}>
      <RecordsSkeleton h={1039} hp={1954} />
    </LoadingPage>
  );
}
