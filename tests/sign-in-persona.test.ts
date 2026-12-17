// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const jar = vi.hoisted(() => ({ set: [] as [string, string, { maxAge?: number }?][] }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined, set: (n: string, v: string, o?: { maxAge?: number }) => { jar.set.push([n, v, o]); } }),
  headers: async () => new Headers(),
}));
vi.mock('next/navigation', async (orig) => ({ ...(await orig<object>()), redirect: (to: string) => { throw new Error(`redirect ${to}`); } }));

import { demoSignIn, signInAs, signOut } from '../app/sign-in/actions';
import { authorizationKeyOf } from '@/data/access';
import { MAX_AGE } from '@/lib/demo-gate';
import { KEPT_COOKIE, KEPT_MAX_AGE, KEPT_SIGNED_OUT, keptStamp } from '@/lib/kept-cookie';
import { members } from '@/data/collections';

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

beforeEach(() => { jar.set.length = 0; vi.stubEnv('DEMO_PASSWORD', 'open-sesame'); });
afterEach(() => { vi.unstubAllEnvs(); });

describe('the gated demo sign-in chooses who to be', () => {
  it('opens the console as the chosen persona after the right password', async () => {
    await expect(demoSignIn({ error: null }, form({ password: 'open-sesame', persona: 'members_12' }))).rejects.toThrow('redirect /');
    expect(jar.set.map(([n]) => n).sort()).toEqual(['zz_meridian_demo', 'zz_meridian_kept', 'zz_meridian_view_as']);
    expect(jar.set.find(([n]) => n === 'zz_meridian_view_as')?.[1]).toBe('members_12');
    const target = (await members.query({ where: [{ field: 'id', op: 'eq', value: 'members_12' }] })).rows[0]!;
    expect(keptStamp(jar.set.find(([n]) => n === KEPT_COOKIE)![1])).toBe(authorizationKeyOf(target));
  });

  it('keeps the persona as long as the session, so a browser restart reopens as the person chosen', async () => {
    await expect(demoSignIn({ error: null }, form({ password: 'open-sesame', persona: 'members_12' }))).rejects.toThrow('redirect /');
    expect(jar.set.map(([n, , o]) => [n, o?.maxAge])).toEqual([['zz_meridian_demo', MAX_AGE], ['zz_meridian_view_as', MAX_AGE], [KEPT_COOKIE, KEPT_MAX_AGE]]);
    jar.set.length = 0;
    await expect(signInAs({}, form({ persona: 'members_4' }))).rejects.toThrow('redirect /');
    expect(jar.set.map(([n, v, o]) => [n, n === KEPT_COOKIE ? keptStamp(v) : v, o?.maxAge])).toEqual([['zz_meridian_view_as', 'members_4', MAX_AGE], [KEPT_COOKIE, authorizationKeyOf((await members.query({ where: [{ field: 'id', op: 'eq', value: 'members_4' }] })).rows[0]!), KEPT_MAX_AGE]]);
  });

  it('sets nothing for a wrong password', async () => {
    expect(await demoSignIn({ error: null }, form({ password: 'nope', persona: 'members_12' }))).toEqual({ error: 'password', persona: 'members_12' });
    expect(jar.set).toEqual([]);
  });

  it('retains the chosen persona when that person became unavailable before submission', async () => {
    const id = 'members_12';
    const previous = (await members.query({ where: [{ field: 'id', op: 'eq', value: id }] })).rows[0]!.status;
    await members.update!([id], { status: 'Suspended' });
    try {
      expect(await demoSignIn({ error: null }, form({ password: 'open-sesame', persona: id }))).toEqual({ error: 'persona', persona: id });
      expect(jar.set).toEqual([]);
    } finally {
      await members.update!([id], { status: previous });
    }
  });

  it('sets nothing for a persona outside the list', async () => {
    expect(await demoSignIn({ error: null }, form({ password: 'open-sesame', persona: 'members_3' }))).toMatchObject({ error: 'persona' });
    expect(jar.set).toEqual([]);
  });
});

describe('signing out', () => {
  it('clears the session and the person in view, writes the signed-out kept marker, and goes to sign-in', async () => {
    await expect(signOut()).rejects.toThrow('redirect /sign-in');
    expect(jar.set.map(([n, v, o]) => [n, v, o?.maxAge])).toEqual([
      ['zz_meridian_demo', '', 0],
      ['zz_meridian_view_as', '', 0],
      [KEPT_COOKIE, KEPT_SIGNED_OUT, KEPT_MAX_AGE],
    ]);
  });
});
