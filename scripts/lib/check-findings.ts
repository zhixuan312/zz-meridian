/**
 * The consistency gate's findings, sorted by the rule that made them (`scripts/check.ts` prints them, the test run reads
 * the count back).
 *
 * Tier 1 fails the run or the release: a broken token, accent, nav shape, update session, fixture import, keyboard
 * handler, request boundary, data-layer violation or dangling reference. Tier 3 is reported (`reported, not failed`):
 * the rules about how code and a document are written — the card and page specifications, literal colours and durations
 * in components, hand-written motion, a press transition, two protagonists, the three import/rendering rules, the
 * brand list, dormant exports and the brief's sections.
 *
 * The sort lives here, once, so the gate, the run that holds it and the closing line cannot each decide it differently.
 * A finding whose rule is not in this list fails: a new rule is never reported by default, until it is sorted here.
 */
export type CheckFinding = { rule: string; text: string };

/** The rules that report and exit nothing, by the rule's name in `tests/cli-check-static-pairs.test.ts`. */
export const REPORTED_RULES = [
  'card README opens with a name and a sentence',
  'card README has a status',
  'card README has its sections',
  'page spec opens with a name and a sentence',
  'page spec has its sections',
  'page spec says what the agent reads',
  'page with a view tool has the does-here section',
  'does-here section has a protagonist',
  'does-here section has three questions',
  'hand-written motion uses tokens',
  'no literal colour',
  'no literal duration or delay',
  'a press control transitions transform',
  'one protagonist a page',
  'src/data imports neither logic nor views',
  'src/logic imports no view',
  'a view is a renderer',
  'brand.ts lists what a product drops',
  'no dormant export',
  'the brief has its five sections',
] as const;

const REPORTED: ReadonlySet<string> = new Set(REPORTED_RULES);

/** Whether a finding made by `rule` is reported rather than failed. An unknown rule fails. */
export const isReportedRule = (rule: string): boolean => REPORTED.has(rule);

/** Every finding, in its own order, split into what fails the run and what it reports. */
export function partition(findings: readonly CheckFinding[]): { blocking: string[]; reported: string[] } {
  const blocking: string[] = [];
  const reported: string[] = [];
  for (const f of findings) (isReportedRule(f.rule) ? reported : blocking).push(f.text);
  return { blocking, reported };
}

/**
 * What the test run names beside its failures: `specifications: <n> findings` when `scripts/check.ts` reported any.
 * It reads the gate's closing line (`N problems · M reported · …`), so a failure and a reported finding each show.
 */
export function checkReported(out: string): string[] {
  const n = Number(/^\d+ problems · (\d+) reported · /m.exec(out)?.[1] ?? 0);
  return n > 0 ? [`specifications: ${n} findings`] : [];
}
