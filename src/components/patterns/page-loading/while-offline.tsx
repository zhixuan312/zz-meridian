'use client';

import type { ReactNode } from 'react';
import { CloudOff } from 'lucide-react';
import { useConnection } from '@/lib/kept';

/** A page opening while there is no connection: the skeleton stays out of the way and says the page opens by itself. */
export function WhileOffline({ children }: { children: ReactNode }) {
  const { online } = useConnection();
  if (online) return <>{children}</>;
  return (
    <div className="flex min-h-[46dvh] flex-col items-center justify-center gap-2 text-center">
      <CloudOff aria-hidden className="size-5 text-ink-3" strokeWidth={1.75} />
      <p className="mt-1 text-md font-semibold">This page needs a connection</p>
      <p className="t-small max-w-72 text-ink-2">It opens here by itself when you are back online.</p>
    </div>
  );
}
