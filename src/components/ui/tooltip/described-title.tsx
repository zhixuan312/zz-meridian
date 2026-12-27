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

/**
 * The heading of a part that has a description. A title of plain text is the button that shows the words. Any other
 * title is drawn as it is given, since it may hold a link or a control of its own and a button cannot hold one: its
 * description is then not drawn, and stands beside the heading for a screen reader, which the heading points at.
 */
export function DescribedHeading({
  title,
  description,
  whole,
  clip,
  className,
}: {
  title: ReactNode;
  description: ReactNode;
  /** The heading's own `title`: the whole text of one that may be cut. */
  whole?: string;
  clip?: string;
  className?: string;
}) {
  const id = useId();
  if (typeof title === 'string' || typeof title === 'number') {
    // The cut is inside the title's button, so the heading itself clips nothing.
    return <h2 title={whole} className={className}><DescribedTitle description={description} clip={clip}>{title}</DescribedTitle></h2>;
  }
  return (
    <>
      <h2 aria-describedby={id} className={cn(className, clip)}>{title}</h2>
      <span id={id} className="sr-only">{description}</span>
    </>
  );
}
