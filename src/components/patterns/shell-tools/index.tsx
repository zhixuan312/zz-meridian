'use client';

import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Bell, Search } from 'lucide-react';
import { slug } from '@/app.config';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelative } from '@/lib/format-date';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { StatusDot, TONE_WORD } from '@/components/ui/status-dot';
import { openCommand, usePaletteKey } from '@/components/patterns/command-palette/open';

/** One thing that needs a person: what happened, where to act on it, and whether they have seen it. */
export type Alert = {
  id: string;
  title: string;
  detail?: string;
  at: string;
  href: string;
  tone: 'critical' | 'warning' | 'positive' | 'neutral';
  unread?: boolean;
  /**
   * What kind of thing this alert is, in a short label: "Incidents", "Verifications". Alerts that share one are drawn
   * under one heading with their own unread count, in the order the kinds first appear, so a failing check never reads
   * with the weight of an incident (#123). An alert with no `group` is listed as it always was.
   */
  group?: string;
};


/** Under 1024px the alerts open as a sheet from the foot; a media query cannot be read from CSS, so the bell asks here. */
const PHONE = '(max-width: 1023px)';
function subscribePhone(onChange: () => void) {
  const mq = matchMedia(PHONE);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

/** The alerts this tab has opened, kept for the session so a reload does not bring them back as new. */
const READ_KEY = `${slug}.alerts-read`;
const readIds = (): string[] => {
  try { const ids: unknown = JSON.parse(sessionStorage.getItem(READ_KEY) ?? '[]'); return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []; } catch { return []; }
};

/**
 * The global tools of every console page: search and commands (⌘K), and alerts. Under a finger they stand in the top
 * bar, which stays put while the page scrolls. Under a pointer there is no top bar: the side bar draws Search as a row
 * under the product's sign (`SearchRow`) and the alerts beside the person at its foot (`rail`). Alerts open a panel; each
 * alert links to where it is handled.
 */
export function ShellTools({ alerts = [], now, rail }: { alerts?: Alert[]; /** The data's clock, for "36 min ago". */ now: Date; /** The side bar's form: the alerts alone, as a quiet square beside the person. */ rail?: boolean }) {
  const [read, setRead] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState(false);
  // Read after hydration: the server render has no session storage.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- session storage is an external store read once on mount.
  useEffect(() => setRead(new Set(readIds())), []);
  const keep = (next: Set<string>) => {
    setRead(next);
    try { sessionStorage.setItem(READ_KEY, JSON.stringify([...next])); } catch {}
  };
  const unread = alerts.filter((a) => a.unread && !read.has(a.id)).length;
  const name = unread ? `Alerts, ${unread} new` : 'Alerts';
  const markAll = () => keep(new Set([...read, ...alerts.map((a) => a.id)]));
  const paletteKey = usePaletteKey();
  const phone = useSyncExternalStore(subscribePhone, () => matchMedia(PHONE).matches, () => false);
  const bell = (
    <button
      type="button"
      aria-label={name}
      title={name}
      data-rail-alerts={rail ? '' : undefined}
      className={cn(
        'press hit relative grid place-items-center',
        rail
          ? 'size-8 shrink-0 rounded-md text-ink-3 hover:bg-fill-hover hover:text-ink data-[state=open]:bg-fill-active data-[state=open]:text-ink'
          : 'size-9 rounded-full border border-line-strong bg-surface/60 text-ink-2 shadow-control backdrop-blur-md hover:text-ink data-[state=open]:text-ink',
      )}
    >
      <Bell className="size-4" strokeWidth={1.75} />
      {/* The bell's count is the one badge: white on the pigment with a ring of the ground's colour, and 99+ past 99
          (the family's rule 138). No alert unread draws no number. */}
      {unread ? <span aria-hidden className={cn('t-num absolute grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-2xs leading-none font-semibold text-on-accent ring-2', rail ? '-top-0.5 -right-0.5 ring-frame' : '-top-1 -right-1 ring-ground')}>{unread > 99 ? '99+' : unread}</span> : null}
    </button>
  );
  const onOpen = (id: string) => { keep(new Set(read).add(id)); setOpen(false); };
  return (
    <>
      {rail ? null : (
        <button
          type="button"
          onClick={openCommand}
          className="press hit flex h-9 items-center gap-2.5 rounded-full border border-line-strong bg-surface/60 pr-1.5 pl-3 text-sm text-ink-3 shadow-control backdrop-blur-md transition-[color,background-color,border-color,transform] hover:border-line-control/40 hover:text-ink-2 max-lg:hidden @max-[40rem]:w-9 @max-[40rem]:justify-center @max-[40rem]:px-0"
        >
          <Search className="size-4" strokeWidth={1.75} />
          {/* Below 40rem the word is only its own name: `sr-only`, never `hidden`, so the icon-only button is still announced (#83). */}
          <span className="w-36 text-left @max-[48rem]:w-20 @max-[40rem]:sr-only">Search</span>
          <Kbd className="keyboard-only @max-[40rem]:hidden">{paletteKey}</Kbd>
        </button>
      )}
      {phone && !rail ? (
        // On a phone the inbox is a sheet from the foot, its one verb in its head: a popover hung from the bell was cut
        // at the screen's middle and scrolled inside itself.
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>{bell}</DialogTrigger>
          <DialogContent
            title="Alerts"
            description={unread ? `${unread} new` : undefined}
            action={unread ? <button type="button" onClick={markAll} className="hit mt-1 shrink-0 rounded-xs text-sm font-medium text-accent-ink">Mark all read</button> : undefined}
          >
            <AlertsPanel bare alerts={alerts} now={now} read={read} onOpen={onOpen} />
          </DialogContent>
        </Dialog>
      ) : (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>{bell}</PopoverTrigger>
          <PopoverContent side={rail ? 'top' : undefined} align="end" className="w-88 p-0" aria-label="Alerts">
            <AlertsPanel alerts={alerts} now={now} read={read} onOpen={onOpen} onMarkAll={markAll} />
          </PopoverContent>
        </Popover>
      )}
    </>
  );
}

/**
 * Search in the side bar: a row as tall and as wide as a place, its shortcut written at its end. It opens the command
 * bar, which ⌘K opens anywhere; the side bar draws no field.
 */
export function SearchRow() {
  const paletteKey = usePaletteKey();
  return (
    <button
      type="button"
      onClick={openCommand}
      data-rail-row
      className="press flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm text-ink-2 transition-[color,background-color,border-color,transform] duration-(--dur-hover) hover:bg-fill-hover hover:text-ink"
    >
      <Search className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
      <span title="Search" className="min-w-0 flex-1 truncate">Search</span>
      <Kbd className="keyboard-only">{paletteKey}</Kbd>
    </button>
  );
}

/** The alerts panel's body, as drawn in the popover; exported so a preview draws exactly what the bell opens. */
export function AlertsPanel({ alerts, now, read = new Set(), onOpen, onMarkAll, bare }: { alerts: Alert[]; now: Date; read?: Set<string>; onOpen?: (id: string) => void; onMarkAll?: () => void; /** The list alone, for a sheet that draws the head and scrolls its own body. */ bare?: boolean }) {
  const unread = alerts.filter((a) => a.unread && !read.has(a.id)).length;
  // The alerts under the heading of their kind, the kinds in the order they first appear. An alert with no kind stands
  // first, under no heading, as the alert of no particular sort always did.
  const grouped: [string | null, Alert[]][] = [];
  for (const a of alerts) {
    const name = a.group ?? null;
    const at = grouped.findIndex(([n]) => n === name);
    if (at < 0) grouped.push([name, [a]]);
    else grouped[at][1].push(a);
  }
  return (
    <>
      {/* The head wraps: in a narrow card the count and "Mark all read" drop under the title instead of running past it. */}
      <div className={cn('flex flex-wrap items-center gap-3 border-b border-line px-4 py-3', bare && 'hidden')}>
        <p className="text-sm font-semibold">Alerts</p>
        {unread ? <span className="t-caption">{unread} new</span> : null}
        {unread && onMarkAll ? (
          <button type="button" onClick={onMarkAll} className="hit ml-auto rounded-xs text-xs font-medium text-accent-ink hover:text-ink">
            Mark all read
          </button>
        ) : null}
      </div>
      {alerts.length ? (
        <div className={bare ? '-mx-2.5' : 'max-h-96 overflow-y-auto p-1.5'}>
          {grouped.map(([name, items]) => {
            // One heading per kind, in the order the kinds first appear, each with its own unread count. The kinds are the
            // point: interleaved by time, a failing check read with the same weight as an incident (#123).
            const fresh = items.filter((a) => a.unread && !read.has(a.id)).length;
            return (
              <section key={name ?? ''} data-alert-group={name ?? undefined} aria-label={name ?? undefined} className="not-first:mt-1">
                {name ? (
                  <p className="flex items-center gap-2 px-2.5 pt-2 pb-1 text-2xs font-semibold tracking-wide text-ink-3 uppercase">
                    {name}
                    {fresh ? <span className="t-num normal-case tracking-normal text-warning-ink">{fresh} new</span> : null}
                  </p>
                ) : null}
                <ul>
                  {items.map((a) => {
                    const isNew = a.unread && !read.has(a.id);
                    return (
                      <li key={a.id}>
                        <Link href={a.href} onClick={() => onOpen?.(a.id)} className="grid grid-cols-[14px_minmax(0,1fr)] gap-x-3 rounded-md px-2.5 py-2.5 hover:bg-fill-hover">
                          <span className="mt-1.5 grid size-3.5 place-items-center"><StatusDot tone={a.tone} label={TONE_WORD[a.tone]} live={isNew && a.tone !== 'neutral'} /></span>
                          <span className="min-w-0">
                            <span className={cn('block text-sm', isNew ? 'font-medium text-ink' : 'text-ink-2')}>{a.title}</span>
                            {a.detail ? <span className="t-caption mt-0.5 block">{a.detail}</span> : null}
                            <time dateTime={a.at} title={formatDateTime(a.at)} className="t-caption t-num mt-1 block">{formatRelative(a.at, now)}</time>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <p className="px-4 py-8 text-center text-sm text-ink-3">Nothing needs you right now.</p>
      )}
    </>
  );
}
