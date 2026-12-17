// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { KEPT_COOKIE, KEPT_MAX_AGE, KEPT_SIGNED_OUT, keptCookieHeader, keptCookieOf, keptStamp, newKeptMarker } from '@/lib/kept-cookie';

describe('the kept-page marker cookie', () => {
  it('names the cookie and how long the browser keeps it', () => {
    expect(KEPT_COOKIE).toBe('zz_meridian_kept');
    expect(KEPT_MAX_AGE).toBe(365 * 24 * 3600);
    expect(KEPT_SIGNED_OUT).toBe('signed-out:');
    expect(keptStamp(KEPT_SIGNED_OUT)).toBe('');
  });

  it('makes a fresh random marker carrying the grant stamp, with a colon before the stamp', () => {
    const one = newKeptMarker('demo:members_1:Owner:');
    const two = newKeptMarker('demo:members_1:Owner:');
    expect(one).not.toBe(two);
    expect(keptStamp(one)).toBe('demo:members_1:Owner:');
    expect(keptStamp(two)).toBe('demo:members_1:Owner:');
    expect(one.slice(0, one.indexOf(':'))).not.toBe('');
  });

  it('defaults the stamp to empty and reads everything after the first colon', () => {
    expect(keptStamp(newKeptMarker())).toBe('');
    expect(keptStamp('abc:def')).toBe('def');
    expect(keptStamp('abc')).toBe('');
    expect(keptStamp('a:b:c')).toBe('b:c');
    expect(keptStamp('')).toBe('');
  });

  it('writes the header with a year lifetime, Lax and Secure only over https', () => {
    const insecure = keptCookieHeader('id:stamp', false);
    expect(insecure).toBe(`${KEPT_COOKIE}=id%3Astamp; Path=/; Max-Age=${KEPT_MAX_AGE}; SameSite=Lax`);
    expect(insecure).not.toContain('Secure');
    expect(insecure).not.toContain('HttpOnly');
    expect(keptCookieHeader('id:stamp', true)).toBe(`${insecure}; Secure`);
  });

  it('reads the marker out of a raw cookie header, including one among other cookies', () => {
    expect(keptCookieOf(null)).toBeNull();
    expect(keptCookieOf('')).toBeNull();
    expect(keptCookieOf('other=1')).toBeNull();
    expect(keptCookieOf(`${KEPT_COOKIE}=abc%3Ademo%3Amembers_1%3AOwner%3A`)).toBe('abc:demo:members_1:Owner:');
    expect(keptCookieOf(`other=1; ${KEPT_COOKIE}=one%3Atwo; another=3`)).toBe('one:two');
    expect(keptCookieOf(`other=zz_meridian_kept=no; ${KEPT_COOKIE}=yes`)).toBe('yes');
    expect(keptCookieOf(`${KEPT_COOKIE}=`)).toBe('');
    // A malformed escape is returned as written rather than throwing.
    expect(keptCookieOf(`${KEPT_COOKIE}=bad%value`)).toBe('bad%value');
  });
});
