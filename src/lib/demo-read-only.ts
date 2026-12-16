/**
 * The public demo's read-only switch: with `DEMO_READ_ONLY=1` every write of a bound collection refuses with one
 * sentence, so a visitor can try every form and be told why nothing was saved. Reads are untouched.
 */
import type { AnyCollection } from '@/lib/collection';

export const READ_ONLY_MESSAGE = 'This is a public demo, so changes are not saved.';

/** Thrown by a read-only bound collection, and mapped to `READ_ONLY_MESSAGE` by the actions that show it. */
export class ReadOnlyError extends Error {
  constructor() {
    super(READ_ONLY_MESSAGE);
    this.name = 'ReadOnlyError';
  }
}

/** Whether this process is the read-only public demo. Read on every call, never captured at module load. */
export function readOnly(): boolean {
  return process.env.DEMO_READ_ONLY === '1';
}

/**
 * A collection bound to a scope in the read-only demo: its reads, queries, aggregates, subscriptions and revision pass
 * through unchanged, and every write refuses with the one sentence. The three write methods are defined even on
 * collections that normally have none, so no write path can fall past the guard to a missing method.
 */
export function readOnlyCollection(collection: AnyCollection): AnyCollection {
  const refuse = async (): Promise<never> => {
    throw new ReadOnlyError();
  };
  return { ...collection, create: refuse, update: refuse, remove: refuse };
}
