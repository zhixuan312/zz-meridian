/**
 * Who the current request is and what they may do: the one place a page, a server action and the assistant ask. It also
 * answers the console's chrome (`chromeAccess`), which reads the same scope once more, for what the rail draws.
 *
 * This is the demo policy. It signs the request in as the sample member the `zz_meridian_view_as` cookie names, or as
 * Maya Chen (`members_1`) when there is no cookie, and answers `allows` from that member's record: the roster is read
 * again on every call, so a role change or a suspension takes effect at the next operation, and there is never a
 * fallback to the Owner or to anyone else. The grants come from the role table (`effective`), limited to the
 * operations each collection supports. A cookie naming an unknown or non-Active member gives no session, so
 * `resolveAccess` throws `Unauthenticated`.
 *
 * A product replaces this policy: `current` reads its own session (null when there is none), `bind` returns the
 * collection of that tenant with its database predicate already applied, and `allows` says what the scope may do with
 * each collection. `authorizationKey` must change whenever what the scope may see changes, because the cached read
 * keys on it.
 */
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { nav, refusal } from '@/app.config';
import { activity, compute, costs, customers, days, endpoints, hours, incidents, keys, members, models, regions, releases, requests, responses, services, tests, tickets, usage, workspace } from '@/data/collections';
import { FEATURES, type FeatureId } from '@/data/features';
import { effective, roleLabel, type AddOn, type MainRole } from '@/data/roles';
import { membersFor } from '@/data/member-mutations';
import { ticketsFor } from '@/data/ticket-mutations';
import { chooseViewAs } from '@/data/view-as';
import type { Member } from '@/data/sample';
import type { AnyCollection, ChromeAccess, Grant, Need } from '@/lib/collection';
import { VIEW_AS_COOKIE } from '@/lib/demo-gate';
import { readOnly, readOnlyCollection } from '@/lib/demo-read-only';

export type AccessScope = Readonly<{
  tenantId: string;
  subjectId: string;
  authorizationKey: string;
}>;

type Operation = 'read' | 'create' | 'update' | 'remove';

type Policy = {
  /** The current request's scope, or null when no session can be established. */
  current: () => Promise<AccessScope | null>;
  /** The scope's own collection by name, or undefined when there is none. */
  bind: (scope: AccessScope, name: string) => AnyCollection | undefined;
  /** What the scope may do with a collection; `ids` are the records an update or a removal touches. */
  allows: (scope: AccessScope, name: string, op: Operation, ids?: string[]) => Promise<boolean>;
  /** The person's name as Activity shows it ("Assistant … · for Maya Chen"); optional, and kept out of the scope, which keys the cache. */
  name?: (scope: AccessScope) => Promise<string | null>;
};

export class Unauthenticated extends Error {
  constructor() {
    super('Sign in to continue.');
    this.name = 'Unauthenticated';
  }
}

/** One message for a collection that does not exist and one the scope may not use, so neither is disclosed. */
export class AccessDenied extends Error {
  constructor() {
    super('You do not have access to that.');
    this.name = 'AccessDenied';
  }
}

/** The sample's one tenant. */
const TENANT = 'demo';
/** The member the demo is signed in as when no `zz_meridian_view_as` cookie is set. */
const DEFAULT_MEMBER = 'members_1';

/** The five frozen personas in the spec's order: the sample people the demo signs in as. */
export const PERSONAS = ['members_1', 'members_2', 'members_4', 'members_5', 'members_12'] as const;

/** The one place the scope key is built: the tenant, the member, their role and their add-ons deduped and sorted. */
export function authorizationKeyOf(member: { id: string; role: MainRole; addOns: readonly AddOn[] }): string {
  return `${TENANT}:${member.id}:${member.role}:${[...new Set(member.addOns)].sort().join('+')}`;
}

function accessFrom(policy: Policy) {
  async function resolveAccess(): Promise<AccessScope> {
    const scope = await policy.current();
    if (!scope) throw new Unauthenticated();
    return scope;
  }
  function collectionFor(scope: AccessScope, name: string): AnyCollection {
    const c = policy.bind(scope, name);
    if (!c) throw new AccessDenied();
    return c;
  }
  async function can(scope: AccessScope, name: string, op: Operation, ids?: string[]): Promise<boolean> {
    return policy.bind(scope, name) !== undefined && policy.allows(scope, name, op, ids);
  }
  /** The person's name for a record of what an agent did for them, or null when the policy does not say. */
  async function nameOf(scope: AccessScope): Promise<string | null> {
    return (await policy.name?.(scope)) ?? null;
  }
  return { resolveAccess, collectionFor, can, nameOf };
}

/**
 * The member a scope names, re-read from the roster every call; null when there is no such record. The write boundaries
 * and the View as switch re-read their caller through it.
 */
export async function memberById(id: string): Promise<Member | null> {
  return (await members.query({ where: [{ field: 'id', op: 'eq', value: id }] })).rows[0] ?? null; // read() cannot serve this: the member a scope is made from is resolved before an AccessScope exists
}

/** The member the demo is signed in as: the cookie's id, or Maya Chen, and only while that record is Active. */
async function currentMember(): Promise<Member | null> {
  const id = (await cookies()).get(VIEW_AS_COOKIE)?.value ?? DEFAULT_MEMBER;
  const member = await memberById(id);
  return member && member.status === 'Active' ? member : null;
}

/** The sample's one tenant: each collection it has, and which operations it supports. */
const DEMO_COLLECTIONS: Record<string, { collection: AnyCollection; ops: readonly Operation[] }> = {
  members: { collection: members, ops: ['read', 'create', 'update', 'remove'] },
  keys: { collection: keys, ops: ['read', 'create', 'remove'] },
  requests: { collection: requests, ops: ['read', 'create'] },
  days: { collection: days, ops: ['read'] },
  models: { collection: models, ops: ['read'] },
  usage: { collection: usage, ops: ['read'] },
  compute: { collection: compute, ops: ['read'] },
  costs: { collection: costs, ops: ['read'] },
  endpoints: { collection: endpoints, ops: ['read'] },
  responses: { collection: responses, ops: ['read'] },
  hours: { collection: hours, ops: ['read'] },
  regions: { collection: regions, ops: ['read'] },
  services: { collection: services, ops: ['read'] },
  incidents: { collection: incidents, ops: ['read'] },
  activity: { collection: activity, ops: ['read', 'create'] },
  customers: { collection: customers, ops: ['read'] },
  tickets: { collection: tickets, ops: ['read', 'create', 'update'] },
  tests: { collection: tests, ops: ['read'] },
  releases: { collection: releases, ops: ['read'] },
  workspace: { collection: workspace, ops: ['read', 'update'] },
};

export const { resolveAccess, collectionFor, can, nameOf } = accessFrom({
  current: async () => {
    const member = await currentMember();
    return member ? { tenantId: TENANT, subjectId: member.id, authorizationKey: authorizationKeyOf(member) } : null;
  },
  // Members and tickets are bound through their boundaries (`member-mutations.ts`, `ticket-mutations.ts`), so no write
  // reaches the raw collection. In the read-only public demo every bound collection has its writes refused here, the
  // one place every write passes; reads, subscriptions and revisions are the bound collection's own.
  bind: (scope, name) => {
    if (scope.tenantId !== TENANT) return undefined;
    const bound = name === 'members' ? membersFor(scope) : name === 'tickets' ? ticketsFor(scope) : DEMO_COLLECTIONS[name]?.collection;
    if (!bound) return undefined;
    return readOnly() ? readOnlyCollection(bound) : bound;
  },
  allows: async (scope, name, op, ids) => {
    const member = await memberById(scope.subjectId);
    if (!member || member.status !== 'Active') return false;
    const grants = effective(member.role, member.addOns);
    if (!grants.has(`${name}:${op}` as Grant)) return false;
    const supported = DEMO_COLLECTIONS[name];
    if (!supported || (op !== 'read' && !supported.ops.includes(op))) return false;
    // A member who is an Owner is only changed by someone who may change the workspace.
    if (name === 'members' && (op === 'update' || op === 'remove')) {
      const targets = await Promise.all((ids ?? []).map((id) => memberById(id)));
      if (targets.some((t) => t?.role === 'Owner') && !grants.has('workspace:update')) return false;
    }
    return true;
  },
  name: async (scope) => (await memberById(scope.subjectId))?.name ?? null,
});

/**
 * Whether a member satisfies a need: `public` is any signed-in Active person, which `resolveAccess` has already
 * proved; a grant is asked of the role table (`effective`, main role and add-ons unioned), an `allOf` of every grant.
 *
 * The question is the role's, not the collection's. A grant a role carries is what that person may do, and whether a
 * collection of that name is bound — `can` — is a question about the data behind it. The rail asks `effective` for the
 * grant because it draws a destination, not a read.
 */
function satisfies(member: Member, need: Need): boolean {
  if (member.status !== 'Active') return false;
  if (need === 'public') return true;
  const grants = effective(member.role, member.addOns);
  return typeof need === 'string' ? grants.has(need) : need.allOf.every((grant) => grants.has(grant));
}

/**
 * What the current request may do, asked the one way a page, a control or the rail asks it: `public` is satisfied by
 * any signed-in Active person, a grant by the role table, and an `allOf` by every grant of it.
 *
 * Rejects `Unauthenticated` when there is no session, which is the caller's to catch: this answers about a person, not
 * for one. A page does not catch it — it opens with `gate`, which sends the request to sign-in or refuses the person
 * before the page's own read.
 */
export async function may(need: Need): Promise<boolean> {
  return (await mayEach([need]))[0]!;
}

/** `may` for several needs at once, in their order: the caller is resolved once, not once a need (the assistant asks one per view tool and rail item). */
export async function mayEach(needs: readonly Need[]): Promise<boolean[]> {
  const scope = await resolveAccess();
  const member = await memberById(scope.subjectId);
  if (!member) throw new Unauthenticated();
  return needs.map((need) => satisfies(member, need));
}

/** What a page or a view tool calls before it reads: `may` asked one way, refused as the one `AccessDenied` message. */
export async function requireNeed(need: Need): Promise<void> {
  if (!(await may(need))) throw new AccessDenied();
}

/**
 * The navigation entries a missing page's walk-back steps past, so it names no page the person may not open: under
 * `refusal: 'absent'` every entry whose need the current person does not satisfy, and every entry when there is no
 * session; under `explain` none, as the no-access page names the page anyway. `gate` carries them to the missing page's
 * screen, and the standalone missing page (`app/not-found.tsx`) asks for them itself.
 */
export async function withheldEntries(): Promise<string[]> {
  if (refusal !== 'absent') return [];
  const scope = await resolveAccess().catch((error: unknown) => {
    if (error instanceof Unauthenticated) return null;
    throw error;
  });
  const member = scope ? await memberById(scope.subjectId) : null;
  return nav.flatMap((g) => g.items).filter((i) => !member || !satisfies(member, i.needs)).map((i) => i.href);
}

/**
 * What a refused page is told, as data rather than as a screen: `src/views/refusal.tsx` draws it, so this layer builds
 * no element and imports no view. The two kinds carry only what the screens cannot work out for themselves.
 *
 * `absent` is the console's missing page, walked back past the entries this person may not open (`withheld`), so the
 * answer reads exactly as an address that names nothing. `explain` is the no-access screen for `feature`, which is
 * handed the chrome this person is entitled to (`access`, null when the session cannot be read) because its one way
 * out is chosen from those destinations.
 */
export type Refusal =
  | { readonly kind: 'absent'; readonly withheld: readonly string[] }
  | { readonly kind: 'explain'; readonly feature: FeatureId; readonly access: ChromeAccess | null };

/**
 * The one page gate, called as every dashboard page's first statement so the check is what stops the read, never the
 * rail: `chromeAccess().only` hides a destination but forbids nothing, so a page that leaned on it would show a person
 * the records the rail merely left unlinked.
 *
 * It asks the same `requireNeed` a view tool asks, so a page and a tool refuse alike. A request with no session is sent
 * to sign-in. A person who may not use the feature gets the product's `refusal` as a normal 200 answer, read here on
 * every call, returned as the descriptor its screen is drawn from (`Refusal`): under `explain` the feature and the
 * chrome, under `absent` the entries to walk past. Neither refusal throws `notFound()`, which inside the dashboard's
 * loading boundary renders only once the JavaScript arrives (see MissingPage). `null` means the feature is held and the
 * page may render and read.
 */
export async function gate(feature: FeatureId): Promise<Refusal | null> {
  try {
    await requireNeed(FEATURES[feature].needs);
  } catch (error) {
    if (error instanceof Unauthenticated) redirect('/sign-in');
    if (error instanceof AccessDenied) {
      if (refusal === 'absent') return { kind: 'absent', withheld: await withheldEntries() };
      // A session was proved a moment ago, so this normally answers; a person removed in between is told no persona,
      // and the no-access screen falls back to Main's home rather than failing the refusal.
      return { kind: 'explain', feature, access: await chromeAccess().catch(() => null) };
    }
    throw error;
  }
  return null;
}

/**
 * The tab a withheld page carries. It is the standalone missing page's own title, written here because this layer may
 * not import a view to read it. A withheld feature uses a generic missing title rather than disclosing its own name.
 */
const WITHHELD_TITLE = 'Not found';

/**
 * The title a gated page carries, called from its `generateMetadata` so the tab agrees with what `gate` answers: under
 * `refusal: 'absent'`, a person who may not use the feature gets the missing page's title, kept out of search, and
 * anyone else the page's own `metadata`. Under `explain` the page's own title is the answer for everyone, as the
 * no-access screen names the page anyway, and the person is not read. With no session the page's own title stands:
 * `gate` sends that request to sign-in.
 */
export async function gatedMetadata(feature: FeatureId, metadata: Metadata): Promise<Metadata> {
  if (refusal !== 'absent') return metadata;
  const allowed = await may(FEATURES[feature].needs).catch((error: unknown) => {
    if (error instanceof Unauthenticated) return true;
    throw error;
  });
  return allowed ? metadata : { title: WITHHELD_TITLE, robots: { index: false } };
}

/** The console's chrome reads `ChromeAccess` from `@/lib/collection`, where the access vocabulary lives. */

/**
 * Who the console is being read by, for the rail and the command palette, resolved behind the frame the layout streams.
 *
 * A product replaces this with its own session's person; the shape never changes, so the chrome never learns a product's
 * sign-in. The personas are read again on every call, so a suspension takes effect at the next request, and a persona
 * whose record is not Active is listed but not selectable — never dropped, so the list never shifts under the pointer.
 * With no session this rejects `Unauthenticated`, and the chrome keeps its placeholder rather than naming anyone.
 *
 * `only` is the nav's own destinations whose `needs` this person satisfies. It is what the rail and the palette draw,
 * and it is presentation only: hiding a destination is not the gate, which is `gate()` at the top of every page.
 */
export async function chromeAccess(): Promise<ChromeAccess> {
  const scope = await resolveAccess();
  const member = await memberById(scope.subjectId);
  if (!member) throw new Unauthenticated();
  const personas = new Map(
    (await members.query({ where: [{ field: 'id', op: 'in', value: [...PERSONAS] }] })).rows.map((m) => [m.id, m]), // read() cannot serve this: the personas a scope is made from are resolved before an AccessScope exists
  );
  const items = nav.flatMap((g) => g.items);
  return {
    only: items.filter((i) => satisfies(member, i.needs)).map((i) => i.href),
    user: { name: member.name, role: roleLabel(member) },
    viewAs: {
      current: member.id,
      options: PERSONAS.map((id) => ({ id, label: personas.get(id)?.name ?? id, disabled: personas.get(id)?.status !== 'Active' })),
      choose: chooseViewAs,
    },
  };
}
