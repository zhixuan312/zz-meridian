import { act, render, screen } from '@testing-library/react';
import { FileText, KeyRound, Users } from 'lucide-react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NavGroup } from '@/lib/app-contract';
import { TopBar } from '@/components/patterns/rail/top';

const nav = [{ items: [{ href: '/', label: 'Home', icon: FileText }, { href: '/customers', label: 'Customers', icon: Users }] }, { items: [{ href: '/keys', label: 'API keys', icon: KeyRound, badge: 3 }] }] as unknown as NavGroup[];
/** How many places the line has room for: the rest stand on its second row, as a browser lays them out. */
let room = 3, measure: () => void = () => {};
beforeEach(() => {
  room = 3;
  vi.stubGlobal('ResizeObserver', class { constructor(done: () => void) { measure = done; } observe() { measure(); } disconnect() {} });
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) { return this.localName === 'li' ? ([...this.parentElement!.children].indexOf(this) < room ? 0 : 64) : 0; });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const bar = (here = '/') => render(<TopBar nav={nav} here={here} nameOf={(it) => (it.badge ? `${it.label}: ${it.badge} new` : it.label)} workspace="Main" switcher={false} menu={null} onMenu={() => {}} user={null} alerts={null} />);
const narrow = (to: number) => act(async () => { room = to; measure(); await new Promise((r) => setTimeout(r, 0)); });

describe('the navigation as a bar', () => {
  it('names every place, its count with it, and marks the one in view', () => {
    bar('/customers');
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('aria-label'))).toEqual(['Home', 'Customers', 'API keys: 3 new']);
    expect(screen.getByRole('link', { name: 'Customers' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
  });
  it('keeps what does not fit out of sight and behind More, and brings it back', async () => {
    bar();
    await narrow(1);
    expect(screen.getByRole('button', { name: 'More' })).not.toHaveAttribute('aria-current');
    expect(screen.getByText('Customers').closest('li')).toHaveClass('invisible');
    await narrow(3);
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
    expect(screen.getByText('Customers').closest('li')).not.toHaveClass('invisible');
  });
  it('says that More holds the place in view', async () => {
    bar('/keys');
    await narrow(2);
    expect(screen.getByRole('button', { name: 'More' })).toHaveAttribute('aria-current', 'true');
  });
  it('hands the focus on to More with the place that leaves, and back when all of them fit', async () => {
    bar();
    screen.getByRole('link', { name: 'Customers' }).focus();
    await narrow(1);
    expect(screen.getByRole('button', { name: 'More' })).toHaveFocus();
    await narrow(3);
    expect(screen.getByRole('link', { name: 'Home' })).toHaveFocus();
  });
});
