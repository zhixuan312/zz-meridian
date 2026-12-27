// @vitest-environment node
// A run never stops at the first failure, and it never drops a check silently. A step that everything below depends on —
// the app server, the assistant restart — used to be judged by the run's failure flag rather than by its own result, so an
// earlier FAIL ended the run there: on one product the assistant walk-through, the audit, the presses, the keyboard walk,
// all six product checks and the whole timed set never ran and were never listed as not run, and the closing line read as
// one failure among the checks that did run.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { afterSetupStep, measuredOutcome, periodArgs } from '../scripts/lib/browser-plan.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'scripts/browser.ts'), 'utf8');

describe('a step everything below depends on', () => {
  it('carries on when the step itself succeeded, whatever else the run has already failed', () => {
    // The signature is the fix: an earlier failure is not an argument, so it cannot end the run here.
    expect(afterSetupStep(true, 'the assistant restart', 'the assistant server did not come back')).toEqual({ carryOn: true, notRun: [] });
  });

  it('stops when the step itself failed, and names what will not run', () => {
    expect(afterSetupStep(false, 'the assistant restart', 'the assistant server did not come back')).toEqual({
      carryOn: false,
      notRun: ['every check after the assistant restart (the assistant server did not come back)'],
    });
  });

  it('is judged by the server start it is about, not by the failure flag', () => {
    expect(SOURCE).toContain("afterSetupStep(server.ok, 'the assistant restart'");
    expect(SOURCE).toContain("afterSetupStep(server.ok, 'the app server'");
    expect(SOURCE).toContain("afterSetupStep(build.status === 0, 'the build'");
    // Nothing stops on the run's flag: a red in one judge must not hide the others, and a Tier 2 measurement must not
    // depend on an unrelated Tier 1 failure. A step that truly cannot run says so from its own result, and the check that
    // needs a server fails with its own message.
    expect(SOURCE.match(/if \(failed\) finish\(\)/g) ?? []).toHaveLength(0);
  });

  it('starts a server and says whether it came back', () => {
    expect(SOURCE).toMatch(/Promise<\{ port: number; server: ChildProcess; ok: boolean \}>/);
  });

  // The reverse defect, and the worse one: the dropped-hint server's branch read the run's flag (`if (failed)`) and then
  // assigned it false. A FAIL from the audit, the presses or the sizes was erased, the live suite was skipped for a reason
  // that was not true, and the run exited 0. A failure is never un-recorded, and a server's own result is what decides.
  it('never takes a failure back, and judges the dropped-hint server by its own result', () => {
    // The declaration is `let failed = false` (which the lookbehind allows); a later assignment is what took a failure
    // back, and there is none.
    expect(SOURCE).not.toMatch(/(?<!let )failed = false/);
    expect(SOURCE).toContain('if (!dropped.ok)');
    expect(SOURCE).toContain("start({ ...app, LIVE_DROP_HINTS: '1' }, false)");
  });
});

// The arrival and the motion checks say three things with their exit, and the run must keep them apart: a step that could
// not run is evidence missing, a step that ran and found something is a report, and a step about something this product
// does not have is neither. The lines below are the ones scripts/motion.ts and scripts/arrival.ts print.
describe('what the arrival and the motion checks say', () => {
  const template = { assistant: true, period: true, pages: ['/', '/usage'] };
  const PLACE = "ok      a place: the page area's old and new images run m-fade for 240 ms: old(page) m-fade 240 ms";
  const REDUCED = 'ok      reduced: under reduced motion nothing runs for any time: nothing ran';
  const PANEL = "ok      the panel: the page area's group runs for 240 ms from one width to another: group(page) unnamed 240 ms 1200 to 800 wide";
  const NO_PANEL = 'not run the panel: no launcher is drawn on /: the server has no assistant';
  const NO_PERIOD = 'not run the period: no other period to press on /usage';
  const FAILED = "FAIL    a place: the page area's old and new images run m-fade for 240 ms: nothing ran";
  const GONE = 'motion: not run, http://127.0.0.1:4000/usage answered 404';
  const ran = (status: number | null, out: string[] = [], err = '') => ({ status, out: out.join('\n'), err });

  it('is ok for an exit of 0 and reported for an exit of 1, with or without an assistant', () => {
    expect(measuredOutcome('motion', ran(0, [PLACE, REDUCED, PANEL]), template).status).toBe('ok');
    expect(measuredOutcome('arrival', ran(0), template).status).toBe('ok');
    expect(measuredOutcome('arrival', ran(1), template).status).toBe('reported');
    expect(measuredOutcome('motion', ran(1, [FAILED, REDUCED, NO_PANEL]), { ...template, assistant: false }).status).toBe('reported');
    expect(measuredOutcome('motion', ran(null), template).status).toBe('reported');
  });

  it("is not run for an exit of 2, with the script's own reason", () => {
    expect(measuredOutcome('arrival', ran(2, [], 'arrival: not run, http://127.0.0.1:4000/ answered nothing'), template)).toEqual({ status: 'not run', reason: 'http://127.0.0.1:4000/ answered nothing' });
    expect(measuredOutcome('motion', ran(2, [PLACE, REDUCED, PANEL, NO_PERIOD]), template)).toEqual({ status: 'not run', reason: 'the period: no other period to press on /usage' });
    expect(measuredOutcome('motion', ran(2), template)).toEqual({ status: 'not run', reason: 'it gave no reason' });
  });

  it('is n/a where the only steps unrun are about an assistant or a page this product does not have', () => {
    expect(measuredOutcome('motion', ran(2, [PLACE, REDUCED, NO_PANEL]), { ...template, assistant: false })).toEqual({ status: 'n/a', reason: 'this product has no assistant' });
    expect(measuredOutcome('motion', ran(2, [PLACE, REDUCED, PANEL], GONE), { ...template, pages: ['/'] })).toEqual({ status: 'n/a', reason: 'this product has no page at /usage' });
    expect(measuredOutcome('motion', ran(2, [PLACE, REDUCED, PANEL, NO_PERIOD]), { ...template, pages: ['/'] }).status).toBe('n/a');
    expect(measuredOutcome('motion', ran(2, [PLACE, REDUCED, NO_PANEL], GONE), { ...template, assistant: false, pages: ['/'] })).toEqual({ status: 'n/a', reason: 'this product has no assistant; this product has no page at /usage' });
  });

  it('is not run where the product has what the step needs, or another step is unrun too', () => {
    // The script says the server has no assistant whenever no launcher is drawn; the product's files decide.
    expect(measuredOutcome('motion', ran(2, [PLACE, REDUCED, NO_PANEL]), template).status).toBe('not run');
    expect(measuredOutcome('motion', ran(2, [PLACE, REDUCED, PANEL], GONE), template).status).toBe('not run');
    expect(measuredOutcome('motion', ran(2, ['not run a place: no place to press in the rail on /', NO_PANEL]), { ...template, assistant: false }).status).toBe('not run');
    expect(measuredOutcome('motion', ran(2, [PLACE, REDUCED, NO_PANEL, NO_PERIOD]), { ...template, assistant: false }).status).toBe('not run');
    // A server that stopped, and a first page that is missing, are not the period's page being absent.
    expect(measuredOutcome('motion', ran(2, [PLACE, REDUCED, PANEL], 'motion: not run, http://127.0.0.1:4000/usage answered nothing'), { ...template, pages: ['/'] }).status).toBe('not run');
    expect(measuredOutcome('motion', ran(2, [], 'motion: not run, http://127.0.0.1:4000/ answered 404'), { ...template, assistant: false, pages: [] }).status).toBe('not run');
  });

  it("is n/a for the period of a product that says it has none, and only for that step", () => {
    // `motionPeriodRoute: null`: the script still looks on its own default route, and what it says of it is the product's shape.
    const none = { ...template, period: false };
    const NONE = 'this product has no period control (motionPeriodRoute in scripts/verify.config.ts)';
    expect(measuredOutcome('motion', ran(2, [PLACE, REDUCED, PANEL, NO_PERIOD]), none)).toEqual({ status: 'n/a', reason: NONE });
    expect(measuredOutcome('motion', ran(2, [PLACE, REDUCED, PANEL], GONE), none)).toEqual({ status: 'n/a', reason: NONE });
    expect(measuredOutcome('motion', ran(2, [PLACE, REDUCED, NO_PANEL, NO_PERIOD]), { ...none, assistant: false })).toEqual({ status: 'n/a', reason: `this product has no assistant; ${NONE}` });
    // The other steps are still owed, a server that stopped is still a run that stopped, and a failure is still said.
    expect(measuredOutcome('motion', ran(2, [PLACE, REDUCED, NO_PANEL, NO_PERIOD]), none).status).toBe('not run');
    expect(measuredOutcome('motion', ran(2, [PLACE, REDUCED, PANEL], 'motion: not run, http://127.0.0.1:4000/usage answered nothing'), none).status).toBe('not run');
    expect(measuredOutcome('motion', ran(1, [FAILED, REDUCED, PANEL, NO_PERIOD]), none).status).toBe('reported');
  });

  it('hands the motion check the route a product names, and nothing where it names none', () => {
    expect(periodArgs('/revenue')).toEqual(['--period-route', '/revenue']);
    expect(periodArgs(null)).toEqual([]);
  });

  it('names a step that failed before the script stopped, and never calls that run n/a', () => {
    const { status, reason } = measuredOutcome('motion', ran(2, [FAILED, REDUCED, PANEL], GONE), { ...template, pages: ['/'] });
    expect(status).toBe('not run');
    expect(reason).toContain('/usage answered 404');
    expect(reason).toContain('failed before it stopped: a place');
  });
});

// The persona block opened its own browser and kept it while `interactions.ts` ran in another process. On a dashboard's
// 0.39.8 release run (2026-11-16) that browser answered `Runtime.evaluate: Chrome closed the connection` on its first page
// after the idle spell, the throw escaped the block, and the keyboard walk, the timed suites, the product's own checks and
// the vitals were never run and never reported.
describe('a browser whose connection died', () => {
  it('is relaunched once for the same step, and a second death is a counted not run', () => {
    expect(SOURCE).toContain('const withPage = async <T>');
    expect(SOURCE).toContain('if (!browserGone(e)) throw e;');
    expect(SOURCE).toContain("notRun.push(`the personas (the browser stopped answering twice:");
    // Every page call in the persona block goes through the wrapper, so no step can throw past it.
    expect(SOURCE).not.toMatch(/await personaPage\.(open|eval)/);
  });

  it('never ends the run from that block: the stages after it are reported either way', () => {
    // The block closes with a catch, not a bare finally: a throw there is the personas' answer, never the run's.
    expect(SOURCE).toMatch(/\} catch \(e\) \{\n\s+\/\/ A browser that died a second time/);
    expect(SOURCE).toContain("phase('FAIL', 'the personas', null,");
  });
});
