'use client';

import { useRef } from 'react';

/** The sheet a grabber pulls: the panel it is the first child of. It follows the finger while pulled, and returns when let go. */
function pull(grabber: HTMLElement, dy: number) {
  const sheet = grabber.parentElement;
  if (!sheet) return;
  sheet.style.transition = dy ? 'none' : '';
  // `translate`, not `transform`: the leaving animation is a transform, and must not put the sheet back first.
  sheet.style.translate = dy ? `0 ${dy}px` : '';
}

/**
 * The grabber of a phone's sheet (the family's rule 181): a short bar over the sheet's head, in the track's ink, and
 * the first child of the panel it pulls. Pulled down past 96 it closes the sheet; let go sooner, the sheet returns to
 * where it was. It is for a finger only: the close control and Escape are the keyboard's and a screen reader's way
 * out, so the bar is hidden from both. A sheet whose task is on its way (`disabled`) does not move.
 */
export function Grabber({ onClose, disabled }: { onClose: () => void; disabled?: boolean }) {
  const from = useRef<number | null>(null);
  return (
    <div
      aria-hidden
      data-grabber
      className="flex h-5 shrink-0 touch-none items-end justify-center sm:hidden"
      onPointerDown={(e) => { if (disabled) return; from.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (from.current !== null) pull(e.currentTarget, Math.max(0, e.clientY - from.current)); }}
      onPointerUp={(e) => {
        if (from.current === null) return;
        const dy = e.clientY - from.current;
        from.current = null;
        // Past 96 it closes from where it is; short of that it returns.
        if (dy > 96) onClose();
        else pull(e.currentTarget, 0);
      }}
      onPointerCancel={(e) => { from.current = null; pull(e.currentTarget, 0); }}
    >
      <span className="h-1 w-9 rounded-mark bg-line-strong" />
    </div>
  );
}
