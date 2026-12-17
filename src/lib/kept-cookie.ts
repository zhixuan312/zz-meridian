/**
 * The cookie that tells the service worker and the page a person's kept pages no longer belong to who is signed in.
 * Shared by server code and the worker's request classifier: the value is a random marker, optionally followed by
 * `:` and a grant stamp; any change clears every kept page on the device.
 */
export const KEPT_COOKIE = 'zz_meridian_kept';
export const KEPT_MAX_AGE = 365 * 24 * 3600;
/** The marker a sign-out writes: constant, so opening the sign-in page again never looks like another change. */
export const KEPT_SIGNED_OUT = 'signed-out:';

/** A fresh marker, with the grant stamp it belongs to when the server knows it. */
export function newKeptMarker(stamp = ''): string {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  return `${random}:${stamp}`;
}

/** The grant stamp a marker carries: everything after its first colon, empty when it has none. */
export function keptStamp(marker: string): string {
  const at = marker.indexOf(':');
  return at < 0 ? '' : marker.slice(at + 1);
}

/** The `Cookie` header value for a marker. `encodeURIComponent` keeps a stamp's colons safe; reads decode. */
export function keptCookieHeader(value: string, secure: boolean): string {
  return `${KEPT_COOKIE}=${encodeURIComponent(value)}; Path=/; Max-Age=${KEPT_MAX_AGE}; SameSite=Lax${secure ? '; Secure' : ''}`;
}

/** The marker in a raw `Cookie` request header, or null when the request has none. */
export function keptCookieOf(header: string | null): string | null {
  if (!header) return null;
  const match = header.match(/(?:^|;\s*)zz_meridian_kept=([^;]*)/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]!);
  } catch {
    return match[1]!;
  }
}
