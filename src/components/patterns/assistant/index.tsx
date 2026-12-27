'use client';

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ElementType, type KeyboardEvent } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useChat } from '@ai-sdk/react';
import { Dialog } from 'radix-ui';
import { APICallError, DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses, type UIMessage } from 'ai';
import { ArrowUp, Eraser, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { app } from '@/app.config';
import { AgentMark } from '@/components/ui/agent-mark';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Proposal, type ProposalChange, type ProposalState } from '@/components/patterns/proposal';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import type { PageContext } from '@/lib/assistant/prompt';
import { onShared, questionsOn, sharedContextOn } from '@/components/base/surface';
import { pageText } from './page-text';
import { useThreadScope } from './scope';
import { AssistantText } from './text';
import { REASONS, closeOpenApprovals, forgetThread, loadThread, recent, saveThread } from './thread';

/** The suffix the root layout's title template puts after every route's own title. */
const TITLE_SUFFIX = ` · ${app.name}`;

/**
 * Reads the page from the scroll region: the page's own title (`readTitle`), its address with the query that sets its
 * filters, the shared context its view published (decision 0011), and its visible text, without any node the page
 * marked `data-assistant="omit"` (`pageText`).
 */
function readPage(path: string): PageContext {
  const region = document.querySelector<HTMLElement>('[data-scroll-region]');
  return { path: `${path}${location.search}`, title: readTitle(), context: sharedContextOn(path) ?? '', text: region ? pageText(region) : '' };
}

/**
 * The page's title, read without laying the page out, so a question can be labelled with it alone.
 *
 * It comes from `document.title`, never the masthead `h1`. On a detail page that `h1` is the Detail head — the record's
 * name with its status badge run into it — so a question asked there was labelled "REC-1042high risk · 0.64". The
 * route's declared title is the clean one ("Record REC-1042"). The masthead is the fallback for a route that declares
 * none, where `document.title` is only the product name.
 */
function readTitle(): string {
  const declared = document.title.endsWith(TITLE_SUFFIX)
    ? document.title.slice(0, -TITLE_SUFFIX.length).trim()
    : document.title.trim();
  if (declared && declared !== app.name) return declared;
  return document.querySelector('[data-scroll-region] h1')?.textContent?.trim() ?? '';
}

type Preview = { title: string; tone: 'neutral' | 'critical'; changes: ProposalChange[]; outcomeVersion?: number };
/** The slice of an AI SDK tool part the panel reads. */
type ToolPart = { type: string; toolCallId: string; state: string; output?: unknown; errorText?: string; approval?: { id: string; approved?: boolean; reason?: string } };

/** The page a question was asked on, as the column sends it with the message. */
const pageOf = (m: UIMessage) => (m.metadata as { page?: { title?: string } } | undefined)?.page?.title;
/** The page the person's question before message `at` was asked on, if they asked one. */
const askedOn = (messages: UIMessage[], at: number) => { for (let i = at - 1; i >= 0; i--) if (messages[i].role === 'user') return pageOf(messages[i]); return undefined; };
const textOf = (m: UIMessage) => m.parts.map((p) => (p.type === 'text' ? p.text : '')).join('');
/** A write tool's part: only `create_`, `update_` and `remove_` tools change anything, so only they draw a Proposal. */
const isMutation = (p: { type: string }) => /^tool-(create|update|remove)_/.test(p.type);

/** The card's state for a tool part's state, and the reason a closed one carries. */
function stateOf(part: ToolPart, outcomeVersion?: number): { state: ProposalState; note?: string } | null {
  switch (part.state) {
    case 'approval-requested': return { state: 'pending' };
    case 'approval-responded': return part.approval?.approved ? { state: 'applying' } : { state: 'dismissed' };
    case 'output-available': {
      const output = part.output as { status?: unknown; warning?: unknown } | undefined;
      return { state: 'applied', note: outcomeVersion === 1 && output?.status === 'applied' && typeof output.warning === 'string' ? output.warning : undefined };
    }
    case 'output-error': return { state: 'failed', note: part.errorText };
    case 'output-denied': return part.approval?.reason ? { state: 'expired', note: part.approval.reason } : { state: 'dismissed' };
    default: return null;
  }
}

/** A mutation tool part drawn as a Proposal from the server's preview; nothing when there is no preview or state to draw. */
function ProposalOf({ message, part, onDecide }: { message: UIMessage; part: ToolPart; onDecide: (approvalId: string, approved: boolean) => void }) {
  const preview = message.parts.find((p) => p.type === 'data-proposal' && (p as { id?: string }).id === part.toolCallId) as { data: Preview } | undefined;
  const shown = stateOf(part, preview?.data.outcomeVersion);
  if (!preview || !shown) return null;
  // Only a waiting change can be answered: the SDK matches a response to a part still asking, so Dismiss or Try again
  // on one that ran or failed would do nothing.
  const id = shown.state === 'pending' ? part.approval?.id : undefined;
  return (
    <Proposal
      agent="Assistant"
      title={preview.data.title}
      tone={preview.data.tone}
      changes={preview.data.changes}
      state={shown.state}
      note={shown.note}
      onApprove={id ? () => onDecide(id, true) : undefined}
      onDismiss={id ? () => onDecide(id, false) : undefined}
      className="w-full"
    />
  );
}

/** The breakpoint the shell uses: from 1024px the panel is a column, below it a sheet over the page. */
const PHONE = '(max-width: 1023px)';

function subscribePhone(onChange: () => void) {
  const mq = matchMedia(PHONE);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

/**
 * Whether the panel is the phone sheet rather than the third column.
 *
 * Both are drawn by CSS, but they are not the same thing to a browser. The column leaves the page usable beside it; the
 * sheet covers the page. Only the sheet may trap focus, hide what is behind it from assistive technology and call itself
 * modal — applying any of that to the column would shut the page out on a wide screen. A media query cannot be read from
 * CSS, so this is the one place the panel asks.
 */
function usePhoneSheet(): boolean {
  return useSyncExternalStore(subscribePhone, () => matchMedia(PHONE).matches, () => false);
}

/**
 * The panel, drawn from its messages alone: a third column of the shell from 1024px, a sheet over the page below it,
 * the whole width of a phone, so no strip of cut page words is left beside it. The sheet is a dialog, so Tab stays
 * inside it and the page behind is inert until it closes; the column is a plain landmark and leaves the page alone.
 */
export function AssistantPanel({
  messages,
  busy = false,
  onSend,
  onClose,
  onDecide,
  onClear,
  error,
  onRetry,
  questions,
  draft: held,
  onDraft,
  inline,
  className,
}: {
  messages: UIMessage[];
  busy?: boolean;
  onSend: (text: string) => void;
  onClose: () => void;
  /** Answers a waiting change: approve it or dismiss it, by the approval's id. */
  onDecide: (approvalId: string, approved: boolean) => void;
  /** Empties the thread; offered only while there is one. */
  onClear?: () => void;
  /** Said in an alert under the thread, with Retry. */
  error?: string;
  onRetry?: () => void;
  /** Questions to start the thread with, offered while it is empty: the page in view's (`SharedContext.questions`). */
  questions?: string[];
  /** The message being typed, held by a caller that outlives the panel, so closing it keeps what was not sent. */
  draft?: string;
  onDraft?: (draft: string) => void;
  /** Draw in the flow instead of fixed to the viewport edge: for previews. */
  inline?: boolean;
  className?: string;
}) {
  const [own, setOwn] = useState('');
  const draft = held ?? own;
  const setDraft = onDraft ?? setOwn;
  const thread = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const phone = usePhoneSheet();
  // What the panel is when it opens is settled before it is drawn, in layout effects here and in the column: the page moves
  // to make room for it in a view transition, and an ordinary effect waits until that has ended. The focus came after what
  // the person had pressed since, and a kept thread after an empty panel.
  useLayoutEffect(() => {
    const el = thread.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);
  // The column mounts when it opens (`if (!open) return null`). Focus it, so Escape closes it without first having to tab
  // into it, and Tab reaches its own controls before the page beside it. The sheet gets its focus from the dialog, and a
  // preview drawn in the flow takes none.
  //
  // Closing the column unmounts the element that had focus, and the browser then drops focus to `<body>`: a keyboard
  // user's next Tab starts again at the shell's skip link instead of the launcher that opened the panel — where the
  // phone sheet's dialog puts it. Only when the focus was the panel's (or nowhere): a close caused by pressing something
  // else must not pull focus away from what was pressed.
  useLayoutEffect(() => {
    if (inline) return;
    const el = panel.current;
    el?.focus();
    return () => {
      const active = document.activeElement;
      if (active && active !== document.body && !el?.contains(active)) return;
      [...document.querySelectorAll<HTMLElement>('[data-assistant-launcher]')].find((b) => b.offsetParent !== null)?.focus();
    };
  }, [inline]);

  const startId = useId();
  const moreId = useId();
  const text = draft.trim();
  const send = () => {
    if (!text || busy) return;
    onSend(text);
    setDraft('');
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  // Clear goes with the thread it empties, and the browser would drop its focus to `<body>`: the next thing a person does
  // is type, so the composer takes it, before the button is gone.
  const clear = () => {
    composer.current?.focus();
    onClear?.();
  };

  const last = messages[messages.length - 1];
  const asked = new Set(messages.filter((m) => m.role === 'user').map((m) => textOf(m)));
  const unasked = (questions ?? []).filter((q) => !asked.has(q));
  const answering = last?.role === 'assistant' && last.parts.some((p) => p.type === 'text' && p.text);
  // The head takes its title element from the frame that draws it: the sheet's is the dialog's title, which is what names
  // the dialog; the column's is the plain heading of a landmark.
  const head = (Title: ElementType) => (
    <div className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-4">
      <AgentMark size="md" />
      <Title title="Assistant" className="t-card min-w-0 flex-1 truncate">Assistant</Title>
      {/* Named on screen, not only to a screen reader: the accessible names begin with the words shown. */}
      {/* Clear is there once there is a conversation to clear; an empty panel offers nothing it cannot do. */}
      {messages.length ? <Button size="sm" variant="ghost" icon={<Eraser />} aria-label="Clear conversation" onClick={clear} className="max-lg:h-11">Clear</Button> : null}
      <Button size="sm" variant="ghost" icon={<X />} aria-label="Close assistant" onClick={onClose} className="max-lg:h-11">Close</Button>
    </div>
  );
  const body = (Title: ElementType) => (
    <>
      {head(Title)}
      <div ref={thread} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4">
        {messages.length === 0 ? (
          // An empty panel opens on what this page can be asked: the questions its view shares and the ones its cards
          // ask, where the first message will stand. Only a page that offers none says what the panel is for.
          questions?.length ? (
            <div data-assistant-empty className="flex w-full flex-col gap-2.5">
              <p id={startId} className="t-caption">Questions to start with</p>
              <ul aria-labelledby={startId} className="flex w-full flex-col gap-2">
                {questions.map((q) => (
                  <li key={q}>
                    <button type="button" disabled={busy} onClick={() => onSend(q)} className="press t-small flex min-h-9 w-full items-center rounded-lg border border-line bg-surface px-3 py-2 text-left text-ink hover:border-line-strong disabled:opacity-45 max-lg:min-h-11">
                      {q}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div data-assistant-empty className="m-auto flex w-full flex-col items-center">
              <p className="t-small max-w-[32ch] text-center text-ink-3">Ask about this page: what a figure means, or why it moved.</p>
            </div>
          )
        ) : (
          messages.map((m, at) => (
            <div key={m.id} data-role={m.role} className={cn('flex min-w-0 flex-col gap-1', m.role === 'user' && 'items-end')}>
              {/* Who speaks is read from where the words stand: the person's in a bubble at the end, the assistant's on
                  the panel's ground. So the name is said to a screen reader and not drawn over every answer. */}
              {m.role === 'assistant' ? <span className="sr-only">Assistant</span> : null}
              {/* Where a question was asked is said when it changes, not over every question. */}
              {m.role === 'user' && pageOf(m) && pageOf(m) !== askedOn(messages, at) ? <span className="t-caption">On {pageOf(m)}</span> : null}
              {m.role === 'user' ? (
                <p className="t-small max-w-full whitespace-pre-wrap rounded-lg bg-fill-hover px-3 py-2 text-ink [overflow-wrap:anywhere]">{textOf(m)}</p>
              ) : (
                m.parts.map((p, i) =>
                  p.type === 'text' ? (
                    // Markdown, not the model's text with its characters showing: every model this template has been
                    // pointed at answers in markdown, and a plain paragraph renders `**bold**`, `- ` bullets and
                    // `|---|` table rules literally. See `AssistantText`. The person's OWN message stays plain text,
                    // above: what they typed is what they meant to type.
                    p.text ? <AssistantText key={i} text={p.text} /> : null
                  ) : isMutation(p) ? (
                    <ProposalOf key={i} message={m} part={p as unknown as ToolPart} onDecide={onDecide} />
                  ) : null,
                )
              )}
            </div>
          ))
        )}
        {/* The page's questions stay one press away once there is a thread: those not asked yet stand under the last
            answer, so a card's question never has to be typed. */}
        {messages.length && !busy && unasked.length ? (
          <div data-assistant-more className="flex w-full flex-col gap-2.5 pt-1">
            <p id={moreId} className="t-caption">More to ask about this page</p>
            <ul aria-labelledby={moreId} className="flex w-full flex-col gap-2">
              {unasked.map((q) => (
                <li key={q}>
                  <button type="button" onClick={() => onSend(q)} className="press t-small flex min-h-9 w-full items-center rounded-lg border border-line px-3 py-2 text-left text-ink-2 hover:border-line-strong hover:text-ink max-lg:min-h-11">
                    {q}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {/* Between Send and the first words a model can take seconds; the thread says it is working, so the press is answered. */}
        {busy && !answering ? (
          <p className="t-small flex items-center gap-2 text-ink-3">
            <Spinner size="sm" label="Working on an answer" />
            Working on an answer
          </p>
        ) : null}
      </div>
      {error ? (
        <div className="shrink-0 px-4 pb-3">
          <Banner tone="critical" title={error} action={onRetry ? <Button size="sm" onClick={onRetry}>Retry</Button> : undefined} />
        </div>
      ) : null}
      <form
        className="flex shrink-0 items-end gap-2 border-t border-line px-4 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <Textarea
          ref={composer}
          aria-label="Message"
          placeholder="Ask about this page"
          rows={1}
          maxRows={6}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          // One line is as high as Send beside it, 44 under a finger and the control's 32 under a pointer, and it is the
          // padding that makes it so: the line stands in the field's middle, and the field grows from there.
          style={{ minHeight: 'auto' }}
          className="resize-none py-2.75 desk:py-1.25"
        />
        <Button type="submit" variant="primary" icon={<ArrowUp />} aria-label="Send" disabled={!text || busy} className="size-11 px-0 desk:size-(--control-md)" />
      </form>
    </>
  );
  if (inline) {
    return (
      <aside
        data-assistant
        aria-label="Assistant"
        onKeyDown={(e) => e.key === 'Escape' && !e.nativeEvent.isComposing && onClose()}
        className={cn('flex h-full min-h-0 w-(--assistant-width) max-w-full flex-col border-l border-line bg-frame backdrop-blur-xl backdrop-saturate-150', className)}
      >
        {body('h2')}
      </aside>
    );
  }
  // Below 1024px the panel covers the page, so it is a dialog: the scrim closes it, Escape closes it, Tab stays inside it
  // and the page behind is inert and hidden from assistive technology until it closes.
  if (phone) {
    return (
      <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="scrim-in fixed inset-0 z-(--layer-overlay) bg-scrim" />
          <Dialog.Content
            data-assistant
            aria-modal
            aria-describedby={undefined}
            className={cn('fixed inset-y-0 right-0 z-(--layer-overlay) flex h-full min-h-0 w-full flex-col border-l border-line bg-ground shadow-overlay sm:w-(--assistant-width) sm:max-w-[calc(100vw-48px)]', className)}
          >
            {body(Dialog.Title)}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }
  // From 1024px it is the shell's third column: it leaves the page beside it usable, so it takes no focus trap and traps
  // nobody. Escape and the page's own scrolling keep working as they do without it.
  return (
    <aside
      ref={panel}
      tabIndex={-1}
      data-assistant
      aria-label="Assistant"
      onKeyDown={(e) => e.key === 'Escape' && !e.nativeEvent.isComposing && onClose()}
      className={cn('relative flex h-full min-h-0 w-(--assistant-width) max-w-[calc(100vw-48px)] shrink-0 flex-col border-l border-line bg-frame backdrop-blur-xl backdrop-saturate-150', className)}
    >
      {body('h2')}
    </aside>
  );
}

/**
 * The assistant's state: the conversation and whether the panel is open. It lives in the shell, so it survives
 * navigation. The panel itself is not in the page while closed. The thread is the scope's (`AssistantScope`): it is
 * loaded and saved under it, and every request names it, so a server that now answers someone else refuses with 409
 * and the thread is cleared rather than continued for them. The tab then refreshes the route: the layout resolves the
 * scope of whoever is signed in now, and the next question is asked as them.
 */
export function AssistantColumn({ open, onClose, ask, onAsked }: { open: boolean; onClose: () => void; ask?: { id: number; text: string } | null; onAsked?: () => void }) {
  const path = usePathname();
  const scope = useThreadScope();
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/assistant',
        // The route takes the last 100 messages, as the thread keeps them, the page the person is on now and the scope
        // the thread was started for (none in a shell rendered without one). The page is read when the message is sent,
        // from the address, so it is always the one on screen.
        prepareSendMessagesRequest: ({ messages }) => ({ body: { messages: recent(messages), page: readPage(location.pathname), ...(scope ? { scope } : {}) } }),
      }),
    [scope],
  );
  const router = useRouter();
  // The page in view's starter questions, as its view shares them; a page that offers none keeps the plain empty state.
  const shared = useSyncExternalStore(onShared, () => questionsOn(path), () => undefined);
  // The questions the page's cards ask (`AskAbout`), in the page's order: an open, empty panel offers them beside the
  // view's own, so it opens on something to press. Read while the panel is open, and again when the page changes.
  const [carded, setCarded] = useState<string[]>([]);
  useLayoutEffect(() => {
    if (!open) return;
    const region = document.querySelector('[data-scroll-region]');
    if (!region) return;
    const look = () => {
      const found = [...new Set([...region.querySelectorAll<HTMLElement>('[data-ask]')].map((b) => b.dataset.ask ?? '').filter(Boolean))];
      setCarded((had) => (had.join('\n') === found.join('\n') ? had : found));
    };
    look();
    const seen = new MutationObserver(look);
    seen.observe(region, { childList: true, subtree: true });
    return () => seen.disconnect();
  }, [open, path]);
  // A card's own question first: on the console the card draws no Ask, so this list is where its question is asked.
  const questions = useMemo(() => [...new Set([...carded, ...(shared ?? [])])].slice(0, 5), [shared, carded]);
  // The error that said the session changed hands since the thread began: the thread is gone, so it offers no Retry.
  const [changedHands, setChangedHands] = useState<Error | null>(null);
  // The column stays mounted while the panel is closed: a message typed and not sent is still there when it opens.
  const [draft, setDraft] = useState('');
  const { messages, setMessages, sendMessage, regenerate, addToolApprovalResponse, stop, clearError, status, error } = useChat({
    transport,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onError: (e) => {
      if (!(APICallError.isInstance(e) && e.statusCode === 409)) return;
      setMessages([]);
      // Only the refused scope's thread: one stored since by the person signed in now, from another tab, is theirs.
      forgetThread(localStorage, scope);
      setChangedHands(e);
      // A client navigation never renders the layout again, so its scope stays the earlier person's until this does.
      router.refresh();
    },
  });
  // The thread loads once the page is on screen, never during render, and saves only after that. `loaded` is the scope
  // it was loaded for: when the scope changes (View as, another tenant) the messages still held are the earlier
  // scope's, so nothing is saved until the new scope's thread has loaded.
  const [loaded, setLoaded] = useState<string | null>(null);
  // A change that applied is on the page's data now: refresh once per tool part, never for one that applied before a reload.
  const refreshed = useRef(new Set<string>());
  useLayoutEffect(() => {
    const thread = loadThread(localStorage, scope);
    for (const m of thread) for (const p of m.parts) if (isMutation(p)) refreshed.current.add((p as unknown as ToolPart).toolCallId);
    setMessages(thread);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the thread is an external store read once a scope; the server render never sees localStorage.
    setLoaded(scope);
  }, [setMessages, scope]);
  useEffect(() => {
    if (loaded !== scope) return;
    // `messages` changes on every streamed token, and a thread is up to a hundred of them: writing on each one serialised
    // the whole thread per character. While a reply is arriving the write waits for it to pause; once nothing is
    // streaming it is written at once, so a person who closes the tab on the answer still has it.
    if (status !== 'submitted' && status !== 'streaming') { saveThread(localStorage, scope, messages); return; }
    const timer = setTimeout(() => saveThread(localStorage, scope, messages), 500);
    return () => clearTimeout(timer);
  }, [loaded, scope, messages, status]);
  useEffect(() => {
    for (const m of messages) for (const p of m.parts) {
      const part = p as unknown as ToolPart;
      if (isMutation(p) && part.state === 'output-available' && !refreshed.current.has(part.toolCallId)) {
        refreshed.current.add(part.toolCallId);
        router.refresh();
      }
    }
  }, [messages, router]);
  // A question a card handed over (Ask): sent as the person's own, once the thread is loaded and no reply is streaming,
  // so it carries the page and its view context like a typed one.
  const sentAsk = useRef<number | null>(null);
  useEffect(() => {
    if (!ask || loaded !== scope || sentAsk.current === ask.id || status === 'submitted' || status === 'streaming') return;
    sentAsk.current = ask.id;
    setMessages(closeOpenApprovals(messages, REASONS.movedOn));
    void sendMessage({ text: ask.text, metadata: { page: { path, title: readTitle() } } });
    onAsked?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when a question arrives or the panel becomes able to send it.
  }, [ask, loaded, scope, status]);
  if (!open) return null;
  return (
    <AssistantPanel
      messages={messages}
      busy={status === 'submitted' || status === 'streaming'}
      onSend={(text) => {
        setMessages(closeOpenApprovals(messages, REASONS.movedOn));
        sendMessage({ text, metadata: { page: { path, title: readTitle() } } });
      }}
      onDecide={(id, approved) => addToolApprovalResponse({ id, approved })}
      onClose={onClose}
      onClear={() => {
        // A reply still arriving would write the rest of itself into the emptied thread, and the save would keep it.
        if (status === 'submitted' || status === 'streaming') void stop();
        // The last error was about the thread cleared, and its Retry would send an empty one.
        clearError();
        setMessages([]);
        forgetThread(localStorage, scope);
      }}
      questions={questions}
      draft={draft}
      onDraft={setDraft}
      error={error?.message}
      onRetry={error && error === changedHands ? undefined : () => regenerate()}
    />
  );
}
