'use client';

import { useState, type ReactNode } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AgentMark } from '@/components/ui/agent-mark';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { SearchInput } from '@/components/ui/search-input';
import { Select, type SelectOption } from '@/components/ui/select';
import { Sheet, SheetClose, SheetContent, SheetTrigger } from '@/components/ui/sheet';

export type Filter = {
  key: string;
  /** What is filtered, as a person names it: "Status", "Region". */
  label: string;
  value: string;
  /** The first option is "everything": its value is the filter's off state (usually `all`). */
  options: SelectOption[];
  onChange: (v: string) => void;
};

/**
 * Search, filters and view controls for one list, in one row. On phones the search takes the row and the filters move
 * behind one Filters button that opens a sheet. When an agent set the filters, the bar says so ("Set by Claude")
 * until a person changes them, and Clear returns every filter to its off state.
 *
 * The bar reads its OWN width, not the window's: it is a container, and the row collapses on `@max-[52rem]` rather
 * than on a viewport breakpoint. A bar in a split row, beside the assistant's column or inside an embed is narrow
 * while the window is wide, and a viewport breakpoint would keep every filter in a row that has no room for them.
 */
export function FilterBar({
  search,
  filters = [],
  view,
  result,
  ask,
  carried,
  setBy,
  onClear,
  className,
}: {
  search?: { value: string; onChange: (v: string) => void; placeholder?: string };
  filters?: Filter[];
  /** View controls on the right: a Segmented control, a column menu. */
  view?: ReactNode;
  /** A quiet count of what the filters let through: "214 requests". */
  result?: ReactNode;
  /** Ask about the filtered list (`AskAbout`): it stays in the row at every width, because handing the list to an agent is not a filter. */
  ask?: ReactNode;
  /** What acts on the list as filtered (an export of it), for the Filters sheet: on a narrow bar it stands there, under the filters it carries. */
  carried?: ReactNode;
  /** The agent that set the current filters. */
  setBy?: string;
  /** Return every filter (and the search) to its off state. Shown only while something is filtered. */
  onClear?: () => void;
  className?: string;
}) {
  // The phone's Filters count is the filters set in its sheet; the search is not one of them, though Clear empties it too.
  const set = filters.filter((f) => f.value !== f.options[0]?.value).length;
  const active = set + (search?.value ? 1 : 0);
  const [open, setOpen] = useState(false);
  const selects = (size: 'sm' | 'md', block?: boolean) =>
    filters.map((f) => {
      const on = f.value !== f.options[0]?.value;
      const control = (
        <Select
          key={f.key}
          size={size}
          aria-label={f.label}
          value={f.value}
          onValueChange={f.onChange}
          options={f.options}
          leading={<span className={cn('text-xs', on ? 'text-ink-2' : 'text-ink-3')}>{f.label}</span>}
          className={cn(!block && 'w-auto min-w-0', on && !block && 'border-accent-line bg-accent-tint text-ink')}
        />
      );
      return block ? (
        <Field key={f.key} label={f.label}>{(p) => <Select {...p} value={f.value} onValueChange={f.onChange} options={f.options} />}</Field>
      ) : control;
    });

  return (
    <div className={cn('@container flex min-w-0 flex-col gap-3', className)}>
      {/* Under 20rem the search takes a line of its own and the Filters button and Ask share the line under it: one row
          needs 275px for the search's floor, the icon-only Filters button and Ask, which a 320px phone's bar and a
          1024px window with the assistant open do not give it, while a 360px phone's bar does. Under 24rem of the bar's
          own width the Filters button is icon-only even on a wider window: with its label a row needs about 314px, so
          a bar of 280-336px (the console with the assistant open a little over 1030px) pushed Ask out. */}
      <div className="flex min-w-0 items-center gap-2 @max-[20rem]:flex-wrap desk:justify-end">
        {search ? (
          <SearchInput
            size="sm"
            value={search.value}
            onValueChange={search.onChange}
            placeholder={search.placeholder ?? 'Search'}
            shortcut="/"
            // A floor, so the hint is never cut to a different word on a 2x display than on a 1x one (issue #93): the bar
            // gave the field whatever five facets left, 129px at a 1440px window on 2x, where the placeholder needs 134.
            // The facets truncate their own labels to make the room.
            // Under a pointer the field is 256 wide where the row has the room, and gives way down to its floor where it
            // has not (a table's row beside the open assistant), so the row never runs over the title and its count.
            className="min-w-40 flex-1 @max-[20rem]:basis-full @min-[52rem]:max-w-72 desk:max-w-64!"
          />
        ) : null}
        <div className="flex min-w-0 items-center gap-2 @max-[52rem]:hidden">{selects('sm')}</div>
        {filters.length ? (
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button size="sm" icon={<SlidersHorizontal />} className="max-sm:size-11 max-sm:px-0 @max-[24rem]:size-11 @max-[24rem]:px-0 @min-[52rem]:hidden">
                <span className="max-sm:sr-only @max-[24rem]:sr-only">Filters</span>{set ? <>{' '}<span className="t-num -mr-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-accent px-1 text-2xs font-semibold text-on-accent">{set}</span></> : null}
              </Button>
            </SheetTrigger>
            <SheetContent
              title="Filters"
              description={result ? <>Showing {result}.</> : undefined}
              footer={
                <>
                  {onClear && active ? <Button variant="ghost" onClick={onClear}>Clear filters</Button> : null}
                  <SheetClose asChild><Button variant="primary">Show results</Button></SheetClose>
                </>
              }
            >
              <div className="flex flex-col gap-5">
                {selects('md', true)}
                {view ? <div className="border-t border-line pt-5">{view}</div> : null}
                {carried ? <div className="border-t border-line pt-5 [&>*]:w-full max-sm:[&>*]:min-h-11">{carried}</div> : null}
              </div>
            </SheetContent>
          </Sheet>
        ) : null}
        {onClear && active ? (
          <Button size="sm" variant="ghost" icon={<X />} onClick={onClear} className="@max-[52rem]:hidden">Clear</Button>
        ) : null}
        {/* Under a pointer the bar ends its card's title row: the controls stand together at the row's end and the count
            is the last thing in it. What stands here may all be undrawn (the view in the sheet, a question the console's
            panel lists), so each part brings its own room and the box takes it back at the row's end: with nothing drawn
            it is no wide and the row's own gap goes too, and the control before it ends on the card's content edge. */}
        <div data-bar-end className="-mr-2 ml-auto flex shrink-0 items-center gap-1 *:mr-2 desk:ml-0">
          {/* On a narrow bar the view moves into the Filters sheet; a bar with no filters has no sheet, so it stays. */}
          {view ? <div className={cn(filters.length && '@max-[52rem]:hidden')}>{view}</div> : null}
          {ask}
          {result ? <span data-count className="t-num min-w-8 text-right text-sm whitespace-nowrap text-ink-2 @max-[60rem]:hidden">{result}</span> : null}
        </div>
      </div>
      {setBy && active ? (
        <p className="flex items-center gap-2 text-xs text-ink-2">
          <AgentMark size="sm" />
          <span>
            <span className="font-medium text-ink">Set by {setBy}</span> · these filters came from the assistant
          </span>
          {onClear ? <button type="button" onClick={onClear} className="hit font-medium text-accent-ink hover:text-ink">Clear</button> : null}
        </p>
      ) : null}
    </div>
  );
}
