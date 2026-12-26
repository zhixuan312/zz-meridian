import type { HTMLAttributes, ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { DescribedTitle } from '@/components/ui/tooltip/described-title';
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

/** A card's head: the title on the left, which shows the description when pressed, and actions on the right. */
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
  // A phone's card is one column wide: its title wraps whole there instead of being cut.
  const clip = wrap ? undefined : 'truncate max-lg:text-pretty max-lg:whitespace-normal';
  return (
    // The head wraps rather than squeezing the title to a sliver (issue #87). The title's box has a floor — the width it
    // needs to keep a word or two whole — and the actions never shrink, so when the two cannot share a line the actions
    // take the next one. Without the floor the box collapsed to nothing in a narrow column: at 1024px the second column
    // of `<Row split="2/3">` is 229px, a head with a Select and two labels takes 138px of it, and the first word drew
    // 32px past its own box, over the controls.
    <div data-card-head className={cn('flex flex-wrap items-start gap-x-4 gap-y-2 px-(--card-pad) pt-[calc(var(--card-pad)-4px)]', divided ? 'border-b border-line pb-3.75' : 'pb-1', className)}>
      <div className="min-w-32 flex-1">
        {/* The card's face holds its title and its content: what explains the card waits behind the title. */}
        <div className="flex min-w-0 items-baseline gap-2">
          {/* With a description the cut is inside the title's button, so the heading itself clips nothing. */}
          <h2 title={whole} className={cn('t-card min-w-0', !description && clip, wrap && 'text-pretty [overflow-wrap:anywhere]')}>
            {description ? <DescribedTitle description={description} clip={clip}>{title}</DescribedTitle> : title}
          </h2>
          {count !== undefined ? <span data-count className="t-num shrink-0 text-sm whitespace-nowrap text-ink-2">{count}</span> : null}
        </div>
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
