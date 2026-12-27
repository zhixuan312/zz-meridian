import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/usage', useSearchParams: () => new URLSearchParams(), useRouter: () => ({ replace() {} }) }));

/** The still control with the browser at `address`, after `pressed` was pressed on that path; the memory is a module's, so each test takes a new one. */
async function raised(address: string, pressed?: string): Promise<string | null | undefined> {
  vi.resetModules();
  const [{ periodShown }, { PeriodRoom }] = [await import('@/lib/period'), await import('@/views/period-actions')];
  window.history.replaceState(null, '', address);
  if (pressed) periodShown.set(window.location.pathname, pressed);
  return render(<PeriodRoom />).container.querySelector('[aria-checked="true"]')?.textContent;
}
afterEach(() => window.history.replaceState(null, '', '/'));

describe('the period control while its page is on its way', () => {
  it('raises the period the address names, whatever was pressed on that page before', async () => {
    expect(await raised('/usage?period=7d', '90d')).toBe('7D');
    expect(await raised('/usage?period=7d')).toBe('7D');
  });

  it('raises the period just pressed, or the default, where the address names none', async () => {
    expect(await raised('/usage', '90d')).toBe('90D');
    expect(await raised('/usage')).toBe('30D');
  });

  it('forgets the press once the page has answered', async () => {
    vi.resetModules();
    const [{ periodShown }, { PeriodRoom }, { PeriodSelect }] = [await import('@/lib/period'), await import('@/views/period-actions'), await import('@/components/patterns/period-select')];
    periodShown.set('/usage', '90d');
    const live = render(<PeriodSelect value="90d" />);
    live.unmount();
    window.history.replaceState(null, '', '/usage');
    expect(render(<PeriodRoom />).container.querySelector('[aria-checked="true"]')?.textContent).toBe('30D');
  });

  it('raises the default for an address that names no period the product has, as the page does', async () => {
    expect(await raised('/usage?period=1y', '90d')).toBe('30D');
  });
});
