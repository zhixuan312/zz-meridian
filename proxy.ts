import { NextResponse, type NextRequest } from 'next/server';
import { app } from '@/app.config';
import { COOKIE, MAX_AGE, VIEW_AS_COOKIE, expiresOf, gated, openPath, token } from '@/lib/demo-gate';
import { KEPT_COOKIE, KEPT_MAX_AGE, KEPT_SIGNED_OUT } from '@/lib/kept-cookie';

const cfg: { name: string; logo?: string; logoDark?: string; icon?: string } = app;

/**
 * The demo's password gate (`src/lib/demo-gate.ts`), open unless `DEMO_PASSWORD` is set. Every route needs a live
 * session except the sign-in page, `/health`, the icon files a browser fetches for the tab, and the product's own
 * drawings (`app.logo`, `app.logoDark`, `app.icon`) where each is a local path; an API answers 401 instead of redirecting.
 * Opening the sign-in page signs the demo out, which is what the rail's Sign out does. A visit past half the session's
 * life renews it, and the persona it is signed in as with it.
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === '/health' || openPath(pathname, cfg.logo, cfg.logoDark, cfg.icon)) return NextResponse.next();
  const value = req.cookies.get(COOKIE)?.value;
  const kept = { httpOnly: false, path: '/', sameSite: 'lax' as const, maxAge: KEPT_MAX_AGE, secure: req.headers.get('x-forwarded-proto') === 'https' };
  const clearKept = (res: NextResponse) => {
    // The sign-out marker is constant: visiting sign-in again is the same marker, never a second change.
    if (req.cookies.has(KEPT_COOKIE)) res.cookies.set(KEPT_COOKIE, KEPT_SIGNED_OUT, kept);
    return res;
  };
  if (pathname === '/sign-in') {
    const res = NextResponse.next();
    // A POST here is the sign-in itself, which sets the session; only a visit clears it and the kept pages.
    if (req.method === 'GET') {
      if (gated() && value) res.cookies.set(COOKIE, '', { path: '/', maxAge: 0 });
      clearKept(res);
    }
    return res;
  }
  if (!gated()) return NextResponse.next();
  const expires = expiresOf(value);
  if (!expires) {
    if (pathname.startsWith('/api/')) return clearKept(NextResponse.json({ error: 'Sign in to the demo first.' }, { status: 401 }));
    const to = req.nextUrl.clone();
    to.pathname = '/sign-in';
    to.search = '';
    return clearKept(NextResponse.redirect(to, 303));
  }
  const res = NextResponse.next();
  if (expires - Date.now() / 1000 < MAX_AGE / 2) {
    const options = { httpOnly: true, path: '/', sameSite: 'lax', maxAge: MAX_AGE, secure: req.headers.get('x-forwarded-proto') === 'https' } as const;
    res.cookies.set(COOKIE, token(), options);
    const persona = req.cookies.get(VIEW_AS_COOKIE)?.value;
    if (persona) res.cookies.set(VIEW_AS_COOKIE, persona, options);
  }
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
};
