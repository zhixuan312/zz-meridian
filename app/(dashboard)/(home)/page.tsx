import { Suspense } from 'react';
import { PageFrame } from '@/components/base/shell';
import { Freshness } from '@/components/patterns/freshness';
import { HeadStatus } from '@/components/patterns/head-status';
import { PeriodSelect } from '@/components/patterns/period-select';
import { HomeBody } from '@/views/home';
import { PeriodRoom } from '@/views/period-actions';
import { gate, gatedMetadata, may } from '@/data/access';
import { RefusalScreen } from '@/views/refusal';
import { DEMO_NOW, DEMO_UPDATED_AT } from '@/data/sample';
import { homeTool } from '@/logic/tools';
import { cache } from 'react';
import { parsePeriod, type Period } from '@/lib/period';
import { workspaces } from '@/app.config';
import { Busy, LeadRoom } from '@/components/patterns/page-loading';
import { HomeSkeleton } from './loading';

export function generateMetadata() {
  return gatedMetadata('home', { title: 'Home' });
}

type SearchParams = Promise<{ period?: string; day?: string }>;

/** The page's one read, through the Home tool (`src/logic/tools.ts`), shared by the title, the line, the export and the body. */
const readPeriod = cache((period: Period, day: string | undefined) => homeTool.read({ period, day: /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') ? day : undefined }));
/**
 * Every part reads the page through this, so each asks `readPeriod` with the same two arguments: `cache` keys first on
 * how many it is handed, so a part that left out the day would be a second read.
 */
const readHome = async (searchParams: SearchParams) => {
  const { period, day } = await searchParams;
  return readPeriod(parsePeriod(period), day);
};

/**
 * The page asks its feature before it renders — the rail hiding `/` is presentation, not this gate — then the masthead
 * renders and the title, the line under it, the period select, the export and the body read the address inside their
 * own boundaries. Each fallback takes the room of what it waits for (the line's room, the controls' width), and so
 * does `loading.tsx`, so the body starts at one height from the first frame to the last. The nine parts are one
 * boundary: a part with a boundary of its own would be written after the others. Next always passes the address; the
 * default keeps the component callable with none, which a check that renders it bare relies on.
 */
export default async function HomePage({ searchParams }: { searchParams: SearchParams } = { searchParams: Promise.resolve({}) }) {
  const denied = await gate('home');
  if (denied) return RefusalScreen(denied);
  return (
    <PageFrame
      name="Home"
      title={<Title searchParams={searchParams} />}
      description={
        <Suspense fallback={<LeadRoom />}>
          <Lead searchParams={searchParams} />
        </Suspense>
      }
      meta={<Freshness updatedAt={DEMO_UPDATED_AT} now={DEMO_NOW} />}
      actions={
        <Suspense fallback={<PeriodRoom />}>
          <Actions searchParams={searchParams} />
        </Suspense>
      }
    >
      <Suspense fallback={<Busy name="home"><HomeSkeleton /></Busy>}>
        <Body searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}

/**
 * The page's title, worked out by the read from the period's figures: a sentence, or nothing when it could not be, and
 * the frame then heads the page by its name. v4, under a pointer: the Tile states the period's record, so the head's one
 * line says only what is not normal now, with its dot and the way to it, and nothing when every service is operational.
 */
async function Title({ searchParams }: { searchParams: SearchParams }) {
  const { data } = await readHome(searchParams);
  const title = data.head.title;
  const unwell = data.services?.unwell;
  // v5: the Tile states the record on every size, so the head's line is only what is not normal, and nothing otherwise.
  if (!title || !unwell) return null;
  return <HeadStatus href={data.engineering.href}>{unwell[0].toUpperCase()}{unwell.slice(1)}</HeadStatus>;
}

/** The line under the title, worked out by the read: the customers, the period's requests and their change, gross margin for a person who may read it, and the services, each one that is not operational named. Then who Main is for. */
async function Lead({ searchParams }: { searchParams: SearchParams }) {
  const { data } = await readHome(searchParams);
  return <LeadRoom>{data.line ? `${data.line} ` : ''}{workspaces.main.audience}</LeadRoom>;
}

async function Actions({ searchParams }: { searchParams: SearchParams }) {
  const { data } = await readHome(searchParams);
  // Home is read, not taken away: the period's days are exported from Revenue and Usage, whose pages they are.
  return <PeriodSelect value={data.period} />;
}

async function Body({ searchParams }: { searchParams: SearchParams }) {
  const { data } = await readHome(searchParams);
  // The empty state's way to make data arrive is a key: offered only to someone who may read the keys.
  return <HomeBody {...data} canOpenKeys={await may('keys:read')} />;
}
