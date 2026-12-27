/**
 * What Home states, worked out on the server from what its read could read: the title, the facts of a year, and each
 * part's figures, lines and points (`HomeData`). Pure: it is handed rows and returns figures, so the read in
 * `src/logic/tools.ts` and a test build Home the same way, and no row reaches the browser.
 *
 * A read that failed is handed as null: its part is null, `unread` names it, and the rest stands. What compute cost is
 * handed only for a person who may read it; for anyone else it is undefined, and the data has no key for a cost or a
 * margin at all.
 */
import { facts as rules } from '@/app.config';
import type { Incident } from '@/components/patterns/incident-card';
import type { ReleaseRow } from '@/data/engineering';
import type { ComputeRow, CostRow, CustomerRecord, DailyPoint } from '@/data/sample';
import { first, periods, record, total, type Fact } from '@/lib/facts';
import { steady } from '@/logic/service-facts';
import { changeOf, formatCompact, formatCost, formatDuration, formatPercent, plural } from '@/lib/format';
import { formatDate, shiftDay } from '@/lib/format-date';
import { PERIOD_DAYS, type Period } from '@/lib/period';
import { totalsOf, type Totals } from '@/lib/totals';
import { customerFigures, customersAddress, kept } from './customers-context';
import { HISTORY_UNREAD, handed, inDays, type PageHead, type ServiceNow } from './fact-insight';
import { homeTitle, unwellNames, type HomeData, type HomeFigure, type WorthKnowing } from './home-context';
import { releaseMoment, releasesAddress, stageOf } from './releases-context';
import { customerAddress } from './customer-context';

/** The most facts "A year, counted" states, and the most lines worth knowing. */
const YEAR_FACTS = 5;
const WORTH_LINES = 4;

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const cents = (n: number) => Math.round(n * 100) / 100;
const count = (n: number) => n.toLocaleString('en-US');
/** A share as the configuration gives it, to the hundredth of a percent: 0.1 is "10%", 0.001 is "0.1%". */
const share = (n: number) => `${Number((n * 100).toFixed(2))}%`;

/**
 * The windows of the year: each whole window of `length` complete days, counted back from the latest, oldest first,
 * with the dates it runs between and what `of` works out from its days. Home's year and Revenue's periods by plan cut
 * the same windows.
 */
export function windowsOf<T>(history: readonly DailyPoint[], length: number, of: (days: DailyPoint[]) => T): ({ from: string; to: string } & T)[] {
  const out: ({ from: string; to: string } & T)[] = [];
  for (let end = history.length; length > 0 && end - length >= 0; end -= length) {
    const days = history.slice(end - length, end);
    out.unshift({ from: days[0].date, to: days[days.length - 1].date, ...of(days) });
  }
  return out;
}

/**
 * The year's sentence, or null when fewer than two windows run from the first that starts on or after the first request,
 * or that first window has no requests to compare against: how requests moved to the latest, and their p95 range.
 * A window with a day before the first request is partial: its requests are short and its median day may have no p95, so
 * measured from it flat traffic reads as growth and p95 as 0. A quiet day after the first request is a day of the
 * product's and keeps its window. The sentence starts after the part and names the window it starts from; from the
 * first window kept it says "in a year". A change that rounds to 0.0% is "held level". `length` is a window's days.
 */
export function yearLine(history: readonly DailyPoint[], length: number): string | null {
  const first = history.find((d) => d.requests > 0)?.date;
  const windows = windowsOf(history, length, (days) => ({ ...totalsOf(days), whole: first !== undefined && days[0].date >= first }));
  const from = windows.findIndex((w) => w.whole);
  const counted = from < 0 ? [] : windows.slice(from);
  if (counted.length < 2) return null;
  const grew = changeOf(counted.at(-1)!.requests, counted[0].requests);
  if (grew === null) return null;
  const p95 = counted.map((w) => w.p95);
  const moved = formatPercent(Math.abs(grew), 1);
  const span = from === 0 ? 'in a year' : `from the ${inDays(length)} to ${formatDate(counted[0].to)}`;
  const requests = Math.abs(grew) < 0.0005 ? `Requests held level ${span}` : `Requests ${grew < 0 ? 'fell' : 'grew'} ${moved} ${span}`;
  return `${requests}, and p95 stayed between ${Math.round(Math.min(...p95))} and ${Math.round(Math.max(...p95))}ms`;
}

/** The year's card: the requests of each window, and its title, which is the year's sentence (`yearLine`). */
export function yearOf(history: readonly DailyPoint[], period: Period): NonNullable<HomeData['year']> {
  const length = PERIOD_DAYS[period] ?? history.length;
  const windows = windowsOf(history, length, (days) => ({ requests: totalsOf(days).requests }));
  return { title: yearLine(history, length) ?? 'Requests and latency, a period at a time', windows };
}

/**
 * The requests a day over Monday to Friday of each week whose five weekdays are all kept, oldest first, with the
 * Friday each ends on. A week the records begin or end inside, short of a weekday, is not one. Home's year and Usage's
 * period state the latest week's when it is the highest yet.
 */
export function weekdayAverages(history: readonly DailyPoint[]): { value: number; friday: string }[] {
  const weeks = new Map<string, DailyPoint[]>();
  for (const d of history) {
    const wd = new Date(`${d.date}T00:00:00Z`).getUTCDay();
    if (wd === 0 || wd === 6) continue;
    const monday = shiftDay(d.date, -(wd - 1));
    weeks.set(monday, [...(weeks.get(monday) ?? []), d]);
  }
  return [...weeks.values()].filter((w) => w.length === 5).map((w) => ({ value: sum(w.map((d) => d.requests)) / 5, friday: w[4].date }));
}

/**
 * The facts of a year, each from a rule of `src/lib/facts.ts` over every complete day kept, in this order, at most
 * five: the requests answered with the share answered without an error; what customers were billed; the busiest day
 * yet (a record over the days up to it); the first day requests passed a threshold; and the weekday average, only
 * when the latest week's is the highest yet. A fact whose rule does not hold is not stated.
 */
export function yearFacts(history: readonly DailyPoint[]): Fact[] {
  if (!history.length) return [];
  const requests = history.map((d) => ({ date: d.date, value: d.requests }));
  const busiest = requests.reduce((m, d, i) => (d.value > requests[m].value ? i : m), 0);
  const weeks = weekdayAverages(history);
  // Each line names its own date, so the context carries it without an address beside it; the page draws the day too.
  const at = (fact: Fact | null) => (fact ? handed(fact) : null);
  return [
    at(total(requests, { what: 'requests answered', format: count, share: { part: history.map((d) => d.requests - d.errors), what: 'of them without an error' } })),
    at(total(history.map((d) => ({ date: d.date, value: d.revenue })), { what: 'billed to customers', format: (n) => formatCost(cents(n)) })),
    at(record(requests.slice(0, busiest + 1).map((d) => d.value), { needs: rules.recordNeedsPeriods, what: 'day of requests', format: count, day: requests[busiest].date })),
    at(first(requests, { thresholds: rules.firsts.requestsADay, what: 'Requests', format: formatCompact })),
    weeks.length ? at(record(weeks.map((w) => w.value), { needs: rules.recordNeedsPeriods, what: 'weekday average', format: (n) => `${count(Math.round(n))} requests a day`, day: weeks.at(-1)!.friday, week: true })) : null,
  ].filter((f): f is Fact => f !== null).slice(0, YEAR_FACTS);
}

/**
 * What Home states at its head, worked out on the server: its title for the period, the facts of a year, and the
 * period's record as its own line.
 * `history` is every complete day kept, oldest first and ending yesterday, or null when it could not be read. A record
 * compares the period with each earlier whole window of its length, so 90 days and All, which have fewer windows than
 * a record needs, state the change or the figure alone.
 *
 * The title states a record itself, figure and run together, and the context leads with it. The record is returned as a
 * line of its own too, for the part a surface opens on: the console's Tile states it as its sentence, and an embed's
 * revenue card as its finding.
 */
export function homeHead({ period, totals, history, services }: { period: Period; totals: HomeData['totals']; history: readonly DailyPoint[] | null; services: readonly ServiceNow[] | null }): PageHead & { record: string | null } {
  if (!history) return { title: null, facts: [], unknown: HISTORY_UNREAD, record: null };
  if (!history.length) return { title: null, facts: [], record: null };
  const facts = yearFacts(history);
  if (!totals) return { title: null, facts, record: null };
  // The days the period covers: its length, or every day kept where fewer are, as with All.
  const days = Math.min(PERIOD_DAYS[period] ?? history.length, history.length);
  const latest = record(periods(history.map((d) => d.revenue), days), { needs: rules.recordNeedsPeriods, what: `${inDays(days)} of revenue`, format: formatCost });
  return {
    title: homeTitle({ days, revenue: totals.current.revenue, previous: totals.previous?.revenue ?? null, record: latest, services }),
    facts,
    record: latest?.text ?? null,
  };
}

/** What Home's read could read, each null when its read failed; `costs` is undefined for a person who may not read it. */
export type HomeReads = {
  period: Period;
  day: string | null;
  days: { series: DailyPoint[]; previous: DailyPoint[]; totals: { current: Totals; previous: Totals | null }; running: DailyPoint | null } | null;
  history: DailyPoint[] | null;
  customers: CustomerRecord[] | null;
  compute: ComputeRow[] | null;
  costs?: CostRow[] | null;
  services: ServiceNow[] | null;
  /** Every incident, newest first. */
  incidents: Incident[] | null;
  releases: ReleaseRow[] | null;
  updatedAt: string;
  now: string;
};

/** A figure over the period's dates and over the dates before them: the sum of `value` of the rows whose date is in each. */
function overDays<R extends { date: string }>(rows: readonly R[], dates: readonly string[], before: readonly string[], value: (rows: R[]) => number): HomeFigure {
  const byDate = new Map<string, R[]>();
  for (const r of rows) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
  const of = (ds: readonly string[]) => ds.flatMap((d) => byDate.get(d) ?? []);
  return { value: value(of(dates)), previous: before.length ? value(of(before)) : null };
}

/** GPU-hours used over GPU-hours provisioned; zero when nothing was provisioned. */
const inUse = (rows: readonly ComputeRow[]) => {
  const offered = sum(rows.map((r) => r.gpus * 24));
  return offered ? sum(rows.map((r) => r.used)) / offered : 0;
};

/** The lines worth knowing across the company, in their order, at most four, each with the address where it is handled. */
function worthKnowing({ incidents, customers, releases, now }: { incidents: Incident[] | null; customers: CustomerRecord[] | null; releases: ReleaseRow[] | null; now: string }): WorthKnowing[] {
  const lines: WorthKnowing[] = [];
  const open = (incidents ?? []).filter((i) => i.state !== 'resolved');
  if (open.length) {
    const i = open[0];
    const more = open.length - 1;
    // The service is named once: in the title when it names it, after it otherwise.
    const named = i.title.includes(i.service) ? i.title : `${i.title} on ${i.service}`;
    lines.push({ text: `${named}: ${i.state}, open for ${formatDuration(Date.parse(now) - Date.parse(i.started))}${i.owner ? `, with ${i.owner}` : ''}${more ? `; ${more} more ${plural(more, 'incident is', 'incidents are')} open` : ''}`, href: '/engineering' });
  }
  const counted = kept(customers ?? []);
  // Once for both lines that read it: the concentration line and the past-due line are about the same customers.
  const { revenue, pastDue } = customerFigures(counted);
  // The share that counts is the configuration's, read now: a product that changes it changes what is worth knowing.
  const at = rules.concentrationAt;
  const over = revenue ? [...counted].sort((a, b) => b.revenue - a.revenue).filter((c) => c.revenue / revenue >= at) : [];
  if (over.length) {
    const others = over.length - 1;
    lines.push({ text: `${over[0].name} pays ${formatPercent(over[0].revenue / revenue, 1)} of the revenue of the last 30 days${others ? `, and ${others} other ${plural(others, 'customer pays', 'customers pay')} ${share(at)} or more` : ''}`, href: customerAddress(over[0].id) });
  }
  const ready = (releases ?? []).filter((r) => stageOf(r) === 'ready').sort((a, b) => (releaseMoment(a) < releaseMoment(b) ? 1 : -1));
  if (ready.length) {
    const named = `${ready[0].service} ${ready[0].version}`;
    lines.push({ text: ready.length === 1 ? `${named} passed every required check and has not gone out` : `${ready.length} releases have passed every required check and not gone out, the newest ${named}`, href: releasesAddress({ q: '', state: 'ready', environment: 'all' }) });
  }
  if (pastDue.length) {
    lines.push({ text: `${pastDue.length} ${plural(pastDue.length, 'customer is', 'customers are')} past due, billed ${formatCost(cents(sum(pastDue.map((c) => c.revenue))))} in the last 30 days`, href: customersAddress({ q: '', plan: 'all', status: 'past due', sort: 'revenue', dir: 'desc', page: '1' }) });
  }
  // Nothing to say is said once, and only when everything it would come from was read.
  if (!lines.length && incidents && customers && releases) return [{ text: `No incident is open, no customer pays ${share(at)} or more of revenue, no release waits to go out and no customer is past due` }];
  return lines.slice(0, WORTH_LINES);
}

/** Home's data from what its read could read. */
export function homeData(r: HomeReads): HomeData {
  const unread: string[] = [];
  const read = <T>(value: T | null, name: string): value is T => {
    if (value === null) unread.push(name);
    return value !== null;
  };
  const series = r.days?.series ?? [];
  const totals = r.days?.totals ?? null;
  const c = totals?.current;
  const p = totals?.previous ?? null;
  const dates = series.map((d) => d.date);
  const before = (r.days?.previous ?? []).map((d) => d.date);
  const head = homeHead({ period: r.period, totals, history: r.history, services: r.services });
  const days = read(r.days, 'the days');

  const counted = read(r.customers, 'the customers') ? kept(r.customers) : null;
  const customers = counted && {
    count: counted.length,
    active: counted.filter((x) => x.status === 'active').length,
    trial: counted.filter((x) => x.status === 'trial').length,
    pastDue: counted.filter((x) => x.status === 'past due').length,
  };

  let compute: HomeData['compute'] = null;
  const inPeriod = new Set(dates);
  const computeRows = (r.compute ?? []).filter((x) => inPeriod.has(x.date));
  // A period with days but no compute row is no figure, not 0% of nothing; an empty period is a successfully read zero.
  if (read(r.compute, 'the compute') && days && (computeRows.length || dates.length === 0)) {
    const regions = [...new Set(computeRows.map((x) => x.region))].map((region) => ({ region, value: inUse(computeRows.filter((x) => x.region === region)) }));
    compute = { ...overDays(r.compute, dates, before, inUse), fullest: regions.length ? regions.reduce((m, x) => (x.value > m.value ? x : m)) : null };
  }

  // What compute cost, and gross margin with it, only for a person who may read it: for anyone else neither key exists.
  const money: Pick<HomeData, 'computeCost' | 'grossMargin'> = {};
  if (r.costs !== undefined) {
    if (read(r.costs, 'the compute cost') && days) {
      const cost = overDays(r.costs, dates, before, (rows) => cents(sum(rows.map((x) => x.compute))));
      const margin = (revenue: number, cost: number) => (revenue ? (revenue - cost) / revenue : 0);
      money.computeCost = cost;
      money.grossMargin = c?.revenue ? { value: margin(c.revenue, cost.value), previous: p && cost.previous !== null ? margin(p.revenue, cost.previous) : null } : null;
    } else {
      money.computeCost = null;
      money.grossMargin = null;
    }
  }

  const services = read(r.services, 'the services') ? { operational: r.services.filter((s) => s.status === 'operational').length, of: r.services.length, unwell: unwellNames(r.services) } : null;
  const incidents = read(r.incidents, 'the incidents') ? r.incidents : null;
  const releases = read(r.releases, 'the releases') ? r.releases : null;
  const best = series.length ? series.reduce((m, d) => (d.revenue > m.revenue ? d : m)) : null;
  const band = days ? steady(series, rules.band) : null;

  return {
    period: r.period,
    series,
    record: head.record,
    totals,
    running: r.days?.running ?? null,
    head: { title: head.title, facts: head.facts, ...(head.unknown ? { unknown: head.unknown } : {}) },
    revenue: c ? { value: c.revenue, previous: p?.revenue ?? null, points: series.map((d) => d.revenue), average: series.length ? cents(c.revenue / series.length) : 0, best: best && { date: best.date, value: best.revenue }, running: r.days?.running?.revenue ?? null } : null,
    customers,
    tokens: c ? { value: sum(series.map((d) => d.tokens)), requests: c.requests } : null,
    requests: c ? { value: c.requests, previous: p?.requests ?? null, points: series.map((d) => d.requests) } : null,
    band: band && { inside: band.inside, of: band.of, text: band.text },
    compute,
    ...money,
    year: r.history ? yearOf(r.history, r.period) : null,
    services,
    worth: worthKnowing({ incidents, customers: r.customers, releases, now: r.now }),
    unread,
    updatedAt: r.updatedAt,
    now: r.now,
    day: r.day,
  };
}
