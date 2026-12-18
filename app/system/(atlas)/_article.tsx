import { Fragment, Suspense, type ReactNode } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { entries, entry, layerOf, specOf } from '@/system/content';
import { Doc, headings } from '@/system/markdown';
import { Badge } from '@/components/ui/badge';
import { Busy } from '@/components/patterns/page-loading';
import { Skeleton } from '@/components/ui/skeleton';

type Entry = NonNullable<ReturnType<typeof entry>>;
const ARTICLE_FRAME = 'mx-auto w-full max-w-[1240px] px-(--gutter) pt-10 pb-24 lg:pt-14';

/** The entries of one section, for a route that is static for that section alone. */
export const entriesOf = (section: string) => entries().filter((e) => e.section === section).map((e) => ({ id: e.id }));

export async function entryMetadata(section: string, params: Promise<{ id: string }>) {
  const { id } = await params;
  const e = entry(section, id);
  return { title: e?.title ?? 'Not found', description: e?.summary };
}

/** An entry set for reading: its masthead, then what the route puts on the stage, its specification and its neighbours. */
export function Article({ e, stage }: { e: Entry; stage?: ReactNode }) {
  const spec = e.kind === 'tokens' ? null : specOf(e);
  const toc = spec ? headings(spec.body) : [];
  const all = entries();
  const i = all.findIndex((x) => x.href === e.href);
  const prev = all[i - 1], next = all[i + 1];
  // Layer 4 tells a template from the pages built from it: each names the other, so a reader can walk either way.
  const from = e.template ? all.find((x) => x.kind === 'template' && x.id === e.template) : undefined;
  const builtOn = e.kind === 'template' ? all.filter((x) => x.template === e.id) : [];

  return (
    <article className={ARTICLE_FRAME}>
      <header className="max-w-[60rem]">
        <p className="t-kicker">{layerOf(e)}</p>
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="t-page">{e.title}</h1>
          {e.status ? <Badge tone={e.status === 'draft' ? 'warning' : 'neutral'} dot className="mt-2">{e.status}</Badge> : null}
        </div>
        {(spec?.lead || e.summary) ? <p className="t-lead mt-4 max-w-[62ch] text-pretty">{spec?.lead || e.summary}</p> : null}
        <p className="t-mono mt-4 text-ink-3">{e.source}</p>
        {from ? <p className="t-small mt-3 text-ink-2">Built from the <Link href={from.href} className="link font-medium">{from.title}</Link> template.</p> : null}
        {builtOn.length ? (
          <p className="t-small mt-3 max-w-[62ch] text-ink-2">
            Pages built from this template: {builtOn.map((p, n) => <Fragment key={p.id}>{n ? ', ' : ''}<Link href={p.href} className="link font-medium">{p.title}</Link></Fragment>)}.
          </p>
        ) : null}
      </header>

      {stage ? <div className="mt-10">{stage}</div> : null}

      {spec ? (
        <div className="mt-14 grid gap-12 xl:grid-cols-[minmax(0,1fr)_13rem]">
          <Doc md={spec.body}>
            {spec.earlier?.length ? (
              <section>
                <h2 id="earlier-releases" className="group mt-14 mb-4 scroll-mt-24 border-t border-line pt-8 text-xl font-semibold tracking-[-0.02em] text-ink">
                  <a href="#earlier-releases" className="no-underline">Earlier releases<span className="ml-2 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100">#</span></a>
                </h2>
                <ul className="my-3.5 max-w-[72ch] list-disc space-y-1.5 pl-5 marker:text-ink-3">
                  {spec.earlier.map((r) => (
                    <li key={r.version} id={r.id} className="scroll-mt-24">
                      <a href={r.href} className="link">{r.version}</a>{r.date ? ` · ${r.date}` : ''}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </Doc>
          {toc.length > 2 ? (
            <nav aria-label="On this page" className="sticky top-8 hidden self-start xl:block">
              <p className="t-eyebrow mb-3">On this page</p>
              <ul className="space-y-1.5 border-l border-line">
                {toc.map((h) => (
                  <li key={h.id}><a href={`#${h.id}`} className="-ml-px block border-l border-transparent pl-3 text-sm text-ink-3 hover:border-ink-3 hover:text-ink">{h.title}</a></li>
                ))}
              </ul>
            </nav>
          ) : null}
        </div>
      ) : null}

      <nav aria-label="Next and previous" className="mt-20 grid gap-3 border-t border-line pt-8 sm:grid-cols-2">
        {prev ? (
          <Link href={prev.href} className="group rounded-lg border border-line bg-surface/50 p-5 hover:border-line-strong">
            <span className="t-eyebrow flex items-center gap-1.5"><ArrowLeft className="size-3" />Previous</span>
            <span className="mt-2 block font-semibold group-hover:text-accent-ink">{prev.title}</span>
          </Link>
        ) : <span />}
        {next ? (
          <Link href={next.href} className="group rounded-lg border border-line bg-surface/50 p-5 text-right hover:border-line-strong">
            <span className="t-eyebrow flex items-center justify-end gap-1.5">Next<ArrowRight className="size-3" /></span>
            <span className="mt-2 block font-semibold group-hover:text-accent-ink">{next.title}</span>
          </Link>
        ) : null}
      </nav>
    </article>
  );
}

/** The shelf stays in place while the entry's URL data resolves. */
export function ArticleLoading() {
  return (
    <article className={ARTICLE_FRAME}>
      <Busy name="design reference">
        <div>
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-5 h-10 w-48" />
          <Skeleton className="mt-4 h-5 w-full max-w-[62ch]" />
          <Skeleton className="mt-10 h-48 w-full" />
        </div>
      </Busy>
    </article>
  );
}

type ReadingProps = { section: string; params: Promise<{ id: string }> };

/**
 * A route for the entries of one section that is only reading: no stage, so none of the stages' code rides along with
 * it. The entry is resolved before the boundary so an unknown one interrupts a direct render with `notFound()`. With
 * Cache Components the prerendered shell has already been sent with status 200, so the browser shows the not-found
 * screen while the status stays 200.
 */
export async function ReadingPage({ section, params }: ReadingProps) {
  const { id } = await params;
  const e = entry(section, id);
  if (!e) notFound();
  return <Suspense fallback={<ArticleLoading />}><Article e={e} /></Suspense>;
}
