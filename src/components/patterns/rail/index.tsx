'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { flushSync } from 'react-dom';
import { useLeave, useRailAlerts } from '@/components/base/shell';
import { useEffect, useId, useRef, useState, type ComponentProps } from 'react';
import { Check, ChevronDown, ChevronsUpDown, LogOut, Settings } from 'lucide-react';
import { app } from '@/app.config';
import type { NavGroup } from '@/lib/app-contract';
import { cn } from '@/lib/cn';
import { offlineWrite, signOutOnDevice } from '@/lib/kept';
import { Lockup } from '@/components/base/lockup';
import { Avatar } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from '@/components/ui/menu';
import { toast } from '@/components/ui/toast';
import { RAIL_GAP, RailTip, SearchRow, useRailForm } from '@/components/patterns/shell-tools';
import { InstallRow } from '@/components/patterns/install-row';
import { clearThread } from '@/components/patterns/assistant/thread';
import { entryFor, parentOf } from './trail';

/**
 * A row of the workspace menu. `href` is where choosing it goes, when it goes to a page: the rail prefetches it as the
 * menu opens, since a row is a press and nothing prefetches it before.
 */
export type Scope = { id: string; label: string; active: boolean; onSelect: () => void; href?: string };

/** Who the console is being read as: the persona in view, the ones it may be switched to, and the action that does it. */
export type ViewAs = {
  /** The id of the persona in view; its option carries the check. */
  current: string;
  /** Every persona, in order. A persona who cannot be chosen now stays in the list, disabled. */
  options: { id: string; label: string; disabled?: boolean }[];
  /** Sign in as one: resolves once the route is refreshed, and rejects with a message for the person. */
  choose: (id: string) => Promise<void>;
};

/**
 * What every destination repeats, written once on the nav and keyed on `aria-current`: the pill's size and ink, and the
 * icon's. A link carries only its own href. Literal strings, so Tailwind finds them.
 */
const LINKS = [
  '[&_a]:relative [&_a]:flex [&_a]:h-9 desk:[&_a]:h-8 pointer-coarse:[&_a]:h-11 [&_a]:items-center [&_a]:gap-3 desk:[&_a]:gap-2.5 [&_a]:rounded-md [&_a]:px-3 desk:[&_a]:px-2.5 [&_a]:text-sm [&_a]:text-ink-2 [&_a]:transition-colors [&_a]:duration-(--dur-hover)',
  '[&_a:not([aria-current]):hover]:bg-fill-hover [&_a:not([aria-current]):hover]:text-ink [&_a[aria-current]]:font-medium [&_a[aria-current]]:text-ink [&_a[data-holds]]:text-ink',
  '[&_a_svg]:size-4 [&_a_svg]:shrink-0 [&_a_svg]:text-ink-3 [&_a_svg]:transition-colors [&_a:not([aria-current]):not([data-holds]):hover_svg]:text-ink-2 [&_a[aria-current]_svg]:text-accent-ink desk:[&_a[aria-current]_svg]:text-ink [&_a[data-holds]_svg]:text-accent-ink desk:[&_a[data-holds]_svg]:text-ink',
  'compact:[&_a]:justify-center compact:[&_a]:gap-0 compact:[&_a]:px-0',
].join(' ');

/** The current link's own pill, drawn until the marker has measured where it goes; the marker brings the lit edge a frame later. */
const UNMEASURED = '[&_a[aria-current]]:bg-accent-tint desk:[&_a[aria-current]]:bg-surface [&_a[aria-current]]:ring-1 [&_a[aria-current]]:ring-accent-line desk:[&_a[aria-current]]:ring-line [&_a[aria-current]]:ring-inset';

/**
 * The navigation rail, on the page's own flat ground. The current page is marked by one pill that slides to the item you
 * choose: the card's paper under a pointer, accent-tinted with an accent edge under a finger. A group's name is written as
 * it is given; a count is a quiet badge.
 *
 * It has two forms, and the window's width chooses (`compact`, src/styles/base.css): the side bar, and from 744 to 1123
 * a column of marks 76 wide, each named by a tooltip. There every mark stands on the column's middle line. The column's
 * edge is a hairline inside its 76, so a pixel at the other side (`compact:pl-px`) keeps the middle of the marks there.
 */
export function Rail({
  nav,
  declared,
  current,
  workspace = app.workspace,
  scopes = [],
  user = app.user,
  signOut = '/sign-in',
  viewAs,
  form,
}: {
  /** The groups and destinations, as the signed-in person may see them. */
  nav: NavGroup[];
  /**
   * Every destination the product declares, the ones this person does not hold included, as hrefs. The current page is
   * the longest of these the address sits under, lit only when `nav` holds it: an address under a destination the person
   * may not open lights nothing, never the shorter one above it. Defaults to `nav`'s own hrefs.
   */
  declared?: string[];
  /** The active route; defaults to the current pathname. */
  current?: string;
  /** The line under the product name: the scope in view. */
  workspace?: string;
  /** The scopes the workspace menu switches between; the active one carries the check. */
  scopes?: Scope[];
  /** The signed-in person; pass your session's. `null` while it is still being found out: a placeholder, not a name. Defaults to the sample user in app.config. */
  user?: { name: string; role: string } | null;
  /** Where Sign out goes (a route), what it does (a function, such as your auth's signOut), or null to hide it. */
  signOut?: string | (() => unknown) | null;
  /** Who the console may be read as, shown as a "View as" group at the foot of the workspace menu. A product that has one session passes nothing. */
  viewAs?: ViewAs;
  /** The form to draw whatever the window's width is, for a preview; a product leaves it to the window. */
  form?: 'compact' | 'wide';
}) {
  const inWindow = useRailForm();
  const drawn = form ?? inWindow;
  const compact = drawn === 'compact';
  // Nothing to switch between is not a switcher: with one workspace or none, the row opens the account menu and the menu
  // carries no `Show` group and no checked row of its own (issue #20).
  const switcher = scopes.length > 1;
  const pathname = usePathname();
  const router = useRouter();
  const leave = useLeave();
  const alerts = useRailAlerts();
  // Menu items only for routes the product has.
  const hasSettings = nav.some((g) => g.items.some((it) => it.href === '/settings'));
  const path = current ?? pathname;
  const list = useRef<HTMLDivElement>(null);
  const [marker, setMarker] = useState<{ y: number; h: number; x: number; w: number; sub: boolean } | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const id = useId();
  // The longest matching href is the current page, so /enhancements and /enhancements/objectives never both light up. It
  // is found among every destination declared, and lit only if this person's rail holds it.
  const held = nav.flatMap((g) => g.items.map((it) => it.href));
  const longest = entryFor(path, [...new Set([...(declared ?? []), ...held])].map((href) => ({ href })))?.href;
  const here = longest !== undefined && held.includes(longest) ? longest : undefined;
  const isActive = (href: string) => href === here;

  // A sub page names its parent with `under` (`parentOf`, shared with the palette and the trail). `nav` holds only what the
  // person may open, so a parent they may not open leaves its sub pages at the top level, with their icons.
  const subsOf = (g: NavGroup, href: string) => g.items.filter((s) => parentOf(g, s)?.href === href);
  // The branch that holds the current page: the parent whose own page it is, or whose sub page it is. One pass over the
  // groups, each parent kept beside the group it came from, so no second search nor an assertion that its group exists.
  const branchHere = nav.flatMap((g) => g.items.filter((p) => !parentOf(g, p) && subsOf(g, p.href).length > 0).map((p) => ({ p, g })))
    .find(({ p, g }) => p.href === here || subsOf(g, p.href).some((s) => s.href === here))?.p.href;
  // Open branches, by parent href. The branch holding the page opens on arrival and on each change of page; the person's
  // own toggles stand across navigations, and a branch closed from inside stays closed until a page inside it is reached.
  const [open, setOpen] = useState<Set<string>>(() => new Set(branchHere ? [branchHere] : []));
  const [adjusted, setAdjusted] = useState(here);
  if (adjusted !== here) {
    setAdjusted(here);
    if (branchHere && !open.has(branchHere)) setOpen(new Set(open).add(branchHere));
  }
  const toggle = (href: string) => setOpen((was) => { const next = new Set(was); if (!next.delete(href)) next.add(href); return next; });
  const row = (it: NavGroup['items'][number], sub: boolean, state: { current?: 'page' | 'true'; holds?: boolean; reserve?: boolean } = {}) => {
    const on = isActive(it.href);
    const Icon = it.icon;
    const link = (
      <Link
        href={it.href}
        transitionTypes={['page']}
        // Under partialPrefetching a link prefetches its route's App Shell only. An item that asks (the Docs
        // item, whose article is its page's URL data) is prefetched in full: from /settings, the start guide's
        // desktop warm shell went from 77-146 ms to 26-27 ms with no request after the press, at the cost of
        // one prefetch of about 15 KiB on each main-workspace page on the desktop; the phone's bar draws its
        // places without prefetch, so it fetches nothing before a press.
        prefetch={it.prefetch}
        aria-current={on ? 'page' : state.current}
        data-holds={state.holds ? '' : undefined}
        // The link says its label and its count itself, in the badge's own words: the compact rail draws neither.
        aria-label={nameOf(it)}
        // The current sub page lights its stretch of the guide line, a pseudo-element of the link so no positioned
        // element sits between the link and the nav.
        className={sub && on && !compact ? 'before:absolute before:inset-y-0 before:-left-2 before:w-px before:bg-accent compact:before:hidden' : undefined}
      >
        {/* A sub page has an icon in the compact rail alone; until the form is known the markup holds it and the variant shows it. */}
        {sub && drawn === 'wide' ? null : <LinkIcon icon={<Icon strokeWidth={1.75} className={sub && !drawn ? 'hidden compact:block' : undefined} />} label={it.label} />}
        <span title={it.label} className="flex-1 truncate compact:hidden">{it.label}</span>
        {/* A count alone says nothing about what it counts: the badge names its destination, so a "3" read on its own
            still says "API keys: 3 new", and so does its pointer's title. */}
        {it.badge ? (
          <span
            role="img"
            aria-label={nameOf(it)}
            title={nameOf(it)}
            className="t-num grid h-5 min-w-5 place-items-center rounded-full bg-warning-tint px-1.5 text-2xs font-semibold text-warning-ink compact:hidden"
          >{it.badge}</span>
        ) : null}
        {/* The compact rail's count is a dot on the mark's top right corner, the dot More carries in the phone's bar. */}
        {it.badge ? <span aria-hidden className="absolute top-1/2 left-1/2 -mt-2.5 ml-1.25 hidden size-1.5 rounded-full bg-accent compact:block" /> : null}
        {state.reserve ? <span aria-hidden className="w-4 shrink-0 pointer-coarse:w-8 compact:hidden" /> : null}
      </Link>
    );
    return <RailTip on={compact} name={nameOf(it)}>{link}</RailTip>;
  };

  // View as signs the console in as someone else and re-reads the route. A choice that fails says why in a toast and
  // changes nothing: the check stays on the person in view, which is still who is signed in.
  const choosePersona = (id: string) => {
    if (!viewAs || id === viewAs.current) return;
    void viewAs.choose(id).catch((e) => {
      if (offlineWrite(e)) return;
      toast({ tone: 'critical', title: 'Person not changed', description: e instanceof Error ? e.message : undefined });
    });
  };

  // The observer IS the measurement, the first one included. A rail mounts inside a tap in hosts that draw it late,
  // and reading offsets there makes the browser lay the whole page out inside that tap: measured at a 50 ms
  // frame on a throttled phone against 33 ms for the mount alone. An observation reports the same two numbers after
  // the browser has laid out for itself, and `observe` delivers one for the element it is handed. Until a position
  // exists the current link draws the same pill itself, so nothing moves when the marker takes over — which is what
  // makes it safe for the marker to arrive a frame late.
  // The link also moves without a navigation (the rail is resized, a font arrives late, a group above it changes
  // height), so the list is observed and the marker measured again whenever its size changes.
  // What the observer measures is drawn at once (`flushSync`), so the marker moves with the change of place: an ordinary
  // update could wait until the page's fade had ended, and the marker then slid only after it.
  useEffect(() => {
    const nav = list.current;
    if (!nav) return;
    const measure = () => {
      const el = nav.querySelector<HTMLElement>('[aria-current]');
      flushSync(() => setMarker((was) => {
        // A sub page's list sits inside its group's list: beside it the guide carries the lit line, so the marker draws none.
        // Only lists inside this nav count, so a rail drawn inside a host's own list is not taken for a branch.
        const outer = el?.closest('ul')?.parentElement?.closest('ul');
        const now = el ? { y: el.offsetTop, h: el.offsetHeight, x: el.offsetLeft, w: el.offsetWidth, sub: !compact && !!outer && nav.contains(outer) } : null;
        return was?.y === now?.y && was?.h === now?.h && was?.x === now?.x && was?.w === now?.w && was?.sub === now?.sub ? was : now;
      }));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    // A branch that opens or closes moves the links below it without resizing the scrolling nav: its content is observed too.
    if (content.current) ro.observe(content.current);
    return () => ro.disconnect();
  }, [path, here, open, compact]);

  // Opening the menu is the person's intent: each other workspace's page is fetched now, so the press that follows finds
  // it ready, as the phone's More sheet prefetches the pages it lists.
  const onMenu = (open: boolean) => {
    if (open) for (const s of scopes) if (!s.active && s.href) router.prefetch(s.href);
  };
  // One menu, opened by the sign, and in the compact rail by the person at the foot as well.
  const menu = (place?: Pick<ComponentProps<typeof MenuContent>, 'side' | 'align' | 'sideOffset'>) => (
    <MenuContent className="w-60" {...place}>
      {switcher ? (
        <>
          <MenuLabel>Show</MenuLabel>
          {scopes.map((s) => (
            <MenuItem key={s.id} onSelect={s.onSelect} aria-checked={s.active} role="menuitemradio">
              <Check className={cn('size-4 text-accent', !s.active && 'invisible')} strokeWidth={2.25} />
              <span title={s.label} className="min-w-0 flex-1 truncate text-ink">{s.label}</span>
            </MenuItem>
          ))}
        </>
      ) : null}
      {hasSettings || signOut ? <MenuSeparator /> : null}
      <InstallRow className="mx-0 h-8 w-full gap-2.5 rounded-sm px-2 text-ink" />
      {hasSettings ? <MenuItem onSelect={() => leave(() => router.push('/settings', { transitionTypes: ['page'] }))}><Settings />Workspace settings</MenuItem> : null}
      {/* The assistant's conversation is the signed-in person's: it leaves the browser with them. */}
      {signOut ? <MenuItem onSelect={() => leave(() => { clearThread(localStorage); if (typeof signOut === 'function') void signOutOnDevice(signOut, () => router.refresh()).catch(() => {}); else router.push(signOut, { transitionTypes: ['page'] }); })}><LogOut />Sign out</MenuItem> : null}
      {viewAs ? (
        <>
          <MenuSeparator />
          <MenuLabel>View as</MenuLabel>
          {/* Radio items, so arrow keys move through the personas and the one in view reads as checked. */}
          <MenuRadioGroup value={viewAs.current} onValueChange={choosePersona} aria-label="View as">
            {viewAs.options.map((o) => (
              <MenuRadioItem key={o.id} value={o.id} disabled={o.disabled}>{o.label}</MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </>
      ) : null}
    </MenuContent>
  );

  return (
    <div data-rail-form={form} className="flex h-full w-full flex-col compact:pl-px">
      <div className="flex h-16 shrink-0 items-center px-4 compact:px-2.75">
        <Menu onOpenChange={onMenu}>
          <RailTip on={compact} name={`${app.name}, ${workspace}`}>
            <MenuTrigger asChild>
              <button type="button" aria-label={`${app.name}, ${workspace}: ${switcher ? 'workspace menu' : 'account menu'}`} className="group -mx-1.5 flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-1.5 py-1.5 text-left hover:bg-fill-hover aria-expanded:bg-fill-hover compact:mx-0 compact:justify-center">
                {/* The sign is the default brand's lockup with the workspace in view under the name; either may be cut to the
                    rail's width, and its title holds the whole of it, as every cut text keeps (#79). */}
                <span className="min-w-0 flex-1 compact:flex-none compact:[&_[data-lockup-words]]:hidden"><Lockup line={workspace} /></span>
                {/* `ChevronsUpDown` is the glyph for choosing between things; with nothing to switch, the row is the menu. */}
                {switcher ? <ChevronsUpDown className="size-3.5 text-ink-3 group-hover:text-ink-2 compact:hidden" /> : <ChevronDown className="size-3.5 text-ink-3 group-hover:text-ink-2 compact:hidden" />}
              </button>
            </MenuTrigger>
          </RailTip>
          {menu(compact ? { side: 'right', align: 'start', sideOffset: RAIL_GAP } : undefined)}
        </Menu>
      </div>
      {/* Under a pointer there is no top bar: Search stands here, as wide as a place. Ask stands at the top right of the
          page, where its panel opens, and the alerts at the foot. */}
      <div data-rail-tools className="hidden px-3 pt-1 pb-2 desk:block compact:px-2.75">
        <RailTip on={compact} name="Search"><SearchRow aria-label={compact ? 'Search' : undefined} /></RailTip>
      </div>
      <nav ref={list} aria-label="Main" className={cn('scroll-fade-y relative flex-1 overflow-y-auto px-3 pt-3 pb-4 desk:min-h-0 compact:[scrollbar-width:none] compact:px-2.75', LINKS, !marker && UNMEASURED)}>
        {marker ? (
          <span
            aria-hidden
            className="absolute overflow-hidden rounded-md bg-accent-tint ring-1 ring-accent-line ring-inset transition-[transform,height,left,width] duration-(--dur-enter) ease-spring desk:bg-surface desk:ring-line"
            style={{ transform: `translateY(${marker.y}px)`, height: marker.h, top: 0, left: marker.x, width: marker.w }}
          >
            {marker.sub ? null : <span className="absolute top-2 bottom-2 left-0 w-0.5 rounded-r-full bg-accent shadow-[0_0_12px_var(--accent)] desk:hidden" />}
          </span>
        ) : null}
        <div ref={content}>
          {nav.map((g, gi) => (
            // The compact rail parts two groups by a hairline in the middle of the same 24, and names neither.
            <div key={gi} className={cn(gi > 0 && 'mt-6 compact:mt-2.75 compact:border-t compact:border-line compact:pt-3')}>
              {g.label ? <p className="t-eyebrow mb-2 px-3 compact:hidden">{g.label}</p> : null}
              <ul className="flex flex-col gap-0.5">
                {g.items.filter((it) => !parentOf(g, it)).map((it, i) => {
                  const subs = subsOf(g, it.href);
                  if (subs.length === 0) return <li key={it.href}>{row(it, false)}</li>;
                  // The compact rail draws every place, whatever the person set the branch to: `open` keeps that for the side bar.
                  const isOpen = compact || open.has(it.href);
                  // Until the form is known, a closed branch is in the markup and drawn by the compact rail alone: its marks
                  // stand in their places from the first paint. In the side bar it is not displayed, so nothing in it is
                  // focused or prefetched, and it leaves the page as soon as the form is known.
                  const unplaced = !isOpen && !drawn;
                  const holds = subs.some((s) => s.href === here);
                  const branch = `${id}-${gi}-${i}`;
                  return (
                    <li key={it.href}>
                      {/* One cell: the link fills it and the button sits in it at the right end, so nothing is positioned between a link and the nav. */}
                      <div className="grid">
                        <div className="col-start-1 row-start-1 grid">{row(it, false, { current: holds && !isOpen ? 'true' : undefined, holds: holds && isOpen && !compact, reserve: true })}</div>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-controls={isOpen ? branch : undefined}
                          aria-label={`${it.label} pages`}
                          onClick={() => toggle(it.href)}
                          className="relative col-start-1 row-start-1 mr-1 grid size-7 place-items-center self-center justify-self-end rounded-md text-ink-3 transition-colors duration-(--dur-hover) hover:bg-fill-hover hover:text-ink pointer-coarse:size-11 compact:hidden"
                        >
                          {/* One chevron that turns, never swapped: the same element keeps the button's focus ring and the turn animates.
                              It is the shell's own ChevronDown turned a quarter: a ChevronRight of its own split the menu icons into
                              a first-load chunk of their own on every route of an adopted project (issue 122). */}
                          <ChevronDown className={cn('size-4 transition-transform duration-(--dur-hover)', !isOpen && '-rotate-90')} strokeWidth={1.75} />
                        </button>
                      </div>
                      {isOpen || unplaced ? (
                        // The sub pages hang on a guide line under the parent's icon (12px padding + half the 16px icon); the
                        // padding after it puts their labels where the parent's label starts, 40px from the row's edge. Their
                        // rows are 32px on a fine pointer, 44px on a coarse one. In the compact rail they are places like any
                        // other, on the column's line and as high.
                        <ul id={branch} data-unplaced={unplaced ? '' : undefined} className={cn(unplaced ? 'hidden compact:flex' : 'flex', 'ml-5 flex-col gap-0.5 border-l border-line pl-1.75 [&_li>a]:h-8 pointer-coarse:[&_li>a]:h-11 compact:mt-0.5 compact:ml-0 compact:border-0 compact:pl-0 compact:[&_li>a]:h-9 compact:desk:[&_li>a]:h-8 compact:pointer-coarse:[&_li>a]:h-11')}>
                          {subs.map((sub) => <li key={sub.href}>{row(sub, true)}</li>)}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>
      {/* The person, with the alerts beside them under a pointer. In the compact rail the two are marks in the column: the
          alerts, then the person, as far from the foot as the sign is from the top. */}
      <div className="m-3 flex items-center gap-3 rounded-lg border border-line bg-surface/50 p-2.5 compact:mx-2.75 compact:mb-2.5 compact:flex-col compact:gap-0.5 compact:rounded-none compact:border-0 compact:bg-transparent compact:p-0">
        {user && compact ? null : user ? (
          <>
            <Avatar name={user.name} size="md" className="compact:order-last compact:my-1.5" />
            <div className="min-w-0 flex-1 compact:hidden">
              <p title={user.name} className="truncate text-sm leading-tight font-medium">{user.name}</p>
              <p title={user.role} className="truncate text-xs leading-tight text-ink-3">{user.role}</p>
            </div>
          </>
        ) : (
          <div aria-hidden className="flex min-w-0 flex-1 items-center gap-3 compact:order-last compact:flex-none compact:py-1.5">
            <Skeleton className="size-8 rounded-full" />
            <span className="flex flex-1 flex-col gap-1.5 compact:hidden"><Skeleton className="h-3 w-24" /><Skeleton className="h-2.5 w-16" /></span>
          </div>
        )}
        {/* The alerts stand beside the person, at the foot, under a pointer; under a finger they are in the top bar.
            How the console looks is set in one place, Settings, so the foot holds no control for it. */}
        {alerts ? <div className="-mr-1 hidden shrink-0 items-center desk:flex compact:mr-0 compact:w-full">{alerts}</div> : null}
        {user && compact ? (
          <Menu onOpenChange={onMenu}>
            <RailTip on name={`${user.name}, ${user.role}`}>
              <MenuTrigger asChild>
                <button type="button" aria-label={`${user.name}, ${user.role}`} className="grid w-full place-items-center rounded-md py-1.5 hover:bg-fill-hover aria-expanded:bg-fill-hover">
                  <Avatar name={user.name} size="md" />
                </button>
              </MenuTrigger>
            </RailTip>
            {menu({ side: 'right', align: 'end', sideOffset: RAIL_GAP })}
          </Menu>
        ) : null}
      </div>
    </div>
  );
}

/** A place in words: its label, and what its count counts when it has one. */
const nameOf = (it: NavGroup['items'][number]) => (it.badge ? `${it.label}: ${it.badge} new` : it.label);

/**
 * A destination's icon, which turns into a spinner while its page is on the way. A route whose page renders on request
 * and has no `loading.tsx` would otherwise give no answer to the click until the server does; a prefetched route is
 * never pending, so it never shows. The spinner sits in the icon's 16px, so nothing shifts.
 */
function LinkIcon({ icon, label }: { icon: React.ReactNode; label: string }) {
  const { pending } = useLinkStatus();
  // The spinner takes the icon's own 16px, so the link carries no wrapper of its own and nothing shifts.
  return pending ? <Spinner size="sm" label={`Opening ${label}`} className="size-4 items-center justify-center" /> : icon;
}
