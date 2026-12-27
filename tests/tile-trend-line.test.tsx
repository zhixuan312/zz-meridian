import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/styles/look', async (own) => ({ ...(await own<object>()), TREND: 'line' }));
import { Tile } from '@/components/patterns/tile';

/** The strokes of the line, each as its path and whether it is dashed. */
function strokes(values: (number | null)[], now?: string): { d: string; dashed: boolean }[] {
  const { container } = render(<Tile kicker="Revenue" conclusion="$3.3M" scale={{ values, labels: ['a', 'b', 'c'], legend: 'Revenue a day', now, description: 'Revenue a day' }} />);
  return [...container.querySelectorAll('[data-trend-line] path[stroke]')].map((p) => ({ d: p.getAttribute('d')!, dashed: p.hasAttribute('stroke-dasharray') }));
}
const heights = (list: { d: string }[]) => list.flatMap(({ d }) => [...d.matchAll(/[\d.-]+/g)].map((m) => Number(m[0])));

describe('the leading days as a line', () => {
  it('draw a day that has no neighbour, and a scale of one value, as a point', () => {
    const list = strokes([1, null, 3, null, 2]);
    expect(list).toHaveLength(3);
    for (const { d } of [...list, ...strokes([5])]) expect(d).toMatch(/^M[\d.]+ [\d.]+h\.01$/);
  });
  it('draw today by itself where yesterday was not counted, and not at all where today was not', () => {
    expect(strokes([1, 2, null, 3], 'now').at(-1)!.d).toMatch(/^M100 .*h\.01$/);
    expect(strokes([1, 2, null], 'now')).toHaveLength(1);
  });
  it('dash the line to a day still being counted, from yesterday on', () => {
    const list = strokes([1, 2, 3, 1], 'now');
    expect(list.map((x) => x.dashed)).toEqual([false, true]);
    expect(strokes([2, 1], 'now')).toEqual([{ d: expect.stringMatching(/^M0 /), dashed: true }]);
  });
  it('stay inside the drawing whatever the values are', () => {
    for (const list of [strokes([-5, 3, 2]), strokes([0, 0, 0]), strokes([-1, -2])]) for (const n of heights(list)) { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(100); }
  });
});
