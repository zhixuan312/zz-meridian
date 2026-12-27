import { LinesPending } from '@/components/base/shell';
import { LoadingPage, NotYet } from '@/components/patterns/page-loading';
import { Skeleton } from '@/components/ui/skeleton';
import { gatedLoading } from '@/data/refusal';

/**
 * A request on its way: the masthead as the page will have it (the way back, the room of the request's facts, and where
 * Copy as cURL and the menu stand), then its facts, its trace and its body, each a still card at the height the part has.
 */
export default function RequestLoading() {
  return (
    <LoadingPage
      {...gatedLoading({ name: 'request', back: { href: '/requests', label: 'Requests' } })}
      description={<LinesPending h={24} hp={52} />}
      actions={
        <>
          <Skeleton className="h-(--control-md) w-36 rounded-md" />
          <Skeleton className="size-(--control-md) rounded-md" />
        </>
      }
    >
      <NotYet h={248} hp={509} />
      <NotYet h={371} hp={375} />
      <NotYet h={248} hp={269} />
    </LoadingPage>
  );
}
