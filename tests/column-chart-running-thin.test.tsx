import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// A phone's card holding more columns than it has 4px for: each slot is about 3px.
vi.mock('@/components/charts/use-size', async () => {
  const { useRef } = await import('react');
  return { useSize: () => [useRef(null), { width: 300, height: 164 }] as const };
});

import { ColumnChart } from '@/components/charts/column-chart';

const START = 'left-[min(0px,calc(100%-4px))]';
const days = Array.from({ length: 80 }, (_, i) => `d${i}`);
const box = (c: HTMLElement, key: string) => c.querySelector(`[data-column="${key}"] [data-box]`);
const fall = (i: number) => (i % 2 ? -5 : 5);

/**
 * The outline of a running column needs 4px. In a slot with less its box starts to the left of the slot, so it ends with
 * it and never runs past the plot; the start is CSS of the slot's own width, so it is nothing wherever 4px fit.
 */
describe('a running column in a slot under 4px', () => {
  it.each([
    ['plain', <ColumnChart key="p" label="Requests" running columns={days.map((key) => ({ key, label: key, value: 5 }))} />],
    ['plain, signed', <ColumnChart key="s" label="Change" running columns={days.map((key, i) => ({ key, label: key, value: fall(i) }))} />],
    ['stacked', <ColumnChart key="k" label="Requests" running parts={[{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]} columns={days.map((key) => ({ key, label: key, values: [3, 2] }))} />],
  ])('%s: ends with its slot, over the columns before it', (_, chart) => {
    const { container } = render(chart);
    expect(box(container, 'd79')).toHaveClass(START);
    // Only the running one: a finished column has no outline to make room for.
    expect(container.querySelectorAll(`[class~="${START}"]`)).toHaveLength(1);
  });
});
