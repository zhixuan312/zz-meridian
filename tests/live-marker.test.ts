// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ctx = vi.hoisted(() => ({ viewAs: undefined as string | undefined }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name === 'zz_meridian_view_as' && ctx.viewAs !== undefined ? { name, value: ctx.viewAs } : undefined),
    set: () => {},
  }),
  headers: async () => new Headers(),
}));

import { GET } from '../app/api/live/route';
import { authorizationKeyOf, resolveAccess } from '@/data/access';
import { members } from '@/data/collections';
import { KEPT_COOKIE, KEPT_MAX_AGE, KEPT_SIGNED_OUT, keptStamp, newKeptMarker } from '@/lib/kept-cookie';

const open = (headers: Record<string, string> = {}, url = 'http://localhost/api/live') => GET(new Request(url, { headers }));
const markerIn = (res: Response) => {
  const header = res.headers.get('set-cookie');
  if (!header) return null;
  const match = new RegExp(`^${KEPT_COOKIE}=([^;]+)`).exec(header);
  return match ? { raw: header, value: decodeURIComponent(match[1]!) } : null;
};
const cookie = (value: string) => ({ cookie: `${KEPT_COOKIE}=${encodeURIComponent(value)}` });

beforeEach(() => { ctx.viewAs = undefined; });
afterEach(() => { ctx.viewAs = undefined; });

describe('GET /api/live keeps the device marker in step with who is signed in', () => {
  it('gives a signed-in device with no marker a fresh one carrying its grant stamp', async () => {
    const scope = await resolveAccess();
    const res = await open();
    expect(res.status).toBe(400);
    const marker = markerIn(res);
    expect(marker).not.toBeNull();
    expect(keptStamp(marker!.value)).toBe(scope.authorizationKey);
    expect(marker!.raw).toContain('Path=/');
    expect(marker!.raw).toContain(`Max-Age=${KEPT_MAX_AGE}`);
    expect(marker!.raw).toContain('SameSite=Lax');
    expect(marker!.raw).not.toMatch(/HttpOnly/i);
    expect(marker!.raw).not.toContain('Secure');
  });

  it('marks a https marker Secure and leaves a matching stamp alone', async () => {
    const scope = await resolveAccess();
    const secure = await open({ 'x-forwarded-proto': 'https' });
    expect(markerIn(secure)?.raw).toContain('Secure');
    const same = await open(cookie(newKeptMarker(scope.authorizationKey)));
    expect(markerIn(same)).toBeNull();
  });

  it('replaces a marker whose stamp differs, because the grants or the person changed', async () => {
    const before = await resolveAccess();
    const stale = newKeptMarker('demo:someone-else:Owner:');
    const res = await open(cookie(stale));
    const marker = markerIn(res);
    expect(marker).not.toBeNull();
    expect(marker!.value).not.toBe(stale);
    expect(keptStamp(marker!.value)).toBe(before.authorizationKey);
    const target = (await members.query({ where: [{ field: 'id', op: 'eq', value: 'members_5' }] })).rows[0]!;
    ctx.viewAs = 'members_5';
    const switched = await open(cookie(newKeptMarker(before.authorizationKey)));
    expect(keptStamp(markerIn(switched)!.value)).toBe(authorizationKeyOf(target));
  });

  it('sends the constant signed-out marker on a 401 only when one was on the device, and with https it is Secure', async () => {
    ctx.viewAs = 'members_999';
    const withMarker = await open({ ...cookie('old:demo:members_1:Owner:'), 'x-forwarded-proto': 'https' });
    expect(withMarker.status).toBe(401);
    const marker = markerIn(withMarker);
    expect(marker?.value).toBe(KEPT_SIGNED_OUT);
    expect(marker?.raw).toContain('Secure');
    expect(marker?.raw).not.toMatch(/HttpOnly/i);
    const without = await open();
    expect(without.status).toBe(401);
    expect(markerIn(without)).toBeNull();
  });

  it('ends an open stream when the grant behind it changes', async () => {
    const ac = new AbortController();
    const res = await GET(new Request('http://localhost/api/live?collections=members', { signal: ac.signal }));
    expect(res.status).toBe(200);
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let text = '';
    let done = false;
    void (async () => {
      for (;;) {
        const chunk = await reader.read().catch(() => ({ done: true as const, value: undefined }));
        if (chunk.done) { done = true; return; }
        text += dec.decode(chunk.value);
      }
    })();
    await vi.waitFor(() => expect(text).toContain('event: resync'));
    ctx.viewAs = 'members_12';
    const newcomer = await members.create!({ name: 'Marker Person', email: 'marker@northwind.example', role: 'Member', team: 'Support', status: 'Active', joined: '2026-10-05', lastActive: null, addOns: [] });
    try {
      await vi.waitFor(() => expect(done).toBe(true));
      expect(text).not.toContain('event: change');
    } finally {
      await members.remove!([newcomer.id]);
      ac.abort();
      await reader.cancel().catch(() => {});
    }
  });
});
