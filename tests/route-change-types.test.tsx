import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Home } from 'lucide-react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Every change of route the frame makes says its type, or the page area cuts instead of fading (src/styles/motion.css):
// a link by `transitionTypes`, which this stand-in for the router's link writes on the anchor, and a push by its options.
const went = vi.hoisted(() => ({ to: [] as [string, string, unknown][] }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams('order=largest'),
  useRouter: () => ({
    push: (to: string, options?: { transitionTypes?: string[] }) => { went.to.push(['push', to, options?.transitionTypes]); },
    replace: (to: string, options?: unknown) => { went.to.push(['replace', to, options]); },
    refresh() {}, back() {}, forward() {}, prefetch() {},
  }),
}));
vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, transitionTypes, prefetch: _, scroll: __, ...rest }: { href: string; transitionTypes?: string[]; prefetch?: unknown; scroll?: unknown }) => <a href={href} data-types={transitionTypes?.join(' ')} {...rest} />,
}));

import { nav, type NavGroup } from '@/app.config';
import { Providers } from '@/components/base/providers';
import { AppShell, PageFrame } from '@/components/base/shell';
import { CommandPalette } from '@/components/patterns/command-palette';
import { FormSection } from '@/components/patterns/form-section';
import { PeriodSelect } from '@/components/patterns/period-select';
import { MorePanel, PhoneBar, type BarWorkspace } from '@/components/patterns/phone-bar';
import { Rail } from '@/components/patterns/rail';
import { AlertsPanel } from '@/components/patterns/shell-tools';
import { WorkspaceRail } from '@/views/workspace-chrome';

const item = (href: string, label: string) => ({ href, label, icon: Home, needs: 'public' }) as unknown as NavGroup['items'][number];
const NAV: NavGroup[] = [{ items: [item('/', 'Home'), item('/members', 'Members'), item('/settings', 'Settings')] }];
const SPACES: BarWorkspace[] = [{ id: 'main', label: 'Main', href: '/', active: true, nav: NAV }, { id: 'business', label: 'Business', href: '/usage', active: false, nav: NAV }];
const user = { name: 'Maya Chen', role: 'Owner' };
const types = (links: HTMLElement[]) => links.map((a) => a.getAttribute('data-types'));
const openMenu = (name: RegExp) => { act(() => { fireEvent.pointerDown(screen.getByRole('button', { name }), { button: 0, ctrlKey: false, pointerType: 'mouse' }); }); return screen.getByRole('menu'); };
const PAGE = ['page'];

beforeEach(() => { went.to.length = 0; localStorage.clear(); });

describe('a change of route from the frame is a `page`', () => {
  it('the rail: its places, workspace settings and sign out', () => {
    render(<Rail nav={NAV} user={user} />);
    expect(types(within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('link'))).toEqual(['page', 'page', 'page']);
    fireEvent.click(within(openMenu(/account menu$/)).getByRole('menuitem', { name: 'Workspace settings' }));
    fireEvent.click(within(openMenu(/account menu$/)).getByRole('menuitem', { name: 'Sign out' }));
    expect(went.to).toEqual([['push', '/settings', PAGE], ['push', '/sign-in', PAGE]]);
  });

  it('the workspace menu', async () => {
    const access = Promise.resolve({ only: nav.flatMap((g) => g.items).map((i) => i.href), user });
    await act(async () => { render(<WorkspaceRail access={access} />); });
    fireEvent.click(within(openMenu(/workspace menu$/)).getByRole('menuitemradio', { name: 'Business' }));
    expect(went.to).toEqual([['push', expect.any(String), PAGE]]);
  });

  it('the phone bar: a place pressed, and one a drag is released over', () => {
    const { container } = render(<Providers><PhoneBar nav={NAV} all={SPACES} path="/" user={user} /></Providers>);
    expect(types([...container.querySelectorAll<HTMLElement>('[data-phone-bar] a')])).toEqual(['page', 'page', 'page']);
    const row = container.querySelector<HTMLElement>('.glass')!;
    row.getBoundingClientRect = () => ({ left: 0, top: 0, width: 408, height: 64, right: 408, bottom: 64, x: 0, y: 0, toJSON() {} });
    fireEvent.pointerDown(row, { clientX: 50, pointerId: 1 });
    fireEvent.pointerMove(row, { clientX: 150, pointerId: 1 });
    fireEvent.pointerUp(row, { clientX: 150, pointerId: 1 });
    expect(went.to).toEqual([['push', '/members', PAGE]]);
  });

  it('More: its rows, its workspaces and sign out', () => {
    const { container } = render(<Providers><MorePanel all={SPACES} path="/" user={user} /></Providers>);
    expect(types([...container.querySelectorAll<HTMLElement>('[data-workspace]')])).toEqual(['page', 'page']);
    fireEvent.click(screen.getByRole('link', { name: 'Members' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(went.to).toEqual([['push', '/members', PAGE], ['push', '/sign-in', PAGE]]);
  });

  it('the command palette, an alert and the way back from a record', () => {
    render(<CommandPalette nav={NAV} />);
    act(() => { fireEvent.keyDown(window, { key: 'k', metaKey: true }); });
    fireEvent.click(screen.getByRole('option', { name: /Members/ }));
    expect(went.to).toEqual([['push', '/members', PAGE]]);
    render(<AlertsPanel alerts={[{ id: 'a', title: 'Late', at: '2026-10-01T00:00:00Z', href: '/services', tone: 'warning' }]} now={new Date('2026-10-02T00:00:00Z')} />);
    render(<PageFrame title="Northwind" back={{ href: '/customers', label: 'Customers' }}>Body</PageFrame>);
    expect(types([screen.getByRole('link', { name: /Late/ }), screen.getByRole('link', { name: 'Back to Customers' })])).toEqual(['page', 'page']);
  });

  it('a press a page with unsaved changes held, once the person leaves', async () => {
    await act(async () => {
      render(<AppShell rail={<a href="/reports">Reports</a>} assistant={Promise.resolve(false)}><FormSection title="Workspace" dirty onSave={() => {}} onDiscard={() => {}}><input aria-label="Name" /></FormSection></AppShell>);
    });
    fireEvent.click(screen.getByRole('link', { name: 'Reports' }));
    expect(went.to).toEqual([]);
    const leave = await screen.findByRole('button', { name: 'Leave' });
    fireEvent.click(leave);
    expect(went.to).toEqual([['push', '/reports', PAGE]]);
  });
});

it('a change of period is a `period`, on the same page and at the same place in it', () => {
  render(<PeriodSelect value="30d" />);
  fireEvent.click(screen.getByRole('radio', { name: '7D' }));
  expect(went.to).toEqual([['replace', '/?order=largest&period=7d', { scroll: false, transitionTypes: ['period'] }]]);
});
