import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { FakeCaches } from './fake-caches';

export type FetchInput = RequestInfo | URL | { url: string; method?: string; headers?: HeadersInit };
export type FetchImpl = (input: FetchInput, init?: RequestInit) => Promise<Response>;
export type WorkerResponse = Response | undefined;

type Listener = (event: Record<string, unknown>) => void;

export type FakeRequest = {
  url: string;
  method: string;
  mode: string;
  headers: Headers;
  clone(): FakeRequest;
};

export function request(url: string, options: { method?: string; mode?: string; headers?: Record<string, string> } = {}): FakeRequest {
  const made: FakeRequest = {
    url: new URL(url, 'http://localhost').href,
    method: options.method ?? 'GET',
    mode: options.mode ?? 'cors',
    headers: new Headers(options.headers ?? {}),
    clone() {
      return request(made.url, { method: made.method, mode: made.mode, headers: Object.fromEntries(made.headers.entries()) });
    },
  };
  return made;
}

export function navigation(url: string, headers: Record<string, string> = {}): FakeRequest {
  return request(url, { mode: 'navigate', headers });
}

function response(body: string | null, init: ResponseInit & { url?: string; redirected?: boolean } = {}): Response {
  const { url, redirected, ...rest } = init;
  const out = new Response(body, rest);
  if (url !== undefined) Object.defineProperty(out, 'url', { value: url });
  if (redirected !== undefined) Object.defineProperty(out, 'redirected', { value: redirected });
  return out;
}

/** A response with the URL and redirected flag a followed navigation would carry. */
export function navigationResponse(body: string, init: ResponseInit & { url?: string; redirected?: boolean } = {}): Response {
  return response(body, init);
}

export type WorkerOptions = {
  /** The install `days` query value; omitted means no query. */
  days?: number | string;
  caches?: FakeCaches;
  fetch?: FetchImpl;
  now?: () => number;
};

export function loadWorker(options: WorkerOptions = {}) {
  const caches = options.caches ?? new FakeCaches();
  const listeners = new Map<string, Listener[]>();
  let skipped = 0;
  let claimed = 0;
  const query = options.days === undefined ? '' : `?days=${encodeURIComponent(String(options.days))}`;
  const location = new URL(`http://localhost/sw.js${query}`);
  const fetchImpl: FetchImpl = options.fetch ?? (() => Promise.reject(new TypeError('offline')));
  const now = options.now ?? (() => Date.now());
  const RealDate = Date;
  const FakeDate = new Proxy(RealDate, {
    construct(target, args) {
      return args.length === 0 ? new RealDate(now()) : Reflect.construct(target, args);
    },
    get(target, prop, receiver) {
      if (prop === 'now') return now;
      return Reflect.get(target, prop, receiver);
    },
    apply() {
      return new RealDate(now()).toString();
    },
  });
  const self = {
    location,
    addEventListener(type: string, listener: Listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    skipWaiting: () => {
      skipped += 1;
      return Promise.resolve();
    },
    clients: {
      claim: () => {
        claimed += 1;
        return Promise.resolve();
      },
    },
  };
  const context = vm.createContext({
    self,
    caches,
    fetch: (input: FetchInput, init?: RequestInit) => fetchImpl(input, init),
    Response,
    Request,
    Headers,
    URL,
    URLSearchParams,
    Date: FakeDate,
    DOMException,
    console,
    setTimeout,
    clearTimeout,
  });
  const file = path.join(process.cwd(), 'public', 'sw.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: 'public/sw.js' });

  type DispatchResult = { response: WorkerResponse; error?: unknown };

  async function dispatch(type: string, props: Record<string, unknown>): Promise<DispatchResult> {
    const waits: Promise<unknown>[] = [];
    let response: Promise<Response> | undefined;
    let open = true;
    const event: Record<string, unknown> = {
      ...props,
      waitUntil(work: Promise<unknown>) {
        if (!open) throw new Error(`waitUntil called after the ${type} event returned`);
        waits.push(Promise.resolve(work));
      },
      respondWith(work: Promise<Response> | Response) {
        if (!open) throw new Error(`respondWith called after the ${type} event returned`);
        response = Promise.resolve(work);
      },
    };
    let error: unknown;
    try {
      for (const listener of listeners.get(type) ?? []) listener(event);
    } catch (e) {
      error = e;
    }
    open = false;
    const settled = await Promise.allSettled(waits);
    const failed = settled.find((s) => s.status === 'rejected') as PromiseRejectedResult | undefined;
    if (failed && error === undefined) error = failed.reason;
    try {
      return { response: response ? await response : undefined, error };
    } catch (e) {
      return { response: undefined, error: error ?? e };
    }
  }

  return {
    caches,
    listeners,
    get skipped() { return skipped; },
    get claimed() { return claimed; },
    async install() {
      await dispatch('install', {});
    },
    async activate() {
      await dispatch('activate', {});
    },
    async fetch(req: FakeRequest | Request | { url: string; method?: string; mode?: string; headers?: HeadersInit }) {
      const made = 'clone' in req ? req : request(req.url, { method: req.method, mode: req.mode, headers: Object.fromEntries(new Headers(req.headers).entries()) });
      return dispatch('fetch', { request: made });
    },
    async message(data: unknown, ports: { postMessage: (value: unknown) => void }[] = []) {
      const result = await dispatch('message', { data, ports });
      return result;
    },
  };
}
