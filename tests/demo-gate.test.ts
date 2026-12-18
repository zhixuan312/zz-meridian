// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { COOKIE, MAX_AGE, VIEW_AS_COOKIE, expiresOf, gated, openPath, samePassword, token } from '@/lib/demo-gate';
import { LAUNCH_IMAGES } from '@/lib/launch';

vi.mock('@/app.config', () => ({ app: { logo: '/logo.svg' } }));

import { proxy } from '../proxy';

const request = (path: string, { cookie, method = 'GET' }: { cookie?: string; method?: string } = {}) =>
  new NextRequest(`https://demo.example${path}`, { method, headers: cookie ? { cookie: `${COOKIE}=${cookie}` } : {} });

afterEach(() => { delete process.env.DEMO_PASSWORD; delete process.env.DEMO_SECRET; });

describe('the demo gate, without DEMO_PASSWORD', () => {
  it('is open: every route passes and no password matches', () => {
    expect(gated()).toBe(false);
    expect(samePassword('')).toBe(false);
    expect(proxy(request('/')).headers.get('location')).toBeNull();
    expect(proxy(request('/api/export/requests')).status).toBe(200);
  });
});

describe('the demo gate, with DEMO_PASSWORD', () => {
  beforeEach(() => { process.env.DEMO_PASSWORD = 'open sesame'; });

  it('accepts the password and nothing else', () => {
    expect(samePassword('open sesame')).toBe(true);
    expect(samePassword('open sesam')).toBe(false);
    expect(samePassword('')).toBe(false);
  });
  it('signs a session it can read back, and refuses a forged, an expired or a re-keyed one', () => {
    const t = token();
    expect(expiresOf(t)).toBeGreaterThan(Date.now() / 1000 + MAX_AGE - 5);
    expect(expiresOf(`${Number(t.split('.')[0]) + 1}.${t.split('.')[1]}`)).toBe(0);
    expect(expiresOf(`1.${t.split('.')[1]}`)).toBe(0);
    expect(expiresOf(undefined)).toBe(0);
    process.env.DEMO_SECRET = 'rotated';
    expect(expiresOf(t)).toBe(0);
  });
  it('sends a visitor without a session to the sign-in page, and answers an API with 401', () => {
    const page = proxy(request('/system'));
    expect(page.status).toBe(303);
    expect(new URL(page.headers.get('location')!).pathname).toBe('/sign-in');
    expect(proxy(request('/api/assistant', { method: 'POST' })).status).toBe(401);
  });
  it('lets a session through, and renews one past half its life', () => {
    const fresh = proxy(request('/', { cookie: token() }));
    expect(fresh.headers.get('location')).toBeNull();
    expect(fresh.cookies.get(COOKIE)).toBeUndefined();
    vi.useFakeTimers();
    try {
      const t = token();
      vi.setSystemTime(Date.now() + 20 * 24 * 3600 * 1000);
      const renewed = proxy(request('/', { cookie: t })).cookies.get(COOKIE)?.value;
      expect(renewed).not.toBe(t);
      expect(expiresOf(renewed)).toBeGreaterThan(expiresOf(t));
      // The persona is renewed with the session, so it cannot run out while the session goes on.
      const both = new NextRequest('https://demo.example/', { headers: { cookie: `${COOKIE}=${t}; ${VIEW_AS_COOKIE}=members_12` } });
      const persona = proxy(both).cookies.get(VIEW_AS_COOKIE);
      expect([persona?.value, persona?.maxAge]).toEqual(['members_12', MAX_AGE]);
    } finally {
      vi.useRealTimers();
    }
  });
  it('signs the demo out when the sign-in page is opened, and leaves the sign-in itself alone', () => {
    expect(proxy(request('/sign-in')).status).toBe(200);
    expect(proxy(request('/sign-in', { cookie: token() })).cookies.get(COOKIE)?.value).toBe('');
    expect(proxy(request('/sign-in', { cookie: token(), method: 'POST' })).cookies.get(COOKIE)).toBeUndefined();
  });
});

describe('the paths the gate leaves open', () => {
  beforeEach(() => { process.env.DEMO_PASSWORD = 'pw'; });
  const open = (path: string) => !proxy(request(path)).headers.get('location');
  it("are the app's icon and apple-icon in each file form, /favicon.ico and /health, never a route whose name begins like one", () => {
    const icon = ['/icon', '/apple-icon'].flatMap((p) => [p, `${p}.svg`, `${p}.png`, `${p}.ico`, `${p}.jpg`, `${p}.jpeg`]);
    for (const path of [...icon, '/favicon.ico', '/health']) expect(open(path), path).toBe(true);
    for (const path of ['/icons', '/icon.svg/x', '/icon.png.map', '/iconography/marks', '/favicons', '/apple-icons/x', '/apple-icon.jpeg/x', '/healthz', '/']) expect(open(path), path).toBe(false);
  });

  it('include the manifest, the six install icons, the worker and the offline page, each by its exact path', () => {
    for (const path of ['/manifest.webmanifest', '/sw.js', '/offline', '/icons/any-32', '/icons/any-180', '/icons/any-192', '/icons/any-512', '/icons/maskable-192', '/icons/maskable-512']) expect(open(path), path).toBe(true);
    for (const path of ['/manifest.webmanifest.map', '/manifest.json', '/sw.js.map', '/sw.js/x', '/offline/x', '/offline.html', '/icons/any-64', '/icons/any-192.png', '/icons/maskable-1024', '/icons/']) expect(open(path), path).toBe(false);
  });

  it('include all 22 iPhone launch pictures by their exact theme and pixel-size names, and no near miss', () => {
    expect(LAUNCH_IMAGES).toHaveLength(22);
    expect(new Set(LAUNCH_IMAGES).size).toBe(22);
    for (const name of LAUNCH_IMAGES) expect(open(`/launch/${name}`), name).toBe(true);
    for (const path of [
      '/launch', '/launch/', '/launch/dark-1320', '/launch/dark-1320x2868.png', '/launch/dark-1320x2868/', '/launch/dark-1320x2868/x',
      '/launch/dark-1320x2868/map', '/launch/dark-1440x3120', '/launch/dark-440x956', '/launch/sepia-1320x2868', '/launch/Dark-1320x2868',
      '/launch/dark-1320X2868', '/launch/dark-2868x1320', '/launch/dark-1320x2868.map', '/launchx/dark-1320x2868',
      '/launch/light-828x1793', '/launch/light-750x1335', '/launch/light-1398x2034.png', '/launch/light-1386x2034',
    ]) expect(open(path), path).toBe(false);
    expect(openPath('/launch/dark-1320x2868?x=1', undefined)).toBe(false);
  });

  it('compare the path without the query, so a versioned icon address is still left open', () => {
    for (const path of ['/icons/any-192?v=0123abcd', '/icons/maskable-192?v=0123abcd', '/icons/any-512?v=0123abcd', '/icons/maskable-512?v=0123abcd']) expect(open(path), path).toBe(true);
    for (const path of ['/icons/any-64?v=0123abcd', '/icons/any-192.png?v=0123abcd', '/icons/?v=0123abcd']) expect(open(path), path).toBe(false);
  });

  it("include the product's mark (app.logo) by its exact path when it is local, leaving /logos and /logo.svg.map closed", () => {
    expect(open('/logo.svg')).toBe(true);
    for (const path of ['/logos', '/logo.svg.map', '/logo.svg/x', '/brand/logo.svg']) expect(open(path), path).toBe(false);
  });

  it('leaves open a local app.logo in any form logoSource accepts, and never a URL or a prefix', () => {
    for (const logo of ['/logo.svg', '/brand/mark-2.svg']) expect(openPath(logo, logo), logo).toBe(true);
    for (const [path, logo] of [['/logo.svg', undefined], ['/logo.svg', 'https://x.dev/logo.svg'], ['/logo.svg', 'logo.svg'], ['/logo.svg', '/../logo.svg'], ['/logo.png', '/logo.png'], ['/logo.svg?x=1', '/logo.svg?x=1'], ['/logo.svg.map', '/logo.svg'], ['/icons', '/logo.svg'], ['/brand/mark-2.svg', '/logo.svg']] as const) {
      expect(openPath(path, logo), `${path} for ${String(logo)}`).toBe(false);
    }
  });
});
