import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react';
import { Row, Stack } from '@/components/base/shell';
import { NotYet } from '@/components/patterns/page-loading';

/**
 * The arrangement of a page that lists records: an optional row of summary tiles over the records themselves
 * (a Data table with its Filter bar). It keeps no state and reads no data; the page supplies both. Each item of
 * `summary` is a direct child of the tiles row, which sizes its columns by counting them; a fragment counts as its children.
 * With `empty` (no records at all, not none that match a filter) the summary is not drawn: a product with nothing yet
 * read a row of zeros, "Revenue $0", above the table's "No customers yet", which says it once.
 */
export function Records({ summary, empty = false, children }: {
  /** The summary tiles: one node, a fragment or an array, whose items become the row's direct children. */ summary?: ReactNode;
  /** There are no records at all: the table's empty state is the page's one word, and the summary is not drawn. */ empty?: boolean;
  children: ReactNode;
}) {
  /* A fragment is one child to React, but the row counts tiles: open it one level. */
  const tiles = Children.toArray(isValidElement(summary) && summary.type === Fragment ? (summary as ReactElement<{ children?: ReactNode }>).props.children : summary);
  return (
    <Stack data-template="records">
      {tiles.length && !empty ? <Row split="tiles">{tiles}</Row> : null}
      {children}
    </Stack>
  );
}

/**
 * The arrangement while its records are on their way: the wall of `tiles` summary tiles (none when not given) over the
 * table's card, each a still card at the height the real one has (`NotYet`): the wall is one row of cells under a
 * pointer and a row a tile on a phone, and the table is its head and `rows` rows. It adds no element of its own, so a
 * page puts it where `Records` goes, inside the page's loading frame, and the frame's one stack spaces the pieces
 * exactly as the arrangement will be spaced. A table is as high as its rows, its filters and its foot make it, so a page
 * says the height its first page of rows has: `h` under a pointer and `hp` on a phone, found as any still card's is.
 */
export function RecordsSkeleton({ tiles = 0, rows = 8, h = 94 + 44 * rows, hp = 640 }: { tiles?: number; rows?: number; h?: number; hp?: number }) {
  return (
    <>
      {tiles > 0 ? <NotYet h={106} hp={64 * tiles + 2} /> : null}
      <NotYet h={h} hp={hp} />
    </>
  );
}
