import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, MAX_AGE, VIEW_AS_COOKIE, expiresOf, gated, token } from '@/lib/demo-gate';

/**
 * The demo's password gate (`src/lib/demo-gate.ts`), open unless `DEMO_PASSWORD` is set. Every route needs a live
 * session except the sign-in page, `/health` and the files a browser fetches for it; an API answers 401 instead of redirecting.
 * Opening the sign-in page signs the demo out, which is what the rail's Sign out does. A visit past half the session's
 * life renews it, and the persona it is signed in as with it.
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (!gated() || ICONS.has(pathname) || pathname === '/health') return NextResponse.next();
  const value = req.cookies.get(COOKIE)?.value;
  if (pathname === '/sign-in') {
    const res = NextResponse.next();
    // A POST here is the sign-in itself, which sets the session; only a visit clears it.
    if (req.method === 'GET' && value) res.cookies.set(COOKIE, '', { path: '/', maxAge: 0 });
    return res;
  }
  const expires = expiresOf(value);
  if (!expires) {
    if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Sign in to the demo first.' }, { status: 401 });
    const to = req.nextUrl.clone();
    to.pathname = '/sign-in';
    to.search = '';
    return NextResponse.redirect(to, 303);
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

/** The tab's icon and the icon files a browser asks for on its own, by their exact paths: a prefix would also leave open
 *  any route whose name begins like one (`/icons`, `/iconography`). */
const ICONS = new Set(['/icon', '/favicon.ico', '/apple-icon']);

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
};
