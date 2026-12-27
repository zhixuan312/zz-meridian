import { cn } from '@/lib/cn';

/** A bone: a still mark where a line is not yet. It stands at the top of a card kept at its slot's height (`NotYet`), does not move, and is drawn only once a wait is long enough to read (src/styles/motion.css). */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn('bone block h-3 rounded-xs', className)} />;
}
