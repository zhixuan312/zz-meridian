// The shortcut that opens the palette closes it too, without the dialog's own change event: the query it held must be
// gone when the palette opens again, as it is after Escape.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CommandPalette } from '@/components/patterns/command-palette';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }), usePathname: () => '/' }));

const shortcut = () => act(() => { fireEvent.keyDown(window, { key: 'k', metaKey: true }); });

describe('the command palette, closed by its shortcut', () => {
  it('opens again with an empty query', () => {
    render(<CommandPalette nav={[]} />);
    shortcut();
    const field = screen.getByRole('combobox') as HTMLInputElement;
    fireEvent.change(field, { target: { value: 'memb' } });
    expect(field.value).toBe('memb');
    shortcut();
    expect(screen.queryByRole('combobox')).toBeNull();
    shortcut();
    expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('');
  });
});
