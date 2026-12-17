import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatShowing, keptPaths, quietWrites } from '@/lib/kept';
import { FakeCaches } from './lib/fake-caches';

const toast = vi.hoisted(() => vi.fn());
vi.mock('@/components/ui/toast', () => ({ toast }));
vi.mock('next/offline', () => ({ useOffline: () => false }));

const NOW = Date.parse('2026-12-17T12:00:00Z');
const DAY = 86_400_000;

function fakeCache(entries: { at: number; url: string }[]) {
  const caches = new FakeCaches();
  return {
    caches,
    async seed() {
      const cache = await caches.open('meridian-pages-v1');
      for (const { url, at } of entries) await cache.put(url, new Response('page', { headers: { 'x-kept': String(at) } }));
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.doUnmock('@/app.config');
  vi.resetModules();
});

describe('formatShowing', () => {
  it('prints the time alone for a page kept today', () => {
    expect(formatShowing(new Date('2026-12-17T09:00:00Z'), new Date('2026-12-17T15:30:00Z'))).toBe('showing 09:00');
    expect(formatShowing(Date.parse('2026-12-17T09:00:00Z'), NOW)).toBe('showing 09:00');
  });

  it('says yesterday for a page kept the day before', () => {
    expect(formatShowing(new Date('2026-12-16T09:00:00Z'), NOW)).toBe('showing yesterday 09:00');
  });

  it('names the day and month for an older page', () => {
    expect(formatShowing(new Date('2026-12-14T09:00:00Z'), NOW)).toBe('showing 14 Dec, 09:00');
    expect(formatShowing(new Date('2026-12-01T23:05:00Z'), NOW)).toBe('showing 1 Dec, 23:05');
  });

  it('prints nothing for a date that is not one', () => {
    expect(formatShowing(new Date('not a date'), NOW)).toBe('');
    expect(formatShowing(NOW, new Date('not a date'))).toBe('');
  });
});

describe('keptPaths', () => {
  it('lists the pages kept within seven days, query and detail pages included, and skips the offline and sign-in pages', async () => {
    vi.useFakeTimers({ now: NOW });
    const { caches, seed } = fakeCache([
      { url: '/', at: NOW - 1000 },
      { url: '/members', at: NOW - DAY },
      { url: '/members/mem_1?tab=activity', at: NOW - 2 * DAY },
      { url: '/seven-days', at: NOW - 7 * DAY },
      { url: '/eight-days', at: NOW - 7 * DAY - 1 },
      { url: '/offline', at: NOW - 1000 },
      { url: '/sign-in', at: NOW - 1000 },
    ]);
    await seed();
    vi.stubGlobal('caches', caches);
    const kept = await keptPaths();
    expect([...kept.keys()].sort()).toEqual(['/', '/members', '/members/mem_1?tab=activity', '/seven-days']);
    expect(kept.get('/')).toBe(NOW - 1000);
    expect(kept.get('/members/mem_1?tab=activity')).toBe(NOW - 2 * DAY);
  });

  it('lists at most the newest thirty pages', async () => {
    vi.useFakeTimers({ now: NOW });
    const { caches, seed } = fakeCache(Array.from({ length: 31 }, (_, i) => ({ url: `/p${i}`, at: NOW - i * 1000 })));
    await seed();
    vi.stubGlobal('caches', caches);
    const kept = await keptPaths();
    expect(kept.size).toBe(30);
    expect(kept.has('/p0')).toBe(true);
    expect(kept.has('/p29')).toBe(true);
    expect(kept.has('/p30')).toBe(false);
  });

  it('lists nothing when the device has no cache storage', async () => {
    vi.stubGlobal('caches', undefined);
    await expect(keptPaths()).resolves.toEqual(new Map());
  });

  it('lists nothing and asks for no cache when app.offlineDays is 0', async () => {
    vi.resetModules();
    vi.doMock('@/app.config', async (original) => {
      const real = await original<typeof import('@/app.config')>();
      return { ...real, app: { ...real.app, offlineDays: 0 } };
    });
    const fresh = await import('@/lib/kept');
    const caches = new FakeCaches();
    const cache = await caches.open('meridian-pages-v1');
    await cache.put('/', new Response('page', { headers: { 'x-kept': String(Date.now()) } }));
    const spy = vi.spyOn(caches, 'open');
    vi.stubGlobal('caches', caches);
    await expect(fresh.keptPaths()).resolves.toEqual(new Map());
    expect(spy).not.toHaveBeenCalled();
  });

  it('follows app.offlineDays when it is another number of days', async () => {
    vi.useFakeTimers({ now: NOW });
    vi.resetModules();
    vi.doMock('@/app.config', async (original) => {
      const real = await original<typeof import('@/app.config')>();
      return { ...real, app: { ...real.app, offlineDays: 2 } };
    });
    const fresh = await import('@/lib/kept');
    const { caches, seed } = fakeCache([
      { url: '/two', at: NOW - 2 * DAY },
      { url: '/three', at: NOW - 2 * DAY - 1 },
    ]);
    await seed();
    vi.stubGlobal('caches', caches);
    const kept = await fresh.keptPaths();
    expect([...kept.keys()]).toEqual(['/two']);
  });
});

describe('quietWrites', () => {
  it('returns what the wrapped request returns and lets its failure through', async () => {
    await expect(quietWrites(async () => 42)).resolves.toBe(42);
    const error = new Error('no');
    await expect(quietWrites(async () => { throw error; })).rejects.toBe(error);
  });
});
