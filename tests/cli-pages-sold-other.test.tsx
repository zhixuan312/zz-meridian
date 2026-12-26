// Named cli-* so the payload leaves it out: it is about the sample's own Home, which a product replaces.
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (n: string) => (n === 'zz_meridian_view_as' ? { name: n, value: 'members_1' } : undefined), set: () => {} }),
  headers: async () => new Headers(),
}));
// The sample sells four models; this product sells six: two more, each billed half of what Meridian Embed is, day by day.
const MORE = [{ id: 'meridian-mini', label: 'Meridian Mini' }, { id: 'meridian-tiny', label: 'Meridian Tiny' }];
vi.mock('@/data/read', async (orig) => {
  const real = await orig<typeof import('@/data/read')>();
  return {
    ...real,
    readAll: async (name: string, q?: unknown) => {
      const answer = await real.readAll(name, q as never);
      if (name === 'models') return { ...answer, rows: [...answer.rows, ...MORE.map((m) => ({ ...m, serves: '/v1/messages', inputPrice: 0.2, outputPrice: 1, callPrice: null }))] };
      if (name === 'usage') {
        const embed = (answer.rows as { id: string; model: string; revenue: number }[]).filter((u) => u.model === 'meridian-embed');
        return { ...answer, rows: [...answer.rows, ...MORE.flatMap((m) => embed.map((u) => ({ ...u, id: `${u.id}-${m.id}`, model: m.id, revenue: u.revenue / 2 })))] };
      }
      return answer;
    },
  };
});

import { formatPercent } from '@/lib/format';
import { homeTool } from '@/logic/tools';

describe('What we sell, with more models than it names', () => {
  it('folds the rest into one Other part, and the context states the shares of the whole', async () => {
    const { data, context } = await homeTool.read({ period: '30d' });
    const sold = data.sold!;
    expect(sold.map((m) => m.label)).toHaveLength(5);
    expect(sold.at(-1)!.label).toBe('Other');
    // Every model is in a part: the parts add up to the whole, and their shares to one.
    expect(sold.reduce((a, m) => a + m.share, 0)).toBeCloseTo(1, 9);

    const stated = context.facts.find((f) => f.label === 'What we sell')!.value;
    expect(stated).toBe(sold.map((m) => `${m.label} ${formatPercent(m.share, 1)}`).join(', '));
  });
});
