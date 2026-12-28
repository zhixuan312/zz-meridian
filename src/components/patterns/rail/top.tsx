'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronsUpDown, Search } from 'lucide-react';
import { app } from '@/app.config';
import type { NavGroup } from '@/lib/app-contract';
import { cn } from '@/lib/cn';
import { Lockup } from '@/components/base/lockup';
import { Avatar } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';
import { openCommand } from '@/components/patterns/command-palette/open';

/**
 * The navigation as a bar across the window, for a look whose word `shell` is `top`: the sign with the workspace menu,
 * the places in one line, then Search, the alerts and the person. It says what the side bar says, from the same props.
 *
 * Every place stands in the line, a sub page after its parent, as the compact rail draws them; a group is told by the
 * wider gap before it. The line wraps and shows its first row alone, so a place that does not fit is out of sight from
 * the first paint, in any window and before any script. Once the page runs, the places past the first row leave the
 * keyboard's order and stand in More.
 */
export function TopBar({ nav, here, nameOf, workspace, switcher, menu, onMenu, user, alerts }: {
  nav: NavGroup[];
  /** The href of the place in view. */
  here?: string;
  nameOf: (it: NavGroup['items'][number]) => string;
  workspace: string;
  switcher: boolean;
  menu: ReactNode;
  onMenu: (open: boolean) => void;
  user: { name: string; role: string } | null;
  alerts: ReactNode;
}) {
  const places = nav.flatMap((g, gi) => g.items.map((it, i) => ({ it, opens: gi > 0 && i === 0 })));
  const line = useRef<HTMLUListElement>(null);
  const more = useRef<HTMLButtonElement>(null), left = useRef<'line' | 'more' | null>(null);
  const [fits, setFits] = useState<number | null>(null);
  useEffect(() => {
    const ul = line.current;
    if (!ul) return;
    const measure = () => {
      const items = [...ul.children] as HTMLElement[];
      const shown = items.filter((li) => li.offsetTop === items[0]!.offsetTop).length;
      // A place that leaves the line takes the keyboard's place with it: the focus goes on to More, which holds it now.
      // And back, to the place in view, where More goes because everything fits.
      left.current = items.slice(shown).some((li) => li.contains(document.activeElement)) ? 'line' : shown === items.length && more.current && more.current === document.activeElement ? 'more' : null;
      setFits(shown);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(ul);
    return () => ro.disconnect();
  }, [nav]);
  useEffect(() => {
    const from = left.current; left.current = null;
    if (from === 'line') more.current?.focus();
    else if (from === 'more') (line.current?.querySelector<HTMLElement>('[aria-current]') ?? line.current?.querySelector('a'))?.focus();
  }, [fits]);
  const rest = fits === null ? [] : places.slice(fits);
  return (
    <div data-rail-form="wide" data-top-bar className="flex h-16 w-full items-center gap-2 px-(--gutter)">
      <Menu onOpenChange={onMenu}>
        <MenuTrigger asChild>
          <button type="button" aria-label={`${app.name}, ${workspace}: ${switcher ? 'workspace menu' : 'account menu'}`} className="group -ml-1.5 flex max-w-60 shrink-0 items-center gap-2 rounded-md px-1.5 py-1.5 text-left hover:bg-fill-hover aria-expanded:bg-fill-hover">
            <span className="min-w-0"><Lockup line={switcher ? workspace : undefined} /></span>
            {switcher ? <ChevronsUpDown className="size-3.5 shrink-0 text-ink-3 group-hover:text-ink-2" /> : <ChevronDown className="size-3.5 shrink-0 text-ink-3 group-hover:text-ink-2" />}
          </button>
        </MenuTrigger>
        {menu}
      </Menu>
      <nav aria-label="Main" className="ml-4 h-full min-w-0 overflow-hidden">
        <ul ref={line} className="flex flex-wrap gap-x-1">
          {places.map(({ it, opens }, i) => (
            <li key={it.href} className={cn('flex h-16 items-center', opens && 'ml-3', fits !== null && i >= fits && 'invisible')}>
              <Link href={it.href} transitionTypes={['page']} prefetch={it.prefetch} aria-current={it.href === here ? 'page' : undefined} aria-label={nameOf(it)} data-top-place className="whitespace-nowrap">
                {it.label}
                {it.badge ? <span aria-hidden className="t-num ml-1.5 inline-grid h-5 min-w-5 place-items-center rounded-tag bg-warning-tint px-1.5 text-2xs font-semibold text-warning-ink">{it.badge}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {rest.length ? (
        <Menu>
          <MenuTrigger asChild>
            <button ref={more} type="button" data-top-place aria-current={rest.some(({ it }) => it.href === here) ? 'true' : undefined}>More <ChevronDown aria-hidden className="ml-1 size-3.5" /></button>
          </MenuTrigger>
          <MenuContent align="start" className="w-56">
            {rest.map(({ it }) => {
              const Icon = it.icon;
              return <MenuItem key={it.href} asChild><Link href={it.href} transitionTypes={['page']} aria-current={it.href === here ? 'page' : undefined}><Icon strokeWidth={1.75} />{nameOf(it)}</Link></MenuItem>;
            })}
          </MenuContent>
        </Menu>
      ) : null}
      {/* Under a finger the page's own top line holds Search and the alerts, as it does beside a side bar. */}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <button type="button" onClick={openCommand} aria-label="Search" title="Search" className="press hit hidden size-9 place-items-center rounded-md text-ink-2 hover:bg-fill-hover hover:text-ink desk:grid"><Search className="size-4" strokeWidth={1.75} /></button>
        {alerts ? <div className="hidden shrink-0 items-center desk:flex">{alerts}</div> : null}
        {user ? (
          <Menu onOpenChange={onMenu}>
            <MenuTrigger asChild>
              <button type="button" aria-label={`${user.name}, ${user.role}`} title={`${user.name}, ${user.role}`} className="ml-1 grid size-10 place-items-center rounded-md hover:bg-fill-hover aria-expanded:bg-fill-hover"><Avatar name={user.name} size="md" /></button>
            </MenuTrigger>
            {menu}
          </Menu>
        ) : <Skeleton className="ml-2 size-8 rounded-full" />}
      </div>
    </div>
  );
}

/** The bar's shape while the person's own is on its way: the sign, three places and the person. */
export function TopBarPending() {
  return (
    <div aria-hidden className="flex h-16 w-full items-center gap-2 px-(--gutter)">
      <Skeleton className="size-8 rounded-md" /><Skeleton className="h-3 w-24" />
      <span className="ml-6 flex flex-1 gap-6">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-3 w-16" />)}</span>
      <Skeleton className="size-8 rounded-full" />
    </div>
  );
}
