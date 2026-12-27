import { Suspense } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Home } from 'lucide-react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const at = vi.hoisted(() => ({ path: '/', pushed: [] as string[] }));
vi.mock('next/navigation', () => ({
  usePathname: () => at.path,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: (to: string) => { at.pushed.push(to); }, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} }),
}));

const conn = vi.hoisted(() => ({
  state: { online: true, showing: null as Date | null, updateReady: false, update: (() => {}) as () => void },
}));
vi.mock('@/lib/kept', async (original) => {
  const actual = await original<typeof import('../src/lib/kept')>();
  return { ...actual, useConnection: () => conn.state };
});

import type { NavGroup } from '@/app.config';
import { nav } from '@/app.config';
import { Providers } from '@/components/base/providers';
import { AppShell, PageFrame } from '@/components/base/shell';
import { DetailHead } from '@/components/patterns/detail-head';
import { FormSection } from '@/components/patterns/form-section';
import { MorePanel, PhoneBar, barSlots, barKey, type BarWorkspace } from '@/components/patterns/phone-bar';
import type { ChromeAccess } from '@/lib/collection';
import { WorkspaceBar } from '@/views/workspace-chrome';

const item = (href: string, label: string, extra: Record<string, unknown> = {}) => ({ href, label, icon: Home, needs: 'public', ...extra }) as unknown as NavGroup['items'][number];

const NAV: NavGroup[] = [
  { items: [item('/', 'Home'), item('/members', 'Members'), item('/settings', 'Settings'), item('/design', 'Design'), item('/docs', 'Docs')] },
  { label: 'Traffic', items: [item('/usage', 'Usage'), item('/requests', 'Requests', { under: '/usage' })] },
];

const workspace = (id: string, label: string, href: string, active: boolean, groups: NavGroup[]): BarWorkspace => ({ id, label, href, active, nav: groups });
const MAIN = workspace('main', 'Main', '/', true, NAV);
const BUSINESS = workspace('business', 'Business', '/usage', false, [{ label: 'Traffic', items: [item('/usage', 'Usage'), item('/requests', 'Requests', { under: '/usage' })] }]);

const renderBar = (props: Partial<Parameters<typeof PhoneBar>[0]> = {}) =>
  render(<Providers><PhoneBar nav={NAV} all={[MAIN]} path="/" user={{ name: 'Maya Chen', role: 'Owner' }} {...props} /></Providers>);

const every = nav.flatMap((g) => g.items).map((i) => i.href);
const chrome = (only: string[] = every): Promise<ChromeAccess | null> => Promise.resolve({ only, user: { name: 'Maya Chen', role: 'Owner' } });
const showBar = async (pathname: string, access: Promise<ChromeAccess | null> = chrome()) => {
  at.path = pathname;
  const view = await act(async () => render(<Providers><WorkspaceBar access={access} /></Providers>));
  return view;
};
const barLinks = (container: HTMLElement) => [...container.querySelectorAll<HTMLAnchorElement>('[data-phone-bar] a[href]')].filter((a) => !a.closest('[role="dialog"]'));

beforeEach(() => { at.path = '/'; at.pushed.length = 0; localStorage.clear(); conn.state = { online: true, showing: null, updateReady: false, update: () => {} }; });
afterEach(() => { vi.useRealTimers(); });

describe('the bar places', () => {
  it('keeps the first three fixed and fills the fourth from the last page opened in More', () => {
    const plain = barSlots(NAV, '/', null);
    expect(plain.tabs.map((t) => t.href)).toEqual(['/', '/members', '/settings', '/design']);
    const after = barSlots(NAV, '/docs', '/docs');
    expect(after.tabs.map((t) => t.href)).toEqual(['/', '/members', '/settings', '/docs']);
    expect(after.tabs.slice(0, 3)).toEqual(plain.tabs.slice(0, 3));
  });

  it('chooses starting places by marks and fills the rest with unmarked top-level pages in nav order', () => {
    const five: NavGroup[] = [{ items: [item('/', 'Home'), item('/a', 'A'), item('/b', 'B'), item('/c', 'C'), item('/d', 'D')] }];
    // Without a mark the first four top-level pages are the starting places.
    expect(barSlots(five, '/', null).tabs.map((t) => t.href)).toEqual(['/', '/a', '/b', '/c']);
    // Marks take places 1-4 in nav order, then unmarked top-level pages fill what is left in nav order.
    const two: NavGroup[] = [{ items: [item('/', 'Home'), item('/a', 'A'), item('/b', 'B', { bar: true }), item('/c', 'C'), item('/d', 'D', { bar: true })] }];
    expect(barSlots(two, '/a', null).tabs.map((t) => t.href)).toEqual(['/b', '/d', '/', '/a']);
    const one: NavGroup[] = [{ items: [item('/', 'Home'), item('/a', 'A', { bar: true }), item('/b', 'B'), item('/c', 'C'), item('/d', 'D')] }];
    expect(barSlots(one, '/', null).tabs.map((t) => t.href)).toEqual(['/a', '/', '/b', '/c']);
    // More than four marks: the first four in nav order.
    const many: NavGroup[] = [{ items: [item('/', 'Home'), ...['/a', '/b', '/c', '/d', '/e'].map((h) => item(h, h.slice(1).toUpperCase(), { bar: true }))] }];
    expect(barSlots(many, '/a', null).tabs.map((t) => t.href)).toEqual(['/a', '/b', '/c', '/d']);
    // A page the person may not open is not in the nav, so it is skipped and never leaves a hole.
    const hiddenMark: NavGroup[] = [{ items: [item('/', 'Home'), item('/a', 'A'), item('/b', 'B', { bar: true }), item('/c', 'C'), item('/d', 'D')] }];
    const visibleNav = hiddenMark.map((g) => ({ ...g, items: g.items.filter((i) => i.href !== '/b') }));
    expect(barSlots(visibleNav, '/', null).tabs.map((t) => t.href)).toEqual(['/', '/a', '/c', '/d']);
  });

  it('keeps places 1-3 fixed and makes place 4 the last top-level page opened from More, marked or not', () => {
    const five: NavGroup[] = [{ items: [item('/', 'Home'), item('/a', 'A'), item('/b', 'B'), item('/c', 'C'), item('/d', 'D'), item('/e', 'E')] }];
    const start = barSlots(five, '/a', null).tabs.map((t) => t.href);
    expect(start).toEqual(['/', '/a', '/b', '/c']);
    const startHrefs = (last: string | null) => barSlots(five, '/a', last).tabs.map((t) => t.href);
    // /e is unmarked and outside the starting four: opening it from More takes place 4.
    const after = barSlots(five, '/e', '/e');
    expect(after.tabs.map((t) => t.href)).toEqual(['/', '/a', '/b', '/e']);
    expect(after.tabs.slice(0, 3).map((t) => t.href)).toEqual(start.slice(0, 3));
    expect(startHrefs('/e')).toEqual(['/', '/a', '/b', '/e']);
    // A page already in the first three, a child page and a page not in the top level do not move place 4.
    expect(barSlots(five, '/e', '/a').tabs.map((t) => t.href)).toEqual(start);
    expect(barSlots(NAV, '/docs', '/requests').tabs.map((t) => t.href)).toEqual(['/', '/members', '/settings', '/design']);
    expect(barSlots(five, '/e', '/gone').tabs.map((t) => t.href)).toEqual(start);
    // A marked page outside the first three is kept too: marks choose the starting places, not a closed pool.
    const marked: NavGroup[] = [{ items: [item('/', 'Home'), ...['/a', '/b', '/c', '/d', '/e'].map((h) => item(h, h.slice(1).toUpperCase(), { bar: true }))] }];
    expect(barSlots(marked, '/e', '/a').tabs.map((t) => t.href)).toEqual(['/a', '/b', '/c', '/d']);
    expect(barSlots(marked, '/e', '/e').tabs.map((t) => t.href)).toEqual(['/a', '/b', '/c', '/e']);
  });

  it('always shows four pages plus More while the workspace has four open pages, and fewer when it has fewer', () => {
    const five: NavGroup[] = [{ items: [item('/', 'Home'), item('/a', 'A'), item('/b', 'B'), item('/c', 'C'), item('/d', 'D')] }];
    // Whatever the stored fourth is, a workspace with at least four open pages fills all four places.
    for (const last of [null, '/a', '/gone', '/requests']) expect(barSlots(five, '/', last).tabs).toHaveLength(4);
    const four: NavGroup[] = [{ items: [item('/', 'Home'), item('/a', 'A'), item('/b', 'B'), item('/c', 'C')] }];
    expect(barSlots(four, '/a', '/c').tabs.map((t) => t.href)).toEqual(['/', '/a', '/b', '/c']);
    const two: NavGroup[] = [{ items: [item('/', 'Home'), item('/a', 'A')] }];
    expect(barSlots(two, '/', '/a').tabs.map((t) => t.href)).toEqual(['/', '/a']);
    const { container } = renderBar({ nav: two, all: [workspace('main', 'Main', '/', true, two)] });
    expect(barLinks(container).map((a) => a.getAttribute('href'))).toEqual(['/', '/a']);
    expect(within(container.querySelector('[data-phone-bar]')!).getByRole('button', { name: 'More' })).toBeInTheDocument();
  });

  it('never goes past five places with twenty-three pages', () => {
    const items = Array.from({ length: 23 }, (_, i) => item(`/p${i + 1}`, `Page ${i + 1}`));
    const big: NavGroup[] = [{ items }];
    expect(barSlots(big, '/p10', '/p17').tabs).toHaveLength(4);
    const { container } = renderBar({ nav: big, all: [workspace('main', 'Main', '/p1', true, big)], path: '/p10' });
    expect(barLinks(container)).toHaveLength(4);
    expect(within(container.querySelector('[data-phone-bar]')!).getAllByRole('button')).toHaveLength(1);
  });

  it('does not show a page the person has no grant for, and leaves out a workspace with none', async () => {
    const { container } = await showBar('/business', chrome(['/business', '/customers', '/services']));
    expect(barLinks(container).map((a) => a.getAttribute('href'))).toEqual(['/business', '/customers']);
    expect(screen.queryByRole('link', { name: 'Usage' })).toBeNull();
    const more = screen.getByRole('button', { name: 'More' });
    fireEvent.click(more);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('link', { name: 'Usage' })).toBeNull();
    // Main has no page this person may open, so it is not offered at all; Business and Engineering are.
    expect(within(dialog).queryByRole('link', { name: 'Main' })).toBeNull();
    expect(within(dialog).getByRole('link', { name: 'Business' })).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Engineering' })).toBeInTheDocument();
  });
});

describe('which place is lit', () => {
  it('lights the parent place while a child page is open', async () => {
    const { container } = await showBar('/requests');
    expect(barLinks(container).map((a) => a.getAttribute('href'))).toEqual(['/business', '/customers', '/usage']);
    expect(screen.getByRole('link', { name: 'Usage' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: 'More' }).getAttribute('aria-current')).toBeNull();
  });

  it('lights More on a page the bar does not hold, with a dot when a hidden page has a count', async () => {
    const hidden = NAV.map((g) => ({ ...g, items: g.items.map((i) => i.href === '/docs' ? { ...i, badge: '3' } : i) }));
    const main = workspace('main', 'Main', '/', true, hidden);
    const away = render(<Providers><PhoneBar nav={hidden} all={[main]} path="/docs" user={null} /></Providers>);
    expect(away.container.querySelector('[data-more-dot]')).not.toBeNull();
    expect(within(away.container.querySelector('[data-phone-bar]')!).getByRole('button', { name: 'More' }).getAttribute('aria-current')).toBe('true');
    away.unmount();
    const visible = NAV.map((g) => ({ ...g, items: g.items.map((i) => i.href === '/settings' ? { ...i, badge: '3' } : i) }));
    const onBar = render(<Providers><PhoneBar nav={visible} all={[workspace('main', 'Main', '/', true, visible)]} path="/docs" user={null} /></Providers>);
    expect(onBar.container.querySelector('[data-more-dot]')).toBeNull();
  });

  it('brings the page back to the top when the current tab is pressed again', async () => {
    const region = document.createElement('div');
    region.setAttribute('data-scroll-region', '');
    const scrollTo = vi.fn();
    (region as unknown as { scrollTo: typeof scrollTo }).scrollTo = scrollTo;
    document.body.append(region);
    try {
      await showBar('/');
      const current = screen.getByRole('link', { name: 'Home' });
      expect(current.getAttribute('aria-current')).toBe('page');
      fireEvent.click(current);
      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    } finally { region.remove(); }
  });
});

describe('More', () => {
  it('shows one workspace at a time with its pages, install, account, appearance and sign out', async () => {
    const viewAs = { current: 'owner', options: [{ id: 'owner', label: 'Owner' }, { id: 'viewer', label: 'Viewer' }], choose: vi.fn(async () => {}) };
    await showBar('/requests');
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('link', { name: 'Main' })).toHaveAttribute('href', '/');
    expect(within(dialog).getByRole('link', { name: 'Engineering' })).toHaveAttribute('href', '/engineering');
    expect(within(dialog).getByRole('link', { name: 'Revenue' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('link', { name: 'Home' })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: /^Install/ })).toBeNull();
    expect(within(dialog).getByText('Maya Chen')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Appearance' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(document.querySelector('[data-more-pages]')).not.toBeNull();
    const panel = await act(async () => render(<Providers><MorePanel all={[BUSINESS]} path="/usage" user={{ name: 'Maya Chen', role: 'Owner' }} viewAs={viewAs} /></Providers>));
    expect(within(panel.container).getByRole('button', { name: 'View as' })).toBeInTheDocument();
    expect(within(panel.container).queryByRole('link', { name: 'Main' })).toBeNull();
  });

  it('switches workspace from the names row, and the bar follows the address both ways', async () => {
    const { container, rerender } = await showBar('/business');
    expect(barLinks(container).map((a) => a.getAttribute('href'))).toEqual(['/business', '/customers', '/usage']);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    const dialog = await screen.findByRole('dialog');
    const engineering = within(dialog).getByRole('link', { name: 'Engineering' });
    expect(engineering).toHaveAttribute('href', '/engineering');
    fireEvent.click(engineering);
    at.path = '/engineering';
    await act(async () => { rerender(<Providers><WorkspaceBar access={chrome()} /></Providers>); });
    expect(barLinks(container).map((a) => a.getAttribute('href'))).toEqual(['/engineering', '/services', '/operations-tickets', '/tests']);
    at.path = '/business';
    await act(async () => { rerender(<Providers><WorkspaceBar access={chrome()} /></Providers>); });
    expect(barLinks(container).map((a) => a.getAttribute('href'))).toEqual(['/business', '/customers', '/usage']);
  });

  it('keeps the fourth place per workspace across opens', async () => {
    const engineering = nav.filter((g) => g.items.some((i) => i.workspace === 'engineering')).map((g) => ({ ...g, items: g.items.filter((i) => i.workspace === 'engineering') }));
    const eng = workspace('engineering', 'Engineering', '/engineering', true, engineering);
    const first = render(<Providers><PhoneBar nav={engineering} all={[eng]} path="/engineering" user={{ name: 'Maya Chen', role: 'Owner' }} /></Providers>);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('link', { name: 'Releases' }));
    await waitFor(() => expect(localStorage.getItem(barKey('engineering'))).toBe('/releases'));
    expect(within(first.container.querySelector('[data-phone-bar]')!).getByRole('link', { name: 'Releases' })).toHaveAttribute('href', '/releases');
    first.unmount();
    const again = render(<Providers><PhoneBar nav={engineering} all={[eng]} path="/engineering" user={null} /></Providers>);
    expect(await within(again.container.querySelector('[data-phone-bar]')!).findByRole('link', { name: 'Releases' })).toBeInTheDocument();
    const main = render(<Providers><PhoneBar nav={NAV} all={[MAIN]} path="/" user={null} /></Providers>);
    expect(within(main.container.querySelector('[data-phone-bar]')!).getByRole('link', { name: 'Settings' })).toBeInTheDocument();
  });
});

describe('More closes and unsaved changes are held', () => {
  it('closes More when the address changes without a link in the sheet', async () => {
    const view = (path: string) => <Providers><PhoneBar nav={NAV} all={[MAIN]} path={path} user={null} /></Providers>;
    const { rerender } = render(view('/requests'));
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    rerender(view('/members'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('does not reopen More on returning to the address where it was opened', async () => {
    const view = (path: string) => <Providers><PhoneBar nav={NAV} all={[MAIN]} path={path} user={null} /></Providers>;
    const { rerender } = render(view('/requests'));
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    rerender(view('/members'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    rerender(view('/requests'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('asks before a page opened from More changes place 4 only when it is top-level, marked or not', async () => {
    const marked: NavGroup[] = [{ items: [item('/', 'Home'), ...['/a', '/b', '/c', '/d', '/e'].map((h) => item(h, h.slice(1).toUpperCase(), { bar: true }))] }];
    const view = renderBar({ nav: marked, all: [workspace('main', 'Main', '/', true, marked)] });
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('link', { name: 'E' }));
    await waitFor(() => expect(localStorage.getItem(barKey('main'))).toBe('/e'));
    expect(within(view.container.querySelector('[data-phone-bar]')!).getByRole('link', { name: 'E' })).toHaveAttribute('href', '/e');
  });

  it('does not move place 4 when a child page is opened from More', async () => {
    const { container } = await showBar('/business');
    expect(barLinks(container).map((a) => a.getAttribute('href'))).toEqual(['/business', '/customers', '/usage']);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('link', { name: 'Requests' }));
    expect(localStorage.getItem(barKey('business'))).toBeNull();
    expect(barLinks(container).map((a) => a.getAttribute('href'))).toEqual(['/business', '/customers', '/usage']);
  });
});

describe('More when the window reaches the rail', () => {
  const real = globalThis.matchMedia;
  const window744 = { matches: false, listeners: new Set<() => void>() };
  beforeEach(() => {
    window744.matches = false;
    window744.listeners.clear();
    globalThis.matchMedia = ((media: string) => ({
      get matches() { return media === '(min-width: 744px)' && window744.matches; },
      media,
      addEventListener: (_: string, fn: () => void) => { if (media === '(min-width: 744px)') window744.listeners.add(fn); },
      removeEventListener: (_: string, fn: () => void) => window744.listeners.delete(fn),
    })) as unknown as typeof globalThis.matchMedia;
  });
  afterEach(() => { globalThis.matchMedia = real; });
  const reach = (matches: boolean) => act(async () => { window744.matches = matches; for (const fn of [...window744.listeners]) fn(); });

  it('closes at 744, where the bar is not drawn, and stays closed when the window narrows again', async () => {
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await reach(false);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await reach(true);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await reach(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is left to a bar drawn for a preview, which the window does not hide', async () => {
    const { container } = renderBar({ form: 'phone' });
    expect(container.querySelector('[data-phone-bar]')).toHaveAttribute('data-bar-form', 'phone');
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    await screen.findByRole('dialog');
    await reach(true);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('a phone bar on a form with unsaved changes', () => {
  const BarForm = ({ path }: { path: string }) => (
    <Providers>
      <Suspense fallback={null}>
        <AppShell
          rail={null}
          bar={<PhoneBar nav={NAV} all={[MAIN]} path={path} user={{ name: 'Maya Chen', role: 'Owner' }} />}
          assistant={Promise.resolve(false)}
        >
          <FormSection title="Workspace" dirty onSave={() => {}} onDiscard={() => {}}>
            <input aria-label="Name" defaultValue="Acme" />
          </FormSection>
        </AppShell>
      </Suspense>
    </Providers>
  );
  const barShell = async (path = '/') => {
    at.path = path;
    let view!: ReturnType<typeof render>;
    await act(async () => { view = render(<BarForm path={path} />); });
    return view;
  };
  const question = () => screen.findByRole('dialog', { name: 'Leave without saving?' });
  const answer = async (name: 'Stay' | 'Leave') => { await question(); await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };
  const lensAt = (container: HTMLElement) => (container.querySelector('.glass-lens') as HTMLElement).style.getPropertyValue('--bar-at');

  it('asks before a bar link leaves, and staying keeps the form, the address and the lens', async () => {
    const { container } = await barShell('/');
    const members = [...container.querySelectorAll<HTMLAnchorElement>('[data-phone-bar] a')].find((a) => a.getAttribute('href') === '/members')!;
    fireEvent.click(members);
    await question();
    expect(at.pushed).toEqual([]);
    await answer('Stay');
    expect(at.pushed).toEqual([]);
    expect(lensAt(container)).toBe('0');
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Acme');
    fireEvent.click(members);
    await answer('Leave');
    expect(at.pushed).toEqual(['/members']);
  });

  it('asks before a More link leaves, keeps the sheet on stay, and closes it once the address changes', async () => {
    const { container, rerender } = await barShell('/');
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    const sheet = await screen.findByRole('dialog');
    const docs = within(sheet).getByRole('link', { name: 'Docs' });
    fireEvent.click(docs);
    await question();
    expect(at.pushed).toEqual([]);
    await answer('Stay');
    expect(at.pushed).toEqual([]);
    expect(screen.getByRole('dialog')).toBe(sheet);
    expect(barLinks(container).map((a) => a.getAttribute('href'))).not.toContain('/docs');
    fireEvent.click(within(sheet).getByRole('link', { name: 'Docs' }));
    await answer('Leave');
    expect(at.pushed).toEqual(['/docs']);
    at.path = '/docs';
    rerender(<BarForm path="/docs" />);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(barLinks(container).map((a) => a.getAttribute('href'))).toContain('/docs');
  });

  it('asks before a dragged place leaves, and staying leaves the lens where it was', async () => {
    const { container } = await barShell('/');
    const row = container.querySelector('[data-phone-bar] .glass.pointer-events-auto') as HTMLElement;
    vi.spyOn(row, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 400, height: 64, right: 400, bottom: 64, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
    const dragTo = (clientX: number) => {
      fireEvent.pointerDown(row, { clientX: 10, pointerId: 1 });
      fireEvent.pointerMove(row, { clientX, pointerId: 1 });
      fireEvent.pointerUp(row, { clientX, pointerId: 1 });
    };
    dragTo(200);
    await question();
    expect(at.pushed).toEqual([]);
    await answer('Stay');
    expect(at.pushed).toEqual([]);
    expect(lensAt(container)).toBe('0');
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Acme');
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    dragTo(200);
    await answer('Leave');
    expect(at.pushed).toEqual(['/settings']);
  });
});

describe('the page frame on a phone', () => {
  it('marks the page frame while More is open so the modal sheet does not restyle the page behind it', async () => {
    at.path = '/';
    const view = await act(async () =>
      render(
        <Providers>
          <Suspense fallback={null}>
            <AppShell rail={null} bar={<PhoneBar nav={NAV} all={[MAIN]} path="/" user={{ name: 'Maya Chen', role: 'Owner' }} />} assistant={Promise.resolve(false)}>
              <div>body</div>
            </AppShell>
          </Suspense>
        </Providers>,
      ),
    );
    const frame = view.container.querySelector('[data-drawer-frame]');
    expect(frame).not.toBeNull();
    expect(frame).not.toHaveAttribute('data-drawer-open');
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(frame).toHaveAttribute('data-drawer-open');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(frame).not.toHaveAttribute('data-drawer-open'));
  });

  it('renders one primary action, with the secondary actions beside it', () => {
    render(<PageFrame name="Tickets" title="Two open tickets" actions={<button type="button">Export</button>} primary={<button type="button">New ticket</button>}>body</PageFrame>);
    expect(screen.getAllByRole('button', { name: 'New ticket' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
  });

  it('renders the detail head primary once and keeps a back link for an installed app', () => {
    const head = { parent: { label: 'Tickets', href: '/tickets' }, name: 'Ticket 1042', status: { tone: 'accent' as const, label: 'Open' }, primary: <button type="button">Resolve</button>, more: [{ label: 'Close', onSelect: () => {} }] };
    render(<PageFrame {...{ back: { href: '/tickets', label: 'Tickets' }, short: head.name, status: <span>Open</span>, title: head.name, primary: head.primary }} description="Ticket details">body</PageFrame>);
    expect(screen.getAllByRole('button', { name: 'Resolve' })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Back to Tickets' })).toHaveAttribute('href', '/tickets');
    expect(screen.getByText('Ticket details')).toBeInTheDocument();
    const detail = render(<DetailHead {...head} />);
    expect(within(detail.container).getAllByRole('button', { name: 'Resolve' })).toHaveLength(1);
  });

  it('draws no line under a finger, and no button to unfold one', () => {
    const sentence = 'The calls that reached the gateway, in the order the table shows them, newest first.';
    render(<PageFrame title="Requests" description={sentence}>body</PageFrame>);
    expect(screen.queryByRole('button', { name: 'Show the whole summary' })).toBeNull();
    const line = document.querySelector('[data-head-line]')!;
    expect(line).toHaveTextContent(sentence);
    expect(line.className).toContain('touch:hidden');
  });

  it('keeps a link inside the line, which is hidden under a finger', () => {
    render(<PageFrame title="Requests" description={<>See <a href="/docs">the guide</a> for the full list.</>}>body</PageFrame>);
    const line = document.querySelector<HTMLElement>('[data-head-line]')!;
    expect(within(line).getByRole('link', { name: 'the guide' })).toBeTruthy();
    expect(line.className).toContain('touch:hidden');
  });

  it('shows offline and update-ready on a desktop page with no freshness stamp', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 17, 12, 0)));
    conn.state = { online: false, showing: new Date(Date.UTC(2026, 11, 17, 9, 0)), updateReady: false, update: () => {} };
    const offline = render(<PageFrame name="Tickets" title="Tickets">body</PageFrame>);
    expect(screen.getAllByText('Offline · showing 09:00').length).toBeGreaterThanOrEqual(2);
    offline.unmount();
    const update = vi.fn();
    conn.state = { online: true, showing: null, updateReady: true, update };
    const updating = render(<PageFrame name="Tickets" title="Tickets">body</PageFrame>);
    const buttons = screen.getAllByRole('button', { name: 'Update ready' });
    expect(buttons.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(buttons[0]!);
    expect(update).toHaveBeenCalledOnce();
    updating.unmount();
    conn.state = { online: true, showing: null, updateReady: false, update: () => {} };
    const plain = render(<PageFrame name="Tickets" title="Tickets">body</PageFrame>);
    expect(screen.queryByText(/Offline/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Update ready' })).toBeNull();
    plain.unmount();
  });

  it('names the workspace and freshness in the top line, and shows the connection states', async () => {
    at.path = '/requests';
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 17, 12, 0)));
    conn.state = { online: false, showing: new Date(Date.UTC(2026, 11, 17, 9, 0)), updateReady: false, update: () => {} };
    const first = render(<PageFrame name="Requests" title="Requests" meta="Updated 4 min ago">body</PageFrame>);
    expect(screen.getAllByText('Offline · showing 09:00').length).toBeGreaterThan(0);
    first.unmount();
    conn.state = { online: true, showing: null, updateReady: true, update: vi.fn() };
    const updating = render(<PageFrame name="Requests" title="Requests" meta="Updated 4 min ago">body</PageFrame>);
    const [update] = screen.getAllByRole('button', { name: 'Update ready' });
    fireEvent.click(update!);
    expect(conn.state.update).toHaveBeenCalledOnce();
    expect(screen.getByText('Business')).toBeInTheDocument();
    updating.unmount();
    conn.state = { online: true, showing: null, updateReady: false, update: () => {} };
    render(<PageFrame name="Requests" title="Requests" meta="Updated 4 min ago">body</PageFrame>);
    expect(screen.getByText('Business')).toBeInTheDocument();
    expect(screen.getAllByText('Updated 4 min ago').length).toBe(2);
  });
});
