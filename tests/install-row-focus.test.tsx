// The sheet that teaches Safari's two steps has no trigger of its own, so closing it left focus on the page's body:
// a person using a keyboard or a screen reader was put back at the top. It goes back to the row that opened it.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const agent = Object.getOwnPropertyDescriptor(window.navigator, 'userAgent');
afterEach(() => { if (agent) Object.defineProperty(window.navigator, 'userAgent', agent); else delete (window.navigator as unknown as Record<string, unknown>).userAgent; });

describe('the install row on an iPhone', () => {
  it('takes focus back when its sheet closes', async () => {
    Object.defineProperty(window.navigator, 'userAgent', { value: IPHONE, configurable: true });
    vi.resetModules();
    const { InstallRow } = await import('@/components/patterns/install-row');
    render(<InstallRow />);
    const row = await screen.findByRole('button', { name: /^Install / });
    act(() => { row.focus(); fireEvent.click(row); });
    const sheet = await screen.findByRole('dialog');
    act(() => { fireEvent.keyDown(sheet, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(row));
  });
});
