'use client';

import { ArrowRight, Check, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { AgentMark } from '@/components/ui/agent-mark';
import { Button } from '@/components/ui/button';

export type ProposalChange = { label: string; from: ReactNode; to: ReactNode };
export type ProposalState = 'pending' | 'applying' | 'applied' | 'dismissed' | 'failed' | 'expired';

/**
 * A change an agent wants to make, waiting for a person. The agent can read anything and do nothing without consent:
 * every write it proposes arrives as this card, with what changes (before → after), why, and what it affects.
 * Approve runs it once; Dismiss closes it. A removal is proposed with the critical tone: its button reads "Approve and remove".
 * Uncontrolled, `onApprove` is required and the card keeps its own pending, applying, applied and failed flow;
 * controlled (`state`), pending shows buttons, failed shows them when the caller can run the change again (it passes
 * `onApprove`), and the caller owns every other state.
 */
export function Proposal({
  agent = 'Claude',
  title,
  tone = 'neutral',
  reason,
  changes,
  impact,
  note,
  onApprove,
  onDismiss,
  state: controlled,
  className,
}: {
  agent?: string;
  /** What will happen, as a sentence: "Raise Example Co's rate limit". */
  title: string;
  /** Critical for a removal: the approve button reads "Approve and remove". It stays the main button: an act that cannot be taken back is asked in the pigment, never in red. */
  tone?: 'neutral' | 'critical';
  /** Why the agent proposes it, in one or two sentences, with the evidence it used. */
  reason?: ReactNode;
  changes: ProposalChange[];
  /** Who or what else this touches: "Applies to all 14 API keys of Example Co". */
  impact?: ReactNode;
  /** Said under the changes once the proposal is closed, for example why it expired. */
  note?: ReactNode;
  onDismiss?: () => void;
  className?: string;
} & (
  | { state?: undefined; onApprove: () => Promise<void> | void }
  | { state: ProposalState; onApprove?: () => Promise<void> | void }
)) {
  const [own, setOwn] = useState<ProposalState>('pending');
  const state = controlled ?? own;
  const approve = async () => {
    setOwn('applying');
    try { await onApprove!(); setOwn('applied'); } catch { setOwn('failed'); }
  };
  const settled = state === 'applied' || state === 'dismissed' || state === 'expired';
  // A proposal that failed offers the same choice it did before it ran: the card says nothing changed, and the person
  // may try again. Controlled, only where the caller can run it again: a Try again with nothing behind it does nothing.
  const buttons = controlled ? state === 'pending' || (state === 'failed' && !!onApprove) : !settled;
  return (
    <article
      data-proposal
      aria-label={`Proposal from ${agent}: ${title}`}
      className={cn(
        '@container relative rounded-lg border bg-surface shadow-card transition-[border-color,box-shadow] duration-(--dur-enter)',
        state === 'failed' ? 'border-critical/45' : settled ? 'border-line' : 'edge-lit border-line shadow-halo',
        className,
      )}
    >
      <div className="flex items-start gap-3 px-(--card-pad) pt-4">
        <AgentMark size="lg" />
        <div className="min-w-0 flex-1">
          <p className="t-caption">{agent} proposes</p>
          <h2 className={cn('t-card mt-0.5', settled && 'text-ink-2')}>{title}</h2>
        </div>
        <StateTag state={state} />
      </div>
      <div className="px-(--card-pad) pt-3 pb-4">
        {reason ? <p className="t-small text-ink-2">{reason}</p> : null}
        <dl className={cn('overflow-hidden rounded-md border border-line', reason && 'mt-3.5')}>
          {changes.map((c) => (
            // A change is one line, the before muted and the after in ink with the arrow between: by the card's own width
            // its name stands beside it, or over it where the card is a panel's or a phone's.
            <div key={c.label} className="grid grid-cols-1 gap-x-3 gap-y-1 border-b border-line px-3 py-2.5 last:border-0 @min-[30rem]:grid-cols-[10rem_minmax(0,1fr)] @min-[30rem]:items-center">
              <dt className="text-xs text-ink-3">{c.label}</dt>
              <dd className="t-num flex min-w-0 flex-wrap items-center gap-2 text-sm">
                <span className="text-ink-3">{c.from}</span>
                <ArrowRight className="size-3.5 shrink-0 text-ink-3" />
                <span className="font-medium">{c.to}</span>
              </dd>
            </div>
          ))}
        </dl>
        {impact ? <p className="t-caption mt-2.5">{impact}</p> : null}
        {note ? <p className="t-small mt-2.5 text-ink-2">{note}</p> : null}
      </div>
      {buttons ? (
        <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-lg border-t border-line bg-surface-sunk/50 px-(--card-pad) py-3">
          {state === 'failed' ? <p className="basis-full text-xs text-critical-ink" role="alert">It did not apply. Nothing changed; try again or open the console.</p> : null}
          {/* Under a finger the two answers are 44 high: approving a change is not a press to miss. */}
          <Button variant="ghost" size="sm" className="pointer-coarse:min-h-11" onClick={() => { setOwn('dismissed'); onDismiss?.(); }} disabled={state === 'applying'}>Dismiss</Button>
          <Button variant="primary" size="sm" className="pointer-coarse:min-h-11" icon={<Check />} busy={state === 'applying'} onClick={approve}>
            {state === 'failed' ? 'Try again' : tone === 'critical' ? 'Approve and remove' : 'Approve'}
          </Button>
        </div>
      ) : null}
    </article>
  );
}

function StateTag({ state }: { state: ProposalState }) {
  if (state === 'applied') return <span className="inline-flex items-center gap-1 text-xs font-medium text-positive-ink"><Check className="size-3.5" />Applied</span>;
  if (state === 'dismissed') return <span className="inline-flex items-center gap-1 text-xs text-ink-3"><X className="size-3.5" />Dismissed</span>;
  if (state === 'applying') return <span className="text-xs text-ink-3">Applying…</span>;
  if (state === 'expired') return <span className="inline-flex items-center gap-1 text-xs text-ink-3"><X className="size-3.5" />Expired</span>;
  if (state === 'failed') return <span className="inline-flex items-center gap-1 text-xs font-medium text-critical-ink"><X className="size-3.5" />Not applied</span>;
  return <span className="text-xs font-medium text-accent-ink">Needs you</span>;
}
