// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { COOKIE, token } from '@/lib/demo-gate';
import { KEPT_COOKIE, KEPT_MAX_AGE, KEPT_SIGNED_OUT } from '@/lib/kept-cookie';

vi.mock('@/app.config', () => ({ app: { logo: '/logo.svg' } }));

import { proxy } from '../proxy';

const request = (path: string, { cookie, kept, method = 'GET', proto }: { cookie?: string; kept?: string; method?: string; proto?: string } = {}) => {
  const parts = [] as string[];
  if (cookie) parts.push(`${COOKIE}=${cookie}`);
  if (kept !== undefined) parts.push(`${KEPT_COOKIE}=${encodeURIComponent(kept)}`);
  return new NextRequest(`https://demo.example${path}`, {
    method,
    headers: { ...(parts.length ? { cookie: parts.join('; ') } : {}), ...(proto ? { 'x-forwarded-proto': proto } : {}) },
  });
};

afterEach(() => { delete process.env.DEMO_PASSWORD; delete process.env.DEMO_SECRET; });

describe('the proxy signs kept pages out with the session', () => {
  it('writes the constant signed-out marker when the sign-in page is opened, and only with a marker already on the device', () => {
    const res = proxy(request('/sign-in', { kept: 'old:demo:members_1:Owner:' }));
    expect(res.status).toBe(200);
    expect(res.cookies.get(KEPT_COOKIE)?.value).toBe(KEPT_SIGNED_OUT);
    expect(res.cookies.get(KEPT_COOKIE)?.httpOnly).toBe(false);
    expect(res.cookies.get(KEPT_COOKIE)?.maxAge).toBe(KEPT_MAX_AGE);
    expect(res.cookies.get(KEPT_COOKIE)?.sameSite).toBe('lax');
    expect(res.cookies.get(KEPT_COOKIE)?.secure).toBe(false);
    expect(proxy(request('/sign-in')).cookies.get(KEPT_COOKIE)).toBeUndefined();
  });

  it('leaves a POST to sign-in alone, since that is the sign-in itself', () => {
    process.env.DEMO_PASSWORD = 'open sesame';
    const res = proxy(request('/sign-in', { kept: 'old:demo:members_1:Owner:', method: 'POST' }));
    expect(res.cookies.get(KEPT_COOKIE)).toBeUndefined();
  });

  it('clears kept pages when a gated session is missing or expired, on a page redirect or an API 401', () => {
    process.env.DEMO_PASSWORD = 'open sesame';
    const page = proxy(request('/system', { kept: 'old:demo:members_1:Owner:', proto: 'https' }));
    expect(page.status).toBe(303);
    expect(page.cookies.get(KEPT_COOKIE)?.value).toBe(KEPT_SIGNED_OUT);
    expect(page.cookies.get(KEPT_COOKIE)?.secure).toBe(true);
    expect(proxy(request('/system')).cookies.get(KEPT_COOKIE)).toBeUndefined();
    const api = proxy(request('/api/assistant', { method: 'POST', kept: 'old:demo:members_1:Owner:', proto: 'https' }));
    expect(api.status).toBe(401);
    expect(api.cookies.get(KEPT_COOKIE)?.value).toBe(KEPT_SIGNED_OUT);
    expect(api.cookies.get(KEPT_COOKIE)?.secure).toBe(true);
    // An expired session is a sign-out too.
    const t = token();
    process.env.DEMO_SECRET = 'rotated';
    const expired = proxy(request('/', { cookie: t, kept: 'old:demo:members_1:Owner:' }));
    expect(expired.status).toBe(303);
    expect(expired.cookies.get(KEPT_COOKIE)?.value).toBe(KEPT_SIGNED_OUT);
  });

  it('keeps the marker on an ordinary gated request and on the paths left open', () => {
    process.env.DEMO_PASSWORD = 'open sesame';
    expect(proxy(request('/', { cookie: token(), kept: 'keep:demo:members_1:Owner:' })).cookies.get(KEPT_COOKIE)).toBeUndefined();
    for (const path of ['/health', '/manifest.webmanifest', '/sw.js', '/offline', '/icon.svg', '/logo.svg']) {
      expect(proxy(request(path, { kept: 'keep:demo:members_1:Owner:' })).cookies.get(KEPT_COOKIE), path).toBeUndefined();
    }
  });
});
