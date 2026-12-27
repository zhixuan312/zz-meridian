import { Suspense, cache } from 'react';
import { gate, gatedMetadata, may } from '@/data/access';
import { RefusalScreen } from '@/views/refusal';
import { DEMO_NOW, DEMO_UPDATED_AT } from '@/data/sample';
import { PageFrame } from '@/components/base/shell';
import { Freshness } from '@/components/patterns/freshness';
import { Busy } from '@/components/patterns/page-loading';
import { PeriodSelect } from '@/components/patterns/period-select';
import { parsePeriod } from '@/lib/period';
import { PeriodRoom } from '@/views/period-actions';
import { RevenueBody } from '@/views/revenue';
import { revenueTool } from '@/logic/tools';
import { REVENUE_SENTENCE, RevenueSkeleton } from './loading';

export function generateMetadata() {
  return gatedMetadata('revenue', { title: 'Revenue' });
}

type SearchParams = Promise<{ period?: string }>;

/** The page's one read, through the Revenue tool (`src/logic/tools.ts`), shared by the title and the body. */
const readPeriod = cache((period: ReturnType<typeof parsePeriod>) => revenueTool.read({ period }));

/**
 * The page asks its feature before it renders — the rail's hiding is presentation, not this gate — then the masthead
 * renders and the title, the period select and the body read the address inside their
 * own boundaries, as Home's do. Each fallback takes the room of what it waits for, and so does `loading.tsx`, so the
 * body starts at one height from the first frame to the last. The eight parts are one boundary. Next always passes the
 * address; the default keeps the component callable with none, which a check that renders it bare relies on.
 */
export default async function RevenuePage({ searchParams }: { searchParams: SearchParams } = { searchParams: Promise.resolve({}) }) {
  const denied = await gate('revenue');
  if (denied) return RefusalScreen(denied);
  return (
    <PageFrame
      name="Revenue"
      title={<Title searchParams={searchParams} />}
      sentenceRoom={REVENUE_SENTENCE}
      meta={<Freshness updatedAt={DEMO_UPDATED_AT} now={DEMO_NOW} />}
      actions={
        <Suspense fallback={<PeriodRoom />}>
          <Actions searchParams={searchParams} />
        </Suspense>
      }
    >
      <Suspense fallback={<Busy name="revenue"><RevenueSkeleton /></Busy>}>
        <Body searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}

/** The page's title, worked out by the read for the period: a sentence, or nothing when it could not be, and the frame then heads the page by its name. */
async function Title({ searchParams }: { searchParams: SearchParams }) {
  return (await readPeriod(parsePeriod((await searchParams).period))).data.head.title;
}

/** The period control. */
async function Actions({ searchParams }: { searchParams: SearchParams }) {
  return <PeriodSelect value={parsePeriod((await searchParams).period)} />;
}

async function Body({ searchParams }: { searchParams: SearchParams }) {
  const { data } = await readPeriod(parsePeriod((await searchParams).period));
  return <RevenueBody {...data} canOpenKeys={await may('keys:read')} />;
}
