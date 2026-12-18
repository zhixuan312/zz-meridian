/**
 * The started shell files of a created project: what an update does with one, from the hash the recorded release's
 * `create` wrote, the hash the running release's `create` writes and the hash on disk. Pure, so every case can be
 * tested without a project.
 */
import type { Action, Disposition, Hash } from './ownership.js';

const HASH = /^sha256-[0-9a-f]{64}$/;

/**
 * The started-file rule. A kept path is left. A file the recorded release made and the team left untouched is replaced
 * (or left when the release's bytes did not change); one the new release adds where nothing stood is added; one the
 * team deleted stays absent and is not asked about; one the team changed, or its own file where the new release adds
 * one, stays exactly as it is and is kept with no conflict to resolve. The report names a kept file for information
 * only when the release changed or added its own copy. A path the new release no longer ships is never deleted,
 * because after the update it is the project's own.
 */
export function classifyStarted(i: { recorded: Hash; target: Hash; disk: Hash; kept?: boolean }): { disposition: Disposition; action: Action } {
  const { recorded, target, disk, kept = false } = i;
  for (const [side, h] of [['recorded', recorded], ['target', target], ['disk', disk]] as const) {
    if (h !== null && !HASH.test(h)) throw new Error(`${side} hash must be sha256-<64 lowercase hex> or null, got ${JSON.stringify(h)}`);
  }
  const out = (disposition: Disposition, action: Action) => ({ disposition, action });
  if (kept) return out('kept', 'leave');
  if (target === null) {
    return recorded !== null && disk === recorded ? out('untouched', 'leave') : out('team-preserved', 'leave');
  }
  if (recorded === null && disk === null) return out('added', 'write');
  // Absent because the team deleted it: their decision stays, and no keep entry is written for a started file.
  if (recorded !== null && disk === null) return out('team-preserved', 'leave');
  if (recorded !== null && recorded === target) return disk === recorded ? out('untouched', 'leave') : out('kept', 'leave');
  if (recorded !== null && disk === recorded) return out('untouched', 'write');
  if (disk === target) return out(recorded !== null ? 'edited' : 'added', 'leave');
  // The release changed or added its copy and the team has different bytes: the team's file stays, unstaged.
  return out('kept', 'leave');
}
