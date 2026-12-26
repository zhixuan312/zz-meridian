'use client';

import { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { useSurface } from '@/components/base/surface';
import { useShareView } from '@/components/base/use-share-view';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { AskAbout } from '@/components/patterns/ask-about';
import { DataTable, useQueryState, useSearchDraft } from '@/components/patterns/data-table';
import { EmbedFrame } from '@/components/patterns/embed-frame';
import { FilterBar } from '@/components/patterns/filter-bar';
import { Freshness } from '@/components/patterns/freshness';
import { formatDuration } from '@/lib/format';
import { formatRelative } from '@/lib/format-date';
import { REGION_NAMES } from '@/data/sample';
import { describeFilters, requestsContext, type RequestsData } from '@/logic/requests-context';
import { activeFilters, options, REQUEST_FILTERS } from '@/views/requests';
import { REQUEST_METHODS } from '@/data/request-methods';
import { MethodChip, requestColumns, StatusBadge } from '@/system/sample-cells';
import { requestAddress } from '@/logic/request-context';

/** A person's change replaces the tool's `by`: the default must be a value a write can differ from, because a key at its default is dropped from the address. */
const PERSON = 'you';

/** The server filtered, sorted and paged: `rows` is one page of the matching set, `total` how many match. */
export function EmbedRequests(data: RequestsData) {
  const { rows, total, state, pageSize, now } = data;
  const asOf = useMemo(() => new Date(now), [now]);
  const updatedAt = useMemo(() => new Date(data.updatedAt), [data.updatedAt]);
  const s = useSurface();
  const [f, set] = useQueryState({ ...REQUEST_FILTERS, by: 'Claude', sort: 'at', dir: 'desc', page: '1' });
  const [draft, setDraft] = useSearchDraft(state.q, (q) => set({ q, by: PERSON, page: '1' }));
  const isFiltered = state.q !== '' || state.status !== 'all' || state.method !== 'all' || state.region !== 'all';
  const scope = describeFilters(state);
  // An agent's card draws four rows at most and counts the rest in its first line (the family's rule 174).
  const latest = rows.slice(0, 4);
  const query = new URLSearchParams(activeFilters(state)).toString();
  const consolePath = `/requests${query ? `?${query}` : ''}`;

  useShareView(requestsContext(data, s.mode === 'fullscreen' ? rows.length : latest.length));

  if (s.mode === 'fullscreen') {
    const clear = () => { setDraft(''); set({ ...REQUEST_FILTERS, by: PERSON, page: '1' }); };
    const change = (patch: Partial<typeof REQUEST_FILTERS>) => set({ ...patch, by: PERSON, page: '1' });
    return (
      <EmbedFrame title="Requests" meta={<Freshness updatedAt={updatedAt} now={asOf} />} consolePath={consolePath}>
        <DataTable
          caption="Requests"
          noun="requests"
          rows={rows}
          columns={requestColumns}
          rowKey={(r) => r.id}
          onRowOpen={(r) => s.openLink(requestAddress(r.id))}
          manual
          total={total}
          pageSize={pageSize}
          state={{ sort: state.sort, dir: state.dir, page: String(state.page) }}
          onStateChange={set}
          filtered={isFiltered}
          onClearFilters={clear}
          count={<>{total.toLocaleString('en-US')} {isFiltered ? 'matching' : 'requests'}</>}
          toolbar={
            <FilterBar
              search={{ value: draft, onChange: setDraft, placeholder: 'Search requests' }}
              filters={[
                { key: 'status', label: 'Status', value: state.status, onChange: (status) => change({ status }), options: options('All', ['2xx', '3xx', '4xx', '5xx']) },
                { key: 'method', label: 'Method', value: state.method, onChange: (method) => change({ method }), options: options('All', REQUEST_METHODS) },
                { key: 'region', label: 'Region', value: state.region, onChange: (region) => change({ region }), options: options('All', REGION_NAMES) },
              ]}
              result={<>{total.toLocaleString('en-US')} {isFiltered ? 'matching' : 'requests'}</>}
              setBy={f.by === 'Claude' ? 'Claude' : undefined}
              onClear={clear}
            />
          }
        />
      </EmbedFrame>
    );
  }

  return (
    <EmbedFrame
      title={scope ? `Requests · ${scope}` : 'Latest requests'}
      meta={<Freshness updatedAt={updatedAt} now={asOf} />}
      consolePath={consolePath}
      expandable={total > latest.length}
    >
      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 border-b border-line px-4 py-2.5">
          <p className="t-num min-w-0 flex-1 text-xs text-ink-3">
            <span className="font-medium text-ink">{total}</span> matching · showing {Number(state.page) > 1 ? `the first ${latest.length} on this page` : `the latest ${latest.length}`}
          </p>
          {latest.length ? <AskAbout question={scope ? `What do these requests with ${scope} have in common, and why?` : 'What stands out in the latest requests, and why?'} /> : null}
        </div>
        {latest.length === 0 ? (
          <EmptyState kind="filtered" layout="inline" title="No requests match" className="px-4 py-4">The tool asked for {scope || 'everything'}; nothing matched.</EmptyState>
        ) : (
          <ul className="@container divide-y divide-line">
            {latest.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => s.openLink(requestAddress(r.id))}
                  className="group flex w-full min-w-0 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-fill-hover"
                >
                  <MethodChip method={r.method} />
                  <span className="min-w-0 flex-1">
                    {/* A row says its two lines whole: in a narrow host they wrap, and nothing ends in an ellipsis. */}
                    <span className="block font-mono text-xs text-ink [overflow-wrap:break-word]">{r.route}</span>
                    {/* A time is one token: its number and its words never part at a line's end. In a narrow host the
                        latency joins this line, so the route keeps the row's width and breaks nowhere. */}
                    <span className="t-num mt-0.5 block text-xs text-pretty text-ink-3">
                      {r.customer}{'\u00a0'}· {formatRelative(r.at, asOf).replace(/ /g, '\u00a0')}<span className="@min-[26rem]:hidden">{'\u00a0'}· {formatDuration(r.latency)}</span>
                    </span>
                  </span>
                  <span className={`t-num shrink-0 text-xs @max-[26rem]:hidden ${r.latency > 1000 ? 'font-medium text-warning-ink' : 'text-ink-2'}`}>{formatDuration(r.latency)}</span>
                  <StatusBadge status={r.status} />
                  <ChevronRight className="size-3.5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </EmbedFrame>
  );
}
