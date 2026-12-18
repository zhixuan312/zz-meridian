'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { nav, workspaces } from '@/app.config';

/** The Customers entry's label, as the navigation names it. */
const customersLabel = nav.flatMap((g) => g.items).find((i) => i.href === '/customers')?.label ?? 'Customers';

/** The places above a customer, outermost first: its kicker, which `loading.tsx` draws too, so the masthead is the same while it loads. */
export function CustomerTrail() {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      <Link href={workspaces.business.homeHref} className="hit hover:text-ink">{workspaces.business.label}</Link>
      <span aria-hidden>/</span>
      <Link href="/customers" className="hit hover:text-ink">{customersLabel}</Link>
    </span>
  );
}

/**
 * The room of the line under the title: one line of the lead from 35em, the facts' longest (33em in the sample) with
 * room to spare, and two under it. The room is kept whether the line fills it or not, so the loading state, which
 * draws the same room, is the masthead's height and the body does not move when the page arrives.
 */
export function FactsRoom({ children }: { children: ReactNode }) {
  return (
    <span className="@container block">
      <span className="flow-root min-h-[2lh] @min-[35em]:min-h-[1lh]">{children}</span>
    </span>
  );
}
