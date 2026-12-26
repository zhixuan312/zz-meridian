// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from 'vitest';

// The sample's owner reads every view: the persona's cookie, as tests/cli-context-budget.test.ts sets it.
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (n: string) => (n === 'zz_meridian_view_as' ? { name: n, value: 'members_1' } : undefined), set: () => {} }),
  headers: async () => new Headers(),
}));

import { readAll } from '@/data/read';
import { contextText, type Fact, type SharedContext } from '@/lib/shared-context';
import { COMPANY_METRICS, HOME_METRICS } from '@/logic/home-context';
import { REVENUE_METRICS } from '@/logic/revenue-context';
import { viewTools } from '@/logic/tools';

const BUDGET = 2800;
const contexts: Record<string, SharedContext> = {};
const read = async (name: string, input: Record<string, unknown>) => (await viewTools.find((t) => t.name === name)!.read(input as never)).context;
const fact = (view: string, label: string): Fact | undefined => contexts[view]!.facts.find((f) => f.label === label);
const said = (text: string | undefined, least: number, most = Infinity) => typeof text === 'string' && text.trim().length >= least && text.trim().length <= most;

beforeAll(async () => {
  contexts.home = await read('home', { period: '30d' });
  contexts.revenue = await read('revenue', { period: '30d' });
  contexts.members = await read('members', {});
  contexts.services = await read('services', {});
  const first = ((await readAll('customers')).rows as { id: string }[])[0]!;
  contexts.customer = await read('customer', { id: first.id });
}, 240_000);

describe('the definitions a page no longer shows on its face are in its context', () => {
  it('Home: what the band counts, and what counts as an operational service', () => {
    const band = { ...HOME_METRICS, ...COMPANY_METRICS }.band;
    expect(fact('home', band.label)?.definition).toBe(band.hint);
    expect(said(fact('home', 'Services')?.definition, 20)).toBe(true);
  });

  it('Revenue: what the year-ago comparison and the best day are measured over', () => {
    expect(fact('revenue', REVENUE_METRICS.yearAgo.label)?.definition).toBe(REVENUE_METRICS.yearAgo.hint);
    expect(fact('revenue', REVENUE_METRICS.best.label)?.definition).toBe(REVENUE_METRICS.best.hint);
  });

  it('Customer: the week\'s requests, and what they are measured against', () => {
    const week = fact('customer', 'Requests, last 7 days');
    expect(said(week?.value, 1)).toBe(true);
    expect(said(week?.definition, 20)).toBe(true);
  });

  it('Members: what a tick means, and the rules that hold on top of the table, each in one short sentence', () => {
    expect(said(fact('members', 'A tick')?.value, 40, 95)).toBe(true);
    expect(said(fact('members', 'Member rules')?.value, 40, 95)).toBe(true);
  });

  it('Services: how uptime is derived', () => {
    const uptime = contexts.services!.facts.find((f) => f.label.startsWith('Uptime'));
    expect(said(uptime?.definition, 20)).toBe(true);
  });

  it.each(['home', 'revenue', 'customer', 'members', 'services'])('%s fits its budget', (view) => {
    expect(contextText(contexts[view]!).length).toBeLessThanOrEqual(BUDGET);
  });
});
