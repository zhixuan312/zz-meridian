import { fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PageFrame } from '@/components/base/shell';
import { DataTable } from '@/components/patterns/data-table';

type R = { id: string };
const table = { rows: [{ id: 'a' }], columns: [{ key: 'id', header: 'ID', cell: (r: R) => r.id }], rowKey: (r: R) => r.id };
const search = <input aria-label="Search orders" />;

describe("a table's head with a toolbar", () => {
  it('draws the actions once, after the toolbar', () => {
    const { container } = render(<DataTable {...table} caption="Orders" title="Orders" count={3} actions={<button>Export orders</button>} toolbar={search} />);
    const head = container.querySelector<HTMLElement>('[data-card-head]')!;
    const action = within(head).getByRole('button', { name: 'Export orders' });
    expect(within(head).getByLabelText('Search orders').compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the description when the title is pressed, and not before', () => {
    render(<DataTable {...table} caption="Orders" title="Orders" description="The newest first" toolbar={search} />);
    expect(screen.queryByText('The newest first')).toBeNull();
    fireEvent.click(within(screen.getByRole('heading', { name: 'Orders' })).getByRole('button', { name: 'Orders' }));
    expect(screen.getByText('The newest first')).toBeInTheDocument();
  });

  it('does not put a linked title in a button', () => {
    const { container } = render(<DataTable {...table} caption="Orders" title={<a href="/orders">Orders</a>} description="The newest first" toolbar={search} />);
    expect(container.querySelector('button a')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Orders' })).toHaveAccessibleDescription('The newest first');
  });

  it('draws a title alone as plain text', () => {
    render(<DataTable {...table} caption="Orders" title="Orders" toolbar={search} />);
    expect(screen.getByRole('heading', { name: 'Orders' }).querySelector('button')).toBeNull();
  });
});

describe("a page's main action in the head of a list", () => {
  const invite = <button>Invite</button>;
  const members = <DataTable {...table} key="m" caption="Members" title="Members" />;
  const activity = <DataTable {...table} key="a" caption="Activity" title="Activity" toolbar={search} actions={<button>Export</button>} />;
  const holders = (root: HTMLElement) => [...root.querySelectorAll('[data-primary-slot]')].map((slot) => slot.closest('section')!.getAttribute('aria-label'));

  it('stands in the first titled list and no other, whichever way the lists are written', () => {
    expect(holders(render(<PageFrame title="Team" primary={invite}>{members}{activity}</PageFrame>).container)).toEqual(['Members']);
    expect(holders(render(<PageFrame title="Team" primary={invite}>{activity}{members}</PageFrame>).container)).toEqual(['Activity']);
  });

  it('is not taken by a list with no title, which has no head to hold it', () => {
    const bare = <DataTable {...table} key="b" caption="Latest" />;
    expect(holders(render(<PageFrame title="Team" primary={invite}>{bare}{members}</PageFrame>).container)).toEqual(['Members']);
  });

  it('moves to a list that arrives before the one that has it, and back when that one goes', () => {
    const page = (first: boolean) => <PageFrame title="Team" primary={invite}>{first ? members : null}{activity}</PageFrame>;
    const { container, rerender } = render(page(false));
    expect(holders(container)).toEqual(['Activity']);
    rerender(page(true));
    expect(holders(container)).toEqual(['Members']);
    rerender(page(false));
    expect(holders(container)).toEqual(['Activity']);
  });

  it('passes over a list that is not shown', () => {
    expect(holders(render(<PageFrame title="Team" primary={invite}><div hidden>{members}</div>{activity}</PageFrame>).container)).toEqual(['Activity']);
  });

  it('is in the first HTML of a page with one list, before anything runs', () => {
    expect(renderToString(<PageFrame title="Team" primary={invite}>{members}</PageFrame>)).toMatch(/data-primary-slot[^>]*><button>Invite/);
  });
});
