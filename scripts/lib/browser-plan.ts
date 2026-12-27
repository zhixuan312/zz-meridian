/**
 * Which browser suites a run judges (scripts/browser.ts).
 *
 * The function sweeps are Tier 1 and fail the run. They are four groups, so a person chasing one failure can run one
 * of them (`--only`) instead of the whole set: the audit, the presses, the keyboard walk, and the rest (navigation
 * unjudged, the personas, the assistant walk-throughs, the frame at its boundaries, the keyboard path at 768, the product's
 * own checks, the build's sizes).
 *
 * The timed suites are Tier 2: what they find is reported and never fails the run.
 */
export type FnSweep = 'audit' | 'interactions' | 'keyboard' | 'rest';

export const FN_SWEEPS: readonly FnSweep[] = ['audit', 'interactions', 'keyboard', 'rest'];

/** The sweeps a run executes: all of them without `--only`, exactly the named one with it; an unknown name throws. */
export function sweepsFor(only: string | undefined): Set<FnSweep> {
  if (only === undefined) return new Set(FN_SWEEPS);
  const named = FN_SWEEPS.find((s) => s === only);
  if (!named) throw new Error(`--only takes one of ${FN_SWEEPS.join(', ')}; got "${only}"`);
  return new Set([named]);
}

/** What a timed suite's own verdict means for the run: a time past its line is reported, never a failure. */
export function timedOutcome(status: 'ok' | 'FAIL' | 'not run'): 'ok' | 'reported' | 'not run' {
  return status === 'FAIL' ? 'reported' : status;
}

/** A browser depth: the function sweeps and the timed suites. */
export type BrowserDepth = 'fn' | 'timed';

/**
 * How a depth's navigation is planned: `scripts/browser.ts` runs it `runs` times, and hands its budgets to the run as
 * judged only where the depth judges a time. The function sweep proves the rail navigates with its budgets unjudged;
 * the timed suites judge them. Planning it here rather than at each call site keeps it once per
 * depth, and lets the test assert that plan instead of the run.
 */
export function navigationPlan(depth: BrowserDepth): { judged: boolean; runs: number } {
  return { judged: depth !== 'fn', runs: 1 };
}

/** The timed suites a run measures, in the order they run: sizes against the built app, then the timed set. */
export const TIMED_SUITES = ['sizes', 'navigation', 'live', 'checks', 'vitals'] as const;
export type TimedSuite = (typeof TIMED_SUITES)[number];

/**
 * The timed suites a run executes. Navigation is left out when asked, as the after-release comparison does: measured on
 * identical code its timings moved by more than the table's threshold. A suite added to the plan is picked up by every
 * caller that runs the timed depth, with no list of its own.
 */
export function timedSuites<S extends string>(suites: readonly S[], { navigation = true }: { navigation?: boolean } = {}): S[] {
  return suites.filter((suite) => navigation || suite !== 'navigation');
}

/**
 * What runs in a browser run's navigation block. `--no-navigation` leaves out the timed navigation only: the function
 * navigation and the persona checks stay in the rest sweep whenever it is asked for.
 */
export function navigationRuns({ rest, timed, navigation = true }: { rest: boolean; timed: boolean; navigation?: boolean }): { fn: boolean; timed: boolean; personas: boolean } {
  return { fn: rest, timed: timed && navigation, personas: rest };
}

/** The depths each release stage asks the browser for. */
export const STAGE_DEPTHS = { tier2: 'timed' } as const;

/** What `test:release` asks for: the function sweeps and the timed runs. */
export const GATE_DEPTHS = 'fn,timed';

/**
 * What a run does after a step everything below depends on: the app server, or the assistant restart.
 *
 * The step's OWN result decides — never the run's failure flag. Reading the flag here ended a run at the first failure and
 * dropped the rest of the suite without saying so: on one product the assistant walk-through, the audit, the presses, the
 * keyboard walk, all six product checks and the whole timed set never ran and were never listed as not run, and the
 * closing line read as one failure among the checks that did run. A check that cannot run is reported, never left out —
 * so the signature is the fix: an earlier failure is not an argument, and cannot stop the run here.
 */
export function afterSetupStep(stepOk: boolean, what: string, why: string): { carryOn: boolean; notRun: string[] } {
  return stepOk ? { carryOn: true, notRun: [] } : { carryOn: false, notRun: [`every check after ${what} (${why})`] };
}
