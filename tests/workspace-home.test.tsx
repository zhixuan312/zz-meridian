import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const jar = vi.hoisted(() => ({ value: undefined as string | undefined }));
const policy = vi.hoisted(() => ({ viewer: null as string[] | null }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (n: string) => (n === 'zz_meridian_view_as' && jar.value !== undefined ? { name: n, value: jar.value } : undefined), set: () => {} }),
  headers: async () => new Headers(),
}));
// A Viewer holding exactly the grants a test names, where it names any: the way to ask what a page reads beyond its need.
vi.mock('@/data/roles', async (original) => {
  const actual = await original<typeof import('@/data/roles')>();
  return { ...actual, effective: (role: string, addOns: never) => (role === 'Viewer' && policy.viewer ? new Set(policy.viewer) : actual.effective(role as never, addOns)) };
});

import { collections } from '@/data/collections';
import { FEATURES } from '@/data/features';
import { customerFigures } from '@/logic/customers-context';
import type { HomeData } from '@/logic/home-context';
import { viewTools } from '@/logic/tools';

type Row = Record<string, unknown>;
const all = async (name: string) => (await collections.find((c) => c.name === name)!.query({})).rows as Row[];
const tool = viewTools.find((t) => t.name === 'home')!;
const homeOf = async () => (await tool.read({ period: '30d' })).data as HomeData;
const needs = [...(FEATURES.home.needs as unknown as { allOf: readonly string[] }).allOf];
const services = collections.find((c) => c.name === 'services')!;
const query = services.query;

beforeEach(() => { jar.value = 'members_12'; policy.viewer = null; });
afterEach(() => { services.query = query; });

describe('what Home says of the whole product', () => {
  it('counts every customer that has not left: how many, on a trial and past due', async () => {
    const every = await all('customers');
    const figures = customerFigures(every as never);
    // A customer that has left keeps its record and is in no count: not the total, not a status.
    const customers = every.filter((c) => c.status !== 'left');
    expect(every.length).toBeGreaterThan(customers.length);
    expect(customers).toHaveLength(figures.customers);
    const { customers: tile } = await homeOf();
    expect(tile!.count).toBe(figures.customers);
    expect(tile!.trial).toBe(customers.filter((c) => c.status === 'trial').length);
    expect(tile!.pastDue).toBe(figures.pastDue.length);
  });

});

describe('what Home asks to be opened', () => {
  it('names every collection its parts read, and neither members nor keys nor what compute cost', () => {
    for (const grant of ['customers:read', 'days:read', 'compute:read', 'services:read', 'incidents:read', 'releases:read']) expect(needs, grant).toContain(grant);
    expect(needs.filter((g) => /^(members|keys|workspace|costs):/.test(g))).toEqual([]);
    expect(new Set(needs).size).toBe(needs.length);
  });

  it('reads nothing beyond that: a person holding exactly those grants gets every part', async () => {
    policy.viewer = [...needs];
    const data = await homeOf();
    expect(data.unread).toEqual([]);
  });

  it('refuses a person who lacks one of them, before anything is read', async () => {
    policy.viewer = needs.filter((g) => g !== 'releases:read');
    await expect(tool.read({ period: '30d' })).rejects.toBeTruthy();
  });
});

describe('a part whose data did not arrive', () => {
  it('is missing, not zero, and the rest still answers', async () => {
    services.query = async () => { throw new Error('The store did not answer.'); };
    const data = await homeOf();
    expect(data.services).toBeNull();
    expect(data.unread).toContain('the services');
    expect(data.customers).not.toBeNull();
    expect(data.revenue).not.toBeNull();
  });
});
describe('what the assistant is told of Main', () => {
  it('is the company\'s figures, worked out by the functions the pages they come from use', async () => {
    const { context } = await tool.read({ period: '30d' });
    const fact = (label: string) => context.facts.find((f) => f.label === label)?.value;
    const customers = (await all('customers')).filter((c) => c.status !== 'left');
    const status = (s: string) => customers.filter((c) => c.status === s).length;
    expect(fact('Customers')).toBe(`${customerFigures(customers as never).customers}: ${status('active')} active, ${status('trial')} on a trial, ${status('past due')} past due`);
    const services = await all('services');
    expect(fact('Services')).toMatch(new RegExp(`^${services.filter((s) => s.status === 'operational').length} of ${services.length} operational`));
  });
});
