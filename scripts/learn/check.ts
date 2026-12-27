/**
 * Whether a brand's folder is finished, for a person, an agent and the command line.
 *
 *   node scripts/learn/check.ts <folder>
 *
 * It prints `no fault`, then the names the look gained since the brand was made and what fills them; or every fault by
 * name, with its theme. Exit 0 only when the brand is finished and can be worn as it stands.
 */
import path from 'node:path';
import { fill } from './rules.ts';
import { checkSystem, faultLines, faultsIn, readList, type NameList } from './system.ts';

export type Report = { finished: boolean; lines: string[] };

/** What a folder's check says, in the order it is read. */
export function report(folder: string, list: NameList = readList()): Report {
  const { faults, filled, system } = checkSystem(folder, list);
  if (!system || faults.length) return { finished: false, lines: faultLines(faults) };
  if (!filled.length) return { finished: true, lines: ['no fault'] };
  // A name that is filled is drawn like the rest, so what fills it must read like the rest.
  const whole = fill(system, list), unread = faultsIn({ ...whole, names: list.version }, list).faults;
  if (unread.length) return { finished: false, lines: faultLines(unread).map((l) => `${l} (filled by rule: this brand was made for an older list)`) };
  const said = filled.map((name) => {
    const values = (['light', 'dark', 'both'] as const).flatMap((t) => { const v = whole[t][name]; return v ? [{ at: t === 'both' ? '' : `${t} `, v }] : []; });
    return `  ${name}: ${values.map(({ at, v }) => `${at}${v.value}`).join(', ')} (${values[0]!.v.why})`;
  });
  return { finished: true, lines: ['no fault', `${filled.length} ${filled.length === 1 ? 'name' : 'names'} of the look ${filled.length === 1 ? 'is' : 'are'} newer than this brand, filled by rule:`, ...said] };
}

if (import.meta.main) {
  const [folder, ...rest] = process.argv.slice(2);
  if (!folder || rest.length || folder.startsWith('--')) { console.error('usage: node scripts/learn/check.ts <folder>'); process.exit(2); }
  const { finished, lines } = report(path.resolve(folder));
  console.log(lines.join('\n'));
  process.exitCode = finished ? 0 : 1;
}
