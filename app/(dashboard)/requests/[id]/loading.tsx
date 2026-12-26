import { LoadingPage, NotYet } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';

/** A request on its way: its facts, its trace and its bodies, each a still card at the height the part has. */
export default function RequestLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'request' })}>
      <NotYet h={248} hp={508} />
      <NotYet h={371} hp={373} />
      <NotYet h={236} hp={281} />
    </LoadingPage>
  );
}
