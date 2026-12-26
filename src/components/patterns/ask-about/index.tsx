'use client';

import { useSyncExternalStore } from 'react';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useSurface } from '@/components/base/surface';
import { Tooltip } from '@/components/ui/tooltip';

/**
 * Hand a card to the agent. It exists only where an agent is listening, and nothing is drawn where none is (decision
 * 0004: no dead control).
 *
 * In an MCP host the card is all there is, so it carries the control: one press posts a question about exactly what
 * the card shows into the host's conversation.
 *
 * On the console the assistant has one entry, Ask at the page's top right, and its panel opens on the questions the
 * page's cards ask. So here the card draws no control of its own: it leaves its question for the panel to list
 * (`data-ask`), and a page has one thing that reads "Ask", in one place, on every page.
 *
 * The question is written for the person to read in the thread, so it names the card's facts. It renders only after
 * hydration: whether an agent listens is known in the browser, and a part of the page that hydrates late must match the
 * HTML the server sent without it.
 */
const subscribe = () => () => {};
export function AskAbout({ question, className }: { question: string; className?: string }) {
  const { ask, kind } = useSurface();
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  if (!ask || !hydrated) return null;
  if (kind === 'console') return <span hidden data-ask={question} />;
  return (
    <Tooltip content="Ask the assistant about this">
      <button
        type="button"
        onClick={() => ask(question)}
        aria-label={`Ask: ${question}`}
        className={cn('press hit inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-accent-ink hover:bg-accent-tint', className)}
      >
        <Sparkles className="size-3.5" /> <span>Ask</span>
      </button>
    </Tooltip>
  );
}
