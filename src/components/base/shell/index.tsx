'use client';

import { Children, Suspense, createContext, use, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type HTMLAttributes, type ReactNode, type Ref, type RefObject } from 'react';
import { ChevronDown, ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import * as appConfig from '@/app.config';
import type { NavGroup } from '@/lib/app-contract';
import { cn } from '@/lib/cn';
import { usePreferences } from '@/components/base/providers';
import { ConsoleSurface } from '@/components/base/surface';
import { Skeleton } from '@/components/ui/skeleton';
import { useConnection, formatShowing } from '@/lib/kept';
import dynamic from 'next/dynamic';

// The assistant loads only where it is shown: a product without it, or a person who switched it off, never downloads it.
// The launcher and the panel are two chunks, and that is the point: the launcher is the only part a page draws while the
// panel is closed, so importing both from the barrel put `useChat`, the AI SDK and a markdown renderer — 448 KB in one
// adopter's build, issue #7 — into every page that carries a button nobody had pressed.
const AssistantColumn = dynamic(() => import('@/components/patterns/assistant').then((m) => m.AssistantColumn));
const AssistantLauncher = dynamic(() => import('@/components/patterns/assistant/launcher').then((m) => m.AssistantLauncher));
// The question the leave guard asks is the same kind of code: a dialog and two buttons that most pages never show. With it
// in the shell's own file every Atlas page downloaded them (25 to 29 KB of first-load JS, measured), so it is a chunk of
// its own, fetched when something on the page first becomes unsaved and drawn when a person tries to leave.
const loadLeaveQuestion = () => import('./leave-question').then((m) => m.LeaveQuestion);
const LeaveQuestion = dynamic(loadLeaveQuestion);

/**
 * The shell and the layout contract, in one file. src/components/base/shell/README.md is the prose for it.
 *
 *   AppShell             fixed to the viewport: the document never scrolls; the ground and its light show through
 *   ├─ rail              a translucent wash with a hairline edge, its own scroll; desktop only
 *   ├─ main
 *      ├─ PageFrame      the one scroller on the page, vertical only
 *      │  ├─ top bar     sticky glass: the back link on a detail page, the phone's name and status line, the compact
 *      │  │              title once the masthead leaves, global tools
 *      │  ├─ masthead    kicker, title (a name, or a sentence that states the page's figures), one sentence, meta,
 *      │  │              actions and the primary; scrolls away with the content
 *      │  └─ Stack       rows, one gap apart
 *      │     └─ Row      one card, or cards split 1/2, 2/3, 1/3, or a row of tiles
 *      └─ bar            the phone bar below 1024px, a floating capsule over the page's foot
 *   └─ assistant         optional, and the person can switch it off: a third column from 1024px, a sheet below; not in the page while closed
 *                        whether it exists arrives as a promise: the layout never waits for it, and its launcher and column resolve it behind their own boundaries
 *
 * Four rules: one scroller; cards are their content's height; four splits; three widths, one per kind of page (data, the
 * whole canvas, for an analytical page; form, a form page's own measure, centred once the canvas is wider than it needs;
 * reading, 832px and centred, for one long document).
 */

const ShellCtx = createContext<{ tools: ReactNode; assistant: Promise<boolean> }>({ tools: null, assistant: Promise.resolve(false) });

/**
 * The leave guard. Something on the page that holds unsaved changes says so with `useUnsavedChanges`; while any does, the
 * shell holds a plain click on a link and a navigation that code starts through `useLeave`, and asks first. Outside a
 * shell (a card's preview, an embed, a test that draws a form alone) nothing is registered and `leave(go)` runs `go`.
 */
const LeaveCtx = createContext<{ hold: () => () => void; leave: (go: () => void) => void }>({ hold: () => () => {}, leave: (go) => go() });

/** Holds navigation while a local draft differs from its last confirmed record; this is not proof that a request did not commit. */
export function useUnsavedChanges(dirty: boolean) {
  const { hold } = useContext(LeaveCtx);
  // An effect, not a render-time write: a page the router keeps hidden has its effects cleaned up, so it holds nothing while hidden.
  useEffect(() => (dirty ? hold() : undefined), [dirty, hold]);
}

/**
 * Answers `leave(go)`: `go` runs at once when nothing is unsaved, and otherwise only if the person chooses to leave.
 * Code that navigates (a button, a menu, a palette command) goes through it; a link needs nothing, the shell hears it.
 */
export function useLeave(): (go: () => void) => void {
  return useContext(LeaveCtx).leave;
}

/** Whether a click on this link is one the browser would follow in this tab, to a page of this origin other than the one in view. */
function plainFollow(e: MouseEvent): string | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
  if (!(a instanceof HTMLAnchorElement) || a.hasAttribute('download') || (a.target && a.target !== '_self')) return null;
  // A link that asks through `useLeave` itself, so it can act only once the person chooses Leave, is left to its handler.
  if (a.hasAttribute('data-leave-own')) return null;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return null;
  // A place on the page already in view is the browser's to scroll to.
  if (url.pathname + url.search === location.pathname + location.search) return null;
  return url.pathname + url.search + url.hash;
}

/** The question, and the guard behind it. It sits at the shell's top and reads no address: it only listens. */
function useLeaveGuard() {
  const router = useRouter();
  const held = useRef(0);
  // The person has answered Leave: the move they chose may end in a full page load, and the browser must not ask again.
  const leaving = useRef(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const hold = useCallback(() => {
    held.current += 1;
    leaving.current = false;
    // Something is unsaved, so the question may be needed: fetch it now and it is there by the time it is asked.
    void loadLeaveQuestion();
    return () => { held.current -= 1; };
  }, []);
  const leave = useCallback((go: () => void) => {
    if (held.current === 0) go();
    // One question at most: a second navigation while one is open waits behind the dialog, which is modal.
    else setPending((open) => open ?? go);
  }, []);
  useEffect(() => {
    // The capture phase of the document runs before any handler of the link, which in a router's link component is
    // where it navigates; a listener after it would find the navigation done.
    const onClick = (e: MouseEvent) => {
      if (held.current === 0) return;
      const follow = plainFollow(e);
      if (!follow) return;
      e.preventDefault();
      e.stopPropagation();
      leave(() => router.push(follow));
    };
    const onUnload = (e: Event) => { if (held.current > 0 && !leaving.current) e.preventDefault(); };
    document.addEventListener('click', onClick, true);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [leave, router]);
  const value = useMemo(() => ({ hold, leave }), [hold, leave]);
  const question = pending ? <LeaveQuestion onStay={() => setPending(null)} onLeave={() => { setPending(null); leaving.current = true; pending(); }} /> : null;
  return { value, question };
}

/** The promise of whether the product has an assistant: Settings offers the person's switch only when it resolves true. */
export function useAssistantAvailable(): Promise<boolean> {
  return useContext(ShellCtx).assistant;
}

/**
 * Where the launcher goes, and the room it takes, whether or not there is one. It stands first in the row of tools, left
 * of Search, so the row always ends on the bell, on the cards' right edge, and an empty place sits at the left where it
 * is not seen. It is in the page from the first byte, the launcher's size and without a control, so nothing in the row
 * moves when the answer arrives; only `true` puts the launcher in it, and until then, and for `false`, it is hidden from
 * assistive technology and holds nothing focusable. Keyboard order follows the row as drawn: assistant, Search, bell.
 */
function AssistantSlot({ children }: { children?: ReactNode }) {
  return (
    <span data-assistant-slot aria-hidden={children ? undefined : true} className={cn('inline-grid size-9 shrink-0 place-items-center', !children && 'max-lg:hidden')}>
      {children}
    </span>
  );
}

function ResolvedLauncher({ assistant, open, onClick }: { assistant: Promise<boolean>; open: boolean; onClick: () => void }) {
  const { prefs } = usePreferences();
  return <AssistantSlot>{use(assistant) && prefs.assistant ? <AssistantLauncher open={open} onClick={onClick} /> : null}</AssistantSlot>;
}

/** A question a card handed to the assistant, waiting for the panel to send it. */
type Ask = { id: number; text: string };

/** The panel, once there is an assistant, the person wants it, and it has been asked for. Nothing occupies its place before that. */
function ResolvedColumn({ assistant, open, used, onClose, ask, onAsked }: { assistant: Promise<boolean>; open: boolean; used: boolean; onClose: () => void; ask: Ask | null; onAsked: () => void }) {
  const { prefs } = usePreferences();
  return use(assistant) && prefs.assistant && (open || used) ? <AssistantColumn open={open} onClose={onClose} ask={ask} onAsked={onAsked} /> : null;
}

/**
 * Data arrives once. The first page of a visit rises and grows into place, unless the reader has already waited longer
 * than that arrival lasts: motion after a long wait is no feedback, only a later page, and on a slow phone it held the
 * page's own text back (issue #21). A page reached by a click in the app, or one
 * the router kept and shows again (Cache Components keeps visited routes mounted and hidden, and showing an element
 * again restarts its animations), is already there and must not replay, or a ready page reads as still loading
 * (issue #19). A change of path marks the main area still before paint; the mark lifts once the longest arrival would
 * have ended, so a change made on the page afterwards, such as a new period, still animates. A change of query alone
 * keeps the path, so it is not a navigation here.
 *
 * It reads the address, so it is a part of its own behind its own boundary and draws nothing (see `AppShell`).
 */
function StillOnNavigation({ main }: { main: RefObject<HTMLElement | null> }) {
  const path = usePathname();
  const shown = useRef<string | null>(null);
  useLayoutEffect(() => {
    const el = main.current;
    if (shown.current === path || !el) return;
    const first = shown.current === null;
    shown.current = path;
    const css = getComputedStyle(document.documentElement);
    // A build may write 820ms as .82s, so read the unit, not only the number.
    const ms = (name: string) => { const v = css.getPropertyValue(name).trim(); return parseFloat(v) * (v.endsWith('ms') ? 1 : 1000); };
    const arrival = ms('--dur-grow') + ms('--dur-enter');
    // `performance.now()` counts from the start of the page load, so on the first page it is how long the reader waited.
    if (first && !(performance.now() > arrival)) return;
    el.setAttribute('data-still', '');
    const t = setTimeout(() => el.removeAttribute('data-still'), arrival);
    return () => { clearTimeout(t); el.removeAttribute('data-still'); };
  }, [path, main]);
  return null;
}

/**
 * The shell itself never reads the address. A route with a parameter the build did not know (a record's own page, which
 * in a product is every record) has no pathname until the request, and a component that asks for one waits for it; when
 * the shell asked, at its top, the whole page waited with it and nothing at all was prerendered for such a route — the
 * build's shell for `/requests/[id]` was an empty file, and an adopter whose layout put a boundary above the shell was
 * served that boundary's fallback and nothing else. So what reads the address is each a part of its own, behind its own
 * boundary, with a fallback that takes the same room: the mark that holds a navigated page still, and the rail and the
 * phone bar, whatever a product passes for them.
 */
export function AppShell({
  rail,
  bar,
  tools,
  assistant,
  children,
}: {
  rail: ReactNode;
  /** The phone bar below 1024px: a bar laid over the page's foot, or nothing. */
  bar?: ReactNode;
  /** Global tools in the top bar: search, alerts. */
  tools?: ReactNode;
  /** Whether this request has an assistant, as a promise the request resolves: adds its launcher to the tools and its panel as the third column, unless the person switched it off. */
  assistant: Promise<boolean>;
  children: ReactNode;
}) {
  const guard = useLeaveGuard();
  const main = useRef<HTMLElement>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  // The panel's chunk is a third of a megabyte, so it is NOT in a page's first load: the column mounts the first time
  // somebody opens it, and stays mounted from then on, so closing it and reopening keeps the thread. Before this, a
  // page nobody had asked the assistant on paid for `useChat`, the AI SDK and a markdown renderer anyway (issue #7).
  const [assistantUsed, setAssistantUsed] = useState(false);
  const { prefs } = usePreferences();
  // Switching the assistant off closes its panel, so switching it back on does not reopen it.
  const [wasOn, setWasOn] = useState(prefs.assistant);
  if (prefs.assistant !== wasOn) {
    setWasOn(prefs.assistant);
    if (!prefs.assistant) setAssistantOpen(false);
  }
  // Whether Ask on a card can reach an assistant: known once the promise resolves, so the first render shows no Ask.
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let live = true;
    void assistant.then((on) => { if (live) setAvailable(on); });
    return () => { live = false; };
  }, [assistant]);
  const [pendingAsk, setPendingAsk] = useState<Ask | null>(null);
  const ask = useMemo(
    () => (available && prefs.assistant ? (text: string) => { setAssistantUsed(true); setAssistantOpen(true); setPendingAsk({ id: Date.now(), text }); } : undefined),
    [available, prefs.assistant],
  );
  // The context's value only changes when something it holds does, so the page's masthead does not render again for a
  // change in the top bar's tools.
  const shellValue = useMemo(
    () => ({
      assistant,
      tools: (
        <>
          <Suspense fallback={<AssistantSlot />}>
            <ResolvedLauncher assistant={assistant} open={assistantOpen} onClick={() => { setAssistantUsed(true); setAssistantOpen((o) => !o); }} />
          </Suspense>
          {tools}
        </>
      ),
    }),
    [tools, assistant, assistantOpen],
  );
  return (
    <LeaveCtx.Provider value={guard.value}>
    <ShellCtx.Provider value={shellValue}>
      <div data-drawer-frame className="fixed inset-0 isolate flex overflow-hidden">
        {/* The first stop for a keyboard: past the rail and the top bar, straight to the page's masthead (PageFrame). */}
        <a
          href="#content"
          className="pointer-events-none fixed top-3 left-3 z-(--layer-tooltip) -translate-y-16 rounded-md bg-surface-raised px-3 py-2 text-sm font-medium text-ink opacity-0 shadow-overlay focus-visible:pointer-events-auto focus-visible:translate-y-0 focus-visible:opacity-100"
        >
          Skip to content
        </a>
        <aside aria-label="Primary" className="hidden h-full w-(--rail-width) shrink-0 border-r border-line bg-frame backdrop-blur-xl backdrop-saturate-150 lg:flex">
          <Suspense fallback={null}>{rail}</Suspense>
        </aside>
        <main ref={main} className="relative flex min-w-0 flex-1 flex-col"><ConsoleSurface ask={ask}>{children}</ConsoleSurface>{bar}</main>
        {/* After the main area, so the main area is there to mark when this first runs. */}
        <Suspense fallback={null}>
          <StillOnNavigation main={main} />
        </Suspense>
        <Suspense fallback={null}>
          <ResolvedColumn assistant={assistant} open={assistantOpen} used={assistantUsed} onClose={() => setAssistantOpen(false)} ask={pendingAsk} onAsked={() => setPendingAsk(null)} />
        </Suspense>
      </div>
      {guard.question}
    </ShellCtx.Provider>
    </LeaveCtx.Provider>
  );
}

export const WIDTH = { data: 'max-w-(--data-width)', reading: 'max-w-(--reading-width)', form: 'max-w-(--form-width)' } as const;
export type PageWidth = keyof typeof WIDTH;

/**
 * The block a title that is a sentence takes: the section role, balanced, with room for the lines a sentence of some
 * eighty characters wraps to in its column, the sentence standing on the block's last line. The room is kept whether
 * the sentence fills it or not, so the placeholder and the sentence are one block, nothing under the heading moves
 * when one takes the other's place, and the body starts at the same height on every page headed by a sentence.
 *
 * The steps are in ems of the role's own size, which the heading carries for them to be read against: the lines a
 * sentence takes follow its width in characters, not in pixels, and the role's size moves with the viewport while the
 * heading's width moves with the rail and the assistant too. Four lines under 14.5em, three from there (a 390px phone
 * is 14.9em), two from 21.5em (1440px with the rail is 35em, and 22em with the assistant open) and one from 42em
 * (1920px is 49em). The heading must be as wide while its page loads as when it has arrived, or the block keeps
 * different room in the two: `PageFrame` gives it the masthead's whole width, with nothing beside it.
 */
const SENTENCE = 't-section flex min-h-[4lh] flex-col justify-end text-balance @min-[14.5em]:min-h-[3lh] @min-[21.5em]:min-h-[2lh] @min-[42em]:min-h-[1lh]';

/** The sentence on its way: two bars in the block it will take, one where the block is one line. Each bar and its margins are one line of the role. */
function SentencePending() {
  return (
    <span aria-hidden data-title-pending className={SENTENCE}>
      <Skeleton className="my-[0.2em] h-[0.7em] w-11/12 max-w-[24em] rounded-md" />
      <Skeleton className="my-[0.2em] h-[0.7em] w-3/5 max-w-[15em] rounded-md @min-[42em]:hidden" />
    </span>
  );
}

/** Whether a sentence opens with the page's own name, which is the case it would then say twice: "Members: 12 joined".
 *  A name that is only the first part of a word does not count — "Membership" is not "Members" — so the character after
 *  it must end the word. */
function opensWith(sentence: string, name: string): boolean {
  const s = sentence.trim(), n = name.trim();
  return n !== '' && s.length > n.length && s.slice(0, n.length).toLowerCase() === n.toLowerCase() && !/[a-z0-9]/i.test(s[n.length] ?? '');
}

/**
 * A page's heading, the one `h1`. With no `name` it is the title at the page-title size, a name such as "Members".
 *
 * A page whose title is a sentence about its figures passes its `name` beside it. The heading is then the name, read
 * out and not drawn, and the sentence, drawn in the section role; a screen reader's list of headings and whatever
 * finds a page by its heading still have the name. The sentence may be a part that reads data: the heading is in the
 * first HTML with the name and a placeholder the size of the sentence's block, and the sentence takes the
 * placeholder's place. A title that comes to nothing (the page could not work it out) leaves the name to head the
 * page, drawn as a page that passes no name draws its title. A loading state passes the name alone and draws the
 * placeholder.
 */
export function PageTitle({ name, title, speaksName, ref }: { name?: string; title?: ReactNode; speaksName?: boolean; ref?: Ref<HTMLHeadingElement> }) {
  if (name === undefined) return <h1 ref={ref} className="t-page">{title}</h1>;
  // A sentence that opens with the name announces it twice (issue #88): "USDC : USDC: no rule met", in a heading and
  // in a screen reader's list of headings. The name stays in the markup either way — the heading is in the prerendered
  // shell — but it is hidden from assistive technology, which reads the sentence. A sentence that is a plain string
  // says so by itself; one that reads data cannot be asked before it arrives, so a page passes `speaksName`.
  const repeats = title !== undefined && (speaksName ?? (typeof title === 'string' && opensWith(title, name)));
  return (
    <h1 ref={ref} className="@container text-xl">
      {/* The name stays out of sight while a sentence or its placeholder follows it, and heads the page when the sentence came to nothing. */}
      <span aria-hidden={repeats || undefined} className="t-page sr-only has-[~[data-title]:empty]:not-sr-only">{name}</span>
      <span aria-hidden={repeats || undefined} className="sr-only">: </span>
      {title === undefined ? <SentencePending /> : (
        <Suspense fallback={<SentencePending />}>
          <span data-title className={cn(SENTENCE, 'empty:hidden')}>{title}</span>
        </Suspense>
      )}
    </h1>
  );
}

/**
 * A page: one scroll region holding a glass top bar, the masthead and the rows. The masthead (kicker, title, one
 * sentence, actions) scrolls away with the content; once the title leaves view, a compact title fades into the top
 * bar, which also carries the global tools. Every band shares the gutter and the width, so the title starts exactly
 * where the first card does. A page headed by a sentence passes its `name` too (`PageTitle`), and the top bar shows
 * the name; its kicker and heading take a row of the masthead's whole width, above the description, the meta and the
 * actions. A page headed by its name keeps them all on one row.
 */
export function PageFrame({
  name,
  title,
  back,
  short,
  status,
  primary,
  speaksName,
  description,
  kicker,
  meta,
  actions,
  toolbar,
  width = 'data',
  named = true,
  children,
}: {
  /** The page's name, for a page whose `title` is a sentence: kept in the heading for assistive technology and shown in the top bar. */
  name?: string;
  /** The page's title: its name, or with `name` the sentence that heads it. Left out with `name`, the sentence is still to come. */
  title?: ReactNode;
  /** The way back to the list a detail page belongs to, shown in the phone's top bar. */
  back?: { href: string; label: string };
  /** The short name the phone's top bar carries: a record's ID, or the name. Defaults to `name ?? title`. */
  short?: ReactNode;
  /** The state shown beside the workspace in the phone's top bar, in place of the freshness stamp. */
  status?: ReactNode;
  /** The page's one main action. On a phone it floats above the bar's right end; on desktop it stands after `actions`. */
  primary?: ReactNode;
  /** The sentence speaks for the name — it opens with it — so the name is not announced beside it (`PageTitle`). Only
   *  needed when the sentence reads data and cannot be compared with the name until it has arrived. */
  speaksName?: boolean;
  /** One sentence under the title: what this page answers. */
  description?: ReactNode;
  /** The kicker above the title (`t-kicker`): where this page sits ("ZZ Meridian · Production", or the parent record). */
  kicker?: ReactNode;
  /** Quiet status beside the actions: the freshness stamp. */
  meta?: ReactNode;
  actions?: ReactNode;
  /** A band under the masthead: tabs or filters that govern the whole page. */
  toolbar?: ReactNode;
  width?: PageWidth;
  /** Whether the phone's top line names the workspace the address belongs to. A page that belongs to no address turns it off. */
  named?: boolean;
  children: ReactNode;
}) {
  const { tools } = useContext(ShellCtx);
  const { online, updateReady } = useConnection();
  const head = useRef<HTMLHeadingElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const el = head.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting), { rootMargin: '-56px 0px 0px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // The freshness stamp and the page's controls are one cluster. On a phone the stamp moves to the top bar's status
  // line and the primary floats above the bar, so what remains of the cluster is the secondary actions, kept together
  // on one row; when no secondary action stands there, the cluster leaves no room in the masthead.
  // A desktop page without a freshness stamp still shows a connection state (offline or a waiting update) where the
  // stamp would stand; online with neither, the place stays empty.
  const stamped = Boolean(meta) || !online || updateReady;
  const beside = stamped || actions || primary ? (
    <div className={cn('flex flex-wrap items-center gap-2.5', actions ? 'max-lg:w-full max-lg:flex-nowrap max-lg:justify-between' : 'max-lg:contents')}>
      {stamped ? <div className="mr-1.5 text-xs text-ink-3 max-lg:hidden"><StatusLine meta={meta} /></div> : null}
      {actions}
      {primary ? (
        <div className="max-lg:pointer-events-none max-lg:fixed max-lg:inset-x-0 max-lg:bottom-[calc(5.75rem+max(0px,var(--safe-bottom,0px)-24px))] max-lg:z-(--layer-sticky) max-lg:flex max-lg:justify-end max-lg:px-(--gutter)">
          <div className="pointer-events-auto max-lg:rounded-full max-lg:shadow-overlay max-lg:[&_button]:h-13 max-lg:[&_button]:rounded-full max-lg:[&_button]:px-5">{primary}</div>
        </div>
      ) : null}
    </div>
  ) : null;
  return (
    <div
      data-scroll-region
      className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain [scrollbar-gutter:stable] scroll-pt-[calc(4rem+var(--safe-top,0px))] scroll-pb-[calc(8rem+var(--safe-bottom,0px))]"
    >
      {/* `scroll-pt` keeps a control focused far down the page from landing under the 56px stuck masthead (and the notch);
          the bottom padding keeps a field focused above the bar and the floating primary, even with the keyboard open. */}
      <div
        data-stuck={stuck || undefined}
        className="sticky top-0 z-(--layer-sticky) border-b border-transparent pt-[var(--safe-top,0px)] transition-[background-color,border-color,backdrop-filter] duration-(--dur-enter) data-stuck:border-line data-stuck:bg-ground/72 data-stuck:backdrop-blur-xl data-stuck:backdrop-saturate-150"
      >
        {/* The top bar keeps the canvas width on every page, so the tools never move; only the content narrows. It is a
            container: the tools fold by the bar's own width, which the assistant's column narrows as much as a phone does. */}
        <div className={cn('@container safe-x mx-auto flex h-14 w-full items-center gap-3', WIDTH.data)}>
          {back ? (
            <Link href={back.href} aria-label={`Back to ${back.label}`} className="hit -ml-2 grid size-9 shrink-0 place-items-center rounded-md text-ink-2 lg:hidden">
              <ChevronLeft className="size-5" strokeWidth={1.75} />
            </Link>
          ) : null}
          <div className="min-w-0 flex-1 lg:hidden">
            <p aria-hidden className="truncate text-md leading-tight font-semibold tracking-[-0.01em]">{short ?? name ?? title}</p>
            <div className="mt-0.5 flex h-4 items-center text-xs text-ink-3"><StatusLine meta={meta} status={status} where={named} /></div>
          </div>
          <p aria-hidden className={cn('min-w-0 truncate text-sm font-semibold transition-[opacity,transform] duration-(--dur-enter) ease-out max-lg:hidden', stuck ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0')}>
            {name ?? title}
          </p>
          <div className="ml-auto flex items-center gap-1.5">{tools}</div>
        </div>
      </div>
      <header id="content" tabIndex={-1} className={cn('safe-x mx-auto w-full pt-2 pb-4 outline-none lg:pt-6 lg:pb-10', WIDTH[width])}>
        {name === undefined ? (
          <div className="flex flex-wrap items-end gap-x-8 gap-y-3 lg:gap-y-5">
            <div className="min-w-0 flex-1 basis-[28rem]">
              {kicker ? <div className="t-kicker mb-4 max-lg:hidden">{kicker}</div> : null}
              <div className="max-lg:sr-only"><PageTitle ref={head} title={title} /></div>
              {description ? (back ? <div className="t-lead max-w-[60ch] max-lg:text-sm">{description}</div> : <Lead>{description}</Lead>) : null}
            </div>
            {beside}
          </div>
        ) : (
          <>
            {/* A sentence's heading has a row to itself, the masthead's whole width. The room its block keeps is read
                from its width, and beside the meta and the actions that width changed when they arrived: a loading
                state has none, so the block kept two lines while the page loaded and three once it had, and
                everything under it dropped. Now its width follows the viewport, the rail and the assistant alone. */}
            <div>
              {kicker ? <div className="t-kicker mb-4 max-lg:hidden">{kicker}</div> : null}
              <PageTitle ref={head} name={name} title={title} speaksName={speaksName} />
            </div>
            {/* The description grows, so the meta and the actions end the row on its last line; with no description
                nothing is left to grow in its place, and they stand at the row's start. */}
            {description || beside ? (
              <div className={cn('flex flex-wrap items-end gap-x-8 gap-y-3 lg:gap-y-5', description ? 'mt-1 lg:mt-3' : 'mt-5')}>
                {description ? <div className="min-w-0 flex-1 basis-[28rem]">{back ? <div className="t-lead max-w-[60ch] max-lg:text-sm">{description}</div> : <Lead>{description}</Lead>}</div> : null}
                {beside}
              </div>
            ) : null}
          </>
        )}
        {toolbar ? <div className="mt-8">{toolbar}</div> : null}
      </header>
      <div data-page-width={width} className={cn('safe-x mx-auto w-full pb-16 max-lg:pb-[calc(8rem+var(--safe-bottom,0px))]', WIDTH[width])}>{children}</div>
    </div>
  );
}

/**
 * The page's one sentence: a line on a phone that opens to the whole of it, and the whole of it on wider screens.
 */
function Lead({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <div className="t-lead max-w-[60ch] max-lg:hidden">{children}</div>
      <div className="relative max-w-[60ch] lg:hidden">
        {/* The sentence stays outside the button, so a screen reader reads it whole; the button covers the whole row
            and only opens and folds it. The sentence sits above the button without catching presses itself, so a link
            or control inside it stays pressable. Folded, the cut sentence and the chevron share one 44px row. */}
        <div
          id={id}
          className={cn(
            't-lead relative z-10 w-full py-2.5 pr-6 text-sm leading-6 text-ink-2 pointer-events-none [&_span]:!min-h-0 [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_input]:pointer-events-auto [&_select]:pointer-events-auto [&_textarea]:pointer-events-auto [&_label]:pointer-events-auto [&_summary]:pointer-events-auto [&_[role=button]]:pointer-events-auto',
            open ? '' : 'h-11 overflow-hidden whitespace-nowrap text-ellipsis [&_span]:block [&_span]:truncate',
          )}
        >
          {children}
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          aria-label={open ? 'Show one line' : 'Show the whole summary'}
          onClick={() => setOpen((o) => !o)}
          className="absolute inset-0 z-0 flex min-h-11 w-full items-start justify-end rounded-md pt-2.5 text-ink-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ChevronDown className={cn('mt-1 size-4 shrink-0 transition-transform duration-(--dur-hover)', open && 'rotate-180')} strokeWidth={1.75} />
        </button>
      </div>
    </>
  );
}

/**
 * The workspace an address belongs to, named as the configuration names it: the one workspace's product name when there
 * is a single workspace, the matching workspace's label when there are several, and nothing for an address no entry
 * owns (the status line falls back to the product name). A product that declares no workspaces names its product.
 */
type NamedWorkspaces = Record<string, { label: string }>;
function workspaceLabel(path: string): string | undefined {
  const spaces = (appConfig as { workspaces?: NamedWorkspaces }).workspaces;
  if (!spaces) return undefined;
  if (Object.keys(spaces).length === 1) return appConfig.app.workspace;
  const clean = path.length > 1 ? path.replace(/\/+$/, '') : path;
  // A project's own config types `nav` by its own NavItem, which may omit contract fields such as `workspace?`:
  // read it through the contract type so this compiles against any project's app.config.
  const owned = ((appConfig.nav ?? []) as readonly NavGroup[]).flatMap((g) => g.items).filter((i) => i.workspace);
  let best: (typeof owned)[number] | undefined;
  for (const it of owned) {
    const under = it.href === '/' ? clean === '/' : clean === it.href || clean.startsWith(`${it.href}/`);
    if (under && (best === undefined || it.href.length > best.href.length)) best = it;
  }
  return best?.workspace ? spaces[best.workspace]?.label : undefined;
}

/**
 * The top line's status: the workspace and what is under it on a phone ("Business · Updated 4 min ago"), or the quiet
 * stamp on a desktop where the freshness stands today. Offline and a waiting update take its place in both surfaces;
 * the update is a press that applies it. The workspace label follows the address, which is request data on a route with
 * a parameter: the line waits for it behind its own boundary, keeping the same room.
 */
function StatusLine({ meta, status, where = false }: { meta?: ReactNode; status?: ReactNode; where?: boolean }) {
  return (
    <Suspense fallback={<StatusLineText meta={meta} status={status} where={where} />}>
      <StatusLineInView meta={meta} status={status} where={where} />
    </Suspense>
  );
}

function StatusLineInView({ meta, status, where = false }: { meta?: ReactNode; status?: ReactNode; where?: boolean }) {
  const path = usePathname();
  return <StatusLineText meta={meta} status={status} where={where} label={where ? workspaceLabel(path) : undefined} />;
}

function StatusLineText({ meta, status, where = false, label }: { meta?: ReactNode; status?: ReactNode; where?: boolean; label?: string }) {
  const { online, showing, updateReady, update } = useConnection();
  if (!online) {
    return (
      <span role="status" className="flex min-w-0 items-center gap-1.5 truncate text-ink-2">
        <span aria-hidden className="size-2 shrink-0 rounded-full border border-ink-3" />
        <span className="truncate">{showing ? `Offline · ${formatShowing(showing, new Date())}` : 'Offline'}</span>
      </span>
    );
  }
  const line = status ?? meta;
  if (updateReady) {
    return (
      <span className="flex min-w-0 items-center gap-1.5 truncate">
        {label ? <><span className="shrink-0 font-medium text-ink-2">{label}</span><span aria-hidden>·</span></> : null}
        <button type="button" onClick={() => update()} className="-my-3.5 shrink-0 py-3.5 font-medium whitespace-nowrap text-accent-ink hover:underline">Update ready</button>
      </span>
    );
  }
  if (!where) return <>{line ?? appConfig.app.workspace}</>;
  if (!label) return <>{line ?? appConfig.app.workspace}</>;
  return (
    <span className="flex min-w-0 items-center gap-1.5 truncate">
      <span className="shrink-0 font-medium text-ink-2">{label}</span>
      {line ? <><span aria-hidden className="shrink-0">·</span><span className="truncate">{line}</span></> : null}
    </span>
  );
}

/** A page body: rows, top to bottom, one gap apart, arriving in reading order. */
export function Stack({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('arrive flex min-w-0 flex-col gap-(--stack-gap)', className)} {...rest} />;
}

const SPLIT = {
  full: '',
  '1/2': 'lg:grid-cols-2',
  '2/3': 'lg:grid-cols-3 lg:[&>*:first-child]:col-span-2',
  '1/3': 'lg:grid-cols-3 lg:[&>*:last-child]:col-span-2',
} as const;
/*
 * A row of tiles counts its columns from its own width and never leaves a hole: one tile spans the row, two are two
 * across, three are two with the last spanning until 48rem then three, four are two until 62rem then four. Five or more
 * run in rows of two, then three from 48rem, and base.css spans the last tile over what its row leaves.
 */
const TILES = {
  1: '',
  2: 'grid-cols-2',
  3: 'grid-cols-2 @max-[48rem]:[&>:last-child]:col-span-2 @min-[48rem]:grid-cols-3',
  4: 'grid-cols-2 @min-[62rem]:grid-cols-4',
  5: 'grid-cols-2 @min-[34rem]:grid-cols-2 @min-[48rem]:grid-cols-3',
} as const;
export type Split = keyof typeof SPLIT | 'tiles';

/** One row of cards. Cards in a row are the same height; every card is a direct child. */
export function Row({ split = 'full', className, ...rest }: HTMLAttributes<HTMLDivElement> & { split?: Split }) {
  if (split === 'tiles') {
    const n = Children.toArray(rest.children).length;
    return (
      <div className="@container min-w-0">
        {/* One instrument, not a row of equal cards: the tiles share one card's edge and fill (base.css `[data-split='tiles']`). */}
        <div data-split="tiles" className={cn('grid min-w-0 grid-cols-1 overflow-hidden rounded-lg border border-line bg-surface shadow-card *:min-w-0', TILES[Math.min(n, 5) as keyof typeof TILES], className)} {...rest} />
      </div>
    );
  }
  return <div data-split={split} className={cn('grid min-w-0 grid-cols-1 gap-(--stack-gap) *:min-w-0', SPLIT[split], className)} {...rest} />;
}
