import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const size = vi.hoisted(() => ({ width: 720, height: 0 }));
vi.mock('@/components/charts/use-size', async () => {
  const { useRef } = await import('react');
  return { useSize: () => [useRef(null), size] as const };
});

import { RangeStrip } from '@/components/charts/range-strip';

const items = [
  { key: 'a', label: '/v1/messages', from: 180, to: 391 },
  { key: 'b', label: '/v1/embeddings', from: 90, to: 142 },
];
const ms = (n: number) => `${n}ms`;
const render1 = (props: Partial<Parameters<typeof RangeStrip>[0]> = {}) =>
  render(<RangeStrip label="Lowest and median latency" items={items} format={ms} {...props} />);

/**
 * A range read against a level, row by row. A missing end is the case that matters: drawn from zero it would claim a low
 * end nobody measured, and that is the one thing this chart exists to get right (#126).
 */
describe('RangeStrip', () => {
  beforeEach(() => { size.width = 720; });

  it('states both ends of every row in words, and draws one strip per row', () => {
    const { container } = render1();
    expect(container.querySelectorAll('[data-strip]')).toHaveLength(2);
    for (const row of screen.getAllByRole('listitem')) expect(row.getAttribute('title')).toMatch(/\d+ms to \d+ms/);
  });

  it('draws an open end for a range whose low end was not measured, never one from zero', () => {
    const { container } = render(
      <RangeStrip label="Latency" items={[{ key: 'b', label: '/v1/embeddings', from: null, to: 142 }]} format={ms} />,
    );
    const row = screen.getByRole('listitem');
    expect(row.getAttribute('title')).toContain('up to 142ms');
    // The strip reaches the plot's edge, and the missing end carries no mark.
    expect(container.querySelector('[data-end="from"]')).toBeNull();
    expect(container.querySelector('[data-end="to"]')).not.toBeNull();
  });

  it('draws a range with only its low end to the plot’s edge, and marks no absent end', () => {
    const { container } = render1({ items: [{ key: 'c', label: '/v1/completions', from: 210, to: null }] });
    expect(screen.getByRole('listitem').getAttribute('title')).toContain('from 210ms');
    expect(screen.queryByText(/to null/)).toBeNull();
    expect(container.querySelector('[data-strip]')).not.toBeNull();
    expect(container.querySelector('[data-end="to"]')).toBeNull();
  });

  it('reads every row against the references it is given, and names them once under the chart', () => {
    const { container } = render1({ references: [{ value: 350, label: 'Ceiling' }] });
    expect(container.querySelectorAll('[data-reference-line]')).toHaveLength(1);
    expect(container.textContent).toContain('Ceiling at 350ms');
  });

  it('holds its scale to a stated range, and says the range it drew when a value is outside it', () => {
    const held = render1({ domain: [0, 1500] });
    expect(held.container.querySelector('[data-widened]')).toBeNull();
    held.unmount();
    const widened = render1({ domain: [0, 300] });
    expect(widened.container.querySelector('[data-widened]')?.textContent).toMatch(/^Scale widened from 0ms–300ms to /);
  });

  it('marks the one row the card is about, and says what makes it that row', () => {
    render1({ highlight: 'b', highlightLabel: 'The narrowest range' });
    const [first, second] = screen.getAllByRole('listitem');
    expect(first.getAttribute('title')).not.toContain('The narrowest range');
    expect(second.getAttribute('title')).toContain('The narrowest range');
    expect(within(second).getByText('/v1/embeddings')).toHaveClass('font-medium');
  });

  it('draws no strip for a row that measured nothing', () => {
    const { container } = render(<RangeStrip label="Latency" items={[{ key: 'd', label: '/v1/images', from: null, to: null }]} format={ms} />);
    expect(container.querySelector('[data-strip]')).toBeNull();
    expect(screen.getByRole('listitem').getAttribute('title')).toBe('/v1/images · no value');
  });

  /** Where the plot ends and the room its rows' figures have, in px: the figure stands at the right edge of the row. */
  const room = (c: HTMLElement) => {
    const { paddingRight, paddingInline } = c.querySelector<HTMLElement>('[data-strip]')!.parentElement!.parentElement!.style;
    return parseFloat(paddingRight || paddingInline);
  };

  it('ends the plot before the widest row’s whole figure, on one box for the rows, the lines and the words', () => {
    const { container } = render1({ references: [{ value: 350, label: 'Ceiling' }] });
    // "180ms to 391ms" is 104px wide in the browser, and an end mark reaches 5px past the plot.
    expect(room(container)).toBeGreaterThanOrEqual(104 + 5);
    const insets = [...container.querySelectorAll<HTMLElement>('[style*="padding-right"]')].map((e) => `${e.style.paddingLeft} ${e.style.paddingRight}`);
    expect(insets).toHaveLength(4);
    expect(new Set(insets).size).toBe(1);
  });

  /** Each word under a plot `width` px wide, as [text, start, end], its CSS start worked out at that width. */
  const words = (width: number, props: Partial<Parameters<typeof RangeStrip>[0]> = {}) => {
    size.width = width;
    const { container, unmount } = render1({ domain: [0, 1500], references: [{ value: 350, label: 'Ceiling' }], ...props });
    const got = [...container.querySelectorAll<HTMLElement>('[data-level], [data-reference]')].map((e): [string, number, number] => {
      const sum = e.style.left.replace(/calc/g, '').replace(/([\d.]+)%/g, (_, n) => String((Number(n) / 100) * width)).replace(/px/g, '').replace(/\b(max|min)\b/g, 'Math.$1');
      const start = Number(new Function(`return ${sum}`)());
      return [e.textContent!, start, start + parseFloat(e.style.width)];
    });
    unmount();
    return got.sort((a, b) => a[1] - b[1]);
  };
  const texts = (width: number, props?: Parameters<typeof words>[1]) => words(width, props).map(([t]) => t);

  it('leaves out a level whose word would touch a reference’s, and keeps the reference’s', () => {
    expect(texts(600)).toEqual(['0ms', '350ms', '1500ms']);
    expect(texts(140)).toEqual(['350ms', '1500ms']);
    expect(texts(90)).toEqual(['350ms']);
    // A phone's plot, 81px, has room for the ceiling and the end of the scale.
    expect(texts(81, { format: (n) => (n < 1000 ? `${n}ms` : `${n / 1000}s`) })).toEqual(['350ms', '1.5s']);
  });

  it('stands two references that would touch side by side in their order, and drops the last given only where both cannot fit', () => {
    const references = [{ value: 350, label: 'Ceiling' }, { value: 260, label: 'Last hour' }];
    expect(texts(120, { references })).toEqual(['260ms', '350ms']);
    expect(texts(90, { references })).toEqual(['350ms']);
  });

  it('draws no word over another or past either end of the plot, from 60px wide up', () => {
    const references = [{ value: 1450, label: 'Ceiling' }, { value: 1400, label: 'Last hour' }];
    for (let width = 60; width <= 900; width += 20) {
      for (const props of [{}, { references }, { domain: undefined }, { domain: undefined, references }]) {
        const got = words(width, props);
        got.forEach(([, start, end], i) => {
          expect(start).toBeGreaterThanOrEqual(i ? got[i - 1][2] : 0);
          expect(end).toBeLessThanOrEqual(width);
        });
      }
    }
  });

  it('draws at first, before the plot is measured, only words that stay once it is', () => {
    const first = texts(0);
    expect(first).toEqual(['350ms']);
    for (const width of [80, 300, 700]) expect(texts(width)).toEqual(expect.arrayContaining(first));
  });
});
