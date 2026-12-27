'use client';

import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode, type RefObject } from 'react';

type JoinLists = (list: HTMLElement, say: (first: boolean) => void) => () => void;

/** The lists of one page that would take its main action, each told whether it is the first of them in the document. */
function primaryLists(): JoinLists {
  const lists = new Map<HTMLElement, (first: boolean) => void>();
  const tell = () => {
    // A list in a panel that is not shown, or for another width, cannot hold the action a person is looking for.
    const [first] = [...lists.keys()].filter((l) => l.checkVisibility?.() ?? !l.closest('[hidden]')).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    lists.forEach((say, list) => say(list === first));
  };
  return (list, say) => {
    lists.set(list, say);
    tell();
    // A list that is shown or put away changes size, which is when the action may have to move.
    const seen = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(tell);
    seen?.observe(list);
    return () => { seen?.disconnect(); lists.delete(list); tell(); };
  };
}

const PrimaryCtx = createContext<{ primary: ReactNode; join: JoinLists }>({ primary: null, join: () => () => {} });

/** Hands a page's main action to the lists inside it. */
export function PagePrimary({ primary = null, children }: { primary?: ReactNode; children: ReactNode }) {
  const [join] = useState(primaryLists);
  const value = useMemo(() => ({ primary, join }), [primary, join]);
  return <PrimaryCtx.Provider value={value}>{children}</PrimaryCtx.Provider>;
}

/**
 * A page's main action, for a list to stand at the end of its own head on a phone, in an element marked
 * `data-primary-slot`: where a page has one, the frame draws no floating copy (src/styles/base.css). A list that hands
 * over its own element shares the action with the page's other lists: the first in the document has it and the rest have
 * nothing. Until the page is hydrated each of them has it, and base.css draws the first.
 */
export function usePagePrimary(list?: RefObject<HTMLElement | null>): ReactNode {
  const { primary, join } = useContext(PrimaryCtx);
  const [first, setFirst] = useState(true);
  const offered = Boolean(primary);
  useLayoutEffect(() => (offered && list?.current ? join(list.current, setFirst) : undefined), [offered, list, join]);
  return first || !list ? primary : null;
}
