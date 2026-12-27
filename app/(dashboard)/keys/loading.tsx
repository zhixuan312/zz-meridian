import { LoadingPage } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';
import { RecordsSkeleton } from '@/components/templates/records';

/** API keys on its way: the table of keys, at the height its rows have. */
export default function KeysLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'API keys', title: 'API keys' })}>
      <RecordsSkeleton h={315} hp={502} />
    </LoadingPage>
  );
}
