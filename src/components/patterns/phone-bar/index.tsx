'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { Check, ChevronRight, Ellipsis, LogOut } from 'lucide-react';
import { app } from '@/app.config';
import type { NavGroup } from '@/lib/app-contract';
import { cn } from '@/lib/cn';
import { offlineWrite, signOutOnDevice } from '@/lib/kept';
import { useLeave } from '@/components/base/shell';
import { Avatar } from '@/components/ui/avatar';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Menu, MenuContent, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuTrigger } from '@/components/ui/menu';
import { toast } from '@/components/ui/toast';
import { AppearanceMenu } from '@/components/patterns/appearance-menu';
import { InstallRow } from '@/components/patterns/install-row';
import { clearThread } from '@/components/patterns/assistant/thread';
import type { ViewAs } from '@/components/patterns/rail';
import { entryFor } from '@/components/patterns/rail/trail';
import { barSlots, readLast, writeLast, type BarWorkspace } from './slots';

const PLACE = 'glass-place flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-full text-2xs font-medium [&_svg]:size-5.5 [-webkit-tap-highlight-color:transparent]';

/** The capsule's dock: 16px from either side and the bottom, lifting with the home indicator when there is one. */
const DOCK = 'relative mx-auto flex max-w-120 items-center gap-2 px-[max(16px,var(--safe-left,0px))] pr-[max(16px,var(--safe-right,0px))] pb-[max(16px,calc(var(--safe-bottom,0px)-8px))]';

/**
 * The phone bar below 744px: one floating capsule of at most five places, the current workspace's pages and More.
 *
 * The first three places never move, the fourth holds the page last opened from More in this workspace, and More is
 * always last. The lens leaves at the press and settles under the page once the address arrives; it can be held and
 * dragged across the capsule, and releasing over a place opens it. Pressing the place of the page already in view
 * returns the page to its top. More opens a sheet showing one workspace at a time, with the workspaces' names across
 * the top when there is more than one, the pages in their groups below, and the install, account, appearance and sign
 * out rows at the foot.
 */
export function PhoneBar({
  nav,
  all,
  path,
  user,
  signOut = '/sign-in',
  viewAs,
  form,
}: {
  /** The current workspace's pages, as the person may see them. */
  nav: NavGroup[];
  /** Every workspace the person may open at least one page in, in declaration order. */
  all: BarWorkspace[];
  /** The address in view. */
  path: string;
  user: { name: string; role: string } | null;
  /** Where Sign out goes (a route), what it does (a function), or null to hide it. */
  signOut?: string | (() => unknown) | null;
  /** Who the console may be read as; shown beside the account in More. */
  viewAs?: ViewAs;
  /** Draws the bar whatever the window's width is, for a preview; a product leaves it to the window. */
  form?: 'phone';
}) {
  // The sheet is open at the address it was opened on, so any change of address closes it, not only its own links, and
  // it forgets that address at once so coming back to it later opens nothing without a press.
  const [openAt, setOpenAt] = useState<string | null>(null);
  if (openAt !== null && openAt !== path) setOpenAt(null);
  const open = openAt === path;
  const setOpen = (next: boolean) => setOpenAt(next ? path : null);
  // From 744 the rail is the frame and the bar is not drawn, but an open sheet is a portal outside the bar: it stayed
  // over the page, with the page behind it hidden from assistive technology. It closes as the window reaches the rail.
  useEffect(() => {
    if (openAt === null || form) return;
    const framed = matchMedia('(min-width: 744px)');
    const close = () => { if (framed.matches) setOpenAt(null); };
    framed.addEventListener('change', close);
    return () => framed.removeEventListener('change', close);
  }, [openAt, form]);
  const router = useRouter();
  const leave = useLeave();
  const view = all.find((w) => w.active) ?? all[0];
  const space = view?.id ?? '';
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const kept = readLast(space);
    queueMicrotask(() => { if (live) setLast(kept); });
    return () => { live = false; };
  }, [space]);
  const slots = barSlots(nav, path, last);
  const { tabs, litHref, onMore, moreDot, firstThree, top } = slots;
  const n = tabs.length + 1;
  const onBar = tabs.findIndex((t) => t.href === litHref);
  const now = onBar < 0 ? n - 1 : onBar;
  // The lens leaves at the press, not when the page has arrived; the address settles it.
  const [to, setTo] = useState<{ i: number; from: string } | null>(null);
  const at = open ? n - 1 : to && to.from === path ? to.i : now;
  const [held, setHeld] = useState<number | null>(null);
  const barEl = useRef<HTMLElement>(null);
  // The modal sheet makes the body block pointer events and change an inherited scroll-bar variable; both restyle the
  // whole page unless the frame that holds it answers them (base.css). Mark the frame while More is open, before Radix
  // focuses the sheet and forces that restyle inside the press.
  useLayoutEffect(() => {
    const frame = barEl.current?.closest<HTMLElement>('[data-drawer-frame]');
    if (!frame || !open) return;
    frame.setAttribute('data-drawer-open', '');
    return () => frame.removeAttribute('data-drawer-open');
  }, [open]);
  const row = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; id: number; moved: boolean } | null>(null);
  const spot = (x: number) => {
    const r = row.current?.getBoundingClientRect();
    if (!r || r.width === 0) return 0;
    return Math.max(0, Math.min(n - 1, ((x - r.left - 4) / (r.width - 8)) * n - 0.5));
  };
  const go = (i: number) => setTo({ i, from: path });
  // Each workspace's pages are known here, so whether the whole sheet is tall is one count, not a per-render search.
  const many = all.reduce((k, w) => k + w.nav.reduce((j, g) => j + g.items.length, 0), 0) > 16;
  const scrollTop = () => {
    const region = document.querySelector<HTMLElement>('[data-scroll-region]');
    if (!region) return;
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    region.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
  };
  const remember = (href: string) => {
    if (firstThree.some((i) => i.href === href) || !top.some((i) => i.href === href)) return;
    setLast(href);
    writeLast(space, href);
  };
  const places = (inLens: boolean) => [
    ...tabs.map((t, i) => {
      const Icon = t.icon;
      const on = t.href === litHref;
      // A cut name hides what passes its box, and a line this tight ends above the tail of a "g": the padding is room for
      // the tail, and the margin takes it back, so nothing moves.
      const body = <><Icon strokeWidth={1.75} /><span title={t.label} className="-mb-1 max-w-full truncate px-px pb-1 leading-none">{t.label}</span></>;
      return inLens ? (
        <span key={t.href} className={cn(PLACE)}>{body}</span>
      ) : (
        <Link
          key={t.href}
          href={t.href}
          transitionTypes={['page']}
          prefetch={false}
          draggable={false}
          aria-current={on ? 'page' : undefined}
          onClick={(e) => {
            if (start.current?.moved) { e.preventDefault(); return; }
            // The page already in view: the place brings it back to its top instead of navigating.
            if (on && path === t.href) { e.preventDefault(); scrollTop(); return; }
            go(i);
          }}
          className={cn(PLACE, 'relative')}
        >
          {body}
        </Link>
      );
    }),
    inLens ? (
      <span key="more" className={cn(PLACE)}><Ellipsis strokeWidth={1.75} /><span className="leading-none">More</span></span>
    ) : (
      <SheetTrigger key="more" data-more aria-current={onMore ? 'true' : undefined} className={cn(PLACE, 'relative')}>
        <Ellipsis strokeWidth={1.75} />
        <span className="leading-none">More</span>
        {moreDot ? <span aria-hidden data-more-dot className="absolute top-2 right-[calc(50%-1.25rem)] size-1.5 rounded-full bg-accent" /> : null}
      </SheetTrigger>
    ),
  ];
  return (
    <nav ref={barEl} aria-label="Main" data-phone-bar data-bar-form={form} className="pointer-events-none absolute inset-x-0 bottom-0 z-(--layer-rail) framed:not-data-bar-form:hidden">
      <Sheet open={open} onOpenChange={setOpen}>
        <div className={DOCK}>
          <div
            ref={row}
            className="glass pointer-events-auto flex h-16 min-w-0 flex-1 touch-none p-1 select-none"
            onClickCapture={(e) => { if (start.current?.moved) { e.preventDefault(); e.stopPropagation(); } }}
            onPointerDown={(e) => { start.current = { x: e.clientX, id: e.pointerId, moved: false }; }}
            onPointerMove={(e) => {
              const s = start.current;
              if (!s || s.id !== e.pointerId) return;
              if (!s.moved && Math.abs(e.clientX - s.x) < 10) return;
              if (!s.moved) { s.moved = true; row.current?.setPointerCapture(e.pointerId); }
              setHeld(spot(e.clientX));
            }}
            onPointerUp={(e) => {
              const s = start.current;
              if (s?.moved) {
                const i = Math.round(spot(e.clientX));
                setHeld(null);
                if (i === n - 1) setOpen(true);
                else if (i !== now) leave(() => { go(i); router.push(tabs[i]!.href, { transitionTypes: ['page'] }); });
                setTimeout(() => { start.current = null; }, 0);
              } else start.current = null;
            }}
            onPointerCancel={() => { start.current = null; setHeld(null); }}
          >
            {places(false)}
            <div
              aria-hidden
              className="glass-lens"
              data-held={held === null ? undefined : ''}
              style={{ '--bar-h': n, '--bar-at': held ?? Math.max(at, 0), opacity: at < 0 && held === null ? 0 : 1 } as CSSProperties}
              ref={(el) => {
                if (el && to && to.from === path && el.dataset.went !== `${path}${to.i}`) {
                  el.dataset.went = `${path}${to.i}`;
                  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
                  const o = { duration: calm ? 0 : 420, easing: 'ease-out' };
                  if (typeof el.animate === 'function') {
                    el.animate([{ scale: '1 1' }, { scale: '1.12 1.24', offset: 0.35 }, { scale: '1 1' }], o);
                    el.firstElementChild?.animate([{ scale: '1 1' }, { scale: `${1 / 1.12} ${1 / 1.24}`, offset: 0.35 }, { scale: '1 1' }], o);
                  }
                }
              }}
            >
              <div><div className="h-full">{places(true)}</div></div>
            </div>
          </div>
        </div>
        <SheetContent
          title={app.name}
          className={cn('[&>div:first-child]:items-center [&>div:first-child]:py-3 max-sm:pb-[var(--safe-bottom,0px)]', many && 'max-sm:h-[88dvh]')}
        >
          <MorePanel all={all} path={path} user={user} viewAs={viewAs} signOut={signOut} onRemember={remember} onClose={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </nav>
  );
}


/**
 * What More holds: the workspaces' names across the top when the person may open pages in more than one, the current
 * workspace's pages in their navigation groups, then the install, account, appearance and sign out rows. Exported so
 * the card's preview can draw the open sheet inline, without a portal.
 */
export function MorePanel({
  all,
  path,
  user,
  signOut = '/sign-in',
  viewAs,
  onRemember,
  onClose,
}: {
  all: BarWorkspace[];
  path: string;
  user: { name: string; role: string } | null;
  signOut?: string | (() => unknown) | null;
  viewAs?: ViewAs;
  onRemember?: (href: string) => void;
  onClose?: () => void;
}) {
  const router = useRouter();
  const leave = useLeave();
  const view = all.find((w) => w.active) ?? all[0];
  const many = all.reduce((k, w) => k + w.nav.reduce((j, g) => j + g.items.length, 0), 0) > 16;
  const here = view ? entryFor(path, view.nav.flatMap((g) => g.items))?.href : undefined;
  const choosePersona = (id: string) => {
    if (!viewAs || id === viewAs.current) return;
    void viewAs.choose(id).catch((e) => { if (offlineWrite(e)) return; toast({ tone: 'critical', title: 'Person not changed', description: e instanceof Error ? e.message : undefined }); });
  };
  // Owns the leave so remembering place 4 happens only when the page actually opens, not when a person stays on a draft.
  const openPage = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (href === path) { onClose?.(); return; }
    leave(() => { onRemember?.(href); onClose?.(); router.push(href, { transitionTypes: ['page'] }); });
  };
  return (
    <div className="-mx-3 -mt-3 flex flex-col gap-2 [&>section+section]:border-t [&>section+section]:border-line [&>section+section]:pt-2">
      {all.length > 1 ? (
        <div className="sticky -top-5 z-10 -mx-3 -mt-2 flex gap-1 overflow-x-auto border-b border-line bg-surface-raised px-6 pt-2 pb-3 [scrollbar-width:none]">
          {all.map((w) => (
            <Link
              key={w.id}
              data-workspace={w.id}
              href={w.href}
              transitionTypes={['page']}
              scroll={false}
              aria-current={w.active ? 'true' : undefined}
              onClick={(e) => { if (w.active) e.preventDefault(); onClose?.(); }}
              className={cn('flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-ink-2', w.active && 'bg-fill-hover text-ink')}
            >
              {w.label}
              {w.active ? <Check className="size-4 text-accent" strokeWidth={2.25} /> : <ChevronRight className="size-4 text-ink-3" strokeWidth={1.75} />}
            </Link>
          ))}
        </div>
      ) : null}
      {view ? (
        <div data-more-pages className={cn('flex flex-col gap-3 pb-3', many && 'min-h-90')}>
          {view.nav.map((g, i) => (
            <div key={i}>
              {g.label ? <p className="t-eyebrow px-3 pt-2 pb-1">{g.label}</p> : null}
              <ul className="grid grid-cols-2 gap-x-1">
                {g.items.map((it) => {
                  const Icon = it.icon;
                  const on = it.href === here;
                  return (
                    <li key={it.href}>
                      <Link
                        href={it.href}
                        data-leave-own
                        onClick={(e) => openPage(e, it.href)}
                        aria-current={on ? 'page' : undefined}
                        className={cn('flex h-11 items-center gap-3 rounded-md px-3 text-sm text-ink-2 [&_svg]:size-4 [&_svg]:shrink-0', on && 'bg-accent-tint font-medium text-ink [&_svg]:text-accent-ink')}
                      >
                        <Icon strokeWidth={1.75} />
                        <span className="truncate">{it.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
      <div className="mx-3 flex flex-col gap-1 border-t border-line pt-3">
        <InstallRow />
        <div className="flex items-center gap-3 pt-1">
          {user ? (
            <>
              <Avatar name={user.name} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm leading-tight font-medium">{user.name}</p>
                <p className="truncate text-xs leading-tight text-ink-3">{user.role}</p>
              </div>
            </>
          ) : (
            <div aria-hidden className="flex min-w-0 flex-1 items-center gap-3">
              <Skeleton className="size-8 rounded-full" />
              <span className="flex flex-1 flex-col gap-1.5"><Skeleton className="h-3 w-24" /><Skeleton className="h-2.5 w-16" /></span>
            </div>
          )}
          {viewAs ? (
            <Menu>
              <MenuTrigger asChild>
                <button type="button" className="h-11 shrink-0 rounded-md px-2 text-sm text-ink-2">View as</button>
              </MenuTrigger>
              <MenuContent side="top" align="end">
                <MenuLabel>View as</MenuLabel>
                <MenuRadioGroup value={viewAs.current} onValueChange={choosePersona} aria-label="View as">
                  {viewAs.options.map((o) => (
                    <MenuRadioItem key={o.id} value={o.id} disabled={o.disabled}>{o.label}</MenuRadioItem>
                  ))}
                </MenuRadioGroup>
              </MenuContent>
            </Menu>
          ) : null}
          <AppearanceMenu className="size-11" />
          {signOut ? (
            <button
              type="button"
              aria-label="Sign out"
              onClick={() => leave(() => { clearThread(localStorage); if (typeof signOut === 'function') void signOutOnDevice(signOut, () => router.refresh()).catch(() => {}); else router.push(signOut, { transitionTypes: ['page'] }); })}
              className="grid size-11 shrink-0 place-items-center rounded-md text-ink-2 hover:bg-fill-hover hover:text-ink"
            >
              <LogOut className="size-4" strokeWidth={1.75} />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export { barSlots, barKey, readLast, writeLast, type BarSlots, type BarWorkspace } from './slots';
