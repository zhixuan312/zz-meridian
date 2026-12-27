import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DataTable, sortRows, type Column } from '@/components/patterns/data-table';

type Row = { id: string; name: string; status: string; calls: number };
const rows: Row[] = [
  { id: 'a', name: 'Northwind Labs', status: 'Active', calls: 643_000 },
  { id: 'b', name: 'Halcyon Health', status: 'Invited', calls: 375_000 },
];
const columns: Column<Row>[] = [
  { key: 'name', header: 'Customer', grow: true, mobile: 'title', sortValue: (r) => r.name, cell: (r) => r.name },
  { key: 'status', header: 'Status', mobile: 'status', sortValue: (r) => r.status, cell: (r) => r.status },
  { key: 'calls', header: 'Requests', numeric: true, mobile: 'fact', sortValue: (r) => r.calls, cell: (r) => r.calls.toLocaleString('en-US'), mobileCell: (r) => `${r.calls} requests` },
  { key: 'id', header: 'ID', cell: (r) => r.id },
];

/** The table under test: two records, one card per role plus a column a phone never shows. */
const table = () => render(<DataTable caption="Customers" noun="customers" rows={rows} columns={columns} rowKey={(r) => r.id} />);

describe('DataTable', () => {
  it('draws one tree: a record is in the page once, as a table row', () => {
    const { container } = table();
    // One row per record, and no second list. The component used to draw a row AND a card in a `<ul>` the CSS hid, so
    // every record was in the DOM twice and every cell function ran twice on every render.
    expect(container.querySelectorAll('tbody tr')).toHaveLength(rows.length);
    expect(screen.getAllByText('Northwind Labs')).toHaveLength(1);
  });

  it('keeps one table — a head and a body, with no second list to hide', () => {
    const { container } = table();
    expect(container.querySelectorAll('table')).toHaveLength(1);
    expect(container.querySelectorAll('thead')).toHaveLength(1);
    expect(container.querySelectorAll('ul, ol')).toHaveLength(0);
  });

  it('renders the phone wording beside the desktop one, never in a second copy of the row', () => {
    table();
    expect(screen.getByText('643,000')).toBeInTheDocument();
    expect(screen.getByText('643000 requests')).toBeInTheDocument();
  });
  it('reads facts centred on one line as one line, whatever their heights, and a fact under them as the next', () => {
    // Customers and Members at 390: a badge is 22 high beside text of 18, so its top is not its neighbour's. Tops
    // compared for equality called every fact after a badge a wrapped one, and its dot was drawn unseen, after it.
    const box: Record<string, [top: number, bottom: number]> = { plan: [40, 62], calls: [42, 60], spend: [42, 60], seen: [66, 84] };
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const [top, bottom] = box[this.querySelector('[data-fact]')?.getAttribute('data-fact') ?? ''] ?? [0, 0];
      return { top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON() {} };
    });
    const facts: Column<Row>[] = Object.keys(box).map((key) => ({ key, header: key, mobile: 'fact', cell: () => <span data-fact={key}>{key}</span> }));
    const { container } = render(<DataTable caption="Customers" rows={rows.slice(0, 1)} columns={[columns[0], ...facts]} rowKey={(r) => r.id} />);
    rect.mockRestore();
    expect([...container.querySelectorAll('td[data-mobile="fact"]')].map((td) => td.getAttribute('data-first-fact'))).toEqual(['row', null, null, 'line']);
  });

  it('sorts by a column, and puts the rows that have no value for it last whichever way it is sorted', () => {
    type R = { id: string; last: string | null };
    const rs: R[] = [{ id: 'a', last: '2026-01-01' }, { id: 'b', last: null }, { id: 'c', last: '2026-03-01' }];
    const cols: Column<R>[] = [{ key: 'last', header: 'Last active', sortValue: (r) => r.last, cell: (r) => r.last ?? 'Never' }];
    // A member who has never signed in is not the earliest date: the two comparisons are not each other's inverse
    // when a value is absent, so before this the order depended on the array's length and shape.
    expect(sortRows(rs, cols, 'last', 'desc').map((r) => r.id)).toEqual(['c', 'a', 'b']);
    expect(sortRows(rs, cols, 'last', 'asc').map((r) => r.id)).toEqual(['a', 'c', 'b']);
  });

  it('sorts text in the order a reader expects, whatever its case and accents, and numbers by value', () => {
    type R = { id: string; name: string; n: number };
    const rs: R[] = [{ id: 'z', name: 'Zoë', n: 10 }, { id: 'a', name: 'acme', n: 9 }, { id: 'e', name: 'Émile', n: 100 }];
    const cols: Column<R>[] = [{ key: 'name', header: 'Name', sortValue: (r) => r.name, cell: (r) => r.name }, { key: 'n', header: 'N', sortValue: (r) => r.n, cell: (r) => r.n }];
    expect(sortRows(rs, cols, 'name', 'asc').map((r) => r.id)).toEqual(['a', 'e', 'z']);
    expect(sortRows(rs, cols, 'n', 'asc').map((r) => r.id)).toEqual(['a', 'z', 'e']);
  });

  it('keeps the phone head’s words for a screen reader and draws no sort button there', () => {
    // Below 640 the head is clipped (sr-only): a button inside it would be a tab stop nobody can see, so the label is
    // the head's own text and the button is not drawn. jsdom applies no CSS, so the classes are the contract here.
    const { container } = table();
    const sortable = [...container.querySelectorAll('thead th')].find((th) => th.querySelector('button'));
    expect(sortable).toBeTruthy();
    const label = [...sortable!.querySelectorAll('span')].find((s) => s.textContent === 'Customer');
    expect(label?.className).toContain('@max-[640px]:inline');
    expect(label?.className).toContain('hidden');
    expect(sortable!.querySelector('button')?.className).toContain('@max-[640px]:hidden');
  });

  it('states the order it keeps its own state in, so the head carries the caret for the order the rows are in', () => {
    render(<DataTable caption="Members" noun="members" rows={rows} columns={columns} rowKey={(r) => r.id} defaultState={{ sort: 'calls', dir: 'desc' }} />);
    // The calls column, pressed down by default: 643,000 over 375,000, and its head says so.
    expect(screen.getAllByRole('columnheader', { name: /Requests/ })[0].getAttribute('aria-sort')).toBe('descending');
    expect([...document.querySelectorAll('tbody tr')].map((tr) => tr.textContent)).toEqual([
      expect.stringContaining('Northwind Labs'),
      expect.stringContaining('Halcyon Health'),
    ]);
  });

  it('keeps every measure a table marks as a fact on the phone card, however many there are (#137)', () => {
    type Wide = { id: string; name: string } & Record<string, string>;
    const wide: Wide[] = [{ id: 'a', name: 'Orbit Retail', one: '391ms', two: '6 min ago', three: '$1,204', four: '99.95%' }];
    const cols: Column<Wide>[] = [
      { key: 'name', header: 'Endpoint', mobile: 'title', cell: (r) => r.name },
      ...(['one', 'two', 'three', 'four'] as const).map((key) => ({ key, header: key, mobile: 'fact' as const, cell: (r: Wide) => r[key] })),
    ];
    const { container } = render(<DataTable caption="Endpoints" noun="endpoints" rows={wide} columns={cols} rowKey={(r) => r.id} />);
    const card = [...container.querySelectorAll('tbody tr:first-child td')].filter((td) => td.getAttribute('data-mobile') === 'fact');
    // A comparison table loses its fourth measure silently when the card keeps three; the reader sees no sign of it.
    // The dot that separates two facts leads its own cell, so it is read off the fact it introduces.
    expect(card.map((td) => td.textContent?.replace(/^·/, ''))).toEqual(['391ms', '6 min ago', '$1,204', '99.95%']);
  });

  it('makes the title of a row that opens a record its link', () => {
    render(<DataTable caption="Customers" noun="customers" rows={rows} columns={columns} rowKey={(r) => r.id} rowHref={(r) => `/customers/${r.id}`} />);
    const link = screen.getAllByRole('link', { name: 'Northwind Labs' })[0];
    expect(link.getAttribute('href')).toBe('/customers/a');
  });
  it('makes a host-opened title a focusable button rather than a frame-navigation link', () => {
    render(<DataTable caption="Customers" rows={rows} columns={columns} rowKey={(r) => r.id} rowHref={(r) => `/customers/${r.id}`} onRowOpen={() => {}} />);
    const title = screen.getByRole('button', { name: rows[0].name });
    title.focus();
    expect(document.activeElement).toBe(title);
    expect(screen.queryByRole('link', { name: rows[0].name })).toBeNull();
  });
});

describe('selection', () => {
  it('names the select-all box with the noun as given, so a plural with no plain singular reads whole', () => {
    for (const noun of ['entries', 'statuses', 'people']) {
      const { unmount } = render(<DataTable caption="Things" noun={noun} rows={rows} columns={columns} rowKey={(r) => r.id} selectable selected={new Set()} onSelectedChange={() => {}} />);
      expect(screen.getByRole('checkbox', { name: `Select all ${noun} on this page` })).toBeTruthy();
      unmount();
    }
  });
});

describe('the error state', () => {
  it('draws Retry busy while the person\'s retry is on its way (#59)', () => {
    const onRetry = vi.fn();
    const view = render(<DataTable caption="Customers" noun="customers" rows={[]} columns={columns} rowKey={(r) => r.id} error="The API did not answer." onRetry={onRetry} />);
    const retry = () => screen.getByRole('button', { name: 'Retry' });
    expect(retry()).not.toHaveAttribute('aria-busy');
    view.rerender(<DataTable caption="Customers" noun="customers" rows={[]} columns={columns} rowKey={(r) => r.id} error="The API did not answer." onRetry={onRetry} retrying />);
    expect(retry()).toHaveAttribute('aria-busy', 'true');
  });
});
