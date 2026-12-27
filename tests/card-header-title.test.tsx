import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CardHeader } from '@/components/ui/card';

/**
 * A card's heading is cut with an ellipsis where it has no room, unless it is told to wrap; a cut heading carries its
 * whole text as its title, so a pointer reads it and the audit finds it held (issue #33).
 */
describe("a card heading's whole text", () => {
  it('is its title when the heading may be cut', () => {
    const { container } = render(<CardHeader title="Requests by region, the last 30 complete days" />);
    expect(container.querySelector('h2')!.getAttribute('title')).toBe('Requests by region, the last 30 complete days');
  });

  it('is not repeated as a title when the heading wraps instead', () => {
    const { container } = render(<CardHeader title="Requests by region" wrap />);
    expect(container.querySelector('h2')!.hasAttribute('title')).toBe(false);
  });

  it('is not invented for a heading that is not plain text', () => {
    const { container } = render(<CardHeader title={<span>Requests <em>by region</em></span>} />);
    expect(container.querySelector('h2')!.hasAttribute('title')).toBe(false);
  });
});

/** A title takes any node, and a button cannot hold a link: only a title of plain text becomes the button that shows the description. */
describe("a card heading's description", () => {
  it('waits behind a title of plain text, a number too', () => {
    render(<><CardHeader title="Orders" description="The newest first" /><CardHeader title={404} description="Not found" /></>);
    for (const name of ['Orders', '404']) expect(screen.getByRole('heading', { name }).querySelector('button')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Orders' }));
    expect(screen.getByText('The newest first')).toBeInTheDocument();
  });

  it('leaves a title that is a link as given, and is said after it to a screen reader', () => {
    const { container } = render(<CardHeader title={<a href="/orders">Orders</a>} description="The newest first" />);
    expect(container.querySelector('button')).toBeNull();
    const heading = screen.getByRole('heading', { name: 'Orders' });
    expect(heading).toContainElement(screen.getByRole('link', { name: 'Orders' }));
    expect(heading).toHaveAccessibleDescription('The newest first');
    expect(screen.getByText('The newest first')).toHaveClass('sr-only');
  });
});
