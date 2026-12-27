'use client';

import { Dialog as D } from 'radix-ui';
import { useRouter } from 'next/navigation';
import { useLeave } from '@/components/base/shell';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, CornerDownLeft, Monitor, Moon, Search, Sun } from 'lucide-react';
import type { NavGroup } from '@/lib/app-contract';
import { cn } from '@/lib/cn';
import { rank } from '@/lib/rank';
import { usePreferences } from '@/components/base/providers';
import { Kbd } from '@/components/ui/kbd';
import { parentOf } from '@/components/patterns/rail/trail';
import { registerOpener, usePaletteKey } from './open';

export type Command = { id: string; group: string; label: string; hint?: string; icon: ReactNode; run: () => void };

/**
 * Every destination and every global action behind one keystroke (⌘K or Ctrl K). Type to filter; the arrow keys
 * move, Enter runs, Escape closes. Matches are ranked by `rank` (src/lib/rank.ts), the same function the Combobox uses.
 */
export function CommandPalette({ nav }: { /** Every destination the rail offers, one "Go to" each: pass the same groups as the Rail. */ nav: NavGroup[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  // The cursor belongs to one query: typing, or opening afresh, starts it at the top again without an effect.
  const [cursor, setCursor] = useState({ key: '', i: 0 });
  const key = `${open}|${q}`;
  const at = cursor.key === key ? cursor.i : 0;
  const setAt = (next: number | ((i: number) => number)) => setCursor({ key, i: typeof next === 'function' ? next(at) : next });
  const list = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const leave = useLeave();
  const { set } = usePreferences();

  useEffect(() => {
    registerOpener(() => setOpen(true));
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        // The shortcut closes without the dialog's own change event, so it clears the query itself, as every other
        // way of closing does; opening, the query is already empty.
        setOpen((o) => !o);
        setQ('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      registerOpener(null);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const commands = useMemo<Command[]>(
    () => [
      ...nav.flatMap((g) =>
        g.items.map((it) => {
          const Icon = it.icon;
          return { id: it.href, group: 'Go to', label: it.label, hint: parentOf(g, it)?.label ?? g.label, icon: <Icon />, run: () => leave(() => router.push(it.href, { transitionTypes: ['page'] })) };
        }),
      ),
      { id: 'theme-light', group: 'Appearance', label: 'Use the light theme', icon: <Sun />, run: () => set({ theme: 'light' }) },
      { id: 'theme-dark', group: 'Appearance', label: 'Use the dark theme', icon: <Moon />, run: () => set({ theme: 'dark' }) },
      { id: 'theme-system', group: 'Appearance', label: 'Follow the system theme', icon: <Monitor />, run: () => set({ theme: 'system' }) },
    ],
    [nav, router, leave, set],
  );

  // The same filter and rank the Combobox uses (src/lib/rank.ts), so a person who types in either finds the same order.
  const shown = useMemo(() => rank(commands, q), [q, commands]);

  useEffect(() => {
    list.current?.querySelector(`[data-index="${at}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [at]);

  const run = (c?: Command) => {
    if (!c) return;
    setOpen(false);
    setQ('');
    c.run();
  };

  return (
    <D.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQ(''); }}>
      <D.Portal>
        <D.Overlay className="scrim-in fixed inset-0 z-(--layer-overlay) bg-scrim" />
        <D.Content
          aria-describedby={undefined}
          // A sheet on a phone, as every other dialog is: a panel floating at 14vh on a 390px screen puts its list under
          // the thumb's reach and leaves a strip of page that does nothing. Above 640px it stays the floating palette.
          className="dialog-in fixed inset-x-0 bottom-0 z-(--layer-overlay) overflow-hidden rounded-t-xl bg-surface-raised pb-[env(safe-area-inset-bottom)] shadow-overlay sm:inset-x-auto sm:bottom-auto sm:top-[14vh] sm:left-1/2 sm:w-[min(600px,calc(100vw-24px))] sm:-translate-x-1/2 sm:rounded-xl sm:pb-0"
          // An input method composing (Chinese, Japanese, Korean) owns Enter, Escape and the arrows until it is done.
          onEscapeKeyDown={(e) => { if (e.isComposing) e.preventDefault(); }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); setAt((a) => Math.min(shown.length - 1, a + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); }
            if (e.key === 'Enter') { e.preventDefault(); run(shown[at]); }
          }}
        >
          <D.Title className="sr-only">Search and commands</D.Title>
          <CommandPanel query={q} onQuery={setQ} commands={shown} at={at} onAt={setAt} onRun={run} listRef={list} autoFocus />
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/**
 * The palette's panel without its dialog: the query, the grouped results and the key hints. The palette wraps it in
 * a dialog; the Atlas renders it inline to show the open state.
 */
export function CommandPanel({
  query,
  onQuery,
  commands,
  at,
  onAt,
  onRun,
  listRef,
  autoFocus,
}: {
  query: string;
  onQuery: (q: string) => void;
  /** The commands to show, already filtered and ranked. */
  commands: Command[];
  /** The highlighted row. */
  at: number;
  onAt: (i: number) => void;
  onRun: (c: Command) => void;
  listRef?: React.Ref<HTMLDivElement>;
  autoFocus?: boolean;
}) {
  const paletteKey = usePaletteKey();
  // One list id per panel. The Atlas renders three of these at once, so a literal id made the second and third fields point
  // `aria-controls` and `aria-activedescendant` at the first panel's list: a screen reader was told the wrong option and the
  // wrong set of results. `useId` is stable across a server render and its hydration.
  const id = useId();
  const listId = `${id}list`;
  const optionId = (command: Command) => `${id}opt-${command.id}`;
  let lastGroup = '';
  return (
    <>
      {/* Focus lives in the field for as long as the palette is open; the band's hairline takes the accent, as a field's outline does. */}
      <div className="group/q flex items-center gap-3 border-b border-line px-4 transition-colors duration-(--dur-hover) focus-within:border-accent">
        <Search className="size-4.5 shrink-0 text-ink-3 transition-colors duration-(--dur-hover) group-focus-within/q:text-accent-ink" strokeWidth={1.75} />
        <input
          autoFocus={autoFocus}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search pages and commands…"
          aria-label="Search pages and commands"
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={commands[at] ? optionId(commands[at]) : undefined}
          className="h-14 min-w-0 flex-1 bg-transparent text-md outline-none placeholder:text-ink-3"
        />
        <Kbd className="keyboard-only">Esc</Kbd>
      </div>
      {/* A listbox with no option in it is not valid ARIA, and a search that matches nothing draws no list: the field
          still points at this element, which then reads as the message it holds. */}
      <div ref={listRef} id={listId} role={commands.length ? 'listbox' : undefined} className="max-h-[min(420px,52vh)] overflow-y-auto p-2">
        {commands.length === 0 ? (
          <p className="px-3 py-10 text-center text-sm text-ink-3">Nothing matches “{query}”. Try a page’s name.</p>
        ) : (
          commands.map((c, i) => {
            const head = c.group !== lastGroup ? (lastGroup = c.group) : null;
            return (
              <div key={c.id}>
                {head ? <p className="t-eyebrow px-3 pt-3 pb-1.5 first:pt-1.5">{head}</p> : null}
                <div
                  id={optionId(c)}
                  role="option"
                  aria-selected={i === at}
                  data-index={i}
                  onPointerMove={() => onAt(i)}
                  onClick={() => onRun(c)}
                  className={cn(
                    'flex h-10 cursor-default items-center gap-3 rounded-md px-3 text-sm pointer-coarse:h-11 [&_svg]:size-4 [&_svg]:text-ink-3',
                    i === at && 'bg-fill-hover [&_svg]:text-ink-2',
                  )}
                >
                  {c.icon}
                  <span title={c.label} className="flex-1 truncate">{c.label}</span>
                  {c.hint ? <span className="text-xs text-ink-3">{c.hint}</span> : null}
                  {i === at ? <CornerDownLeft className="!size-3.5" /> : <ArrowRight className="!size-3.5 opacity-0" />}
                </div>
              </div>
            );
          })
        )}
      </div>
      {/* Every line here names a key. A finger has none of them, so the whole bar goes rather than sitting under the
          list as a legend for hardware the reader is not holding. */}
      <div className="keyboard-only flex items-center gap-4 border-t border-line bg-surface-sunk/60 px-4 py-2.5 text-xs text-ink-3">
        <span className="flex items-center gap-1.5"><Kbd>↑</Kbd><Kbd>↓</Kbd> move</span>
        <span className="flex items-center gap-1.5"><Kbd>↵</Kbd> open</span>
        <span className="keyboard-only ml-auto flex items-center gap-1.5 max-sm:hidden"><Kbd>{paletteKey}</Kbd> toggle</span>
      </div>
    </>
  );
}
