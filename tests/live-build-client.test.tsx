import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLiveClient, type LiveState } from '@/lib/live';

class FakeSource {
  static all: FakeSource[] = [];
  url: string;
  closed = false;
  private on = new Map<string, ((e: MessageEvent) => void)[]>();
  constructor(url: string) { this.url = url; FakeSource.all.push(this); }
  addEventListener(type: string, f: (e: MessageEvent) => void) { this.on.set(type, [...(this.on.get(type) ?? []), f]); }
  removeEventListener(type: string, f: (e: MessageEvent) => void) { this.on.set(type, (this.on.get(type) ?? []).filter((g) => g !== f)); }
  close() { this.closed = true; }
  open() { for (const f of this.on.get('open') ?? []) f(new MessageEvent('open')); }
  send(type: string, data: unknown) { for (const f of this.on.get(type) ?? []) f(new MessageEvent(type, { data: JSON.stringify(data) })); }
  sendRaw(type: string, data: string) { for (const f of this.on.get(type) ?? []) f(new MessageEvent(type, { data })); }
}

const live = () => FakeSource.all.filter((s) => !s.closed);
const flush = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); };

beforeEach(() => { vi.useFakeTimers(); FakeSource.all = []; });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function client(refresh: (names: string[]) => Promise<void>, buildId = () => 'build-old') {
  const states: LiveState[] = [];
  const c = createLiveClient({ refresh, pollMs: 10_000, EventSource: FakeSource as unknown as typeof EventSource, buildId, onState: (s) => states.push(s) });
  return { c, states };
}

describe('the live client on another build', () => {
  it('stops refreshing, closes the stream, stops timers and announces the new build when a frame names another build', async () => {
    const refresh = vi.fn(async () => {});
    const { c } = client(refresh);
    const changed = vi.fn();
    globalThis.addEventListener('meridian:build-changed', changed);
    try {
      c.setNames(['members']);
      const first = live()[0]!;
      first.open();
      await flush(600);
      expect(refresh).toHaveBeenCalledTimes(1);
      refresh.mockClear();
      first.send('build', { id: 'build-new' });
      expect(first.closed).toBe(true);
      expect(live()).toHaveLength(0);
      expect(changed).toHaveBeenCalledTimes(1);
      expect(changed.mock.calls[0]![0]).toBeInstanceOf(CustomEvent);
      // No poll, reconnect or hint on the old build may read again.
      await flush(30_000);
      expect(refresh).not.toHaveBeenCalled();
      expect(FakeSource.all).toHaveLength(1);
      // A later hint or frame on the closed stream is ignored.
      first.send('change', { collection: 'members' });
      first.send('resync', { collections: ['members'] });
      await flush(1_000);
      expect(refresh).not.toHaveBeenCalled();
    } finally {
      globalThis.removeEventListener('meridian:build-changed', changed);
      c.dispose();
    }
  });

  it('ignores the frame that names its own build, including through malformed and missing frames', async () => {
    const refresh = vi.fn(async () => {});
    const { c } = client(refresh);
    const changed = vi.fn();
    globalThis.addEventListener('meridian:build-changed', changed);
    try {
      c.setNames(['members']);
      const first = live()[0]!;
      first.open();
      await flush(600);
      first.send('build', { id: 'build-old' });
      first.sendRaw('build', 'not json');
      first.send('build', {});
      first.send('build', { id: 42 });
      expect(first.closed).toBe(false);
      expect(changed).not.toHaveBeenCalled();
      expect(refresh).toHaveBeenCalledTimes(1);
      await flush(600);
      first.send('change', { collection: 'members' });
      await flush(600);
      expect(refresh).toHaveBeenCalledTimes(2);
    } finally {
      globalThis.removeEventListener('meridian:build-changed', changed);
      c.dispose();
    }
  });

  it('announces only once and reads nothing while a client has no build id', async () => {
    const refresh = vi.fn(async () => {});
    const { c } = client(refresh, () => '');
    const changed = vi.fn();
    globalThis.addEventListener('meridian:build-changed', changed);
    try {
      c.setNames(['members']);
      live()[0]!.open();
      await flush(600);
      live()[0]!.send('build', { id: 'build-new' });
      expect(live()[0]!.closed).toBe(false);
      expect(changed).not.toHaveBeenCalled();
      await flush(600);
      live()[0]!.send('change', { collection: 'members' });
      await flush(600);
      expect(refresh).toHaveBeenCalledTimes(2);
    } finally {
      globalThis.removeEventListener('meridian:build-changed', changed);
      c.dispose();
    }
  });

  it('announces once even if a second build frame arrives before the stream closes', async () => {
    const refresh = vi.fn(async () => {});
    const { c } = client(refresh);
    const changed = vi.fn();
    globalThis.addEventListener('meridian:build-changed', changed);
    try {
      c.setNames(['members']);
      const first = live()[0]!;
      first.open();
      await flush(600);
      first.send('build', { id: 'build-new' });
      first.send('build', { id: 'build-newer' });
      expect(changed).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.removeEventListener('meridian:build-changed', changed);
      c.dispose();
    }
  });
});
