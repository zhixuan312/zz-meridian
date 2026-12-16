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
  let report: { advisories?: Record<string, Record<string, unknown>> };
  try {
    report = JSON.parse(json) as { advisories?: Record<string, Record<string, unknown>> };
  } catch {
    return { failed: ['the dependency audit: pnpm audit did not answer JSON'], reported: [], advisories: [] };
  }
  const failed: string[] = [];
  const reported: string[] = [];
  const advisories: AuditAdvisory[] = [];
  for (const [key, a] of Object.entries(report.advisories ?? {})) {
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
  const status = summary.failed.length ? 'FAIL    ' : 'ok      ';
  console.log(`${status}audit: pnpm audit --json (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  into.failed.push(...summary.failed);
  into.reported.push(...summary.reported);
}
