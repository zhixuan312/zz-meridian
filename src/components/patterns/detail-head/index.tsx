'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeft, MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Badge, TONE_FILL, type BadgeTone } from '@/components/ui/badge';
import { IconButton } from '@/components/ui/icon-button';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/ui/menu';

export type DetailAction = { label: string; icon?: ReactNode; onSelect: () => void; tone?: 'critical' };

export type DetailHeadProps = {
  /** The list this record belongs to: the way back. */
  parent: { label: string; href: string };
  /** The record's name, or its ID when it has no name. */
  name: string;
  /** Set the name in mono: an ID, a hash, a key. */
  mono?: boolean;
  status?: { tone: BadgeTone; label: string };
  /** Three to five facts that identify the record at a glance, in reading order. */
  facts?: ReactNode[];
  /** Secondary actions shown in the masthead beside the menu, such as "Copy as cURL". */
  actions?: ReactNode;
  /** The one main action. */
  primary?: ReactNode;
  /** Every other action, in a menu. A destructive one goes last, after a separator. */
  more?: DetailAction[];
};

function Name({ name, mono, status }: Pick<DetailHeadProps, 'name' | 'mono' | 'status'>) {
  // Under a pointer the name is a row of its own inside the heading, so the heading is exactly its line high: as an
  // inline box set on the middle of the line it made the line 1.4 taller than every other page's.
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-4 gap-y-2 align-middle desk:flex">
      <span className={cn('min-w-0', mono ? 'break-all' : 'text-balance break-words', mono && 'font-mono font-medium tracking-[-0.02em] [h1_&]:text-[0.6em] desk:[h1_&]:text-page desk:[h1_&]:leading-9')}>{name}</span>
      {status ? <Badge tone={status.tone} dot className="translate-y-0.5 tracking-[0]">{status.label}</Badge> : null}
    </span>
  );
}

/**
 * Each fact carries its own leading dot, and the row is pulled left by one dot's width and clipped: the dot that starts
 * a line falls outside, so a wrapped row never ends on a dangling separator or starts with one.
 */
function Facts({ facts }: { facts: ReactNode[] }) {
  return (
    <span className="block overflow-hidden">
      <span className="-ml-6 flex flex-wrap items-center gap-y-1">
        {facts.map((f, i) => (
          <span key={i} className="t-num relative pl-6 before:absolute before:top-1/2 before:left-2.5 before:size-1 before:-translate-y-1/2 before:rounded-full before:bg-ink-3/60">{f}</span>
        ))}
      </span>
    </span>
  );
}

function Actions({ more }: Pick<DetailHeadProps, 'more'>) {
  const safe = more?.filter((a) => a.tone !== 'critical') ?? [];
  const risky = more?.filter((a) => a.tone === 'critical') ?? [];
  return (
    <Menu>
      <MenuTrigger asChild>
        <IconButton variant="secondary" label="More actions" icon={<MoreHorizontal />} />
      </MenuTrigger>
      <MenuContent align="end">
        {safe.map((a) => <MenuItem key={a.label} onSelect={a.onSelect}>{a.icon}{a.label}</MenuItem>)}
        {safe.length && risky.length ? <MenuSeparator /> : null}
        {risky.map((a) => <MenuItem key={a.label} tone="critical" onSelect={a.onSelect}>{a.icon}{a.label}</MenuItem>)}
      </MenuContent>
    </Menu>
  );
}

/**
 * A record's masthead: the way back to its list, its name (or ID, in mono) with its state, the facts that identify it,
 * and its actions. Spread it into a PageFrame, so a detail page keeps the one masthead and its condensing top bar:
 *
 *   <PageFrame {...detailHead({ parent, name, status, facts, primary, more })}>…</PageFrame>
 */
export function detailHead(p: DetailHeadProps) {
  return {
    back: { href: p.parent.href, label: p.parent.label },
    short: p.mono ? <span className="font-mono text-sm">{p.name}</span> : p.name,
    status: p.status ? (
      <span className="flex min-w-0 items-center gap-1.5">
        <span aria-hidden className={cn('tag-dot size-2 shrink-0 rounded-full', TONE_FILL[p.status.tone])} />
        <span data-tone={p.status.tone} data-line className="tag-word min-w-0"><span title={p.status.label} className="truncate">{p.status.label}</span></span>
      </span>
    ) : undefined,
    kicker: (
      <Link href={p.parent.href} className="inline-flex items-center gap-1.5 hover:text-ink">
        <ArrowLeft className="size-3" />
        {p.parent.label}
      </Link>
    ),
    title: <Name name={p.name} mono={p.mono} status={p.status} />,
    description: p.facts?.length ? <Facts facts={p.facts} /> : undefined,
    actions: p.actions || p.more?.length ? <>{p.actions}{p.more?.length ? <Actions more={p.more} /> : null}</> : undefined,
    primary: p.primary,
  };
}

/** The same head as a block, for an embed view or a sheet, where there is no PageFrame. */
export function DetailHead({ className, compact, ...p }: DetailHeadProps & { className?: string; compact?: boolean }) {
  const h = detailHead(p);
  return (
    <header className={cn('flex flex-wrap items-end gap-x-6 gap-y-4', className)}>
      <div className="min-w-0 flex-1 basis-80">
        <p className="t-kicker mb-3">{h.kicker}</p>
        <h1 className={compact ? 't-section' : 't-page'}>{h.title}</h1>
        {h.description ? <div className={cn('mt-2.5 text-ink-2', compact ? 'text-sm' : 't-lead')}>{h.description}</div> : null}
      </div>
      {h.actions || h.primary ? <div className="flex flex-wrap items-center gap-2">{h.actions}{h.primary}</div> : null}
    </header>
  );
}
