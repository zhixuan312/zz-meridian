/**
 * Server half of the kept-page marker: writes the one non-HttpOnly cookie whose change tells every page, worker and
 * live connection on a device that the person's kept pages no longer belong to who is signed in. Server actions and
 * the data boundary call `markKeptClear`; the proxy and `/api/live` write the same cookie on their own responses.
 */
import { cookies, headers } from 'next/headers';
import { KEPT_COOKIE, KEPT_MAX_AGE, newKeptMarker } from '@/lib/kept-cookie';

/** Write a fresh marker, with the grant stamp when the caller knows it. Safe outside a request (a test, a script). */
export async function markKeptClear(stamp = ''): Promise<void> {
  try {
    const secure = (await headers()).get('x-forwarded-proto') === 'https';
    (await cookies()).set(KEPT_COOKIE, newKeptMarker(stamp), {
      httpOnly: false,
      path: '/',
      sameSite: 'lax',
      maxAge: KEPT_MAX_AGE,
      secure,
    });
  } catch {
    // No request context: there is no browser cookie to change.
  }
}
