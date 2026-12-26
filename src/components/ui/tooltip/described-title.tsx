'use client';

import { Popover as P } from 'radix-ui';
import { useId, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { TOOLTIP_CONTENT } from '.';

/**
 * A part's title that holds the part's description, for the inside of its heading or label. It looks like the title it
 * replaces and draws nothing for the description until it is pressed (a pointer, a finger, Enter or Space); a second
 * press, Escape or focus leaving it hides the words again. Hover and focus alone open nothing, so it is a Radix
 * Popover in the tooltip's panel and not a tooltip. The words are portalled, past a card or a heading that clips.
 */
export function DescribedTitle({
  description,
  clip,
  children,
}: {
  description: ReactNode;
  /** Classes that cut the title ("truncate"). They go on an element inside the button, so its ring and target are whole. */
  clip?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const panel = open ? id : undefined;
  return (
    <P.Root open={open} onOpenChange={setOpen}>
      {/* A title says its name and whether it is open, and no more: the panel is words, not a dialog to announce. */}
      <P.Trigger aria-haspopup={undefined} aria-controls={panel} aria-describedby={panel} className="hit block max-w-full min-w-0 cursor-pointer rounded-xs text-left underline-offset-2 hover:underline">
        <span className={cn('block', clip)}>{children}</span>
      </P.Trigger>
      <P.Portal>
        {/* Focus stays on the title: moved into the panel, it would have left the button that just opened it. The words
            start where the title starts, so a short title's panel does not hang out over the card's edge. */}
        <P.Content id={id} role="note" side="top" align="start" sideOffset={6} collisionPadding={8} onOpenAutoFocus={(e) => e.preventDefault()} className={cn('float-in z-(--layer-tooltip)', TOOLTIP_CONTENT)}>
          {description}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
