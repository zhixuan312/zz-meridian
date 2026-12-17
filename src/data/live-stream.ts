/**
 * The live stream: Server-Sent Events that tell a tab which collections changed, so it reads them again. A hint names
 * a collection and nothing else: no record, tenant or cache tag leaves the server. A hint is sent only after the
 * scope is checked again, and a scope that may no longer read what it subscribed to ends the stream.
 */
import type { AnyCollection } from '@/lib/collection';

let noted = false;

/**
 * Every stream still open. A server told to stop (`next start` on SIGTERM or SIGINT) closes its port and then waits for
 * its open connections, and a stream never ends of itself: the old process kept every tab's stream while the new one
 * served the port, so no tab heard a hint again until its next poll. Ending them lets the old process go and each tab
 * connect to the new one.
 */
const open = new Set<() => void>();
let watching = false;

/** Ends every open stream; each tab reconnects itself (`src/lib/live.ts`), to whichever server then holds the port. */
function endLiveStreams() {
  for (const close of [...open]) close();
}

function endOnShutdown(close: () => void) {
  open.add(close);
  if (watching || typeof process === 'undefined' || typeof process.once !== 'function') return;
  watching = true;
  for (const sig of ['SIGTERM', 'SIGINT'] as const) {
    process.once(sig, function endLiveStreamsOnSignal() {
      endLiveStreams();
      // A listener takes the place of the signal's default: where nothing else listens, the process stops as it would have.
      if (process.listenerCount(sig) === 0) process.kill(process.pid, sig);
    });
  }
}

type LiveStreamOptions = {
  /** The requested names, already authorized once; the first frame greets with what moved. */
  names: string[];
  /** One scope-bound collection per name, in the same order. */
  collections: AnyCollection[];
  signal: AbortSignal;
  heartbeatMs?: number;
  /** Whether the current scope may still read a collection; asked before every hint is sent. */
  authorize: (name: string) => Promise<boolean>;
  /** The revision of each collection the page was served, by name; the greeting names only what moved since. */
  since?: Record<string, string>;
  /** The build this server is serving; the first frame names it so a tab from an older build stops refreshing. */
  build?: string;
};

export function liveStream({ names, collections, signal, heartbeatMs = 15000, authorize, since, build }: LiveStreamOptions): Response {
  const encoder = new TextEncoder();
  const unsubscribe: Array<() => void> = [];
  let timer: ReturnType<typeof setInterval> | undefined;
  let closed = false;
  let controller!: ReadableStreamDefaultController<Uint8Array>;

  const send = (frame: string) => controller.enqueue(encoder.encode(frame));

  function close() {
    if (closed) return;
    closed = true;
    open.delete(close);
    clearInterval(timer);
    for (const off of unsubscribe) off();
    unsubscribe.length = 0;
    signal.removeEventListener('abort', close);
    try { controller.close(); } catch { /* already cancelled */ }
  }

  // Hints wait here while the scope is checked, one per name, so the queue is never longer than the names followed.
  const queue: string[] = [];
  let draining = false;

  async function drain() {
    if (draining) return;
    draining = true;
    try {
      while (!closed && queue.length > 0) {
        const name = queue.shift()!;
        const allowed = await authorize(name);
        if (closed) return;
        if (!allowed) return close();
        send(`event: change\ndata: ${JSON.stringify({ collection: name })}\n\n`);
      }
    } catch {
      close();
    } finally {
      draining = false;
    }
  }

  function hint(name: string) {
    if (closed) return;
    if (process.env.LIVE_DROP_HINTS === '1') {
      if (!noted) {
        noted = true;
        console.log('note: LIVE_DROP_HINTS is set; change hints are dropped (a test switch)');
      }
      return;
    }
    if (!queue.includes(name)) queue.push(name);
    void drain();
  }

  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
      if (signal.aborted) return close();
      signal.addEventListener('abort', close);
      endOnShutdown(close);
      // Subscribe first, then compare: a write after the page's read either moves a revision the greeting names or
      // arrives as a hint.
      try {
        for (const [i, collection] of collections.entries()) {
          const off = collection.subscribe?.(() => hint(names[i]!));
          // An adapter can synchronously abort while subscribing, before its cleanup is returned.
          if (closed) { off?.(); return; }
          if (off) unsubscribe.push(off);
        }
        const moved = names.filter((n, i) => {
          const was = since?.[n];
          return was === undefined || was !== collections[i]!.revision?.();
        });
        if (closed) return;
        if (build) send(`event: build\ndata: ${JSON.stringify({ id: build })}\n\n`);
        send(moved.length ? `event: resync\ndata: ${JSON.stringify({ collections: moved })}\n\n` : 'event: synced\ndata: {}\n\n');
        timer = setInterval(() => { if (!closed) send(`: beat ${Date.now()}\n\n`); }, heartbeatMs);
      } catch (error) {
        close();
        throw error;
      }
    },
    cancel: close,
  });

  return new Response(body, {
    headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform' },
  });
}
