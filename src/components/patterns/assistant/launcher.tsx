'use client';

import { AgentMark } from '@/components/ui/agent-mark';

/**
 * The button that opens and closes the panel. It reads "Ask" wherever it stands: a pill at the end of the top bar under
 * a finger, a button at the top right of the page under a pointer. It is never a mark alone.
 *
 * ITS OWN MODULE ON PURPOSE. This is the one part of the assistant a page draws while the panel is closed, and it must
 * not carry the panel with it: `index.tsx` pulls in `@ai-sdk/react`'s `useChat`, the AI SDK's client and zod schemas,
 * `react-markdown`, `remark-gfm` and `micromark` — 448 KB in one adopter's build (issue #7) — and the shell loads this
 * module on every page. Split out, the button costs the mark it draws and nothing else; the panel's chunk arrives the
 * first time somebody actually opens it.
 */
export function AssistantLauncher({ open, onClick, onIntent, words }: { open: boolean; onClick: () => void; /** Called when a press is likely: the pointer comes over the button, it takes focus, or a finger lands on it. The shell fetches the panel's chunk then, so the panel is there when the press ends. */ onIntent?: () => void; /** The form under a pointer: a button that reads "Ask", as high as the head's other controls. */ words?: boolean }) {
  if (words) {
    // The mark stands beside a word: the button says what pressing it does.
    return (
      <button
        type="button"
        onClick={onClick}
        onPointerEnter={onIntent}
        onFocus={onIntent}
        aria-expanded={open}
        data-open={open}
        data-assistant-launcher
        className="press flex h-8 w-19 items-center justify-center gap-2 rounded-md border border-line-strong bg-surface text-sm font-medium text-ink shadow-control transition-[color,background-color,border-color,transform] duration-(--dur-hover) hover:bg-surface-sunk data-[open=true]:bg-surface-sunk"
      >
        <AgentMark size="sm" className="size-4 [&_svg]:size-2.5" />
        Ask
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerEnter={onIntent}
      onPointerDown={onIntent}
      onFocus={onIntent}
      aria-expanded={open}
      data-assistant-launcher
      className="press hit flex h-9 items-center gap-1.5 rounded-full border border-line-strong bg-surface/60 pr-3 pl-2 text-sm font-medium text-ink shadow-control backdrop-blur-md max-[379px]:pl-3 hover:border-line-control/40 data-[open=true]:bg-surface-sunk"
      data-open={open}
    >
      {/* On the narrowest phone the word stands alone, so the line under the page's name keeps its stamp whole. */}
      <AgentMark size="sm" className="size-4 max-[379px]:hidden [&_svg]:size-2.5" />
      Ask
    </button>
  );
}
