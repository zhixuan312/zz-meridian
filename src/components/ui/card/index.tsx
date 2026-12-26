import type { HTMLAttributes, ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/cn';

/**
 * The one container for a group of related content. A card sits one step above the canvas on `surface`, outlined by a
 * hairline with a whisper of shadow; on dark, a lit top edge does the shadow's work.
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

/**
 * What a part would explain about itself, kept off its face. A page's head carries one About entry (`AboutPage`), which
 * lists every note on the page by the name of the part it belongs to; the note itself is never drawn in place.
 */
export function AboutNote({ name, touch, children }: { name: string; /** Listed only under a finger: under a pointer the page draws these words itself. */ touch?: boolean; children: ReactNode }) {
  return <span hidden data-about={name} data-about-touch={touch ? '' : undefined}>{children}</span>;
}

/** One mark that holds what would otherwise be a sentence on a card's face: it shows on hover, on focus and on a press.
 *  A console page hides it (src/styles/v7.css): there the page's one About entry says what every mark would. */
export function InfoMark({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip content={children} toggle>
      <button type="button" aria-label={`About ${label}`} className="hit grid size-5 place-items-center rounded-full text-ink-3 hover:bg-fill-hover hover:text-ink-2">
        <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="M8 7.2v3.8M8 5h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
      </button>
    </Tooltip>
  );
}

/**
 * A card's one link, to the page that holds all of what the card shows a part of. It ends the title row and reads
 * "All" on every card: the title beside it says of what, and `label` says so to a screen reader.
 */
export function CardLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} aria-label={label} className="row-link inline-flex h-7 items-center gap-1 text-sm font-medium text-ink hover:text-accent-ink">
      All <ArrowRight aria-hidden className="size-3.5" />
    </Link>
  );
}

/** A card's head: title and an optional line under it on the left, actions on the right. */
export function CardHeader({
  title,
  count,
  description,
  actions,
  className,
  divided,
  wrap,
}: {
  title: ReactNode;
  /** How many the card holds. It follows the title, on its baseline, in every card: a number after a control or a link reads as that control's value. */
  count?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  /** A hairline under the head, when the body is a table or a list that runs edge to edge. */
  divided?: boolean;
  /** Let the title wrap instead of truncating. For a title that is the point of the card — an objective, a record's
   *  name — rather than a label in a list, where one line and an ellipsis is the right answer. */
  wrap?: boolean;
}) {
  // A title that may be cut keeps its whole text where a pointer reads it (issue #33). Only plain text can be repeated
  // as an attribute; a title built of elements is the caller's to keep short or to wrap.
  const whole = !wrap && typeof title === 'string' ? title : undefined;
  return (
    // The head wraps rather than squeezing the title to a sliver (issue #87). The title's box has a floor — the width it
    // needs to keep a word or two whole — and the actions never shrink, so when the two cannot share a line the actions
    // take the next one. Without the floor the box collapsed to nothing in a narrow column: at 1024px the second column
    // of `<Row split="2/3">` is 229px, a head with a Select and two labels takes 138px of it, and the first word drew
    // 32px past its own box, over the controls.
    <div data-card-head className={cn('flex flex-wrap items-start gap-x-4 gap-y-2 px-(--card-pad) pt-[calc(var(--card-pad)-4px)]', divided ? 'border-b border-line pb-3.75' : 'pb-1', className)}>
      <div className="min-w-32 flex-1">
        {/* The card's face holds its title and its content. A line that explains the card is a note for the page's About
            entry on a console page; where no page head stands over the card (a guest in a host), it waits behind one mark
            beside the title under a pointer and stays as a line under a finger. */}
        <div className="flex min-w-0 items-baseline gap-2">
          {/* A phone's card is one column wide: its title wraps whole there instead of being cut. */}
          <h2 title={whole} className={cn('t-card min-w-0', wrap ? 'text-pretty [overflow-wrap:anywhere]' : 'truncate max-lg:text-pretty max-lg:whitespace-normal')}>{title}</h2>
          {count !== undefined ? <span data-count className="t-num shrink-0 text-sm whitespace-nowrap text-ink-2">{count}</span> : null}
          {description ? <span data-card-mark className="hidden shrink-0 self-center desk:inline-flex"><InfoMark label={typeof title === 'string' ? title : 'this card'}>{description}</InfoMark></span> : null}
        </div>
        {description ? <p data-card-line className="t-caption mt-1 text-pretty desk:hidden">{description}</p> : null}
        {description ? <AboutNote name={typeof title === 'string' ? title : 'This part'}>{description}</AboutNote> : null}
      </div>
      {actions ? <div className="-my-1 flex shrink-0 items-center gap-1.5">{actions}</div> : null}
    </div>
  );
}

export function CardBody({ className, flush, ...rest }: HTMLAttributes<HTMLDivElement> & { flush?: boolean }) {
  return (
    <div
      // `data-flush` is how the Card above clips its own rounded corner when this is its first child. See `Card`.
      data-flush={flush ? '' : undefined}
      data-card-body={flush ? undefined : ''}
      className={cn(
        'min-w-0 flex-1',
        flush
          // A table as the body's first child runs edge to edge, so the body clips it and drops the header's own top
          // border. Without the clip the header's `surface-sunk` fill squares off the card's rounded top corners, and
          // without the drop its `border-y` draws a second line directly under the card's own edge — most visible in
          // dark, where both lines are the same colour. DataTable's own section already did this; a plain Card with a
          // Table did not. Only the FIRST table loses its top border: a second one is separated from what is above it.
          ? 'has-[>div:first-child>table]:overflow-hidden [&>div:first-child>table>thead>tr>th]:border-t-0'
          : 'px-(--card-pad) pt-3 pb-(--card-pad)',
        className,
      )}
      {...rest}
    />
  );
}

/** A quiet band at the foot of a card: a link to the full view, a caption. */
export function CardFooter({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex items-center gap-3 border-t border-line px-(--card-pad) py-3 text-sm text-ink-2', className)} {...rest} />;
}
