/**
 * A password in front of the whole product, for a demo deployment: an HttpOnly cookie holding an expiry and its HMAC.
 * It is closed only when `DEMO_PASSWORD` is set; without it (local development, and every product that never sets it)
 * nothing is gated. The key is derived from `DEMO_SECRET` (or, without it, from `DEMO_PASSWORD`), so a session survives
 * restarts and redeploys, and changing either signs everyone out. A session lasts 30 days and is renewed when a visit
 * finds it past half its life. Server only.
 */
import crypto from 'node:crypto';
import { logoSource } from '@/lib/logo';
import { LAUNCH_PATHS } from '@/lib/launch';

export const COOKIE = 'zz_meridian_demo';
/**
 * The cookie that names who the demo is signed in as, written by the sign-in and the View as action. It lasts as long
 * as the session and is renewed with it, so a browser restart reopens as the person chosen, not as the default.
 */
export const VIEW_AS_COOKIE = 'zz_meridian_view_as';
export const MAX_AGE = 30 * 24 * 3600;

const password = () => process.env.DEMO_PASSWORD ?? '';
/** Whether the gate is closed: only when a password is configured. */
export const gated = () => password() !== '';
const key = () => crypto.createHmac('sha256', process.env.DEMO_SECRET || password()).update('zz-meridian-demo-session-v1').digest();
const sign = (expires: number | string) => crypto.createHmac('sha256', key()).update(String(expires)).digest('hex');

/** A fresh session value: expiry.signature. */
export function token(): string {
  const expires = Math.floor(Date.now() / 1000) + MAX_AGE;
  return `${expires}.${sign(expires)}`;
}

/** The session's expiry in seconds when the cookie value is genuine and unexpired, else 0. */
export function expiresOf(value: string | undefined): number {
  const m = value?.match(/^([0-9]+)\.([0-9a-f]{64})$/);
  if (!m || Number(m[1]) < Date.now() / 1000) return 0;
  const a = Buffer.from(m[2]!, 'hex');
  const b = Buffer.from(sign(m[1]!), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? Number(m[1]) : 0;
}

const ICON_EXTS = ['', '.svg', '.png', '.ico', '.jpg', '.jpeg'];
const ICON_PATHS = new Set(['/favicon.ico', ...['/icon', '/apple-icon'].flatMap((p) => ICON_EXTS.map((ext) => p + ext))]);
/** The install and offline files a browser fetches without a session: the manifest, its six icons, the worker and the offline page. The iPhone launch pictures are the separate exact list in `@/lib/launch`. */
const INSTALL_PATHS = new Set([
  '/manifest.webmanifest',
  '/sw.js',
  '/offline',
  ...['any-32', 'any-180', 'any-192', 'any-512', 'maskable-192', 'maskable-512'].map((icon) => `/icons/${icon}`),
]);

/**
 * Whether the gate leaves `pathname` open beside the sign-in page and `/health`: the icon files Next serves from
 * `app/` and the browser's `/favicon.ico`, the manifest, install icons, the iPhone launch pictures, service worker and
 * offline page, and the product's drawings (`app.logo`, `app.logoDark`, `app.icon`) where each is a local SVG path. Exact
 * paths only: a prefix would also leave open `/icons`, `/launch` or `/logo.svg.map`, which are not these files.
 */
export function openPath(pathname: string, ...drawings: unknown[]): boolean {
  if (ICON_PATHS.has(pathname) || INSTALL_PATHS.has(pathname) || LAUNCH_PATHS.has(pathname)) return true;
  return drawings.some((drawing) => logoSource(drawing) === pathname);
}

/** Compares with the configured password in constant time, whatever the lengths. */
export function samePassword(given: string): boolean {
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(password()).digest();
  return gated() && crypto.timingSafeEqual(a, b);
}
