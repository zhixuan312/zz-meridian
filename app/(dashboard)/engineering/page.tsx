import { Suspense, cache } from 'react';
import { HeadStatus } from '@/components/patterns/head-status';
import { gate, gatedMetadata } from '@/data/access';
import { RefusalScreen } from '@/views/refusal';
import { DEMO_NOW, DEMO_UPDATED_AT } from '@/data/sample';
import { PageFrame } from '@/components/base/shell';
import { Freshness } from '@/components/patterns/freshness';
import { Busy } from '@/components/patterns/page-loading';
import { PackedNowBody } from '@/views/now';
import { packNow } from '@/logic/now-context';
import { nowTool } from '@/logic/tools';
import { NOW_SENTENCE, NowSkeleton } from './loading';

export function generateMetadata() {
  return gatedMetadata('now', { title: 'Now' });
}

/** The page's one read, through the Now tool (`src/logic/tools.ts`), shared by the title and the body. */
const readNow = cache(() => nowTool.read({}));

/**
 * The page asks its feature before it renders — the rail's hiding is presentation, not this gate — then the masthead
 * renders and the title and the body read inside their own boundaries, as Home's and Usage's do.
 * Each fallback takes the room of what it waits for, and so does `loading.tsx`, so the body starts at one height from
 * the first frame to the last. The thirteen parts are one boundary: a part with a boundary of its own would be written
 * after the others.
 */
export default async function NowPage() {
  const denied = await gate('now');
  if (denied) return RefusalScreen(denied);
  return (
    <PageFrame
      name="Now"
      title={<Title />}
      sentenceRoom={NOW_SENTENCE}
      meta={<Freshness updatedAt={DEMO_UPDATED_AT} now={DEMO_NOW} />}
    >
      <Suspense fallback={<Busy name="now"><NowSkeleton /></Busy>}>
        <Body />
      </Suspense>
    </PageFrame>
  );
}

/** The page's title, worked out by the read: what is wrong first, then what is in testing; nothing with no service yet, and the frame then heads the page by its name. */
async function Title() {
  const { data } = await readNow();
  const title = data.head.title;
  // v4, under a pointer: a title that reports a service that is not operational carries the state's dot and leads to the services.
  if (!title || !/degraded|down|outage|unavailable/i.test(title)) return title;
  return <HeadStatus href="/services">{title}</HeadStatus>;
}

/** The parts, their strips packed one character a day for the trip to the browser. */
async function Body() {
  const { data } = await readNow();
  return <PackedNowBody {...packNow(data)} revisions={data.revisions} />;
}
