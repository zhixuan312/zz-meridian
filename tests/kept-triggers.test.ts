// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ctx = vi.hoisted(() => ({
  viewAs: undefined as string | undefined,
  secure: false,
  set: [] as { name: string; value: string; options?: Record<string, unknown> }[],
}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(ctx.secure ? { 'x-forwarded-proto': 'https' } : {}),
  cookies: async () => ({
    get: (name: string) => (name === 'zz_meridian_view_as' && ctx.viewAs !== undefined ? { name, value: ctx.viewAs } : undefined),
    set: (name: string, value: string, options?: Record<string, unknown>) => { ctx.set.push({ name, value, options }); },
  }),
}));

import { authorizationKeyOf, resolveAccess } from '@/data/access';
import { members } from '@/data/collections';
import { assignMemberRole, membersFor } from '@/data/member-mutations';
import { chooseViewAs } from '@/data/view-as';
import { KEPT_COOKIE, KEPT_MAX_AGE, keptStamp } from '@/lib/kept-cookie';

const keptSets = () => ctx.set.filter((s) => s.name === KEPT_COOKIE);
const rowOf = async (id: string) => (await members.query({ where: [{ field: 'id', op: 'eq', value: id }] })).rows[0]!;

beforeEach(() => { ctx.viewAs = undefined; ctx.secure = false; ctx.set.length = 0; });

describe('every change of who is signed in or what they may see clears kept pages', () => {
  it('stamps a fresh marker on the chosen person when View as switches person', async () => {
    ctx.secure = true;
    const target = await rowOf('members_4');
    await chooseViewAs('members_4');
    expect(keptSets()).toHaveLength(1);
    expect(keptStamp(keptSets()[0]!.value)).toBe(authorizationKeyOf(target));
    expect(keptSets()[0]!.options).toEqual({ httpOnly: false, path: '/', sameSite: 'lax', maxAge: KEPT_MAX_AGE, secure: true });
    expect(ctx.set.find((s) => s.name === 'zz_meridian_view_as')?.value).toBe('members_4');
  });

  it('sets nothing, kept marker included, when the person cannot be chosen', async () => {
    await expect(chooseViewAs('members_999')).rejects.toThrow();
    expect(ctx.set).toEqual([]);
  });

  it('stamps the caller\'s marker when a role or add-on changes', async () => {
    const scope = await resolveAccess();
    try {
      await assignMemberRole({ id: 'members_4', role: 'Viewer', addOns: [] });
      expect(keptSets()).toHaveLength(1);
      expect(keptStamp(keptSets()[0]!.value)).toBe(scope.authorizationKey);
      // A repeat changes nothing, so it clears nothing either.
      ctx.set.length = 0;
      await assignMemberRole({ id: 'members_4', role: 'Viewer', addOns: [] });
      expect(keptSets()).toEqual([]);
    } finally {
      await members.update!(['members_4'], { role: 'Member', addOns: [] });
    }
  });

  it('stamps a marker on a status change and on a removal, and not on a refused write', async () => {
    const scope = await resolveAccess();
    const collection = membersFor(scope);
    try {
      await collection.update!(['members_4'], { status: 'Suspended' });
      expect(keptSets()).toHaveLength(1);
      expect(keptStamp(keptSets()[0]!.value)).toBe(scope.authorizationKey);
    } finally {
      await members.update!(['members_4'], { status: 'Active' });
    }
    ctx.set.length = 0;
    await expect(collection.update!(['members_1'], { status: 'Suspended' })).rejects.toThrow();
    await expect(assignMemberRole({ id: 'members_4', role: 'Nope' as never, addOns: [] })).rejects.toThrow();
    expect(keptSets()).toEqual([]);

    const temp = await members.create!({ name: 'Temporary Person', email: 'temporary@northwind.example', role: 'Member', team: 'Support', status: 'Active', joined: '2026-10-05', lastActive: null, addOns: [] });
    ctx.set.length = 0;
    await collection.remove!([temp.id]);
    expect(keptSets()).toHaveLength(1);
    expect(keptStamp(keptSets()[0]!.value)).toBe(scope.authorizationKey);
    expect(await members.query({ where: [{ field: 'id', op: 'eq', value: temp.id }] })).toMatchObject({ rows: [] });
  });
});
