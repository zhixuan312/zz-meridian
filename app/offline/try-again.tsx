'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { reloadPage } from '@/lib/kept-nav';

/** Whether this navigation was answered by the worker's kept offline page (its `server-timing: offline` header). */
export function servedByOfflinePage(): boolean {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') return false;
  const timing = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  return timing?.serverTiming?.some((s) => s.name === 'offline') ?? false;
}

/**
 * Presses again at the address; also opens it by itself as soon as the connection answers, but only when the worker
 * answered with the offline page. `/offline` opened while online is the server's own page, which needs no reopening.
 */
export function TryAgain() {
  useEffect(() => {
    if (!servedByOfflinePage()) return;
    const go = async () => {
      try {
        const res = await fetch('/manifest.webmanifest', { cache: 'no-store' });
        if (res.ok) reloadPage();
      } catch {
        /* still offline */
      }
    };
    const timer = window.setInterval(() => {
      if (!document.hidden) void go();
    }, 3000);
    const onOnline = () => void go();
    const onVisible = () => {
      if (!document.hidden) void go();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return (
    <Button className="mt-3" onClick={() => reloadPage()}>
      Try again
    </Button>
  );
}
