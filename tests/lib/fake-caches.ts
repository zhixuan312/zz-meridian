/** A small in-memory Cache Storage for the service worker and kept-page tests. */

type KeyInput = string | URL | { url: string };

function keyOf(input: KeyInput, origin: string): string {
  if (typeof input === 'string') return new URL(input, origin).href;
  if (input instanceof URL) return input.href;
  return new URL(input.url, origin).href;
}

export class FakeCache {
  private readonly entries = new Map<string, Response>();
  constructor(private readonly origin: string) {}

  async match(input: KeyInput): Promise<Response | undefined> {
    const hit = this.entries.get(keyOf(input, this.origin));
    return hit?.clone();
  }

  async put(input: KeyInput, response: Response): Promise<void> {
    this.entries.set(keyOf(input, this.origin), response.clone());
  }

  async delete(input: KeyInput): Promise<boolean> {
    return this.entries.delete(keyOf(input, this.origin));
  }

  async keys(): Promise<{ url: string }[]> {
    return [...this.entries.keys()].map((url) => ({ url }));
  }

  /** Test view: the stored URLs, oldest first. */
  urls(): string[] {
    return [...this.entries.keys()];
  }

  /** Test view: the text of one stored entry, or undefined. */
  async text(input: KeyInput): Promise<string | undefined> {
    const hit = this.entries.get(keyOf(input, this.origin));
    return hit ? hit.clone().text() : undefined;
  }
}

export class FakeCaches {
  private readonly caches = new Map<string, FakeCache>();
  constructor(private readonly origin = 'http://localhost') {}

  async open(name: string): Promise<FakeCache> {
    let cache = this.caches.get(name);
    if (!cache) this.caches.set(name, (cache = new FakeCache(this.origin)));
    return cache;
  }

  async delete(name: string): Promise<boolean> {
    return this.caches.delete(name);
  }

  async has(name: string): Promise<boolean> {
    return this.caches.has(name);
  }

  /** Test view: one cache, whether or not open() has been called for it. */
  store(name: string): FakeCache {
    let cache = this.caches.get(name);
    if (!cache) this.caches.set(name, (cache = new FakeCache(this.origin)));
    return cache;
  }
}
