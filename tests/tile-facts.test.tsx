import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Tile } from '@/components/patterns/tile';

describe('the Tile to a reader who does not see it', () => {
  it('is a region named by its kicker, and states each fact as its term and then its figure', () => {
    render(<Tile kicker={<>Revenue · last 30 days</>} conclusion="$269K" facts={[{ value: '+6.2%', label: 'on the period before' }, { value: '$9.0K', label: 'a day on average' }]} />);
    const tile = screen.getByRole('region', { name: 'Revenue · last 30 days' });
    const facts = [...tile.querySelectorAll('dl > div')].map((d) => [...d.children].map((c) => `${c.tagName} ${c.textContent}`));
    expect(facts).toEqual([['DT on the period before', 'DD +6.2%'], ['DT a day on average', 'DD $9.0K']]);
  });
});
