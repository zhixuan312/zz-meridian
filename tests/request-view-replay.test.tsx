import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const navigation = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/requests/x', useRouter: () => navigation }));
const toasts = vi.hoisted(() => vi.fn());
vi.mock('@/components/ui/toast', () => ({ toast: toasts }));

import { RequestView } from '@/views/request';
const OFFLINE_WRITE = 'Nothing was saved. Try again when you are back online.';
const LOST_WRITE = 'The connection was lost. Check whether it was saved before you try again.';
import { REQUESTS } from '@/system/fixtures/sample';
import { payloadsOf, traceOf } from '@/data/sample';

const failed = REQUESTS.find((r) => r.status >= 500)!;
const view = (replay: (id: string) => Promise<{ ok: true; id: string; status: number } | { ok: false; error: string }>) =>
  render(<RequestView routeP95={612} request={failed} trace={traceOf(failed)} payloads={payloadsOf(failed)} now="2026-10-05T09:00:00.000Z" replay={replay} />);

describe('Replay on a failed request', () => {
  it('is the only primary action, with Copy as cURL as a secondary action', () => {
    view(async () => ({ ok: true, id: 'x', status: 201 }));
    const replay = screen.getByRole('button', { name: 'Replay' });
    const curl = screen.getByRole('button', { name: 'Copy as cURL' });
    expect(replay.className).toContain('btn-primary');
    expect(curl.className).not.toContain('btn-primary');
    expect(screen.getAllByRole('button').filter((b) => b.className.includes('btn-primary'))).toHaveLength(1);
  });

  it('has no primary action when a request succeeded, and none when Replay is withheld', () => {
    const ok = REQUESTS.find((r) => r.status === 200)!;
    const { container, unmount } = render(<RequestView routeP95={612} request={ok} trace={traceOf(ok)} payloads={payloadsOf(ok)} now="2026-10-05T09:00:00.000Z" replay={async () => ({ ok: false as const, error: 'no' })} />);
    expect(screen.queryByRole('button', { name: 'Replay' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy as cURL' }).className).not.toContain('btn-primary');
    expect(container.querySelectorAll('button.btn-primary')).toHaveLength(0);
    unmount();
    render(<RequestView routeP95={612} request={failed} trace={traceOf(failed)} payloads={payloadsOf(failed)} now="2026-10-05T09:00:00.000Z" mayReplay={false} replay={async () => ({ ok: false as const, error: 'no' })} />);
    expect(screen.queryByRole('button', { name: 'Replay' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy as cURL' }).className).not.toContain('btn-primary');
  });

  it('releases pending Replay after a transport failure without replacing the page', async () => {
    const work = Promise.withResolvers<never>();
    view(() => work.promise);
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Replay' })).toHaveAttribute('aria-busy', 'true'));
    await act(async () => { work.reject(new Error('Failed to fetch')); });
    expect(screen.getByRole('button', { name: 'Replay' })).not.toHaveAttribute('aria-busy', 'true');
  });
});

describe('Replay answered by the offline runtime', () => {
  it.each([OFFLINE_WRITE, LOST_WRITE])('stays silent, changes nothing and leaves no toast when the refusal is the runtime’s own (%s)', async (message) => {
    toasts.mockClear();
    navigation.refresh.mockClear();
    view(async () => { throw new Error(message); });
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Replay' })).not.toHaveAttribute('aria-busy', 'true'));
    expect(toasts).not.toHaveBeenCalled();
    expect(navigation.refresh).not.toHaveBeenCalled();
  });
});

describe('captured request body presence', () => {
  it('keeps an empty captured body copyable, distinct from no captured body', () => {
    const props = { routeP95: 612, request: failed, trace: traceOf(failed), now: '2026-10-05T09:00:00.000Z', replay: async () => ({ ok: false as const, error: 'Not replayed in this case' }) };
    const { rerender } = render(<RequestView {...props} payloads={{ request: '', response: '{}' }} />);
    expect(screen.getAllByRole('button', { name: 'Copy' })).toHaveLength(2);
    rerender(<RequestView {...props} payloads={{ request: null, response: '{}' }} />);
    expect(screen.getAllByRole('button', { name: 'Copy' })).toHaveLength(1);
  });
});

it('reports a committed replay and its refresh warning with the new request address', async () => {
  const warning = 'The replay was saved, but the request list could not be refreshed.';
  view(async () => ({ ok: true, id: 'owned-replay', status: 201, warning }));
  fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
  await waitFor(() => expect(toasts).toHaveBeenCalledWith(expect.objectContaining({
    title: 'Replayed: 201 Created',
    description: expect.stringContaining(warning),
    action: expect.objectContaining({ label: 'Open' }),
  })));
  expect(navigation.refresh).toHaveBeenCalled();
  const saved = toasts.mock.calls.find(([message]) => message.description?.includes(warning))![0];
  saved.action.onClick();
  expect(navigation.push).toHaveBeenCalledWith('/requests/owned-replay');
});
