/**
 * Placeholder connection contract until `@/lib/kept` lands. Replace the import in the shell with `useConnection`
 * and `formatShowing` from `@/lib/kept` before 0.42.0; this file is not part of the public API.
 */

export type Connection = {
  /** Whether the browser is online. */
  online: boolean;
  /** When the data being shown was read, when a visit started offline; null when live. */
  showing: Date | null;
  /** Whether a new version is ready to take over. */
  updateReady: boolean;
  /** Reload into the new version. */
  update: () => void;
};

const live: Connection = { online: true, showing: null, updateReady: false, update: () => {} };

/** The connection state for the line under a page's name. */
export function useConnection(): Connection {
  return live;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** "showing 09:00", "showing yesterday 09:00" or "showing 14 Dec, 09:00". */
export function formatShowing(date: Date, now: Date): string {
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (dayKey(date) === dayKey(now)) return `showing ${time}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayKey(date) === dayKey(yesterday)) return `showing yesterday ${time}`;
  return `showing ${date.getDate()} ${MONTHS[date.getMonth()]}, ${time}`;
}
