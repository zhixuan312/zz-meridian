/**
 * Members' shared context (decision 0011): who is in the workspace, with which role, and who has gone quiet, as both
 * agents read it.
 */
import type { Member } from '@/data/sample';
import { plural } from '@/lib/format';
import { ADD_ONS, GRANTS, MAIN_ROLES, roleLabel, whoCan } from '@/data/roles';
import type { Grant } from '@/lib/collection';
import { formatDate } from '@/lib/format-date';
import { listed, type Insight, type SharedContext } from '@/lib/shared-context';

const DAY = 86_400_000;
/** Days without activity after which a member counts as quiet: the question an owner asks before a seat audit. */
export const QUIET_DAYS = 60;
/**
 * How many members each list names before it counts the rest: together they hold the context's budget however many
 * members there are. Everyone is named in the page's order, newest first.
 */
const NAMED = { everyone: 24, quiet: 3, invited: 3, changers: 5 } as const;
const MORE = 'explore_members finds them';

/** What a role does, read off its grants: the phrase per grant, in the order the roles definition reads them. */
const CAPABILITY: readonly [Grant, string][] = [
  ['workspace:update', 'runs the workspace'],
  ['members:update', 'manages people'],
  ['keys:create', 'manages keys'],
  ['requests:create', 'replays requests'],
];

/** The Roles fact's definition: one phrase per table entry, from that entry's own grants, never a sentence written here. */
const ROLES_DEFINITION = [...MAIN_ROLES, ...ADD_ONS].map((role) => {
  const held = CAPABILITY.filter(([grant]) => GRANTS[role].includes(grant)).map(([, phrase]) => phrase);
  return `${role}: ${held.length ? held.join(', ') : 'reads the dashboards'}`;
}).join('; ');

/** What a tick in the roles table means, and the rules the member gate holds on top of it (`member-mutations.ts`). */
const TICK = `The column's own grants cover the whole need; add-on ${ADD_ONS.join(', ')} adds to a main role.`;
const MEMBER_RULES = `At least one active ${MAIN_ROLES[0]} must remain; nobody may change their own role or remove themselves.`;

const count = <K extends string>(rows: Member[], key: (m: Member) => K) => Object.entries(rows.reduce<Record<string, number>>((a, m) => ({ ...a, [key(m)]: (a[key(m)] ?? 0) + 1 }), {})).map(([k, n]) => `${n} ${k}`).join(', ');

export function membersContext(rows: Member[], now: string): SharedContext {
  const at = Date.parse(now);
  const idle = (m: Member) => (m.lastActive ? Math.floor((at - Date.parse(m.lastActive)) / DAY) : null);
  const active = rows.filter((m) => m.status === 'Active');
  // One who has never signed in is the quietest of all, not left out.
  const quietFor = (m: Member) => idle(m) ?? Infinity;
  const quiet = active.filter((m) => quietFor(m) >= QUIET_DAYS).sort((a, b) => quietFor(b) - quietFor(a) || 0);
  const invited = rows.filter((m) => m.status === 'Invited');
  // The grant that decides who changes the workspace, so the count and the roles named follow the table.
  const mayChange = whoCan('workspace:update');
  const changers = active.filter((m) => mayChange.includes(m.role));
  const insights: Insight[] = [];
  if (quiet.length) insights.push({ text: `${quiet.length} active ${plural(quiet.length, 'member has', 'members have')} not been seen for ${QUIET_DAYS} days or more: ${listed(quiet, (m) => `${m.name} (${m.role}, ${m.team}, ${idle(m) === null ? 'never seen' : `${idle(m)} days`})`, MORE, NAMED.quiet)}.` });
  if (invited.length) insights.push({ text: `${invited.length} ${plural(invited.length, 'invitation is', 'invitations are')} unanswered: ${listed(invited, (m) => `${m.name}, invited ${formatDate(m.joined)}`, MORE, NAMED.invited)}.` });
  insights.push({ text: `${changers.length} of ${active.length} active members can change the workspace (${mayChange.join(' or ')}): ${listed(changers, (m) => m.name, MORE, NAMED.changers)}.` });
  return {
    view: 'members',
    title: 'Members',
    address: '/members',
    scope: 'every member of this workspace',
    facts: [
      { label: 'Members', value: `${rows.length}: ${count(rows, (m) => m.status)}` },
      { label: 'Roles', value: count(rows, (m) => m.role), definition: ROLES_DEFINITION },
      { label: 'A tick', value: TICK },
      { label: 'Member rules', value: MEMBER_RULES },
      { label: 'Teams', value: count(rows, (m) => m.team) },
      { label: 'Everyone', value: listed(rows, (m) => `${m.name} (${roleLabel(m)}, ${m.team}, ${m.status.toLowerCase()}, ${m.lastActive ? `seen ${idle(m) === 0 ? 'today' : `${idle(m)}d ago`}` : 'never seen'})`, MORE, NAMED.everyone) },
    ],
    insights,
    unknowns: ['"Last active" is the last sign-in to this console; it says nothing about a member\'s use of the API through a key.'],
  };
}
