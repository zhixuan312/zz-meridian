'use client';

import Link from 'next/link';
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
