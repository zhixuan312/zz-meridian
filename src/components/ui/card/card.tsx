import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

/**
 * The one container for a group of related content. A card sits one step above the canvas on `surface`, outlined by a
 * hairline with a whisper of shadow; on dark, a lit top edge does the shadow's work.
 *
 * A file of its own, for an embed that draws a card without a head: the index also holds `CardHeader`, whose description
 * brings a popover (20 KB) into the first load of everything that imports it.
 */
export function Card({ className, interactive, ...rest }: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        // The look is one class in base.css (`.card`): border, fill, radius, shadow, the lit top edge, and the clip a
        // flush first child needs. Written out as utilities it cost every card about 250 bytes of HTML and payload.
        'card',
        interactive && 'edge-lit edge-hover transition-[box-shadow,border-color,transform] duration-(--dur-enter) hover:border-line-strong hover:shadow-raise',
        className,
      )}
      {...rest}
    />
  );
}
