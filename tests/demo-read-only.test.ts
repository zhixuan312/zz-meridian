// @vitest-environment node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined, set: () => {} }),
  headers: async () => new Headers(),
}));

import { AccessDenied, chromeAccess, collectionFor, resolveAccess } from '@/data/access';
import { collections, members, requests, tickets } from '@/data/collections';
import { assignMemberRole } from '@/data/member-mutations';
import { READ_ONLY_MESSAGE, ReadOnlyError } from '@/lib/demo-read-only';
import { GET as exportRequests } from '../app/api/export/requests/route';
import { POST as postAssistant } from '../app/api/assistant/route';
import { GET as health } from '../app/health/route';
import { createKey, revokeKey } from '../app/(dashboard)/keys/actions';
import { assignRole, inviteMember, removeMember, setMemberStatus } from '../app/(dashboard)/members/actions';
import { createTicket, updateTicket } from '../app/(dashboard)/operations-tickets/actions';
import { replayRequest } from '../app/(dashboard)/requests/[id]/actions';
import { saveWorkspace } from '../app/(dashboard)/settings/actions';

const ROOT = path.resolve(import.meta.dirname, '..');

beforeEach(() => { process.env.DEMO_READ_ONLY = '1'; });
afterEach(() => { delete process.env.DEMO_READ_ONLY; });

describe('the read-only public demo', () => {
  it('refuses every write of every collection, while reads and filters still work', async () => {
    const scope = await resolveAccess();
    const totals = async () => Promise.all(collections.map(async (c) => (await c.query({})).total));
    const before = await totals();
    for (const c of collections) {
      const bound = collectionFor(scope, c.name);
      expect(bound.name, c.name).toBe(c.name);
      for (const op of ['create', 'update', 'remove'] as const) {
        const call = op === 'create'
          ? bound.create!({})
          : op === 'update' ? bound.update!(['__probe__'], {}) : bound.remove!(['__probe__']);
        const error: unknown = await Promise.resolve(call).then(() => null, (e: unknown) => e);
        expect(error, `${c.name}:${op}`).toBeInstanceOf(ReadOnlyError);
        expect((error as Error).message, `${c.name}:${op}`).toBe(READ_ONLY_MESSAGE);
      }
      const read = await bound.query({ limit: 1 });
      expect(Array.isArray(read.rows), c.name).toBe(true);
      expect(typeof read.total, c.name).toBe('number');
    }
    expect(await totals()).toEqual(before);
  });

  it('refuses the member role path that writes the collections directly', async () => {
    const target = (await members.query({ where: [{ field: 'role', op: 'eq', value: 'Member' }, { field: 'status', op: 'eq', value: 'Active' }] })).rows[0]!;
    const before = await members.query({ where: [{ field: 'id', op: 'eq', value: target.id }] });
    await expect(assignMemberRole({ id: String(target.id), role: 'Viewer', addOns: [] })).rejects.toBeInstanceOf(ReadOnlyError);
    expect(await members.query({ where: [{ field: 'id', op: 'eq', value: target.id }] })).toEqual(before);
  });

  it('answers every write action with the demo sentence and creates no key secret', async () => {
    const scope = await resolveAccess();
    const member = (await members.query({ where: [{ field: 'role', op: 'eq', value: 'Member' }, { field: 'status', op: 'eq', value: 'Active' }] })).rows[0]!;
    const key = (await collectionFor(scope, 'keys').query({ limit: 1 })).rows[0]!;
    const ticket = (await tickets.query({ limit: 1 })).rows[0]!;
    const failedRequest = (await requests.query({})).rows.find((r) => r.status >= 500 || r.status === 429)!;

    const results = [
      await inviteMember({ name: 'Read Only', email: 'read.only@example.com', role: 'Member', team: member.team }),
      await setMemberStatus(String(member.id), 'Suspended'),
      await removeMember(String(member.id)),
      await assignRole({ id: String(member.id), role: 'Viewer', addOns: [] }),
      await createKey({ name: 'Read-only key', env: 'test', scopes: ['messages'] }),
      await revokeKey(String(key.id)),
      await createTicket({ title: ticket.title, service: ticket.service, priority: ticket.priority, assigneeId: ticket.assigneeId, summary: ticket.summary }),
      await updateTicket(String(ticket.id), { summary: 'Read-only change' }),
      await saveWorkspace({ name: 'Read-only workspace' }),
      await replayRequest(String(failedRequest.id)),
    ];
    for (const result of results) expect(result).toEqual({ ok: false, error: READ_ONLY_MESSAGE });
    const created = results[4] as Record<string, unknown>;
    expect('key' in created).toBe(false);
    expect(JSON.stringify(created)).not.toMatch(/zzm_(live|test)_/);
  });

  it('keeps reads, filters, the CSV export, View as and the persona list working', async () => {
    const scope = await resolveAccess();
    const filtered = await collectionFor(scope, 'requests').query({ where: [{ field: 'statusClass', op: 'eq', value: '2xx' }], limit: 1 });
    expect(filtered.total).toBeGreaterThan(0);
    const csv = await exportRequests(new Request('http://localhost/api/export/requests?status=2xx'));
    expect(csv.status).toBe(200);
    expect(csv.headers.get('content-type')).toMatch(/^text\/csv/);
    expect((await csv.text()).length).toBeGreaterThan(0);

    const chrome = await chromeAccess();
    expect(chrome.viewAs?.options.map((o) => o.id)).toEqual(['members_1', 'members_2', 'members_4', 'members_5', 'members_12']);
    await expect(chrome.viewAs!.choose('members_12')).resolves.toBeUndefined();
    expect(() => collectionFor({ ...scope, tenantId: 'other' }, 'members')).toThrow(AccessDenied);
  });

  it('answers the assistant route 404 when read-only, even when ASSISTANT_* is set and the body is valid', async () => {
    Object.assign(process.env, { ASSISTANT_PROVIDER: 'anthropic', ASSISTANT_API_KEY: 'k', ASSISTANT_MODEL: 'm' });
    const res = await postAssistant(new Request('http://localhost/api/assistant', {
      method: 'POST',
      body: JSON.stringify({ messages: [{ id: 'u1', role: 'user', parts: [{ type: 'text', text: 'hello' }] }], page: { path: '/members', title: 'Members', text: '' } }),
    }));
    expect(res.status).toBe(404);
    const malformed = await postAssistant(new Request('http://localhost/api/assistant', { method: 'POST', body: '{not json' }));
    expect(malformed.status).toBe(404);
  });

  it('answers GET /health with ok and release as JSON, using APP_RELEASE when set and the package version otherwise, and no cache', async () => {
    const version = (JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;
    const saved = process.env.APP_RELEASE;
    const answer = async (expected: string) => {
      const res = await health();
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('application/json');
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(await res.text()).toBe(expected);
    };
    try {
      delete process.env.APP_RELEASE;
      await answer(JSON.stringify({ ok: true, release: version }));
      process.env.APP_RELEASE = '';
      await answer(JSON.stringify({ ok: true, release: version }));
      process.env.APP_RELEASE = '0.39.9-abc1234';
      await answer('{"ok":true,"release":"0.39.9-abc1234"}');
    } finally {
      if (saved === undefined) delete process.env.APP_RELEASE; else process.env.APP_RELEASE = saved;
    }
  });
});

describe('the container start check', () => {
  it('refuses to start unless DEMO_PASSWORD or DEMO_READ_ONLY=1 is set', () => {
    const dockerfile = fs.readFileSync(path.join(ROOT, 'Dockerfile'), 'utf8');
    const line = dockerfile.split('\n').find((l) => l.startsWith('CMD '));
    expect(line).toBeTruthy();
    const argv = JSON.parse(line!.slice(4)) as string[];
    expect(argv.slice(0, 2)).toEqual(['sh', '-c']);
    const guard = argv[2]!.replace(/exec node_modules\/\.bin\/next start[^;]*$/, 'exit 0');
    expect(guard).not.toMatch(/next start/);
    const base = { ...process.env };
    delete base.DEMO_PASSWORD;
    delete base.DEMO_READ_ONLY;
    const run = (env: NodeJS.ProcessEnv) => spawnSync('sh', ['-c', guard], { env }).status;
    expect(run({ ...base })).toBe(1);
    expect(run({ ...base, DEMO_PASSWORD: '' })).toBe(1);
    expect(run({ ...base, DEMO_READ_ONLY: 'true' })).toBe(1);
    expect(run({ ...base, DEMO_PASSWORD: 'secret' })).toBe(0);
    expect(run({ ...base, DEMO_READ_ONLY: '1' })).toBe(0);
  });
});
