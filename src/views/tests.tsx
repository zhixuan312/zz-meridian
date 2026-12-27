'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { Tooltip } from 'radix-ui';
import { useShareView } from '@/components/base/use-share-view';
import { Records } from '@/components/templates/records';
import { Badge, type Tone } from '@/components/ui/badge';
import { AskAbout } from '@/components/patterns/ask-about';
import { MetricTile } from '@/components/patterns/metric-tile';
import { DataTable, useQueryState, useSearchDraft, type Column } from '@/components/patterns/data-table';
import { FilterBar } from '@/components/patterns/filter-bar';
import type { RunRow } from '@/data/engineering';
import { capitalise, formatDuration } from '@/lib/format';
import { formatRelative } from '@/lib/format-date';
import { useLive, type Revisions } from '@/lib/live';
import { matchingRuns, routeOf, TEST_METRICS, testFigures, testsContext } from '@/logic/tests-context';

const VERDICT_TONE: Record<RunRow['state'], Tone> = { passed: 'positive', failed: 'critical', skipped: 'warning' };
const link = 'underline-offset-2 hover:underline';
const releaseHref = (version: string) => `/releases?q=${encodeURIComponent(version)}`;

/**
 * The verification runs, newest first, under the three figures the assistant is also told. `now` is the read's observation
 * time, so an age is never fresher than the data. The page changes nothing: a run links to its release and to the requests
 * of its endpoint, and that is all.
 */
export function TestsView({ rows, now, revisions }: { rows: RunRow[]; now: string; revisions?: Revisions }) {
  useLive(['tests', 'releases'], revisions);
  const asOf = new Date(now);
  const [f, set] = useQueryState({ q: '', state: 'all', release: '', runs: 'all', sort: 'started', dir: 'desc', page: '1' });
  // The box shows each key; the address, and so the list, follows when the typing stops.
  const [draft, setDraft] = useSearchDraft(f.q, (q) => set({ q, page: '1' }));
  const matching = useMemo(() => matchingRuns(rows, { q: f.q, state: f.state, release: f.release, runs: f.runs }), [rows, f.q, f.state, f.release, f.runs]);
  const isFiltered = f.q !== '' || f.state !== 'all' || f.release !== '' || f.runs !== 'all';
  const of = f.release ? rows.find((r) => r.releaseId === f.release)?.release : undefined;
  const filters = [f.state !== 'all' && f.state, f.runs === 'latest' && 'the latest of each', f.release && `of ${of?.version ?? f.release}`, f.q && `matching "${f.q}"`].filter(Boolean).join(', ');
  useShareView(testsContext(rows, now, f));
  const clear = () => set({ q: '', state: 'all', release: '', runs: 'all', page: '1' });
  const { latest, failing, skipped } = testFigures(rows);
  const which = (runs: RunRow[]) => (runs.length ? `${capitalise(runs[0].suite)} on ${runs[0].endpointId}${runs.length > 1 ? ` and ${runs.length - 1} more` : ''}` : 'None');

  const columns: Column<RunRow>[] = [
    {
      key: 'suite', header: 'Verification', grow: true, truncate: true, mobile: 'title', sortValue: (r) => r.suite, title: (r) => `${capitalise(r.suite)}${r.release ? ` on ${r.release.version}` : ', release unavailable'} · ${r.endpointId}`,
      cell: (r) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium">
            {capitalise(r.suite)}
            {/* Under 896px the Release column has given its room to why a run failed, so the run names its version here. */}
            <span className="hidden @max-[896px]:inline">{r.release ? <> on <Link href={releaseHref(r.release.version)} className={link}>{r.release.version}</Link></> : ', release unavailable'}</span>
          </span>
          <Link href={`/requests?q=${encodeURIComponent(routeOf(r.endpointId))}`} className={`t-caption truncate ${link}`}>{r.endpointId}</Link>
        </span>
      ),
      // A card on a phone is text: a link one line of caption high is no target for a thumb.
      mobileCell: (r) => `${capitalise(r.suite)} on ${r.endpointId}`,
    },
    {
      key: 'release', header: 'Release', truncate: true, hideBelow: 'lg', mobile: 'fact', sortValue: (r) => r.release?.version ?? '', title: (r) => (r.release ? `${r.release.version} · ${r.release.service} · ${r.release.environment} · ${r.release.commit}` : 'Release unavailable'),
      cell: (r) => (r.release ? (
        <span className="flex min-w-0 flex-col">
          <Link href={releaseHref(r.release.version)} className={`truncate font-medium ${link}`}>{r.release.version}</Link>
          <span className="t-caption truncate">{r.release.service} · {r.release.environment} · {r.release.commit}</span>
        </span>
      ) : <span className="text-ink-3">Unavailable</span>),
      mobileCell: (r) => (r.release ? `${r.release.version} on ${r.release.service}` : 'Release unavailable'),
    },
    { key: 'state', header: 'Verdict', mobile: 'status', sortValue: (r) => r.state, cell: (r) => <Badge tone={VERDICT_TONE[r.state]} dot>{capitalise(r.state)}</Badge> },
    { key: 'duration', header: 'Duration', numeric: true, muted: true, hideBelow: 'lg', mobile: 'fact', sortValue: (r) => r.durationMs, cell: (r) => (r.state === 'skipped' ? 'Not run' : formatDuration(r.durationMs)), mobileCell: (r) => (r.state === 'skipped' ? 'Not run' : formatDuration(r.durationMs)) },
    { key: 'started', header: 'Started', numeric: true, mobile: 'fact', sortValue: (r) => r.startedAt, cell: (r) => formatRelative(r.startedAt, asOf), mobileCell: (r) => `Started ${formatRelative(r.startedAt, asOf)}` },
    {
      // The page promises why a run failed, so this column never gives way and never cuts: a long reason takes the lines
      // it needs, in the table and on a card.
      key: 'failure', header: 'Why it failed', muted: true, mobile: 'fact', sortValue: (r) => r.failure ?? '',
      cell: (r) => (r.failure ? <span className="block text-pretty [overflow-wrap:anywhere]">{r.failure}</span> : <span data-no-reason className="text-ink-3">{'—'}</span>),
      mobileCell: (r) => (r.failure ? <span className="whitespace-normal text-pretty [overflow-wrap:anywhere]">{r.failure}</span> : null),
    },
  ];

  const M = TEST_METRICS;
  return (
    <Records
      empty={!rows.length}
      summary={
        <>
          {/* Every cell of the band says one thing under its figure: out of how many, and which. */}
          <MetricTile label={M.latest.label} value={latest.length} format={(n) => String(n)} hint={M.latest.hint} note={`of ${rows.length} runs kept`} emphasis />
          <MetricTile label={M.failing.label} value={failing.length} format={(n) => String(n)} hint={M.failing.hint} note={which(failing)} />
          <MetricTile label={M.skipped.label} value={skipped.length} format={(n) => String(n)} hint={M.skipped.hint} note={which(skipped)} />
        </>
      }
    >
      {/* The page's protagonist, the list, marked on a wrapper whose display is `contents`. */}
      <div data-protagonist="Verification runs" className="contents">
        <Tooltip.Provider delayDuration={300} skipDelayDuration={120}>
          <DataTable
            caption="Verification runs"
            noun="runs"
            // Runs of one release name the table; Clear in its filters returns to every run.
            title={f.release ? `Runs of ${of ? `${of.version}, ${of.service}` : f.release}` : 'Every run'}
            rows={matching}
            columns={columns}
            // A card draws the reason as its last fact; a run with no reason draws no fact there, not a dot before nothing.
            className="@max-[640px]:[&_td[data-mobile=fact]:has([data-no-reason])]:!hidden"
            rowKey={(r) => r.id}
            empty={{ title: 'No runs yet', body: 'A run appears here once a suite has run against an endpoint of a release.' }}
            state={{ sort: f.sort, dir: f.dir, page: f.page }}
            onStateChange={set}
            filtered={isFiltered}
            onClearFilters={clear}
            count={isFiltered ? <>{matching.length} of {rows.length}</> : rows.length}
            toolbar={
              <FilterBar
                ask={<AskAbout question={isFiltered ? `What do the verification runs ${filters} have in common, and why?` : 'What stands out in the verification runs, and why?'} />}
                search={{ value: draft, onChange: setDraft, placeholder: 'Search runs' }}
                filters={[
                  { key: 'state', label: 'Verdict', value: f.state, onChange: (state) => set({ state, page: '1' }), options: [{ value: 'all', label: 'All' }, ...['passed', 'failed', 'skipped'].map((w) => ({ value: w, label: capitalise(w) }))] },
                  // What the tiles count: the latest run of each verification, without the runs it replaced.
                  { key: 'runs', label: 'Runs', value: f.runs, onChange: (runs) => set({ runs, page: '1' }), options: [{ value: 'all', label: 'All' }, { value: 'latest', label: 'Latest of each' }] },
                ]}
                result={isFiltered ? <>{matching.length} of {rows.length}</> : rows.length}
                onClear={clear}
              />
            }
          />
        </Tooltip.Provider>
      </div>
    </Records>
  );
}
