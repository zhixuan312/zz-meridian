import { Suspense, cache } from 'react';
import { nav } from '@/app.config';
import { PageFrame } from '@/components/base/shell';
import { navTrail } from '@/components/patterns/rail/trail';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Freshness } from '@/components/patterns/freshness';
import { gate, gatedMetadata } from '@/data/access';
import { RefusalScreen } from '@/views/refusal';
import { readRequests, REQUEST_PAGE } from '@/data/requests';
import { DEMO_NOW, DEMO_UPDATED_AT } from '@/data/sample';
import { RequestsView } from '@/views/requests';
import { Busy } from '@/components/patterns/page-loading';
import { RequestsSkeleton } from './loading';

export function generateMetadata() {
  return gatedMetadata('requests', { title: 'Requests' });
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * The request log. Filters, sort and page live in the address (?status=5xx&sort=latency): the server reads one page of the filtered set, so every view is a link.
 * The page asks its feature first — the rail hiding `/requests` is presentation, not this gate. The masthead's title is static and sits outside every boundary that reads the address, so a navigation shows it at once; the freshness stamp, the export and the body each read the address inside their own.
 */
export default async function RequestsPage({ searchParams }: { searchParams: SearchParams }) {
  const denied = await gate('requests');
  if (denied) return RefusalScreen(denied);
  return (
    <PageFrame
      kicker={<Breadcrumb items={navTrail('/requests', nav)} />}
      title="Requests"
      // The order is the table's own, in the address (`?sort=`), and it changes: a page that said "newest first" was false the
      // moment someone sorted by latency.
      description="Every call that reached the gateway. Open one to see where its time went."
      // The stamp the loading state holds, so the head's right side is not blank while the time of the read is on its way.
      meta={<Suspense fallback={<Freshness updatedAt={DEMO_UPDATED_AT} now={DEMO_NOW} />}><RequestsFreshness searchParams={searchParams} /></Suspense>}
    >
      <Suspense
        fallback={
          <Busy name="requests">
            <RequestsSkeleton />
          </Busy>
        }
      >
        <Requests searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}

/** The three readers of the address share one read: the awaited address is the same object within a request. Each row names its customer's page. */
const readPage = cache((params: Awaited<SearchParams>) => readRequests(params, { customers: true }));

/** The stamp counts from when the rows were read, the data's clock. */
async function RequestsFreshness({ searchParams }: { searchParams: SearchParams }) {
  const { observedAt } = await readPage(await searchParams);
  return <Freshness updatedAt={DEMO_UPDATED_AT} now={new Date(observedAt)} />;
}

async function Requests({ searchParams }: { searchParams: SearchParams }) {
  const { rows, total, summary, state, observedAt } = await readPage(await searchParams);
  return <RequestsView rows={rows} total={total} summary={summary} state={state} pageSize={REQUEST_PAGE} updatedAt={DEMO_UPDATED_AT.toISOString()} now={observedAt} />;
}
