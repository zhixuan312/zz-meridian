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

/**
 * What the product is, read from its files: whether it has an assistant, whether it has a period control
 * (`motionPeriodRoute` in scripts/verify.config.ts is not `null`), and its static pages.
 */
export type ProductShape = { assistant: boolean; period: boolean; pages: readonly string[] };

/** The motion check's arguments for the page that holds the product's period control; none for a product that has none. */
export const periodArgs = (route: string | null): string[] => (route === null ? [] : ['--period-route', route]);

/**
 * What the arrival or the motion check says, from its exit and its own lines: 0 passed, 2 could not run or left a step
 * unrun, anything else found something and is reported. An exit of 2 carries the script's reason, which it prints as
 * `not run <step>: <why>` on its output and, where it stopped altogether, `<script>: not run, <why>` on its errors.
 *
 * One exit of 2 is the product's shape and not evidence missing, so it is `n/a`: the only steps the motion check left
 * unrun are the panel's, in a product with no assistant, or the period's, in a product that says it has no period
 * control or has no page at that route. The files decide that, never the script's words: it says the server has no
 * assistant whenever no launcher is drawn, which in a product that has one is a check that did not run. A route that
 * answers 404 stops the script before its closing line, and before it counts a step that already failed, so a run
 * holding a FAIL is never `n/a` and its reason names it.
 */
export function measuredOutcome(
  script: 'arrival' | 'motion',
  { status, out, err }: { status: number | null; out: string; err: string },
  product: ProductShape,
): { status: 'ok' | 'reported' | 'not run' | 'n/a'; reason: string } {
  if (status !== 2) return { status: status === 0 ? 'ok' : 'reported', reason: '' };
  const steps = [...out.matchAll(/^not run ([^:]+): (.+)$/gm)].map(([, step, why]) => ({ step, why }));
  const stopped = new RegExp(`^${script}: not run, (.+)$`, 'm').exec(err)?.[1];
  const failed = [...out.matchAll(/^FAIL\s+(.+)$/gm)].map((m) => `failed before it stopped: ${m[1]}`);

  if (script === 'motion' && !failed.length) {
    const noPeriod = (route: string | undefined) => {
      if (!route) return null;
      if (!product.period) return 'this product has no period control (motionPeriodRoute in scripts/verify.config.ts)';
      return product.pages.includes(route) ? null : `this product has no page at ${route}`;
    };
    const absent = steps.map(({ step, why }) => {
      if (step === 'the panel') return product.assistant ? null : 'this product has no assistant';
      return step === 'the period' ? noPeriod(/^no other period to press on (\S+)$/.exec(why)?.[1]) : null;
    });
    // The period is the last step, so the address that stopped the script is the period's only once the panel has a line.
    if (stopped) absent.push(/^(ok|FAIL|not run)\s+the panel: /m.test(out) ? noPeriod(/^https?:\/\/[^/]+(\/\S*) answered 404$/.exec(stopped)?.[1]) : null);
    if (absent.length && absent.every((a) => a !== null)) return { status: 'n/a', reason: absent.join('; ') };
  }
  const reasons = [...steps.map(({ step, why }) => `${step}: ${why}`), ...(stopped ? [stopped] : []), ...failed];
  return { status: 'not run', reason: reasons.join('; ') || 'it gave no reason' };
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

/**
 * The timed suites a run measures, in the order they run: sizes against the built app, then the timed set. The arrival
 * and the motion checks are last: the first loads every console page twice, which would warm the server the others are
 * measured on.
 */
export const TIMED_SUITES = ['sizes', 'navigation', 'live', 'checks', 'vitals', 'arrival', 'motion'] as const;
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
