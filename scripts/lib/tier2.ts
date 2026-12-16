/**
 * Tier 2 is measured and reported, never a gate (`docs/testing.md`): a run records what it measured here, and the run
 * ends with one table of each value against its baseline, flagging what moved beyond the line. The record is
 * `out/perf-record.json`. Locally the baseline is the last run's record, else the seed (today's budgets as values); after
 * a release the `tier2` job measures the ref and the release before it on the same runner and passes both medians. There
 * is no cross-release history file.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { byChange, commitsTouching, pageGraph } from './attribution.ts';

/** What a value measures, which decides the line it is flagged against. */
export type Kind = 'timing' | 'second' | 'cls' | 'size';
export type Unit = 'ms' | 's' | 'score' | 'KiB';
export type Value = { check: string; page: string; unit: Unit; value: number; samples?: number[] };
export type ReleaseRecord = { version: string; commit: string; date: string; host: string; rate?: number; values: Value[]; /** The run's own table and by-change section, as printed. */ table?: string[]; byChange?: unknown };
/** A measured baseline: its values, the label the table names, and the commit the by-change section starts from. */
export type Baseline = { values: Value[]; label: string; commit?: string };

export const RECORD_FILE = 'out/perf-record.json';
const PARTS_DIR = 'out/tier2';

/** The provisional line: a real move, not run-to-run noise. */
export const PROVISIONAL = {
  timing: { pct: 0.25, min: 10 },
  second: { pct: 0.25, min: 0.1 },
  cls: { min: 0.05 },
  size: { pct: 0.05 },
} as const;

/** More navigation values than this flagged slower between the same commit twice is the noise floor. */
export const NOISE_LIMIT = 3;

export const kindOf = (check: string): Kind =>
  check === 'vitals.lcp' ? 'second'
  : check === 'vitals.cls' ? 'cls'
  : check.startsWith('sizes.') ? 'size'
  : 'timing';

/** This repository's budgets as values: the baseline when there is no measured one. */
export type Seed = Record<string, number>;

/** A part one suite recorded this run, before the run merges them into the record. */
export function recordPart(root: string, suite: string, values: Value[]): void {
  if (!values.length) return;
  const dir = path.join(root, PARTS_DIR);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${suite}.json`), `${JSON.stringify({ suite, values }, null, 1)}\n`);
}

export function clearParts(root: string): void {
  fs.rmSync(path.join(root, PARTS_DIR), { recursive: true, force: true });
}

/** Every part this run recorded, in a stable order. */
export function readParts(root: string): { suite: string; values: Value[] }[] {
  const dir = path.join(root, PARTS_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as { suite: string; values: Value[] });
}

/** The last run's record, when this project has one that is readable and carries values. */
function readLastRecord(root: string): { values: Value[]; commit?: string } | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(root, RECORD_FILE), 'utf8')) as { values?: Value[]; commit?: string };
    if (!Array.isArray(parsed.values)) return null;
    return typeof parsed.commit === 'string' && parsed.commit ? { values: parsed.values, commit: parsed.commit } : { values: parsed.values };
  } catch { return null; }
}

export function writeRecord(root: string, record: ReleaseRecord): void {
  fs.mkdirSync(path.dirname(path.join(root, RECORD_FILE)), { recursive: true });
  fs.writeFileSync(path.join(root, RECORD_FILE), `${JSON.stringify(record, null, 1)}\n`);
}

/** The seed's value for a check and page: the budget the check is held to today, as a value. */
export function seedFor(seed: Seed, check: string, page: string): number | null {
  const exact = seed[`${check} ${page}`];
  if (exact !== undefined) return exact;
  const byCheck = seed[check];
  return byCheck === undefined ? null : byCheck;
}

export type Row = {
  check: string; page: string; unit: Unit; kind: Kind;
  previous: number | null; now: number;
  changePct: number | null;
  flagged: boolean;
  improved: boolean;
  seeded: boolean;
  /** The line it was flagged against, in words. */
  line: string;
};

/** The minimum absolute move a flag needs, for a kind. */
const minMove = (kind: Kind): number => (kind === 'second' ? PROVISIONAL.second.min : kind === 'cls' ? PROVISIONAL.cls.min : PROVISIONAL.timing.min);

/** Every value judged against the measured baseline, or the seed. */
export function compare(baseline: Value[] | null, now: Value[], seed: Seed): { rows: Row[]; seeded: boolean } {
  const base = baseline && baseline.length ? baseline : null;
  const measured = new Map(base?.map((v) => [`${v.check}\0${v.page}`, v.value]) ?? []);
  const rows: Row[] = now.map((v) => {
    const kind = kindOf(v.check);
    const previous = measured.get(`${v.check}\0${v.page}`) ?? seedFor(seed, v.check, v.page);
    const changePct = previous === null || previous === 0 ? null : (v.value - previous) / previous * 100;
    const delta = previous === null ? v.value : v.value - previous;
    const abs = kind === 'size' ? Math.abs(delta) / (previous || 1) : Math.abs(delta);
    const flagged = changePct !== null && changePct > 0 && (kind === 'cls' ? abs >= PROVISIONAL.cls.min : kind === 'size' ? changePct >= PROVISIONAL.size.pct * 100 : changePct >= PROVISIONAL.timing.pct * 100 && abs >= minMove(kind));
    const improved = !flagged && changePct !== null
      && (kind === 'cls' ? changePct < 0 && abs >= PROVISIONAL.cls.min
        : kind === 'size' ? changePct <= -PROVISIONAL.size.pct * 100
        : changePct <= -PROVISIONAL.timing.pct * 100 && abs >= minMove(kind));
    const pct = kind === 'second' ? PROVISIONAL.second.pct : kind === 'timing' ? PROVISIONAL.timing.pct : 0;
    const line = `provisional: ${kind === 'size' ? `${PROVISIONAL.size.pct * 100}%` : kind === 'cls' ? `${PROVISIONAL.cls.min}` : `${pct * 100}% and at least ${minMove(kind)} ${v.unit}`}`;
    return { check: v.check, page: v.page, unit: v.unit, kind, previous, now: v.value, changePct, flagged, improved, seeded: !measured.has(`${v.check}\0${v.page}`), line };
  });
  return { rows, seeded: base === null };
}

/** The median value of each check and page across the passes that measured it. */
export function medianValues(passes: Value[][]): Value[] {
  const groups = new Map<string, { first: Value; numbers: number[] }>();
  for (const pass of passes) for (const v of pass) {
    const key = `${v.check}\0${v.page}`;
    const group = groups.get(key);
    if (group) group.numbers.push(v.value);
    else groups.set(key, { first: v, numbers: [v.value] });
  }
  return [...groups.values()].map(({ first, numbers }) => {
    const sorted = [...numbers].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    const value = sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
    return { check: first.check, page: first.page, unit: first.unit, value, samples: numbers };
  });
}

const round = (n: number) => Math.round(n * 100) / 100;

/** The change as a signed percentage, or `new` when there is nothing to compare with. */
export const changeText = (row: Row): string => (row.changePct === null ? 'new' : `${row.changePct >= 0 ? '+' : ''}${row.changePct.toFixed(1)}%`);

/** The noise guard: how many navigation values were flagged slower when baseline and ref are the same commit. */
export function noiseFloor(rows: Row[], commit: string): { count: number; over: boolean; line: string } {
  const count = rows.filter((r) => r.flagged && r.check.startsWith('nav.')).length;
  const over = count > NOISE_LIMIT;
  const line = `noise floor: ${count} navigation value${count === 1 ? '' : 's'} flagged slower when baseline and ref are the same commit (${commit}); ${over ? `more than ${NOISE_LIMIT}, so the navigation values are noise` : `${NOISE_LIMIT} or fewer, navigation stays in the table`}`;
  return { count, over, line };
}

/** The table, sorted by change: what moved most, up or down, first; the noise guard closes a same-commit run. */
export function table(rows: Row[], baselineLabel: string | null, seeded: boolean, sameCommit?: string): string[] {
  const sorted = [...rows].sort((a, b) => (b.changePct ?? 0) - (a.changePct ?? 0));
  const header = `tier 2 (reported, never a gate) — baseline: ${seeded ? "Meridian's seed values, not this project's measurement" : baselineLabel ?? 'unknown'}`;
  const lines = [header, ...sorted.map((r) => `${r.flagged ? 'FLAG' : r.improved ? 'better' : 'ok  '} ${r.check} ${r.page} ${round(r.previous ?? r.now)} → ${round(r.now)} ${r.unit} ${changeText(r)}${r.flagged ? ` — ${r.line}` : ''}`)];
  if (sameCommit) lines.push(noiseFloor(rows, sameCommit).line);
  return lines;
}

/** The Meridian version a project runs: the manifest's, else the project's own package.json. Never `cli/`, which a project does not have. */
export function projectVersion(root: string): string {
  try {
    const manifest = path.join(root, '.meridian', 'manifest.json');
    if (fs.existsSync(manifest)) {
      const v = (JSON.parse(fs.readFileSync(manifest, 'utf8')) as { version?: string }).version;
      if (v) return v;
    }
    return (JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { version?: string }).version ?? 'unknown';
  } catch { return 'unknown'; }
}

/**
 * Writes the run's record (out/perf-record.json) and returns the table and by-change lines. It is reporting, not a check:
 * the caller wraps it so nothing it meets — a project that is not a git repository, a missing app folder — can fail the run.
 * When `baseline` is omitted the table compares with the last run's record in this project, else the seed.
 */
export async function reportRun({ root, values, seed, baseline, sameCommit }: { root: string; values: Value[]; seed: Seed; baseline?: Baseline | null; sameCommit?: string }): Promise<{ lines: string[]; flagged: string[] }> {
  if (!values.length) return { lines: [], flagged: [] };
  const previous = readLastRecord(root);
  const chosen: Baseline | null = baseline === undefined
    ? (previous ? { values: previous.values, label: 'last run', ...(previous.commit ? { commit: previous.commit } : {}) } : null)
    : (baseline && baseline.values.length ? baseline : null);
  const { rows, seeded } = compare(chosen?.values ?? null, values, seed);
  const lines = table(rows, chosen?.label ?? null, seeded);
  let section: unknown[] = [];
  try {
    const graph = pageGraph(root);
    const since = chosen?.commit;
    const deltas = rows.filter((r) => r.changePct !== null).map((r) => ({ page: r.page.split(' ')[0]!, check: r.check, unit: r.unit, delta: Math.round((r.now - (r.previous ?? r.now)) * 100) / 100 }));
    const commits = since ? commitsTouching(root, since, [...new Set(graph.pages.flatMap((p) => graph.modules.get(p) ?? []))]) : [];
    section = byChange(graph, commits, deltas);
    if (section.length) {
      lines.push("tier 2 by change — each row is the page's delta, not this commit's share:");
      for (const c of section as { sha: string; subject: string; pages: { page: string; shared: boolean }[] }[]) lines.push(`  ${c.sha} ${c.subject}: ${c.pages.map((p) => `${p.page}${p.shared ? ' (shared attribution)' : ''}`).join(', ')}`);
    }
  } catch { /* a project that is not a git repository has no commits to attribute; the table still stands */ }
  // The noise-floor line closes the run's table, in the log and in the record.
  const noise = sameCommit ? noiseFloor(rows, sameCommit).line : undefined;
  if (noise) lines.push(noise);
  writeRecord(root, { version: projectVersion(root), commit: commitOf(root), date: new Date().toISOString(), host: host(), values, table: noise ? [...table(rows, chosen?.label ?? null, seeded), noise] : table(rows, chosen?.label ?? null, seeded), byChange: section });
  return { lines, flagged: rows.filter((r) => r.flagged).map((r) => `${r.check} ${r.page}`) };
}

/** The run's report, and never a failure: an error becomes a warn line and the Tier 1 verdict stands. */
export async function reportOrWarn(opts: Parameters<typeof reportRun>[0]): Promise<{ lines: string[]; flagged: string[] }> {
  try { return await reportRun(opts); }
  catch (e) { return { lines: [`warn tier2: could not report: ${(e as Error).message}`], flagged: [] }; }
}

/** The commit the run measured, when the checkout is a repository. */
function commitOf(root: string): string {
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(); } catch { return ''; }
}
const host = (): string => os.hostname();
