import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { entries, entry, PAGES } from '@/system/content';
import { CardStage } from '@/system/card-stage';
import { PageStage } from '@/system/page-stage';
import { TokenView } from '@/system/token-view';
import { tokenGroups } from '@/system/tokens-data';
import { Article, ArticleLoading } from '../../_article';
import { contextText } from '@/lib/shared-context';
import { nowTool, homeTool, requestsTool } from '@/logic/tools';

/** The tool behind each embed view, so the host simulator shows the result an MCP server would return for it. */
const TOOLS = { '/embed/home': homeTool, '/embed/requests': requestsTool, '/embed/now': nowTool } as const;

/**
 * What an MCP server returns for the view's tool (`docs/agents.md`), slimmed for the page: `content` is the context's
 * text, `structuredContent` the view's data (its keys shown here), `_meta.ui.resourceUri` the view to render. A read
 * that threw is this page's own failure and is drawn as the stage without it, as every embed view catches its own read:
 * the `Suspense` above covers a read that is pending, not one that rejected.
 */
async function toolResultOf(embed?: string) {
  const tool = embed ? TOOLS[embed as keyof typeof TOOLS] : undefined;
  if (!tool) return undefined;
  const read = await tool.read({}).catch(() => null);
  if (!read) return undefined;
  return { name: tool.name, text: contextText(read.context), resourceUri: tool.resourceUri, structured: Object.keys(read.data) };
}

/** Cards, templates, pages and the token views: the entries that put something on the stage. The guides read from their own routes. */
const STAGED = ['card', 'template', 'page', 'tokens'];

export function generateStaticParams() {
  return entries().filter((e) => STAGED.includes(e.kind)).map((e) => ({ section: e.section, id: e.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ section: string; id: string }> }) {
  const { section, id } = await params;
  const e = entry(section, id);
  return { title: e?.title ?? 'Not found', description: e?.summary };
}

type EntryProps = { params: Promise<{ section: string; id: string }> };
type AtlasEntry = NonNullable<ReturnType<typeof entry>>;

export default async function EntryPage({ params }: EntryProps) {
  // The entry is resolved before any boundary, so an unknown one interrupts a direct render with `notFound()` rather
  // than drawing an article. With Cache Components the prerendered shell has already been sent with status 200, so the
  // browser shows the not-found screen while the status stays 200.
  const { section, id } = await params;
  const e = entry(section, id);
  if (!e) notFound();
  return <Suspense fallback={<ArticleLoading />}><Entry e={e} /></Suspense>;
}

async function Entry({ e }: { e: AtlasEntry }) {
  const page = PAGES.find((p) => p.id === e.id);
  const stage =
    e.kind === 'card' || e.kind === 'template' ? <CardStage id={`${e.section}/${e.id}`} />
    // The tool result is read at request time, like the view it describes; the stage shows at once without it.
    : e.kind === 'page' && page ? <Suspense fallback={<PageStage route={page.route} embed={page.embed} title={page.title} />}><StageWithTool page={page} /></Suspense>
    : e.kind === 'tokens' ? <TokenView view={e.id} groups={tokenGroups()} />
    : null;
  return <Article e={e} stage={stage} />;
}

async function StageWithTool({ page }: { page: (typeof PAGES)[number] }) {
  return <PageStage route={page.route} embed={page.embed} title={page.title} toolResult={await toolResultOf(page.embed)} />;
}
