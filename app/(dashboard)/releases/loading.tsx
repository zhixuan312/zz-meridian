import { LoadingPage } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';
import { RecordsSkeleton } from '@/components/templates/records';

/** Releases' first screen, not yet there: the tiles, then the table at the height its first page of rows has. The page's own fallback is the same. */
export function ReleasesSkeleton() {
  return <RecordsSkeleton tiles={3} h={474} hp={765} />;
}

/** Releases on its way: the masthead by its name, then the first screen's parts. */
export default function ReleasesLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'releases', title: 'Releases' })}>
      <ReleasesSkeleton />
    </LoadingPage>
  );
}
