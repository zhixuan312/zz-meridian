import Link from 'next/link';
import { cn } from '@/lib/cn';
import { formatDuration } from '@/lib/format';
import { formatDate, formatDateTime, formatRelative } from '@/lib/format-date';
import { Badge, type Tone } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { StatusDot } from '@/components/ui/status-dot';
import { keepHyphenated } from '@/components/base/text-roles';
import { afterStart } from '@/logic/after-start';
import { elapsed } from '@/logic/derivations';

const STATE: Record<Incident['state'], { tone: Tone; word: string; ink: string; edge: string; border: string }> = {
  investigating: { tone: 'critical', word: 'Investigating', ink: 'text-critical-ink', edge: 'bg-critical', border: 'border-critical/30' },
  monitoring: { tone: 'warning', word: 'Monitoring', ink: 'text-warning-ink', edge: 'bg-warning', border: 'border-warning/30' },
  resolved: { tone: 'positive', word: 'Resolved', ink: 'text-positive-ink', edge: '', border: '' },
};
const SEVERITY: Record<Incident['severity'], { tone: Tone; word: string }> = {
  minor: { tone: 'warning', word: 'Minor' },
  major: { tone: 'critical', word: 'Major' },
};


/**
 * An incident: what broke, where, how bad, its state and its updates, in any order. `owner` is who has it and `ticket`
 * where the work is tracked, an address inside the product: both are the team's, so a card customers read passes neither.
 */
export type Incident = { id: string; title: string; service: string; severity: 'minor' | 'major'; state: 'investigating' | 'monitoring' | 'resolved'; started: string; resolved?: string; updates: { at: string; text: string }[]; owner?: string; ticket?: { title: string; href: string } };

/**
 * An incident, told the way a reader needs it: what is affected, how bad, where it stands, who has it and where it is
 * tracked, and every update since it started, newest first, each timed from the start. A live incident leads with its
 * state; a resolved one with how long it lasted. `row` is the compact form for a list of past incidents: the title
 * wraps rather than losing its end.
 */
export function IncidentCard({ incident, now, variant = 'card', newest, className }: { incident: Incident; now: Date; variant?: 'card' | 'row' | 'bare'; /** Draw only this many updates, the newest; the incident's own page draws them all. */ newest?: number; className?: string }) {
  const st = STATE[incident.state];
  const sev = SEVERITY[incident.severity];
  const live = incident.state !== 'resolved';
  const lasted = incident.resolved ? elapsed(incident.started, incident.resolved) : null;

  if (variant === 'row') {
    return (
      <div className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 px-(--card-pad) py-3.5', className)}>
        <p className="min-w-0 text-sm font-medium text-pretty">{keepHyphenated(incident.title)}</p>
        {/* At its own width: stretched over the column the state's word sets, its padding read uneven. */}
        <Badge tone={sev.tone} className="justify-self-end">{sev.word}</Badge>
        <p className="t-caption min-w-0 text-pretty">
          {incident.service} · <time dateTime={incident.started}>{formatDate(incident.started)}</time>
          {lasted !== null ? <> · lasted {formatDuration(lasted)}</> : null}
        </p>
        <p className={cn('text-right text-xs', st.ink)}><span data-tone={st.tone} className="tag-word">{st.word}</span></p>
      </div>
    );
  }

  const updates = [...incident.updates].sort((a, b) => b.at.localeCompare(a.at)).slice(0, newest);
  const bare = variant === 'bare';
  const Shell = bare ? 'div' : Card;
  const Name = bare ? 'h3' : 'h2';
  return (
    <Shell className={cn(bare ? 'min-w-0' : 'overflow-hidden', !bare && live && st.border, className)}>
      {/* The edge's colour is the state's, and the state's word is the badge below; the line says it too, on the pointer,
          because it is the first thing read and a colour is not a word (issue #94). `bare` is the incident inside a card
          that already has a title: no card of its own, no edge, and its name a step under the card's. */}
      {live && !bare ? <span aria-hidden title={st.word} className={cn('absolute inset-x-0 top-0 h-0.5', st.edge)} /> : null}
      <div className={cn('px-(--card-pad)', bare ? 'pt-2' : 'pt-(--card-pad)')}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={st.tone} dot>{st.word}</Badge>
          <Badge tone={sev.tone}>{sev.word}</Badge>
          <span className="t-caption ml-auto">{incident.id}</span>
        </div>
        <Name className={cn('text-pretty', bare ? 'mt-3 text-sm font-card' : 't-card mt-4')}>{keepHyphenated(incident.title)}</Name>
        <p className="t-caption mt-1.5">
          {incident.service} · started <time dateTime={incident.started} title={formatDateTime(incident.started)}>{formatRelative(incident.started, now)}</time>
          {lasted !== null ? <> · lasted {formatDuration(lasted)}</> : null}
        </p>
        {incident.owner || incident.ticket ? (
          <p className="t-caption mt-1 text-pretty">
            {incident.owner ? <>Owner <span data-owner className="text-ink-2">{incident.owner}</span></> : null}
            {incident.owner && incident.ticket ? ' · ' : null}
            {incident.ticket ? <>Ticket <Link href={incident.ticket.href} className="link">{keepHyphenated(incident.ticket.title)}</Link></> : null}
          </p>
        ) : null}
      </div>
      <ol aria-label="Updates" className="relative mx-(--card-pad) mt-5 mb-(--card-pad) flex flex-col gap-5 border-t border-line pt-5">
        {/* Two updates stamped in the same millisecond are two updates: the index keeps both in the list. */}
        {updates.map((u, i) => (
          <li key={`${i}-${u.at}`} className="relative grid grid-cols-[14px_minmax(0,1fr)] gap-x-3">
            {i < updates.length - 1 ? <span aria-hidden className="absolute top-4 bottom-[-20px] left-[6.5px] w-px bg-line" /> : null}
            <span aria-hidden className="mt-1.5 grid size-3.5 place-items-center">
              {i === 0 && live ? <StatusDot tone={st.tone} live /> : <span className="size-1.5 rounded-full bg-ink-3" />}
            </span>
            <div className="min-w-0">
              <time dateTime={u.at} title={formatDateTime(u.at)} className="t-caption t-num font-medium">{afterStart(incident.started, u.at)}</time>
              <p className="t-small mt-1 text-ink-2">{keepHyphenated(u.text)}</p>
            </div>
          </li>
        ))}
      </ol>
    </Shell>
  );
}
