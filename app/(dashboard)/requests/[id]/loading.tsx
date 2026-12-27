import { LinesPending } from '@/components/base/shell';
import { LoadingPage, NotYet } from '@/components/patterns/page-loading';
import { Skeleton } from '@/components/ui/skeleton';
import { gatedLoading } from '@/data/refusal';

/**
 * A request on its way: the masthead as the page will have it (the way back, the room of the request's facts, and where
 * Copy as cURL and the menu stand), then its facts, its trace and its bodies, each a still card at the height the part has
 * for a request that names a model and carries a body, which most of the log's requests do: a request with neither has two
 * facts fewer and no body, and its parts arrive shorter. A still state cannot know the record it stands for.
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
      <NotYet h={248} hp={639} />
      <NotYet h={371} hp={375} />
      <NotYet h={368} hp={672} />
    </LoadingPage>
  );
}
