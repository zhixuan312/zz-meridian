import { headers } from 'next/headers';
import pkg from '../../package.json';

/**
 * `GET /health`: the running version and nothing else, open in every mode and never cached. Reading `headers()` makes
 * the route run at request time instead of being prerendered into the build; `cache-control: no-store` keeps proxies
 * and browsers from keeping the answer.
 */
export async function GET(): Promise<Response> {
  await headers();
  return new Response(pkg.version, {
    status: 200,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}
