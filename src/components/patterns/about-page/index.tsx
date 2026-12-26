'use client';

import { useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';

type Note = { name: string; text: string };

/** Every note the page's parts left for this entry (`AboutNote`), in the page's order, each once. */
function notesOf(region: Element | null): Note[] {
  const seen = new Set<string>();
  const notes: Note[] = [];
  const pointer = matchMedia('(pointer: fine) and (min-width: 1024px)').matches;
  region?.querySelectorAll<HTMLElement>('[data-about]').forEach((el) => {
    if (pointer && el.dataset.aboutTouch !== undefined) return;
    const name = el.dataset.about ?? '';
    // A definition is a sentence, and every sentence in the list ends the same way, whoever wrote it.
    const said = (el.textContent ?? '').trim();
    const text = said && !/[.!?]$/.test(said) ? `${said}.` : said;
    if (!text || seen.has(`${name}\n${text}`)) return;
    seen.add(`${name}\n${text}`);
    notes.push({ name, text });
  });
  return notes;
}

/**
 * A page's one About entry: how each figure is counted and what each part shows, as a list of names with one line
 * each. It is its own words, "How it counts": under a pointer at the end of the page head's row, after the page's
 * actions, and on a phone as the page's last row. Only a wide window under a finger keeps it as a mark in the top bar. It opens a dialog (a sheet on a phone), so no card carries a mark or a
 * line of explanation on its face. The entry is not drawn on a page whose parts left no note: a page that counts
 * nothing has none.
 */
export function AboutPage({ className, words }: { className?: string; /** Draw the entry as its words, "How it counts", as the page head and a phone's last row do; without it the entry is a mark, for the top bar of a wide window under a finger. */ words?: boolean }) {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [any, setAny] = useState(true);
  useEffect(() => {
    const region = document.querySelector('[data-scroll-region]');
    if (!region) return;
    const look = () => setAny(region.querySelector(words ? '[data-about]:not([data-about-touch])' : '[data-about]') !== null);
    look();
    const seen = new MutationObserver(look);
    seen.observe(region, { childList: true, subtree: true });
    return () => seen.disconnect();
  }, [words]);
  if (!any) return null;
  return (
    <Dialog open={notes !== null} onOpenChange={(open) => setNotes(open ? notesOf(document.querySelector('[data-scroll-region]')) : null)}>
      <DialogTrigger asChild>
        {words ? (
          <button type="button" data-about-entry className={cn('press h-8 shrink-0 rounded-xs text-sm font-medium whitespace-nowrap text-ink transition-colors duration-(--dur-hover) hover:text-accent-ink', className)}>
            How it counts
          </button>
        ) : (
          <button type="button" data-about-entry aria-label="How it counts" title="How it counts" className={cn('press hit grid shrink-0 place-items-center text-ink-3 transition-colors duration-(--dur-hover) hover:text-ink', className)}>
            <Info className="size-4" strokeWidth={1.75} />
          </button>
        )}
      </DialogTrigger>
      <DialogContent title="How these are counted" size="md">
        <dl className="flex flex-col">
          {(notes ?? []).map((n) => (
            <div key={`${n.name}\n${n.text}`} className="border-b border-line py-3 first:pt-0 last:border-0 last:pb-0">
              <dt className="text-sm font-medium text-ink">{n.name}</dt>
              <dd className="mt-0.5 text-sm text-pretty text-ink-2">{n.text}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
