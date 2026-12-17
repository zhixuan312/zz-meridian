import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({ goTo: vi.fn(), reloadPage: vi.fn() }));
vi.mock('@/lib/kept-nav', () => nav);

import { servedByOfflinePage, TryAgain } from '../app/offline/try-again';

function stubNavigation(serverTiming: { name: string; duration: number }[] | undefined) {
  Object.defineProperty(performance, 'getEntriesByType', {
    configurable: true,
    value: vi.fn(() => [{ serverTiming }]),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  stubNavigation(undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(performance, 'getEntriesByType');
});

describe('/offline opened while online', () => {
  it('is not the worker’s kept offline page and never reloads itself for ever', async () => {
    expect(servedByOfflinePage()).toBe(false);
    const manifest = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', manifest);
    render(<TryAgain />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    expect(manifest).not.toHaveBeenCalled();
    expect(nav.reloadPage).not.toHaveBeenCalled();
  });

  it('reloads to the address by itself once the connection answers when the worker served it offline', async () => {
    stubNavigation([{ name: 'offline', duration: 1 }]);
    expect(servedByOfflinePage()).toBe(true);
    const manifest = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', manifest);
    render(<TryAgain />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    expect(manifest).toHaveBeenCalledTimes(1);
    expect(nav.reloadPage).toHaveBeenCalledTimes(1);
  });

  it('still reloads when the person presses Try again', async () => {
    const view = render(<TryAgain />);
    await act(async () => {
      view.getByRole('button', { name: 'Try again' }).click();
    });
    expect(nav.reloadPage).toHaveBeenCalledTimes(1);
  });
});
