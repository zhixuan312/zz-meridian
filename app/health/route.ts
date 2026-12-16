import { headers } from 'next/headers';
import pkg from '../../package.json';

/**
 * `GET /health`: JSON saying the app is up and which version is running, open in every mode and never cached.
 * Reading `headers()` makes the route run at request time instead of being prerendered into the build;
 * `cache-control: no-store` keeps proxies and browsers from keeping the answer.
 */
export async function GET(): Promise<Response> {
  await headers();
  return new Response(JSON.stringify({ ok: true, release: pkg.version }), {
    status: 200,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}
