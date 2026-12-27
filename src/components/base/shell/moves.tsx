'use client';

import { addTransitionType, startTransition, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { usePathname } from 'next/navigation';

/** What the page area runs in a transition, by the transition's type (src/styles/motion.css). One with no type, such as data
 *  taking a still card's place, runs nothing. */
export const MOVES = { page: 'page-fade', period: 'page-fade', panel: 'page-narrow', default: 'none' };

/** Below 1024px the assistant is a sheet over the page, as its panel asks (src/components/patterns/assistant). */
const SHEET = '(max-width: 1023px)';
/** Makes a change that opens or closes the assistant's column, named `panel`, so the page area is seen to change width.
 *  Where the assistant is a sheet no width changes, so the change is made at once. */
export function movePage(change: () => void) {
  if (matchMedia(SHEET).matches) return change();
  startTransition(() => { addTransitionType('panel'); change(); });
}

/**
 * Keeps every control answering while the page moves. The browser finds nothing under the pointer inside an element whose
 * image it is drawing, so for as long as the move lasts a press on the page, the phone's bar or the assistant's column
 * would land on the frame behind it and be lost. Such a press ends the move at once and is handed to the control under
 * it, which then has the pointer until it is released. A press on what does not move, such as the rail, arrives by
 * itself and is left alone. A browser that does not say which transition runs (`activeViewTransition`) is left as it is.
 */
export function usePressThrough() {
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const move = (document as Document & { activeViewTransition?: ViewTransition | null }).activeViewTransition;
      if (!move || !(e.target instanceof Element) || !e.target.querySelector('[data-scroll-region]')) return;
      move.skipTransition();
      const under = document.elementFromPoint(e.clientX, e.clientY);
      if (!under || under === e.target) return;
      e.stopImmediatePropagation();
      under.dispatchEvent(new PointerEvent('pointerdown', e));
      under.setPointerCapture(e.pointerId);
      // A finger's focus follows its tap. A mouse gives it on the press, whose place is already decided, so it is given here.
      if (e.pointerType !== 'mouse') return;
      e.preventDefault();
      under.closest<HTMLElement>('a[href], button, input, textarea, [tabindex]')?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, []);
}

/** How long the longest arrival lasts, by the look's own durations. */
function longestArrival(): number {
  const css = getComputedStyle(document.documentElement);
  // A build may write 820ms as .82s, so read the unit, not only the number.
  const ms = (name: string) => { const v = css.getPropertyValue(name).trim(); return parseFloat(v) * (v.endsWith('ms') ? 1 : 1000); };
  return ms('--dur-grow') + ms('--dur-enter');
}

/** Marks `el` still until the longest arrival in it would have ended (src/styles/motion.css), or until the returned call. */
function holdStill(el: HTMLElement, by: '' | 'move'): () => void {
  el.setAttribute('data-still', by);
  const t = setTimeout(() => el.removeAttribute('data-still'), longestArrival());
  return () => { clearTimeout(t); el.removeAttribute('data-still'); };
}

/**
 * Holds what the page area holds still through a new period or a new width, for its `ViewTransition` to call when it
 * updates. The page area moves as one: rows that rose and lines that drew again inside the fade would be seen beside the
 * old ones. Where the browser runs no transition this is never called, and they arrive as on any change.
 */
export function useStillMove(area: RefObject<HTMLElement | null>): (instance: unknown, types: string[]) => void {
  const release = useRef<(() => void) | null>(null);
  return (_, types) => {
    if (!area.current || !types.some((t) => t === 'period' || t === 'panel')) return;
    release.current?.();
    release.current = holdStill(area.current, 'move');
  };
}

/**
 * Data arrives once. The first page of a visit rises and grows into place, unless the reader has already waited longer
 * than that arrival lasts: motion after a long wait is no feedback, only a later page, and on a slow phone it held the
 * page's own text back (issue #21). A page reached by a click in the app, or one
 * the router kept and shows again (Cache Components keeps visited routes mounted and hidden, and showing an element
 * again restarts its animations), is already there and must not replay, or a ready page reads as still loading
 * (issue #19). A change of path marks the main area still before paint; the mark lifts once the longest arrival would
 * have ended, so a change made on the page afterwards still animates. A change of query alone keeps the path, so it
 * is not a navigation here.
 *
 * It reads the address, so it is a part of its own behind its own boundary and draws nothing (see `AppShell`).
 */
export function StillOnNavigation({ main }: { main: RefObject<HTMLElement | null> }) {
  const path = usePathname();
  const shown = useRef<string | null>(null);
  useLayoutEffect(() => {
    const el = main.current;
    if (shown.current === path || !el) return;
    const first = shown.current === null;
    shown.current = path;
    // `performance.now()` counts from the start of the page load, so on the first page it is how long the reader waited.
    if (first && !(performance.now() > longestArrival())) return;
    return holdStill(el, '');
  }, [path, main]);
  return null;
}
