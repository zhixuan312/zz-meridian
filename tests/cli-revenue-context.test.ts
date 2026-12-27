// @vitest-environment node
// Named cli-* so the payload leaves it out: it is about the sample's own page, which a product replaces.
import { describe, expect, it } from 'vitest';
import { formatCost, formatPercent } from '@/lib/format';
import { PERIODS, type Period } from '@/lib/period';
import { contextText } from '@/lib/shared-context';
import { CUSTOMERS, DAYS, USAGE, demoSeries, demoTotals } from '@/system/fixtures/company';
import { MODELS } from '@/system/fixtures/sample';
import { customerFigures } from '@/logic/customers-context';
import { revenueContext, yearAgoNote } from '@/logic/revenue-context';
import { revenueData, type RevenueReads } from '@/logic/revenue-parts';

const BUDGET = 2800;
const NOW = '2026-10-03T09:00:00Z';
/** Revenue's data as its read builds it from the sample, with each read the test leaves out as one that failed. */
const reads = (period: Period, over: Partial<RevenueReads> = {}): RevenueReads => {
  const { current, running } = demoSeries(period);
  return { period, days: { series: current, totals: demoTotals(period), running }, history: DAYS, customers: CUSTOMERS, usage: USAGE, models: MODELS, updatedAt: '2026-10-03T08:56:00Z', now: NOW, ...over };
};
const context = (period: Period, over?: Partial<RevenueReads>) => revenueContext(revenueData(reads(period, over)));

describe("Revenue's context", () => {
  // The wall's order is view state and lives in the address; the context names the view it describes, so an agent
  // that opens the address it was given sees the wall it was told about. The default order adds no parameter.
  it('carries the wall order it describes in its address, and the default order adds nothing', () => {
    expect(revenueContext(revenueData(reads('30d')), 'fell').address).toBe('/business?period=30d&order=fell');
    expect(context('30d').address).toBe('/business?period=30d');
  });

  it('names its address and the period, and states the leading card\'s figures, who pays and the customers', () => {
    const c = context('30d');
    expect(c.address).toBe('/business?period=30d');
    const fact = (label: string) => c.facts.find((f) => f.label === label);
    expect(fact('Revenue')!.value).toBe(formatCost(demoTotals('30d').current.revenue));
    expect(fact('Revenue')!.change).toMatch(/^up [\d.]+% vs the previous 30 days$/);
    expect(fact('Against a year ago')!.value).toMatch(/^\+[\d.]+% against 08 Oct to 06 Nov 2025, the first 30 days kept$/);
    expect(fact('Best day yet')!.value).toMatch(/^\$[\d,.]+ on \d\d \w+ \d{4}; \d+ of the 10 best kept are in the period$/);
    const { pastDue } = customerFigures(CUSTOMERS);
    expect(fact('Past due')!.value).toMatch(new RegExp(`^${pastDue.length}, [\\d.]+% of the revenue of the last 30 days$`));
    expect(fact('Who pays')!.value).toMatch(/^Enterprise \$[\d.]+[KM], [\d.]+%, 24 customers; Scale /);
    expect(fact('Every customer, the last 14 days')!.value).toMatch(/^\d+ of \d+ sent more this week than last; largest: Northwind Labs /);
  });

  it('leads with the title its page is headed by, then the record and the lines worth a look', () => {
    const c = context('30d');
    expect(c.insights[0]).toEqual({ text: 'All 24 Enterprise customers sent more this week than last, in the highest 30 days yet' });
    // The record in the title's own words, and no count of records in a row, which this page does not draw.
    expect(c.insights[1].text).toBe('Record: The highest 30 days yet.');
    // The figure the record is about is not repeated in the insight: the card's own figure and caption state it, and the
    // context states it as a fact ("Revenue: $3,300,438.74") a reader or an agent reads either way.
    expect(c.facts.map((f) => f.value).join(' ')).toContain(formatCost(demoTotals('30d').current.revenue));
    expect(c.insights[2]).toEqual({ text: expect.stringMatching(/^10 customers are past due, the largest Juniperth Travel, /), evidence: '/customers/juniperth-travel' });
    // One Enterprise customer short and the next plan is tried; with none, the title says who paid what against the 30 days before.
    const flat = CUSTOMERS.map((customer) => ({ ...customer, trend: customer.trend.map(() => 1) }));
    const { current, previous } = demoTotals('30d');
    const grew = formatPercent(current.revenue / previous!.revenue - 1, 1);
    const plain = context('30d', { customers: flat });
    // That title states no record, so the context states none either.
    expect(plain.insights.map((i) => i.text).join('\n')).not.toMatch(/^Record:/m);
    expect(plain.insights[0].text).toBe(`${customerFigures(CUSTOMERS).customers} customers paid ${formatCost(current.revenue)} in 30 days, ${grew} ${current.revenue >= previous!.revenue ? 'more' : 'less'} than the 30 days before`);
  });

  it('carries the wall in the order chosen, and none of the others', () => {
    const data = revenueData(reads('30d'));
    const wall = (order: 'largest' | 'fell' | 'growing') => revenueContext(data, order).facts.find((f) => f.label === 'Every customer, the last 14 days')!.value;
    expect(wall('fell')).toMatch(/; fell this week: /);
    expect(wall('fell')).not.toMatch(/largest|growing fastest/);
    expect(wall('growing')).toMatch(/; growing fastest: /);
  });

  it('fits the budget every context is held to, at every period', () => {
    for (const period of PERIODS) expect(contextText(context(period)).length, period).toBeLessThanOrEqual(BUDGET);
  });

  it('says a read that failed could not be read, and the rest stands', () => {
    const c = context('30d', { usage: null });
    expect(c.unknowns[0]).toBe('The usage by model could not be read, so what it states is missing, not zero.');
    expect(c.facts.map((f) => f.label)).not.toContain('What they buy');
    expect(c.facts.map((f) => f.label)).toContain('Revenue');
  });

  it('keeps current revenue when history fails, without inventing a missing comparison', () => {
    const c = context('30d', { history: null });
    expect(c.facts.find((f) => f.label === 'Revenue')?.value).toBe(formatCost(demoTotals('30d').current.revenue));
    expect(c.facts.some((f) => f.label === 'Who pays')).toBe(true);
    expect(c.facts.some((f) => f.label === 'Against a year ago')).toBe(false);
    expect(c.facts.some((f) => f.label === 'Best day yet')).toBe(false);
  });

  it('keeps known historical windows when the current-period read fails', () => {
    const partial = revenueData(reads('all', { days: null }));
    const historicalRevenue = partial.history?.windows[0]?.byPlan.reduce((total, value) => total + value, 0);
    expect(historicalRevenue).toBeCloseTo(DAYS.reduce((total, day) => total + day.revenue, 0), 2);
    expect(revenueContext(partial).facts.some((f) => f.label === 'Revenue')).toBe(false);
  });

  it('says when nothing has arrived, and that All has nothing before it', () => {
    const none = context('30d', { days: { series: [], totals: { current: { requests: 0, errorRate: 0, p95: 0, revenue: 0 }, previous: null }, running: null }, history: [], customers: [] });
    expect(none.unknowns).toContain('Nothing has arrived yet: no customer and no complete day is kept.');
    const all = context('all');
    expect(all.facts.find((f) => f.label === 'Against a year ago')!.value).toBe('The period is every day kept, so none comes before it');
    expect(all.unknowns).toContain('No previous period is kept, so no figure has a change.');
  });
});

// The tile's one line and the context's sentence name the same window, and a window is read forwards: the note kept
// the year for its end only, so 90 days against a year ago read "08 Oct–05 Jan 2026" — which begins a year after it
// ends — while the context beside it said "08 Oct 2025 to 05 Jan 2026". Both now go through `between`.
describe('the year-ago note reads its window forwards', () => {
  it('says the year once when both ends share it, and twice when they do not', () => {
    expect(yearAgoNote({ from: '2025-10-08', to: '2025-11-06', first: false, change: 0 }, '30d')).toBe('08 Oct to 06 Nov 2025');
    expect(yearAgoNote({ from: '2025-10-08', to: '2026-01-05', first: false, change: 0 }, '90d')).toBe('08 Oct 2025 to 05 Jan 2026');
  });

  it('says so when the window is the first the product kept', () => {
    expect(yearAgoNote({ from: '2025-10-08', to: '2026-01-05', first: true, change: 0 }, '90d')).toBe('08 Oct 2025 to 05 Jan 2026, first kept');
  });
});
