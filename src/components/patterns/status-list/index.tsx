'use client';

import { cn } from '@/lib/cn';
import { runOf } from '@/lib/facts';
import { formatDuration, plural } from '@/lib/format';
import { StatusDot } from '@/components/ui/status-dot';
import type { Tone } from '@/components/ui/badge';
import { UptimeBars } from '@/components/charts/uptime-bars';
import { summarise, NEUTRAL_NOUN, type Noun } from '@/logic/summarise';

const STATE: Record<ServiceStatus, { tone: Tone; word: string; ink: string }> = {
  operational: { tone: 'positive', word: 'Operational', ink: 'text-positive-ink' },
  degraded: { tone: 'warning', word: 'Degraded', ink: 'text-warning-ink' },
  outage: { tone: 'critical', word: 'Down', ink: 'text-critical-ink' },
};
/** What a row says of its run when its last day is not an operational one: there is no run to count. */
/** The order a cut list keeps its services in. */
const WORST_FIRST: Record<ServiceStatus, number> = { outage: 0, degraded: 1, operational: 2 };
const TODAY: Record<Exclude<ServiceStatus, 'operational'>, string> = { degraded: 'Degraded today', outage: 'Down today' };


export type ServiceStatus = 'operational' | 'degraded' | 'outage';
/** A service: what it is, its state now, its uptime and latency, and one state per day, oldest first. */
export type Service = { name: string; description: string; status: ServiceStatus; uptime: number; latency: number; days: ServiceStatus[] };
/**
 * What every row repeats, written once on the list: the row's grid, its hairline, and where its three parts sit (the
 * name, the bars, the state) on a wide card and on a narrow one. Literal strings, so Tailwind finds them.
 */
const ROWS = [
  '[&>li]:grid [&>li]:grid-cols-[minmax(0,1fr)_auto] [&>li]:gap-x-6 [&>li]:gap-y-3 [&>li]:border-b [&>li]:border-line [&>li]:px-(--card-pad) [&>li]:py-4 [&>li:last-child]:border-0 @2xl:[&>li]:grid-cols-[minmax(12rem,15rem)_minmax(0,1fr)_calc(5.5rem+16px*(1-var(--tag-quiet)))]',
  '[&>li>div:nth-child(2)]:col-span-2 [&>li>div:nth-child(2)]:row-start-2 [&>li>div:nth-child(2)]:min-w-0 @2xl:[&>li>div:nth-child(2)]:col-span-1 @2xl:[&>li>div:nth-child(2)]:row-start-auto',
  '[&>li>div:nth-child(3)]:col-start-2 [&>li>div:nth-child(3)]:row-start-1 [&>li>div:nth-child(3)]:text-right @2xl:[&>li>div:nth-child(3)]:col-start-auto @2xl:[&>li>div:nth-child(3)]:row-start-auto',
].join(' ');

/**
 * How long a service has run: the operational days that end today, counted from the days its strip draws, so the
 * figure and the marks above it are the same days. Today is the strip's last day, whatever `status` says of this
 * minute. A run that goes back to the earliest day kept is at least that long and is never called the longest; a
 * service with no days says nothing.
 */
function Run({ days }: { days: ServiceStatus[] }) {
  const today = days.at(-1);
  if (today === undefined) return null;
  if (today !== 'operational') return <p data-run className="t-caption mt-2"><span className="font-medium text-ink-2">{TODAY[today]}</span></p>;
  const { length, reachesStart, longest } = runOf(days, 'operational');
  return (
    <p data-run className="t-caption mt-2 text-pretty">
      Operational for <span className="t-num font-medium text-ink-2">{reachesStart ? 'at least ' : null}{length} {plural(length, 'day')}</span>
      {longest && !reachesStart ? <> · its longest in {days.length}</> : null}
    </p>
  );
}

/**
 * Every service and how it is right now: a dot and a word for its state, its latency, and ninety days of history as
 * uptime bars. The summary line on top says the worst state in words. On a wide card the bars sit beside each service;
 * on a narrow one (a phone, an embed) they drop underneath, every day still shown. With `run`, each row says under its
 * bars how long the service has been operational.
 */
export function StatusList({
  services,
  end,
  summary = true,
  descriptions = true,
  noun = NEUTRAL_NOUN,
  measure,
  metric = (svc) => `p95 ${formatDuration(svc.latency)}`,
  run = false,
  compact = false,
  limit,
  className,
}: {
  /** Draw this many rows at most, the worst first, and count the rest in one line: an agent's card draws four (the family's rule 174). The summary still counts every one. */
  limit?: number;
  /** One line a service, for a card that lists every service beside another card: the strip alone, the share and the figure at the row's end. */
  compact?: boolean;
  services: Service[];
  /** The last day of the history: today. */
  end: Date;
  /** Show the summary line above the rows. */
  summary?: boolean;
  /** Show each service's one-line description (off in an inline embed). */
  descriptions?: boolean;
  /** What the rows are, for the summary and the count: items by default; services, sites, branches, warehouses. */
  noun?: Noun;
  /** The word after each row's percentage; see Uptime bars. */
  measure?: string;
  /** The figure under each row's state word; p95 latency by default. */
  metric?: (svc: Service) => string;
  /** Say under each row's bars how long the service has run: "Operational for 69 days · its longest in 90". */
  run?: boolean;
  className?: string;
}) {
  const s = summarise(services, noun);
  const head = STATE[s.status];
  // The worst first where the list is cut, so what is left out is what needs no look: a service that is down, then a
  // degraded one, then the rest, each kind in the order given.
  const drawn = limit === undefined ? services : [...services].sort((x, y) => WORST_FIRST[x.status] - WORST_FIRST[y.status]).slice(0, limit);
  const rest = services.slice().filter((svc) => !drawn.includes(svc));
  return (
    <div className={cn('@container min-w-0', className)}>
      {summary ? (
        <div role="status" className="flex items-center gap-3 border-b border-line px-(--card-pad) py-4">
          <StatusDot tone={head.tone} live={s.status !== 'operational'} className="size-2.5" />
          <p className={cn('text-md font-card tracking-[calc(-0.012em+var(--track-title))]', s.status === 'operational' ? 'text-ink' : head.ink)}>{s.text}</p>
          <p className="t-caption ml-auto hidden @md:block">{services.length} {plural(services.length, noun.one, noun.other)}</p>
        </div>
      ) : null}
      {/* A compact row's parts are centred on one another: its name is always one line. With descriptions a row starts at
          its top, so the state stands on the name's line however many lines the description takes. */}
      <ul className={cn(ROWS, compact ? '[&>li]:items-center [&>li]:!py-3.5 @2xl:[&>li]:!grid-cols-[minmax(9rem,12rem)_minmax(0,1fr)_9rem]' : '[&>li]:items-start')}>
        {drawn.map((svc) => {
          const st = STATE[svc.status];
          return (
            <li key={svc.name}>
              <div className="min-w-0">
                <p className="flex items-center gap-2.5">
                  {/* Colour marks only what is not normal, so an operational service's dot is the neutral one. */}
                  <StatusDot tone={svc.status === 'operational' ? 'neutral' : st.tone} live={svc.status !== 'operational'} className="tag-dot" />
                  <span title={svc.name} className="truncate text-sm font-medium">{svc.name}</span>
                </p>
                {descriptions && !compact ? <p className="t-caption mt-1 pl-[calc(18px*var(--tag-quiet))] text-pretty">{svc.description}</p> : null}
              </div>
              <div>
                <UptimeBars days={svc.days} uptime={svc.uptime} end={end} bare={compact} label={`${svc.name}, last ${svc.days.length === 1 ? 'day' : `${svc.days.length} days`}`} measure={measure} />
                {run && !compact ? <Run days={svc.days} /> : null}
              </div>
              <div>
                <p className={cn('text-xs font-medium', svc.status === 'operational' ? 'font-regular text-ink-2' : st.ink)}><span data-tone={st.tone} className="tag-word">{st.word}</span></p>
                <p className={cn('t-num t-caption mt-0.5', compact && 'whitespace-nowrap')}>{compact ? `${(svc.uptime * 100).toFixed(svc.uptime >= 0.9999 ? 3 : 2)}% · ${metric(svc)}` : metric(svc)}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {rest.length ? (
        <p data-rest className="t-caption border-t border-line px-(--card-pad) py-3">
          {rest.length} more{rest.every((svc) => svc.status === 'operational') ? ', operational' : ''}
        </p>
      ) : null}
    </div>
  );
}
