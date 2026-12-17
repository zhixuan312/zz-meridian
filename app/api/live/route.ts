import fs from 'node:fs';
import path from 'node:path';
import { Unauthenticated, can, collectionFor, resolveAccess } from '@/data/access';
import { liveStream } from '@/data/live-stream';
import { KEPT_SIGNED_OUT, keptCookieHeader, keptCookieOf, keptStamp, newKeptMarker } from '@/lib/kept-cookie';

/**
 * The build id the client was served with: the deployment id when the host sets one, otherwise `.next/BUILD_ID` in
 * production. Next names it the same way in the browser (`getNavigationBuildId` is the deployment id when set, else the
 * build id in the RSC payload), so every tab agrees with the server on the first frame.
 */
function buildId(): string | undefined {
  const deployment = process.env.NEXT_DEPLOYMENT_ID;
  if (deployment) return deployment;
  if (process.env.NODE_ENV !== 'production') return undefined;
  try {
    return fs.readFileSync(path.join(process.cwd(), '.next', 'BUILD_ID'), 'utf8').trim() || undefined;
  } catch {
    return undefined;
  }
}

const MAX_NAMES = 50;
const NAME = /^[A-Za-z0-9_-]{1,64}$/;

const text = (status: number, body: string) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

/** `name:revision,...` into a map; `undefined` when absent, `null` when a pair has no `:`, an empty part or an unnamed collection. */
function parseSince(raw: string | null, names: string[]): Record<string, string> | undefined | null {
  if (raw === null) return undefined;
  const served: Record<string, string> = {};
  for (const pair of raw.split(',')) {
    const at = pair.indexOf(':');
    const name = pair.slice(0, at);
    const revision = pair.slice(at + 1);
    if (at < 1 || !revision || !names.includes(name)) return null;
    served[name] = revision;
  }
  return served;
}

/** `GET /api/live?collections=members,keys`: change hints for the collections the caller may read; `since=members:<revision>` makes the first frame name only what moved. 400 malformed, 401 without a session, 403 for any name they may not read. */
export async function GET(request: Request): Promise<Response> {
  const scope = await resolveAccess().catch((e: unknown) => { if (e instanceof Unauthenticated) return null; throw e; });
  const secure = request.headers.get('x-forwarded-proto') === 'https' || new URL(request.url).protocol === 'https:';
  const marker = keptCookieOf(request.headers.get('cookie'));
  // Keep the device's grant stamp in step: a new session gets a marker, an old grant or no session clears the kept pages.
  const setCookie = !scope
    ? (marker !== null ? keptCookieHeader(KEPT_SIGNED_OUT, secure) : undefined)
    : marker === null
      ? keptCookieHeader(newKeptMarker(scope.authorizationKey), secure)
      : keptStamp(marker) !== scope.authorizationKey
        ? keptCookieHeader(newKeptMarker(scope.authorizationKey), secure)
        : undefined;
  const finish = (res: Response) => {
    if (setCookie) res.headers.append('set-cookie', setCookie);
    return res;
  };
  if (!scope) return finish(text(401, 'Sign in to continue.'));

  const raw = new URL(request.url).searchParams.get('collections');
  const parts = raw ? raw.split(',') : [];
  if (parts.length === 0 || !parts.every((n) => NAME.test(n))) return finish(text(400, 'Name the collections to follow.'));
  const names = [...new Set(parts)];
  if (names.length > MAX_NAMES) return finish(text(400, 'Name the collections to follow.'));

  const served = parseSince(new URL(request.url).searchParams.get('since'), names);
  if (served === null) return finish(text(400, 'Name the revisions as name:revision.'));

  // An unknown name and a forbidden one answer alike, so neither is disclosed.
  if (!(await Promise.all(names.map((n) => can(scope, n, 'read')))).every(Boolean)) return finish(text(403, 'You do not have access to that.'));

  return finish(liveStream({
    names,
    collections: names.map((n) => collectionFor(scope, n)),
    since: served,
    build: buildId(),
    signal: request.signal,
    authorize: async (name) => {
      const now = await resolveAccess().catch(() => null);
      // A changed authorization key ends the stream, so the device reconnects and its kept pages are cleared.
      return now !== null && now.tenantId === scope.tenantId && now.subjectId === scope.subjectId && now.authorizationKey === scope.authorizationKey && can(now, name, 'read');
    },
  }));
}
