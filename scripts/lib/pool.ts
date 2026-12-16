/**
 * How many browsers the run may hold open at once, and the scheduler that keeps the suite to it.
 *
 * A browser costs memory as well as cores: each instance is a driver process with its own renderers, and a suite that
 * starts a dozen of them on one machine pushes it into swap however many cores it has. A browser is also not one core's
 * worth of work: each one competes with the checks watching its pages, so a run that holds too many makes every
 * wall-clock window judge the machine instead of the product. The ceiling is therefore one browser per two cores, and
 * never more than four with more than 8 GiB of memory the OS can actually give, or two when it can give 8 GiB or less.
 * The run's `--browsers` flag overrides it where a machine is known to carry more or less.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';

const GIB = 1024 ** 3;
/** The most a run may hold, whatever its cores: 4 with plenty of memory, 2 when memory is tight. */
const MEMORY_HIGH = 8 * GIB;

/**
 * Memory the OS can hand to a new browser right now, in bytes. On macOS most of the memory that is free to a new
 * process is not in `Pages free`: inactive, speculative and purgeable pages are reclaimable without swapping, so they
 * count too. On Linux `MemAvailable` is the kernel's own estimate of memory that can be used without swapping. Where
 * neither figure can be read, the OS's free-memory figure is the fallback.
 */
export function availableMemory(): number {
  if (process.platform === 'darwin') {
    try {
      const report = execFileSync('vm_stat', { encoding: 'utf8' });
      const reportedPageSize = Number(/page size of (\d+) bytes/.exec(report)?.[1]);
      const pageSize = Number.isFinite(reportedPageSize) && reportedPageSize > 0 ? reportedPageSize : 16384;
      const pages = (label: string): number => {
        const n = new RegExp(`^Pages ${label}:\\s+(\\d+)`, 'm').exec(report)?.[1];
        return n === undefined ? NaN : Number(n);
      };
      const counts = ['free', 'inactive', 'speculative', 'purgeable'].map(pages);
      if (counts.every(Number.isFinite)) return counts.reduce((sum, n) => sum + n, 0) * pageSize;
    } catch {
      /* fall through to the fallback */
    }
  } else if (process.platform === 'linux') {
    try {
      const kb = /^MemAvailable:\s+(\d+)\s+kB/m.exec(fs.readFileSync('/proc/meminfo', 'utf8'))?.[1];
      if (kb !== undefined) return Number(kb) * 1024;
    } catch {
      /* fall through to the fallback */
    }
  }
  return os.freemem();
}

/** The ceiling for `cores` cores and `available` bytes of memory: one browser per two cores, limited by memory. */
export function ceilingOf(cores: number, available = availableMemory()): number {
  const byCores = Math.max(1, Math.floor(cores / 2));
  const byMemory = available > MEMORY_HIGH ? 4 : 2;
  return Math.min(byCores, byMemory);
}

/**
 * The ceiling a run uses: `--browsers <n>` when it is a number, the machine's own when it is absent or not one. A
 * number below one is still a request to hold as few browsers as possible, so it takes the smallest ceiling that
 * runs anything rather than being treated as no request at all.
 */
export function capacityFrom(value: string | undefined, cores: number, available = availableMemory()): number {
  const wanted = Number(value);
  return value !== undefined && value.trim() !== '' && Number.isFinite(wanted) ? Math.max(1, Math.floor(wanted)) : ceilingOf(cores, available);
}

/** One thing to run, and how many browsers it holds open while it runs. */
export type Pooled<T> = { weight?: number; start: () => Promise<T> };

/**
 * Run every job so that the browsers they hold never exceed `capacity`, and return their results in the order they
 * were given, however they interleave. A job is started only when its own weight fits what is left, so a heavy job
 * waits for the light ones to finish rather than pushing the suite over; a job heavier than the whole ceiling runs
 * alone, because nothing smaller can be done with it. A job that throws does not stop the others: every job runs, and
 * the first failure is rethrown once they have, since a suite that hides the checks after a red one reports less than
 * it measured.
 */
export async function pool<T>(jobs: readonly Pooled<T>[], capacity: number): Promise<T[]> {
  const ceiling = Math.max(1, Math.floor(capacity));
  const held = jobs.map((j) => Math.min(ceiling, Math.max(1, Math.floor(j.weight ?? 1))));
  const out: T[] = new Array(jobs.length);
  const running = new Map<number, { weight: number; done: Promise<number> }>();
  const errors: unknown[] = [];
  let open = 0;
  let next = 0;

  const launch = (i: number): void => {
    const weight = held[i];
    open += weight;
    const done = jobs[i].start().then(
      (value) => { out[i] = value; return i; },
      (error: unknown) => { errors.push(error); return i; },
    );
    running.set(i, { weight, done });
  };

  while (next < jobs.length || running.size) {
    while (next < jobs.length && open + held[next] <= ceiling) launch(next++);
    if (!running.size) break;
    const i = await Promise.race([...running.values()].map((r) => r.done));
    open -= running.get(i)!.weight;
    running.delete(i);
  }

  if (errors.length) throw errors[0];
  return out;
}

/**
 * A gate that lets at most `capacity` pieces of work hold a browser at once, for work handed over one piece at a time
 * rather than as the fixed list `pool` takes. Each piece is one browser; releasing a slot starts the oldest waiting
 * piece, and a piece that throws still releases its slot.
 */
export function browserGate(capacity: number): <T>(work: () => Promise<T>) => Promise<T> {
  const ceiling = Math.max(1, Math.floor(capacity));
  let active = 0;
  const waiting: (() => void)[] = [];
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (active >= ceiling) await new Promise<void>((resolve) => waiting.push(resolve));
    else active++;
    try {
      return await work();
    } finally {
      active--;
      const next = waiting.shift();
      if (next) {
        active++;
        next();
      }
    }
  };
}
