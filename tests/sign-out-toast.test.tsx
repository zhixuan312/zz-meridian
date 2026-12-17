import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));
vi.mock('next/offline', () => ({ useOffline: () => false }));
vi.mock('@/lib/kept-nav', () => ({ goTo: vi.fn(), reloadPage: vi.fn() }));

import { Providers } from '@/components/base/providers';
import { KeptRuntime, signOutOnDevice } from '@/lib/kept';

afterEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
});

// The toast is raised by KeptRuntime's mount effect, which runs before the Toaster (its sibling in Providers) has
// rendered its effects: the Toaster must pick it up after it subscribes, or it never reaches the screen.
describe('the offline sign-out toast reaches the screen', () => {
  it('shows the exact message when Providers mounts KeptRuntime with the pending sign-out', async () => {
    await signOutOnDevice(
      async () => { throw new Error('Nothing was saved. Try again when you are back online.'); },
      () => {},
    );

    render(<Providers><KeptRuntime /></Providers>);

    expect(await screen.findByText('Signed out on this device')).toBeInTheDocument();
    expect(screen.getByText('Pages kept here are cleared. You are still signed in on the server: sign out again when you are back online.')).toBeInTheDocument();
    expect(sessionStorage.length).toBe(0);
  });
});
