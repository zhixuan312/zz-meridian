/**
 * What Now states, worked out on the server from what its read could read: the title and each part's figures, lines and
 * points (`NowData`). Pure: it is handed rows and returns figures, so the read in `src/logic/tools.ts` and a test build
 * Now the same way, and no row reaches the browser.
 *
 * A read that failed is handed as null: its part is null, `unread` names it, and the rest stands. The day in progress
 * is counted in nothing.
 */
import { facts as rules } from '@/app.config';
import type { ActivityEvent } from '@/components/patterns/activity-feed';
import type { Incident } from '@/components/patterns/incident-card';
import type { Service } from '@/components/patterns/status-list';
import type { ReleaseRow } from '@/data/engineering';
import type { ComputeRow, DailyPoint, Endpoint, Model, UsageRow } from '@/data/sample';
import type { TicketRow } from '@/data/tickets';
import { steady } from '@/logic/service-facts';
import { formatDuration } from '@/lib/format';
import { dayOf, formatDate, shiftDay } from '@/lib/format-date';
import { nowHead, type NowData, type NowModel, type NowTicket } from './now-context';
import { releaseFigures, releaseMoment, stageOf, unresolvedText } from './releases-context';
import { ticketsAddress } from './tickets-context';

/** The days a strip of the band shows, the window the models' figures count and the tickets Work lists. */
const STRIP_DAYS = 360;
const WINDOW_DAYS = 30;
const WORK_SHOWN = 7;

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
/** The lower of the two middle values, as a period's median day is chosen (`totalsOf` in `src/lib/totals.ts`): always a value that was recorded. */
const lowerMedian = (xs: readonly number[]) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)];
const SEVERITY = { major: 0, minor: 1 } as const;

/** What Now's read could read, each null when its read failed. `reader` is who is reading, by the id their tickets are assigned with. */
export type NowReads = {
  services: Service[] | null;
  /** Every incident, newest first, each with its ticket where it could be read. */
  incidents: Incident[] | null;
  releases: ReleaseRow[] | null;
  /** Every complete day kept, oldest first. */
  history: DailyPoint[] | null;
  usage: UsageRow[] | null;
  models: Model[] | null;
  compute: ComputeRow[] | null;
  endpoints: Endpoint[] | null;
  tickets: TicketRow[] | null;
  activity: ActivityEvent[] | null;
  reader: string;
  updatedAt: string;
  now: string;
};

/** Work's order: high priority first, then what nobody owns, then the rest, the newest opened first inside each. */
const workRank = (t: TicketRow) => (t.priority === 'high' ? 0 : !t.assignee ? 1 : 2);

/** Now's data from what its read could read. */
export function nowData(r: NowReads): NowData {
  const unread: string[] = [];
  const read = <T>(value: T | null, name: string): value is T => {
    if (value === null) unread.push(name);
    return value !== null;
  };
  const today = dayOf(r.now);
  // The month: the 30 complete days that end yesterday, by their dates.
  const from = shiftDay(today, -WINDOW_DAYS);

  const services = read(r.services, 'the services') ? r.services : [];
  const incidentsRead = read(r.incidents, 'the incidents');
  const all = incidentsRead ? r.incidents! : [];
  const resolved = all.filter((i) => i.state === 'resolved' && i.resolved).sort((a, b) => (a.resolved! < b.resolved! ? 1 : -1));
  const latest = resolved[0] ?? null;
  const releases = read(r.releases, 'the releases') ? r.releases : null;
  const history = read(r.history, 'the days') ? r.history : null;
  const held = history?.length ? steady(history, rules.band) : null;

  // The most severe first, then the newest: the order the page and the context state the open incidents in.
  const open = all.filter((i) => i.state !== 'resolved').sort((a, b) => SEVERITY[a.severity] - SEVERITY[b.severity] || (a.started < b.started ? 1 : -1));

  let band: NowData['band'] = null;
  if (history?.length && held) {
    const shown = history.slice(-STRIP_DAYS);
    const out = new Set(held.outside);
    band = {
      days: shown.map((d) => (out.has(d.date) ? 'degraded' : 'operational')),
      // Whole milliseconds: 360 of them cross to the browser, and the chart reads no finer.
      p95: shown.map((d) => Math.round(d.p95)),
      end: shown.at(-1)!.date, inside: held.inside, of: held.of,
    };
  }

  let models: NowData['models'] = null;
  // A model's figures need its rows and its label: either read failing leaves the part unread, and each that failed is named.
  const usage = read(r.usage, 'the usage') ? r.usage : null;
  if (read(r.models, 'the models') && usage) {
    // A quiet day still belongs to the month: gaps must not pull older measurements into a current figure.
    const inWindow = usage.filter((u) => u.date >= from && u.date < today);
    models = r.models.map((m): NowModel => {
      const days = inWindow.filter((u) => u.model === m.id);
      const requests = sum(days.map((d) => d.requests)), errors = sum(days.map((d) => d.errors));
      const ttft = days.flatMap((d) => (d.ttft === null ? [] : [d.ttft]));
      // A model with no row in the window answered nothing: its requests are none. Its p95 and its error share were
      // never measured, and 0ms and 0.00% are claims nobody took — the same zero-for-missing the request log had.
      return { id: m.id, label: m.label, serves: m.serves, requests, p95: days.length ? lowerMedian(days.map((d) => d.p95)) : null, ttft: ttft.length ? lowerMedian(ttft) : null, errors, errorRate: requests ? errors / requests : null };
    }).sort((a, b) => b.requests - a.requests);
  }

  // Read, and holding no day before today, the compute is null and not unread: the part says none is recorded yet.
  let compute: NowData['compute'] = null;
  if (read(r.compute, 'the compute')) {
    const day = r.compute.map((c) => c.date).filter((d) => d < today).sort().at(-1);
    if (day) {
      const regions = r.compute.filter((c) => c.date === day).map((c) => ({ region: c.region, gpus: c.gpus, used: c.used, share: c.gpus ? c.used / (c.gpus * 24) : 0 })).sort((a, b) => b.share - a.share);
      compute = { day, regions, fullest: regions[0]?.region ?? null };
    }
  }

  let shipping: NowData['shipping'] = null;
  if (releases) {
    const waiting = releases.filter((x) => stageOf(x) !== 'released').sort((a, b) => (releaseMoment(a) < releaseMoment(b) ? 1 : -1));
    shipping = {
      testing: waiting.filter((x) => stageOf(x) === 'testing').map((x) => ({ id: x.id, version: x.version, service: x.service, holds: x.verification.unresolved.map(unresolvedText) })),
      ready: waiting.filter((x) => stageOf(x) === 'ready').map((x) => ({ id: x.id, version: x.version, service: x.service })),
      live: releaseFigures(releases).live.map((x) => ({ service: x.service, environment: x.environment, version: x.version })),
      checks: { passed: sum(waiting.map((x) => x.verification.passed)), required: sum(waiting.map((x) => x.verification.required)) },
    };
  }

  const tickets = read(r.tickets, 'the tickets') ? r.tickets : null;
  let work: NowData['work'] = null;
  if (tickets) {
    const inPlay = tickets.filter((t) => t.state !== 'closed').sort((a, b) => workRank(a) - workRank(b) || (a.openedAt < b.openedAt ? 1 : -1));
    work = {
      tickets: inPlay.slice(0, WORK_SHOWN).map((t): NowTicket => ({ id: t.id, title: t.title, priority: t.priority, state: t.state as NowTicket['state'], owner: t.assignee, mine: t.assigneeId === r.reader, href: ticketsAddress({ q: t.title, state: 'all', priority: 'all' }) })),
      more: Math.max(0, inPlay.length - WORK_SHOWN),
      href: '/operations-tickets',
    };
  }

  const endpoints = read(r.endpoints, 'the endpoints') ? [...r.endpoints].sort((a, b) => b.p95 - a.p95) : null;
  const activity = read(r.activity, 'the changes') ? [...r.activity].sort((a, b) => (a.at < b.at ? 1 : -1)) : null;

  return {
    services,
    head: nowHead({ services, testing: releases && releaseFigures(releases).testing, history }),
    incidents: incidentsRead ? { open, latest: latest && { incident: latest, text: `the last was resolved on ${formatDate(latest.resolved!)} and lasted ${formatDuration(Date.parse(latest.resolved!) - Date.parse(latest.started))}` } } : null,
    band,
    models,
    compute,
    shipping,
    work,
    endpoints,
    activity,
    unread,
    updatedAt: r.updatedAt,
    now: r.now,
  };
}
