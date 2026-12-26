import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Tooltip as RadixTooltip } from 'radix-ui';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

// The Sparkline draws once it knows its width; the size hook is replaced with a stated one.
vi.mock('@/components/charts/use-size', () => ({ useSize: () => [{ current: null }, { width: 160, height: 28 }] }));

import { FootFigures } from '@/components/patterns/featured-metric';
import { FormSection } from '@/components/patterns/form-section';
import { MetricTile } from '@/components/patterns/metric-tile';
import { CardHeader } from '@/components/ui/card';

const WORDS = 'Paid invoices by the day they were paid.';
/** The app gives every tooltip its provider (src/components/base/providers.tsx); a part rendered alone needs one. */
const draw = (part: ReactElement) => render(<RadixTooltip.Provider delayDuration={0}>{part}</RadixTooltip.Provider>);
const marks = (c: HTMLElement) => c.querySelectorAll('[data-card-mark], [data-card-line], [data-about], button[aria-label^="About "]');
/** Long enough for anything that opens on a timer to have opened. */
const settle = () => act(() => new Promise<void>((done) => { setTimeout(done, 80); }));
const gone = () => waitFor(() => expect(screen.queryByText(WORDS)).toBeNull());

const PARTS: [string, string, ReactElement, ReactElement][] = [
  ['a card', 'Revenue', <CardHeader key="a" title="Revenue" description={WORDS} />, <CardHeader key="b" title="Revenue" />],
  ['a tile', 'Customers', <MetricTile key="a" label="Customers" value={12} hint={WORDS} />, <MetricTile key="b" label="Customers" value={12} />],
  ['a figure of a featured metric', 'Margin', <FootFigures key="a" figures={[{ label: 'Margin', value: '41%', hint: WORDS }]} />, <FootFigures key="b" figures={[{ label: 'Margin', value: '41%' }]} />],
];

describe('what a part says about itself waits behind its title', () => {
  it.each(PARTS)('%s draws no mark, no line and none of the words at rest', (_kind, _name, described) => {
    const { container } = draw(described);
    expect(marks(container)).toHaveLength(0);
    expect(screen.queryByText(WORDS)).toBeNull();
  });

  it.each(PARTS)('%s shows nothing new when a pointer moves over its title, or when the title is only focused', async (_kind, name, described) => {
    draw(described);
    const title = screen.getByRole('button', { name });
    fireEvent.pointerEnter(title);
    fireEvent.pointerMove(title);
    fireEvent.mouseEnter(title);
    fireEvent.mouseMove(title);
    await settle();
    expect(screen.queryByText(WORDS)).toBeNull();
    act(() => title.focus());
    await settle();
    expect(screen.queryByText(WORDS)).toBeNull();
    expect(title).toHaveAttribute('aria-expanded', 'false');
  });

  it.each(PARTS)('%s shows the words when its focused title is pressed, and says it is open', async (_kind, name, described) => {
    draw(described);
    const title = screen.getByRole('button', { name });
    act(() => title.focus());
    fireEvent.click(title);
    expect((await screen.findAllByText(WORDS)).length).toBeGreaterThan(0);
    expect(title).toHaveAttribute('aria-expanded', 'true');
  });

  it.each(PARTS)('%s hides the words on a second press, on Escape, and when focus leaves', async (_kind, name, described) => {
    draw(<>{described}<button type="button">elsewhere</button></>);
    const title = screen.getByRole('button', { name });
    const open = async () => { fireEvent.click(title); await screen.findAllByText(WORDS); };
    await open();
    fireEvent.click(title);
    await gone();
    await open();
    fireEvent.keyDown(title, { key: 'Escape', code: 'Escape' });
    await gone();
    act(() => title.focus());
    await open();
    act(() => screen.getByRole('button', { name: 'elsewhere' }).focus());
    await gone();
    expect(title).toHaveAttribute('aria-expanded', 'false');
  });

  it.each(PARTS)('%s with nothing to say has a plain title and no button', (_kind, name, _described, plain) => {
    const { container } = draw(plain);
    expect(screen.queryByRole('button', { name })).toBeNull();
    expect(container).toHaveTextContent(name);
  });

  it('a form section draws its description', () => {
    draw(<FormSection title="Workspace" description={WORDS} as="div"><p>fields</p></FormSection>);
    expect(screen.getByText(WORDS)).toBeVisible();
  });
});
