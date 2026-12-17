/**
 * The cookie that tells the service worker and the page a person's kept pages no longer belong to who is signed in.
 * Shared by server code and the worker's request classifier: the value is a random marker, optionally followed by
 * `:` and a grant stamp; any change clears every kept page on the device.
 */
export const KEPT_COOKIE = 'zz_meridian_kept';
export const KEPT_MAX_AGE = 365 * 24 * 3600;

/** A fresh marker, with the grant stamp it belongs to when the server knows it. */
export function newKeptMarker(stamp = ''): string {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  return `${random}:${stamp}`;
}
