import { spawnSync } from 'node:child_process';

export type AuditAdvisory = {
  id: string;
  pkg: string;
  severity: string;
  title: string;
  patched: string;
  fixable: boolean;
  action: 'failed' | 'reported';
};

export type AuditSummary = {
  failed: string[];
  reported: string[];
  advisories: AuditAdvisory[];
};

const RANK: Record<string, number> = { critical: 0, high: 1, moderate: 2, low: 3, info: 4 };

/**
 * Sort a `pnpm audit --json` report into the release gate's two outcomes. A high or critical advisory with a patched
 * range upstream fails the release; a high or critical one with no patch yet is reported and named, never failed; and
 * moderate and low advisories are reported. Each advisory is named by severity, package and advisory id.
 */
export function auditGate(json: string): AuditSummary {
  const notRun = (why: string): AuditSummary => ({
    failed: [`the dependency audit did not run: ${why}`],
    reported: [],
    advisories: [],
  });
  const text = json.trim();
  if (text === '') return notRun('pnpm audit answered nothing');
  let report: unknown;
  try {
    report = JSON.parse(text);
  } catch {
    return notRun('pnpm audit did not answer JSON');
  }
  if (report === null || typeof report !== 'object' || Array.isArray(report)) {
    return notRun('pnpm audit did not answer an audit report');
  }
  const fields = report as Record<string, unknown>;
  if (fields.error !== undefined) {
    const err = fields.error;
    const detail =
      err !== null && typeof err === 'object' && !Array.isArray(err)
        ? [(err as Record<string, unknown>).code, (err as Record<string, unknown>).message]
            .filter((part) => part !== undefined && part !== null && String(part) !== '')
            .map(String)
            .join(': ')
        : String(err);
    return notRun(detail ? `pnpm audit answered an error (${detail})` : 'pnpm audit answered an error');
  }
  const rawAdvisories = fields.advisories;
  if (rawAdvisories === null || typeof rawAdvisories !== 'object' || Array.isArray(rawAdvisories)) {
    return notRun('pnpm audit answered no advisories object');
  }
  const failed: string[] = [];
  const reported: string[] = [];
  const advisories: AuditAdvisory[] = [];
  for (const [key, a] of Object.entries(rawAdvisories as Record<string, Record<string, unknown>>)) {
    const severity = String(a.severity ?? '').toLowerCase();
    const pkg = String(a.module_name ?? '');
    const id = String(a.github_advisory_id ?? a.id ?? key);
    const patched = String(a.patched_versions ?? '').trim();
    const fixable = patched !== '' && patched !== '<0.0.0';
    const label = `the dependency audit: ${severity} ${pkg} ${id}`;
    const blocks = (severity === 'high' || severity === 'critical') && fixable;
    if (blocks) failed.push(`${label} (patched ${patched})`);
    else reported.push(`${label} (${fixable ? `patched ${patched}` : 'no patched version'})`);
    advisories.push({ id, pkg, severity, title: String(a.title ?? ''), patched, fixable, action: blocks ? 'failed' : 'reported' });
  }
  advisories.sort((x, y) => (RANK[x.severity] ?? 9) - (RANK[y.severity] ?? 9) || x.pkg.localeCompare(y.pkg) || x.id.localeCompare(y.id));
  return { failed, reported, advisories };
}

/** Run `pnpm audit --json`, print every advisory it answers, and add this gate's failures and reported findings. */
export function runAuditGate(into: { failed: string[]; reported: string[] }): void {
  const started = Date.now();
  const r = spawnSync('pnpm', ['audit', '--json'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const summary = auditGate(r.stdout ?? '');
  for (const a of summary.advisories) {
    const patch = a.fixable ? `patched ${a.patched}` : 'no patched version';
    console.log(`  ${a.severity.padEnd(8)} ${a.pkg} ${a.id} (${patch}): ${a.title}${a.action === 'reported' ? ' — reported, not failed' : ''}`);
  }
  if (!summary.advisories.length) for (const line of summary.failed) console.log(`  ${line}`);
  const status = summary.failed.length ? 'FAIL    ' : 'ok      ';
  console.log(`${status}audit: pnpm audit --json (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  into.failed.push(...summary.failed);
  into.reported.push(...summary.reported);
}
