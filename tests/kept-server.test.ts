// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ctx = vi.hoisted(() => ({
  secure: false,
  fail: false,
  set: [] as { name: string; value: string; options?: Record<string, unknown> }[],
}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(ctx.secure ? { 'x-forwarded-proto': 'https' } : {}),
  cookies: async () => {
    if (ctx.fail) throw new Error('no request context');
    return {
      get: () => undefined,
      set: (name: string, value: string, options?: Record<string, unknown>) => { ctx.set.push({ name, value, options }); },
    };
  },
}));

import { KEPT_COOKIE, KEPT_MAX_AGE, keptStamp } from '@/lib/kept-cookie';
import { markKeptClear } from '@/lib/kept-server';

beforeEach(() => { ctx.secure = false; ctx.fail = false; ctx.set.length = 0; });

describe('markKeptClear', () => {
  it('writes one fresh non-HttpOnly marker with the grant stamp and a year lifetime', async () => {
    await markKeptClear('demo:members_4:Viewer:');
    await markKeptClear('demo:members_4:Viewer:');
    expect(ctx.set).toHaveLength(2);
    expect(ctx.set.map((s) => s.name)).toEqual([KEPT_COOKIE, KEPT_COOKIE]);
    expect(ctx.set[0]!.value).not.toBe(ctx.set[1]!.value);
    expect(keptStamp(ctx.set[0]!.value)).toBe('demo:members_4:Viewer:');
    expect(ctx.set[0]!.options).toEqual({ httpOnly: false, path: '/', sameSite: 'lax', maxAge: KEPT_MAX_AGE, secure: false });
  });

  it('marks it Secure behind https and leaves the stamp empty when no caller gave one', async () => {
    ctx.secure = true;
    await markKeptClear();
    expect(ctx.set[0]!.options).toEqual({ httpOnly: false, path: '/', sameSite: 'lax', maxAge: KEPT_MAX_AGE, secure: true });
    expect(keptStamp(ctx.set[0]!.value)).toBe('');
  });

  it('does nothing outside a request instead of failing a write or a script', async () => {
    ctx.fail = true;
    await expect(markKeptClear('demo:members_1:Owner:')).resolves.toBeUndefined();
    expect(ctx.set).toEqual([]);
  });
});
