/**
 * The parts of `scripts/test-run.ts` that read and compare Tier 2 values without running anything: the `*.perf.test`
 * file convention, the last run's record, the values slower than it, and the closing line `test:t2` promises.
 */
import fs from 'node:fs';
import path from 'node:path';
import { RECORD_FILE, type Value } from './tier2.ts';

/** The Tier 2 file convention: performance tests, in any repository. */
const TIER2 = [/\.perf\.test\.tsx?$/];

/** Whether a project path is a Tier 2 test. */
export const isTier2 = (file: string): boolean => TIER2.some((rule) => rule.test(file));

/** Every `*.perf.test` file under tests/: the Tier 2 convention. */
export function perfTestFiles(root: string): string[] {
  const dir = path.join(root, 'tests');
  if (!fs.existsSync(dir)) return [];
  return (fs.readdirSync(dir, { recursive: true }) as string[])
    .map((f) => f.split(path.sep).join('/'))
    .filter((f) => isTier2(f) && fs.existsSync(path.join(dir, f)))
    .sort();
}

/** The last Tier 2 run's values, from the record it left behind; null on a first run or an unreadable record. */
export function readLastTier2(root: string): Value[] | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(root, RECORD_FILE), 'utf8')) as { values?: Value[] };
    return Array.isArray(parsed.values) ? parsed.values : null;
  } catch { return null; }
}

/** The values slower than the last run: same check and page, and a strictly larger number. */
export function slowerSinceLast(now: Value[], previous: Value[] | null): string[] {
  if (!previous?.length) return [];
  const last = new Map(previous.map((v) => [`${v.check}\0${v.page}`, v.value]));
  return now
    .filter((v) => {
      const before = last.get(`${v.check}\0${v.page}`);
      return before !== undefined && v.value > before;
    })
    .map((v) => `${v.check} ${v.page}`);
}

/** The closing line of `test:t2`, always one of the four forms the command promises. */
export function tier2ClosingLine({ noChrome, firstRun, slower }: { noChrome: boolean; firstRun: boolean; slower: string[] }): string {
  if (noChrome) return 'test:t2: not measured: no Chrome (set CHROME)';
  if (firstRun) return 'test:t2: first run here, nothing to compare with yet';
  if (!slower.length) return 'test:t2: nothing slower than the last run';
  return `test:t2: ${slower.length} values slower than the last run (reported, not failed): ${slower.join(', ')}`;
}
