import { headers } from 'next/headers';
import pkg from '../../package.json';

/**
 * `GET /health`: JSON saying the app is up and which release is running, open in every mode and never cached.
 * `release` is `APP_RELEASE` when it is set and non-empty, otherwise the package version, as in a project made from
 * the template. Reading `headers()` makes the route run at request time instead of being prerendered into the build;
 * `cache-control: no-store` keeps proxies and browsers from keeping the answer.
 */
export async function GET(): Promise<Response> {
  await headers();
  const release = process.env.APP_RELEASE || pkg.version;
  return new Response(JSON.stringify({ ok: true, release }), {
    status: 200,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}
