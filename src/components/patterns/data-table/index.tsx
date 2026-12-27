'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLeave, usePagePrimary } from '@/components/base/shell';
import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { RotateCw } from 'lucide-react';
import { cn } from '@/lib/cn';
import { compareValues } from '@/lib/sort';
import { Button } from '@/components/ui/button';
import { CardHeader } from '@/components/ui/card';
import { DescribedHeading } from '@/components/ui/tooltip/described-title';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { Cut, Table, TableBody, TableHead, TableHeader, type Breakpoint, type SortDirection } from '@/components/ui/table';
import { useQueryState } from './use-query-state';

export { useQueryState } from './use-query-state';
export { useSearchDraft } from './use-search-draft';

export type Column<R> = {
  key: string;
  header: ReactNode;
  cell: (row: R) => ReactNode;
  /** What the column is sorted by. A row with no value for it goes last whichever way the column is sorted. */
  sortValue?: (row: R) => number | string | null | undefined;
  align?: 'left' | 'right' | 'center';
  numeric?: boolean;
  muted?: boolean;
  truncate?: boolean;
  /**
   * The whole value, for a cell that draws *more* than it: an avatar beside a name, a method chip beside a route. A cell
   * that is a plain value needs none — the component titles it from the value itself, because a value it can see is a
   * value it can keep. A cell it cannot see (a node) it cannot keep, which is what this is for.
   */
  title?: (row: R) => string;
  /** Drop the column below this width (the least important columns go first). */
  hideBelow?: Breakpoint;
  /** The record's name: the one column with a floor, so the last to be cut. */
  grow?: boolean;
  /** A width class for a column whose content is short and fixed (an ID, a key, a date), which it keeps: `w-28`. */
  width?: string;
  /**
   * Its place in the card a row becomes on phones: the `title` (one column, the record's name), a `status` at the end
   * of the title line, a `fact` in the line under it, or `hidden`. Unset means hidden. Every column declared a `fact`
   * appears: a table whose four measures are read together keeps all four on a phone, and one that has more than the
   * card should show says so with `hidden` on the columns it drops (#137).
   */
  mobile?: 'title' | 'status' | 'fact' | 'hidden';
  /** The cell as a phone card shows it, when the column's header is not there to explain it: "Used 1 min ago". */
  mobileCell?: (row: R) => ReactNode;
};

/** Sort and page, as strings so they can live in the address. `dir` is `asc` or `desc`; `page` is one-based. */
export type TableState = { sort: string; dir: string; page: string };

/**
 * The phone presentation of a row, per column role.
 *
 * When the table is under 640px wide its rows lay out as cards — the SAME cells, placed here, rather than a second copy of
 * every record. The component used to render the table and a `<ul>` of the same rows and let CSS hide one: both trees were
 * built on every render and both reached the DOM at every viewport, so every cell ran twice and each device downloaded
 * a tree it could never show.
 *
 * `check` is the select-all column; `title`, `status` and `fact` are the roles a column declares (`Column.mobile`) and
 * anything else is hidden on a phone. The card is the title and its status on the first line and every `fact`, in
 * column order, flowing on the second.
 */
type Mobile = 'check' | 'title' | 'status' | 'fact' | 'hidden';

/**
 * The rules every cell and row repeats, written once on the table and keyed on the attributes the cells already carry
 * (`data-mobile`, `data-num`, `data-sep`), so a row carries only what differs from its column: a width, a muted ink, a
 * breakpoint. Twenty rows of seven cells used to repeat these class lists 160 times. Literal strings, so Tailwind finds them.
 *
 * `data-num` is `num` for a numeric column (never wrapped; its cells add `t-num` themselves, a plain class a variant cannot apply) and `true` for one that is only right-aligned.
 */
const CELLS = [
  'text-ink',
  '[&_td]:px-4 [&_td]:py-2 [&_td]:text-left',
  '[&_td[data-num]]:text-right [&_td[data-num=num]]:whitespace-nowrap',
  '[&_[data-sep]]:hidden',
  '[&_tbody_tr]:transition-colors [&_tbody_tr]:duration-(--dur-hover)',
].join(' ');

/**
 * What a row becomes when the TABLE is under 640px wide: a card. It is a wrapping row, not a grid: the title and the
 * status share the first line, and a full-width break (the row's `::after`) sends the facts to a second line where they
 * flow as one sentence, "391ms · Example Co · 6 min ago", each whole. A grid of thirds put each dot at the edge of a
 * third, or alone on a line of its own, and cut a date to fit its third.
 * The table's own width, not the window's, as `hideBelow` reads it: a table in a half-width row on a wide screen, or
 * beside the assistant's column, becomes cards instead of running past its frame (issue #9's Atlas audit).
 */
const PHONE_ROWS = [
  '@max-[640px]:[&_tbody_tr]:flex @max-[640px]:[&_tbody_tr]:flex-wrap @max-[640px]:[&_tbody_tr]:items-center @max-[640px]:[&_tbody_tr]:gap-x-1.5 @max-[640px]:[&_tbody_tr]:gap-y-1',
  '@max-[640px]:[&_tbody_tr]:after:order-2 @max-[640px]:[&_tbody_tr]:after:basis-full',
  '@max-[640px]:[&_tbody_tr]:px-(--card-pad) @max-[640px]:[&_tbody_tr]:py-3.5 @max-[640px]:[&_tbody_td]:border-0 @max-[640px]:[&_tbody_tr]:border-b-(length:--row-line) @max-[640px]:[&_tbody_tr]:border-line @max-[640px]:[&_tbody_tr:last-child]:border-b-0',
].join(' ');

/** The resets a cell needs once the row is a card: not a padding box, free to shrink and to clip. */
const PHONE_CELLS = '@max-[640px]:[&_td:not([data-mobile=hidden])]:!p-0 @max-[640px]:[&_td:not([data-mobile=hidden])]:min-w-0 @max-[640px]:[&_td:not([data-mobile=hidden]):not([data-mobile=fact])]:!block @max-[640px]:[&_[data-sep]]:inline';

/** Where a role sits in the card, and how it reads there.
 *
 * `!block` (above) is load-bearing: `hideBelow` drops a column when the TABLE is narrow, and on a phone the table is always
 * narrow — but a card has room for the facts its columns declare, so a column the table dropped for width comes back
 * here. The card's own rule is the role, not the width. */
const PHONE_ROLES = [
  '@max-[640px]:[&_td[data-mobile=check]]:order-0 @max-[640px]:[&_td[data-mobile=check]]:mr-1.5',
  '@max-[640px]:[&_td[data-mobile=title]]:order-1 @max-[640px]:[&_td[data-mobile=title]]:flex-1 @max-[640px]:[&_td[data-mobile=title]]:font-medium @max-[640px]:[&_td[data-mobile=title]]:!text-left',
  // The badge sits beside the title, never before it: with the same `order` the column order decided which of the two took
  // the card's left edge, so a table that listed a status column before its title wrapped the title into the width the
  // badge left it. `check` stays ahead of both, and a fact follows them.
  '@max-[640px]:[&_td[data-mobile=status]]:order-2 @max-[640px]:[&_td[data-mobile=status]]:ml-auto @max-[640px]:[&_td[data-mobile=status]]:shrink-0',
  // Facts flow on the second line, left to right whatever their column's alignment, each whole; one longer than the
  // card ends in an ellipsis.
  // A fact is a flex row of its content and its dot, so the dot stays beside it whatever element the cell renders.
  '@max-[640px]:[&_td[data-mobile=fact]]:order-3 @max-[640px]:[&_td[data-mobile=fact]]:!flex @max-[640px]:[&_td[data-mobile=fact]]:items-center @max-[640px]:[&_td[data-mobile=fact]]:gap-1.5 @max-[640px]:[&_td[data-mobile=fact]]:max-w-full @max-[640px]:[&_td[data-mobile=fact]]:overflow-hidden @max-[640px]:[&_td[data-mobile=fact]]:whitespace-nowrap @max-[640px]:[&_td[data-mobile=fact]]:!text-left @max-[640px]:[&_td[data-mobile=fact]]:text-xs @max-[640px]:[&_td[data-mobile=fact]]:text-ink-3',
  '@max-[640px]:[&_td[data-mobile=hidden]]:hidden',
  // The first fact on each visual line shows no leading dot: a wrapped line never starts on a separator. The row's own
  // first fact has none; one that wrapped keeps its dot's room after it, unseen, so it is as wide as when it wrapped.
  // Without the room it fitted the line above again, took its dot back, wrapped again, and the row changed height at
  // every frame.
  '@max-[640px]:[&_td[data-first-fact=row]_[data-sep]]:hidden @max-[640px]:[&_td[data-first-fact=line]_[data-sep]]:invisible @max-[640px]:[&_td[data-first-fact=line]_[data-sep]]:order-last',
  // On the accent wash of a selected row, a fact steps up to ink-2: ink-3 on it falls under 4.5:1 in light.
  '@max-[640px]:[&_tr[aria-selected]_td[data-mobile=fact]]:text-ink-2',
].join(' ');

/**
 * The selection checkbox sits inside the lead column's area, over its left padding, rather than in a column of its own:
 * the table puts an equal share of its spare width in every gap between columns, and a column of checkboxes would stand
 * that far from the names it selects. It is still its own cell, first in the row, and the table does not count it.
 */
const SELECT = [
  '[&_[data-check]]:relative [&_[data-check]]:z-1 [&_[data-check]]:col-start-1 [&_[data-check]]:row-start-1 [&_[data-check]]:justify-self-start',
  '[&_[data-check]+*]:col-start-1 [&_[data-check]+*]:row-start-1 [&_[data-check]+*]:pl-[calc(var(--card-pad)+--spacing(7))]',
].join(' ');

/* Literal strings, as in the Table: Tailwind finds classes by reading the source. */
const HIDE: Record<Breakpoint, string> = { sm: '@max-[512px]:hidden', md: '@max-[672px]:hidden', lg: '@max-[896px]:hidden', xl: '@max-[1152px]:hidden' };

/**
 * A record's title is never cut where the table is short of room, as a phone's rows and as the columns of a table under
 * 896px (a tablet, or the page beside the open assistant): it wraps whole, since the title is what tells one row from the
 * next and a finger rests on no cell to read its `title`.
 */
const ROW_TITLE = '@max-[896px]:[&_.truncate]:whitespace-normal @max-[896px]:[&_.truncate]:[overflow-wrap:anywhere]';
/** A cell's few own classes: what its column adds to the table's rules. */
const cellClass = (c: { align?: 'left' | 'right' | 'center'; numeric?: boolean; muted?: boolean; truncate?: boolean; hideBelow?: Breakpoint }) =>
  cn(c.numeric && 't-num', c.align === 'center' && '!text-center', c.muted && 'text-ink-2', c.hideBelow && HIDE[c.hideBelow]);

/** The table's sort and page, kept in the URL: `?sort=latency&dir=desc&page=2`. Wrap the page in <Suspense>. */
export function useTableQuery(defaults: Partial<TableState> = {}) {
  return useQueryState<TableState>({ sort: '', dir: 'desc', page: '1', ...defaults });
}

/** Sort rows by a column's value. Stable; a row with no value for the column is last whichever way it is sorted. */
export function sortRows<R>(rows: R[], columns: Column<R>[], sort: string, dir: string) {
  const col = columns.find((c) => c.key === sort);
  if (!col?.sortValue) return rows;
  const v = col.sortValue;
  const sign = dir === 'asc' ? 1 : -1;
  const none = (k: unknown) => k === null || k === undefined;
  return rows
    .map((r, i) => ({ r, i, k: v(r) }))
    // A row with no value — a member who has never signed in, a release with no failure — has no place in the order,
    // and the two comparisons below are not the inverse of each other when one side is absent, so the sort's result
    // depended on the array's length and shape. It is said outright instead: those rows go last, and keep their order.
    .sort((a, b) => (none(a.k) || none(b.k) ? (none(a.k) && none(b.k) ? a.i - b.i : none(a.k) ? 1 : -1) : sign * compareValues(a.k, b.k) || a.i - b.i))
    .map((x) => x.r);
}

export function DataTable<R>({
  rows,
  columns,
  rowKey,
  rowHref,
  onRowOpen,
  caption,
  noun = 'rows',
  title,
  count,
  description,
  actions,
  toolbar,
  state: controlled,
  onStateChange,
  pageSize: initialSize = 20,
  pageSizes = [20, 50, 100],
  manual,
  total: manualTotal,
  loading,
  busy,
  error,
  onRetry,
  retrying,
  filtered,
  onClearFilters,
  empty,
  selectable,
  selected,
  onSelectedChange,
  defaultState,
  className,
}: {
  rows: R[];
  columns: Column<R>[];
  rowKey: (row: R) => string;
  /** Each row opens a record: the title column becomes a link and the whole row takes the pointer. */
  rowHref?: (row: R) => string;
  /** Open a record through a host instead of navigating this frame; the title becomes a keyboard-accessible button. */
  onRowOpen?: (row: R) => void;
  /** For screen readers: what the table lists. */
  caption: string;
  /** What a row is, for the range line and the empty states: "requests". */
  noun?: string;
  /** The card's heading, when the table is one card among others on a page: "Claims", "Members". */
  title?: ReactNode;
  /** How many records the table holds, or how many of them match: it stands right after the title, on its baseline. */
  count?: ReactNode;
  /** What the rows are, or how they are ordered: it waits behind the title, which shows it when pressed. */
  description?: ReactNode;
  /** At the end of the title's row: a link to the full view, an export. */
  actions?: ReactNode;
  /** A band above the table, inside the card: a Filter bar. */
  toolbar?: ReactNode;
  /** Sort and page from outside (the URL, with useTableQuery); otherwise the table keeps its own. */
  state?: TableState;
  onStateChange?: (patch: Partial<TableState>) => void;
  /**
   * The order and page a table keeps its own state in, when it is not driven from the URL: `{ sort: 'joined', dir:
   * 'desc' }` for a list whose own order is the newest first. Without it the rows are shown in the order they were
   * given, and the head claims no order — which is right only for a list that has no order of its own.
   */
  defaultState?: Partial<TableState>;
  /** Rows per page; with `manual`, the server's page size. */
  pageSize?: number;
  /** The rows-per-page menu's choices; a server-paged table offers none, since the server would never hear of it. */
  pageSizes?: number[];
  /** Rows arrive already sorted and paged by the server; pass `total` and `pageSize`. */
  manual?: boolean;
  total?: number;
  loading?: boolean;
  /** New rows are on their way for a sort or a page already shown as chosen: the rows stay, quieter, until they land. */
  busy?: boolean;
  /** What went wrong, in one sentence. Shows the error state with Retry. */
  error?: ReactNode;
  onRetry?: () => void;
  /** The person's Retry is on its way: the button is busy until the read answers. Pass it for their press only, so a read something else started never moves their focus. */
  retrying?: boolean;
  /** The rows are empty because of filters: the empty state offers Clear filters, not Create. */
  filtered?: boolean;
  onClearFilters?: () => void;
  /** The first-run empty state: what is missing and the one action that fills it. */
  empty?: { title: ReactNode; body?: ReactNode; action?: ReactNode };
  selectable?: boolean;
  selected?: Set<string>;
  onSelectedChange?: (next: Set<string>) => void;
  className?: string;
}) {
  const router = useRouter();
  const leave = useLeave();
  const [own, setOwn] = useState<TableState>({ sort: '', dir: 'desc', page: '1', ...defaultState });
  const [size, setSize] = useState(initialSize);
  const st = controlled ?? own;
  const set = (p: Partial<TableState>) => (onStateChange ? onStateChange(p) : setOwn((s) => ({ ...s, ...p })));

  const sorted = useMemo(() => (manual ? rows : sortRows(rows, columns, st.sort, st.dir)), [rows, columns, st.sort, st.dir, manual]);
  const total = manual ? (manualTotal ?? rows.length) : sorted.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(pages, Math.max(1, Number(st.page) || 1));
  const shown = useMemo(() => (manual ? sorted : sorted.slice((page - 1) * size, page * size)), [manual, sorted, page, size]);

  const toggleSort = (c: Column<R>) => {
    if (st.sort !== c.key) return set({ sort: c.key, dir: c.numeric ? 'desc' : 'asc', page: '1' });
    set({ dir: st.dir === 'asc' ? 'desc' : 'asc', page: '1' });
  };
  const dirOf = (c: Column<R>): SortDirection => (st.sort === c.key ? (st.dir === 'asc' ? 'asc' : 'desc') : false);

  const sel = selected ?? new Set<string>();
  const pageKeys = shown.map(rowKey);
  const allOn = pageKeys.length > 0 && pageKeys.every((k) => sel.has(k));
  const someOn = pageKeys.some((k) => sel.has(k));
  const toggleAll = () => {
    const n = new Set(sel);
    pageKeys.forEach((k) => (allOn ? n.delete(k) : n.add(k)));
    onSelectedChange?.(n);
  };
  const toggle = (k: string) => {
    const n = new Set(sel);
    if (n.has(k)) n.delete(k);
    else n.add(k);
    onSelectedChange?.(n);
  };

  const open = (e: MouseEvent, row: R, href?: string) => {
    if (!href && !onRowOpen) return;
    if ((e.target as HTMLElement).closest('a,button,input,[role="checkbox"],[role="menuitem"]')) return;
    if (window.getSelection()?.toString()) return;
    if (onRowOpen) onRowOpen(row);
    else leave(() => router.push(href!));
  };

  const titleColumn = columns.find((c) => c.mobile === 'title') ?? columns[0];
  const status = columns.find((c) => c.mobile === 'status');
  const facts = columns.filter((c) => c.mobile === 'fact');
  // The facts in view, as one string: the layout effect below re-measures when the rows, their loading state or the
  // fact columns change, not on every render.
  const factKeys = facts.map((c) => c.key).join('\u0000');

  let body: ReactNode;
  if (error) {
    body = (
      <EmptyState kind="error" title={`The ${noun} did not load`} action={onRetry ? <Button size="sm" icon={<RotateCw />} busy={retrying} onClick={onRetry}>Retry</Button> : undefined} className="py-16">
        {error}
      </EmptyState>
    );
  } else if (!loading && total === 0) {
    body = filtered ? (
      <EmptyState kind="filtered" title={`No ${noun} match these filters`} action={onClearFilters ? <Button size="sm" onClick={onClearFilters}>Clear filters</Button> : undefined} className="py-16">
        Widen the search or clear a filter to see more.
      </EmptyState>
    ) : (
      <EmptyState kind="first-run" title={empty?.title ?? `No ${noun} yet`} action={empty?.action} className="py-16">
        {empty?.body}
      </EmptyState>
    );
  } else {
    const roleOf = (c: Column<R>): Mobile => (c === titleColumn ? 'title' : c === status ? 'status' : facts.includes(c) ? 'fact' : 'hidden');
    // On a phone the head is visually hidden but stays in the accessibility tree: each th is sr-only, and the row is
    // display: contents so its grid box and border draw nothing (a bare sr-only row left a 36px band). A sortable head
    // hands its label over as text and draws no button there, so the clipped head is never a tab stop nobody can see.
    body = (
      <Table caption={caption} aria-busy={loading || busy || undefined} className={cn('@max-[640px]:block @max-[640px]:[&_th]:sr-only @max-[640px]:[&>thead>tr]:contents @max-[640px]:[&>tbody]:block', CELLS, selectable && SELECT, PHONE_ROWS, PHONE_CELLS, PHONE_ROLES, '[&>tbody]:transition-opacity [&>tbody]:duration-(--dur-hover)', busy && '[&>tbody]:opacity-60')}>
        <TableHead>
          <tr role="row">
            {selectable ? (
              <th scope="col" role="columnheader" data-check className="w-10 !pr-0">
                <Checkbox aria-label={`Select all ${noun} on this page`} checked={allOn ? true : someOn ? 'indeterminate' : false} onCheckedChange={toggleAll} />
              </th>
            ) : null}
            {columns.map((c) => (
              <TableHeader key={c.key} align={c.align ?? (c.numeric ? 'right' : 'left')} hideBelow={c.hideBelow} grow={c.grow} className={c.width} sort={c.sortValue ? dirOf(c) : undefined} onSort={c.sortValue ? () => toggleSort(c) : undefined} clipOnPhone>
                {c.header}
              </TableHeader>
            ))}
          </tr>
        </TableHead>
        <TableBody>
          {loading
            ? Array.from({ length: Math.min(size, 8) }, (_, i) => (
                <tr key={i} role="row" className="group/row">
                  {selectable ? <td role="cell" data-check data-mobile="check"><Skeleton className="size-4" /></td> : null}
                  {columns.map((c, j) => (
                    <td key={c.key} role="cell" data-mobile={roleOf(c)} data-num={c.numeric ? 'num' : undefined} data-hide-below={c.hideBelow} className={cellClass({ numeric: c.numeric, hideBelow: c.hideBelow })}>
                      <Skeleton className={cn('h-3', c.numeric ? 'ml-auto w-12' : c.grow ? ['w-48', 'w-40', 'w-56'][i % 3] : ['w-20', 'w-16', 'w-24'][(i + j) % 3])} />
                    </td>
                  ))}
                </tr>
              ))
            : shown.map((r) => {
                const k = rowKey(r);
                const href = rowHref?.(r);
                return (
                  <tr key={k} role="row" aria-selected={sel.has(k) || undefined} onClick={(e) => open(e, r, href)} className={cn('group/row', (href || onRowOpen) && 'cursor-pointer hover:bg-fill-hover', sel.has(k) && 'bg-accent-tint hover:bg-accent-tint')}>
                    {selectable ? (
                      <td role="cell" data-check data-mobile="check" className="!pr-0">
                        <Checkbox aria-label={`Select ${k}`} checked={sel.has(k)} onCheckedChange={() => toggle(k)} />
                      </td>
                    ) : null}
                    {columns.map((c) => {
                      const role = roleOf(c);
                      // The title opens the record wherever it is shown, phone included: the whole card takes the
                      // pointer too, but the title's link or host-action button is what a keyboard follows.
                      // The value is called once: it is both what we draw and what the title carries when the column
                      // truncates. A cut value is cut everywhere on the page — a slug's tail is the part that identifies
                      // it — and this card's own spec has said so since before the component did it.
                      const value = c.cell(r);
                      const content = c === titleColumn && onRowOpen ? <button type="button" onClick={() => onRowOpen(r)} className="text-link">{value}</button> : c === titleColumn && href ? <Link href={href} className="text-link">{value}</Link> : value;
                      return (
                        <td key={c.key} role="cell" data-mobile={role} data-first-fact={role === 'fact' && c === facts[0] ? 'row' : undefined} data-num={c.numeric ? 'num' : c.align === 'right' ? 'true' : undefined} data-hide-below={c.hideBelow} title={c.title ? c.title(r) : c.truncate && (typeof value === 'string' || typeof value === 'number') ? String(value) : undefined} className={cn(cellClass(c), role === 'title' && ROW_TITLE) || undefined}>
                          {/* The dot that separates two facts, on a phone only — the table has a column for each of
                              them, where a dot would be noise. It leads the fact it separates, in that fact's own
                              cell: each fact is a flex item, so a line that runs out of room wraps whole ones and a
                              trailing dot was left at the end of a line separating nothing ("… Jonas Weber ·" and
                              then a new line). A leading dot travels with its fact and the line reads
                              "391ms · Example Co · 6 min ago" either way. */}
                          {role === 'fact' && facts.indexOf(c) > 0 ? <span aria-hidden data-sep>·</span> : null}
                          {/* A phone may want other words for the same cell — "Used 1 min ago", not "1 min ago" — so
                              both are rendered and one is hidden: a few words each, never a second copy of the row. */}
                          {(() => {
                            const body = c.mobileCell ? (
                              <>
                                <span className="@max-[640px]:hidden">{content}</span>
                                <span className="hidden @max-[640px]:contents">{c.mobileCell(r)}</span>
                              </>
                            ) : content;
                            return c.truncate ? <Cut align={c.align ?? (c.numeric ? 'right' : 'left')}>{body}</Cut> : body;
                          })()}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
        </TableBody>
      </Table>
    );
  }

  // A fact that starts a visual line on the phone card shows no leading dot, so a wrapped line never opens with "·".
  // Measured after layout from each fact cell's top against the previous fact's bottom, only while the table's own container is
  // in the phone layout (under 640px), and again whenever that container resizes. Above it the rows are columns and
  // nothing is read; a render that leaves the rows and the fact columns alone re-measures nothing.
  const box = useRef<HTMLElement>(null);
  // The main action goes in a list's head, so a list with no title asks for none.
  const primary = usePagePrimary(title ? box : undefined);
  useLayoutEffect(() => {
    const root = box.current;
    const frame = root?.querySelector('table')?.parentElement;
    if (!root || !frame) return;
    const mark = () => {
      if (frame.clientWidth >= 640) return;
      for (const tr of root.querySelectorAll<HTMLElement>('tbody tr')) {
        const cells = Array.from(tr.querySelectorAll<HTMLElement>('td[data-mobile="fact"]'));
        // A fact is on a new line when it starts under the one before it. Facts of one line are centred on it, so a
        // badge's top is not its neighbour's, and tops compared for equality took the pair for two lines.
        let prev: number | null = null;
        for (const td of cells) {
          const { top, bottom } = td.getBoundingClientRect();
          if (prev === null) td.setAttribute('data-first-fact', 'row');
          else if (top >= prev - 1) td.setAttribute('data-first-fact', 'line');
          else td.removeAttribute('data-first-fact');
          prev = bottom;
        }
      }
    };
    mark();
    const ro = new ResizeObserver(mark);
    ro.observe(frame);
    return () => ro.disconnect();
  }, [shown, loading, factKeys]);
  // Over the phone's bar the page's main action ends this head: it adds to this list, so it stands beside the list's
  // name, and nothing floats over a row. Beside the rail it is in the page's head, and this copy is not drawn.
  // `place` is what its row asks of it: over a toolbar it is a row of the head, with the room the head's rows keep; alone
  // beside the name its height comes out of the head's own padding.
  const phonePrimary = (place: string) => (primary ? <div data-primary-slot className={cn('framed:hidden [&_button]:min-h-11', place)}>{primary}</div> : null);
  return (
    <section ref={box} aria-label={caption} className={cn('card overflow-hidden', className)}>
      {/* The table's name heads its card, as every card's does. With a toolbar the two share one row under a pointer: the
          name at its start with the count right after it, on its baseline, then the search and the filters, and the
          table's own actions at the row's end. Under a finger the actions end the name's row and the toolbar is under
          both. A number that stood after the controls read as the last control's value, so here the count keeps to what
          it counts; the bar's own copy of it is not drawn. */}
      {title && toolbar ? (
        <div data-card-head data-lined="md" className={cn('flex gap-x-6 gap-y-3 px-(--card-pad) py-3.5 md:border-b md:border-line desk:h-[calc(52px+12px*var(--room))] desk:items-center desk:py-0', actions ? 'flex-wrap items-center desk:flex-nowrap' : 'flex-col desk:flex-row')}>
          <div className={cn('flex items-center gap-2', actions ? 'min-w-24 flex-1 desk:min-w-0 desk:flex-none' : 'shrink-0')}>
            <div className="flex items-baseline gap-2">
              {description ? <DescribedHeading title={title} description={description} className="t-card" /> : <h2 className="t-card">{title}</h2>}
              {count !== undefined ? <span data-count className="t-num text-sm whitespace-nowrap text-ink-2">{count}</span> : null}
            </div>
            {actions ? null : phonePrimary('ml-auto')}
          </div>
          <div className={cn('min-w-0 flex-1', actions && 'order-last basis-full desk:order-none desk:basis-0', count !== undefined && '[&_[data-count]]:hidden')}>{toolbar}</div>
          {actions ? <div className="-my-1 ml-auto flex shrink-0 items-center gap-1.5 desk:-ml-4">{actions}{phonePrimary('')}</div> : null}
        </div>
      ) : title ? <CardHeader title={title} count={count} description={description} actions={primary || actions ? <>{actions}{phonePrimary('-my-1.5')}</> : undefined} className={primary ? 'phone:items-center' : undefined} divided /> : toolbar ? <div data-lined="md" className="px-(--card-pad) py-3.5 md:border-b md:border-line">{toolbar}</div> : null}
      {body}
      {/* The footer stays while any offered size could split the rows: hiding it at total <= size unmounted the size
          control the person had just used, with no way back to a smaller page. The page navigation itself is hidden at
          one page by Pagination. */}
      {!error && total > (manual ? size : Math.min(size, ...pageSizes)) ? (
        <div className="border-t border-line px-(--card-pad) py-2.5">
          <Pagination
            page={page}
            pageSize={size}
            total={total}
            noun={noun}
            onPageChange={(p) => set({ page: String(p) })}
            pageSizes={manual ? undefined : pageSizes}
            onPageSizeChange={manual ? undefined : (s) => { setSize(s); set({ page: '1' }); }}
          />
        </div>
      ) : null}
    </section>
  );
}
