'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

/** Presses again at the address; also opens it by itself as soon as the connection answers. */
export function TryAgain() {
  useEffect(() => {
    const go = async () => {
      try {
        const res = await fetch('/manifest.webmanifest', { cache: 'no-store' });
        if (res.ok) window.location.reload();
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
    <Button className="mt-3" onClick={() => window.location.reload()}>
      Try again
    </Button>
  );
}
