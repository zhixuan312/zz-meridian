'use client';

/**
 * The product's rail and palette: the managed console chrome, given the navigation of the workspace the address is in.
 *
 * The address is the only thing that says which workspace is in view. Nothing here is kept — no cookie, no storage, no
 * query parameter, no state — so a detail page, a pasted link, a refresh and Back all land in the workspace that owns the
 * page, and a failed navigation leaves the rail on the workspace of the address the browser is still at. An address no
 * entry owns (the not-found page) gets Main's navigation.
 *
 * Reading the address makes a component wait for the request on a route with a parameter, so each reads it behind a
 * boundary of its own and the shell keeps its prerendered frame wherever the parent gives it none.
 */
import { usePathname, useRouter } from 'next/navigation';
import { Suspense, use } from 'react';
import { workspaces, type WorkspaceId } from '@/app.config';
import { useLeave } from '@/components/base/shell';
import { PhoneBar } from '@/components/patterns/phone-bar';
import type { BarWorkspace } from '@/components/patterns/phone-bar/slots';
import { ConsolePalette, ConsoleRail, RailPending, visible } from '@/views/console-chrome';
import { WORKSPACE_IDS, navOf, workspaceOf } from '@/views/workspaces';
import type { ChromeAccess } from '@/lib/collection';

/** The workspace the address is in; Main for an address no entry owns. */
function useWorkspace(): WorkspaceId {
  return workspaceOf(usePathname()) ?? 'main';
}

export function WorkspaceRail({ access, signOut }: { access: Promise<ChromeAccess | null>; signOut?: () => unknown }) {
  return (
    <Suspense fallback={null}>
      <RailInView access={access} signOut={signOut} />
    </Suspense>
  );
}

function RailInView({ access, signOut }: { access: Promise<ChromeAccess | null>; signOut?: () => unknown }) {
  const current = useWorkspace();
  return (
    <Suspense fallback={<RailPending />}>
      <RailFor access={access} current={current} signOut={signOut} />
    </Suspense>
  );
}

/**
 * The rail once the person is known, because the menu offers only where they may go: a workspace is listed when they may
 * open at least one of its destinations, and its row opens the workspace's home, or the first destination they may open
 * when the home is not one. A workspace still decides nothing about access; this only keeps the menu from offering what
 * the page would refuse. With one workspace left there is nothing to switch between, and the rail says so itself.
 */
function RailFor({ access, current, signOut }: { access: Promise<ChromeAccess | null>; current: WorkspaceId; signOut?: () => unknown }) {
  const chrome = use(access);
  const router = useRouter();
  const leave = useLeave();
  const open = (id: WorkspaceId) => (chrome ? visible(chrome.only, navOf(id)).flatMap((g) => g.items.map((i) => i.href)) : []);
  // Each workspace's destinations are worked out once, here: the row's address, its press and the question of whether to
  // list it at all read the same list, and filtering the navigation three times per workspace per render was pure repeat.
  const scopes = WORKSPACE_IDS.map((id) => ({ id, hrefs: open(id) })).filter((w) => w.hrefs.length > 0).map(({ id, hrefs }) => {
    const target = hrefs.includes(workspaces[id].homeHref) ? workspaces[id].homeHref : hrefs[0]!;
    return {
      id,
      label: workspaces[id].label,
      active: id === current,
      href: target,
      // Choosing the workspace already in view does nothing, so the page and its filters stay.
      onSelect: () => {
        if (id === current) return;
        leave(() => router.push(target, { transitionTypes: ['page'] }));
      },
    };
  });
  return <ConsoleRail access={chrome} nav={navOf(current)} workspace={workspaces[current].label} scopes={scopes} signOut={signOut} />;
}

export function WorkspacePalette({ access }: { access: Promise<ChromeAccess | null> }) {
  return (
    <Suspense fallback={null}>
      <PaletteInView access={access} />
    </Suspense>
  );
}

function PaletteInView({ access }: { access: Promise<ChromeAccess | null> }) {
  return <ConsolePalette access={access} nav={navOf(useWorkspace())} />;
}

/**
 * The phone bar below 1024px: the same workspace the rail shows, in the same place on the address. Each workspace's
 * name in More opens the first page this person may open in it (its home when they may), and a workspace with no page
 * they may open is left out. A workspace still decides nothing about access.
 */
export function WorkspaceBar({ access, signOut }: { access: Promise<ChromeAccess | null>; signOut?: () => unknown }) {
  return (
    <Suspense fallback={null}>
      <BarInView access={access} signOut={signOut} />
    </Suspense>
  );
}

function BarInView({ access, signOut }: { access: Promise<ChromeAccess | null>; signOut?: () => unknown }) {
  return (
    <Suspense fallback={null}>
      <BarFor access={access} current={useWorkspace()} path={usePathname()} signOut={signOut} />
    </Suspense>
  );
}

function BarFor({ access, current, path, signOut }: { access: Promise<ChromeAccess | null>; current: WorkspaceId; path: string; signOut?: () => unknown }) {
  const chrome = use(access);
  const groupsOf = (id: WorkspaceId) => (chrome ? visible(chrome.only, navOf(id)) : []);
  const all: BarWorkspace[] = WORKSPACE_IDS.flatMap((id) => {
    const groups = groupsOf(id);
    const hrefs = groups.flatMap((g) => g.items.map((i) => i.href));
    if (hrefs.length === 0) return [];
    return [{
      id,
      label: workspaces[id].label,
      href: hrefs.includes(workspaces[id].homeHref) ? workspaces[id].homeHref : hrefs[0]!,
      active: id === current,
      nav: groups,
    }];
  });
  return <PhoneBar nav={groupsOf(current)} all={all} path={path} user={chrome?.user ?? null} viewAs={chrome?.viewAs} signOut={signOut} />;
}
