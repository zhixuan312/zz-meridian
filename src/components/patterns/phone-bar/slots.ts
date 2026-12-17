import type { NavGroup, NavItem } from '@/lib/app-contract';
import { entryFor, parentOf } from '@/components/patterns/rail/trail';

/** One workspace as the phone bar and its More sheet draw it. */
export type BarWorkspace = {
  /** The workspace's id; the fourth place is kept against it. */
  id: string;
  label: string;
  /** The first page a press on the workspace's name opens: its home when the person may open it, else its first page. */
  href: string;
  active: boolean;
  /** The pages this person may open in the workspace, in their navigation groups. */
  nav: NavGroup[];
};

/** What the bar shows for one address in one workspace. */
export type BarSlots = {
  /** The pages in the four places, in order: at most four, never the fifth (More is always last). */
  tabs: NavItem[];
  /** The page's own entry, or the entry it falls under, as the address names it. */
  here: string | undefined;
  /** The tab whose place is lit; `undefined` means the lens and the dot sit on More. */
  litHref: string | undefined;
  /** Whether the person is somewhere the bar has no place for, so More is the lit place. */
  onMore: boolean;
  /** A page with a count sits inside More rather than on the bar. */
  moreDot: boolean;
  /** The three places that never move. */
  firstThree: NavItem[];
  /** Every top-level page the person may open: the pages More can open into place 4, marked or not. */
  top: NavItem[];
};

/** Where a workspace's fourth place is kept, in the browser and across visits. */
export function barKey(workspace: string): string {
  return `meridian.bar.${workspace}`;
}

/** The fourth place last opened from More in this workspace, if this browser kept one. */
export function readLast(workspace: string): string | null {
  try { return localStorage.getItem(barKey(workspace)); } catch { return null; }
}

/** Keeps the page opened from More as this workspace's fourth place. */
export function writeLast(workspace: string, href: string): void {
  try { localStorage.setItem(barKey(workspace), href); } catch { /* Storage refused: the bar still works for this visit. */ }
}

/**
 * The bar's places for an address. Marks (`bar: true`) choose the starting places, not a closed pool: the first four
 * marked pages the person may open, in navigation order, take places 1-4, and unmarked top-level pages fill the rest in
 * navigation order; without a mark, the first four top-level pages do. Pages the person may not open are already absent
 * from `nav`, so they are skipped and never leave a hole. Places 1-3 never move; place 4 is the last top-level page
 * opened from More in this workspace, marked or not, when it is outside the first three, and otherwise the fourth
 * starting place. A child page lights its parent when the parent has a place, and any page the bar does not hold lights
 * More.
 */
export function barSlots(nav: NavGroup[], path: string, last: string | null): BarSlots {
  const items = nav.flatMap((g) => g.items);
  const top = nav.flatMap((g) => g.items.filter((i) => !parentOf(g, i)));
  const marked = items.filter((i) => i.bar === true);
  const markedHrefs = new Set(marked.map((i) => i.href));
  const start = marked.slice(0, 4);
  for (const it of top) {
    if (start.length >= 4) break;
    if (!markedHrefs.has(it.href)) start.push(it);
  }
  const firstThree = start.slice(0, 3);
  const held = new Set(firstThree.map((i) => i.href));
  const kept = last === null ? undefined : top.find((i) => i.href === last && !held.has(i.href));
  const fourth = kept ?? start.find((i, i3) => i3 >= 3 && !held.has(i.href));
  const tabs = start.length >= 4 ? [...firstThree, ...(fourth ? [fourth] : [])] : [...start, ...(kept ? [kept] : [])];
  const here = entryFor(path, items)?.href;
  const holder = items.find((i) => i.href === here);
  const group = holder ? nav.find((g) => g.items.includes(holder)) : undefined;
  const parent = holder && group ? parentOf(group, holder) : undefined;
  const tabHrefs = tabs.map((t) => t.href);
  const litHref = here !== undefined && tabHrefs.includes(here)
    ? here
    : parent && tabHrefs.includes(parent.href) ? parent.href : undefined;
  const moreDot = items.some((i) => i.badge !== undefined && i.badge !== '' && !tabHrefs.includes(i.href));
  return { tabs, here, litHref, onMore: litHref === undefined, moreDot, firstThree, top };
}
