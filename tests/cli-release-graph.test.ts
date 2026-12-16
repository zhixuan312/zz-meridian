// @vitest-environment node
// The release workflows' job graphs, read as data: both workflows go through tests/lib/yaml.ts, so a job's `needs`, its
// `continue-on-error` and its steps' commands are values rather than lines to match. A patch cannot take back a broken
// update path or a package that does not build, so build, static, consumer and recovery gate publish; what a patch can
// take back (the sweeps, deep, created, postgres and Tier 2) runs after the release with the tag as its ref.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseYaml } from './lib/yaml';
import { GATE_DEPTHS, STAGE_DEPTHS } from '../scripts/lib/browser-plan.ts';

type Step = { uses?: string; name?: string; run?: string; if?: string; id?: string; env?: Record<string, unknown>; 'continue-on-error'?: boolean; 'timeout-minutes'?: number; with?: Record<string, unknown> };
type Job = {
  needs?: string | string[];
  'continue-on-error'?: boolean;
  'timeout-minutes'?: number;
  strategy?: Record<string, unknown>;
  outputs?: Record<string, unknown>;
  services?: Record<string, unknown>;
  permissions?: Record<string, unknown>;
  steps?: Step[];
  [key: string]: unknown;
};
type Workflow = { on?: Record<string, unknown>; jobs: Record<string, Job>; [key: string]: unknown };

const read = (file: string): Workflow => parseYaml(fs.readFileSync(file, 'utf8')) as Workflow;

const releaseWorkflow = read('.github/workflows/release.yml');
const release = releaseWorkflow.jobs;
const afterWorkflow = read('.github/workflows/after-release.yml');
const after = afterWorkflow.jobs;
const SWEEPS = ['sweep-audit', 'sweep-interactions', 'sweep-keyboard', 'sweep-rest'];
const AFTER_CHECKS = [...SWEEPS, 'deep', 'created', 'postgres'];

/** A job's `needs` as a list, whether the workflow wrote it as a flow sequence or as one name. */
const needs = (job: Job): string[] => (Array.isArray(job.needs) ? job.needs : job.needs ? [job.needs] : []);
/** Every command a job's steps run. */
const runs = (job: Job): string => (job.steps ?? []).map((step) => step.run ?? '').join('\n');

/** The jobs of `jobs` that have not passed: what publish would wait on instead of running. */
const blocked = (jobs: Record<string, Job>, results: Record<string, string>): string[] =>
  needs(jobs.publish!).filter((name) => results[name] !== 'success');

describe('a release gates publish on exactly the four checks it cannot take back', () => {
  it('runs build, static, consumer and recovery, each blocking publish', () => {
    expect(needs(release.publish!).sort()).toEqual(['build', 'consumer', 'recovery', 'static']);
    expect(Object.keys(release).sort()).toEqual(['build', 'consumer', 'publish', 'recovery', 'release', 'static']);
    for (const name of ['build', 'static', 'consumer', 'recovery']) {
      expect(release[name], name).toBeDefined();
      expect(needs(release.publish!), name).toContain(name);
    }
    expect(needs(release.release!).sort()).toEqual(['build', 'publish']);
  });

  it('stops publish when a recovery case fails, and passes it once recovery is restored', () => {
    // The graph is the gate: a red recovery job leaves one unmet need, and publish's needs are all of them. The recovery
    // job runs the update smoke's recovery cases with no continue-on-error, so a failed case fails the job.
    const recovery = release.recovery!;
    expect(needs(recovery)).toEqual(['build']);
    expect(recovery['continue-on-error']).toBeUndefined();
    expect(runs(recovery)).toContain('smoke.ts');
    expect(runs(recovery)).toMatch(/--update-all\b/);
    const green: Record<string, string> = { build: 'success', static: 'success', consumer: 'success', recovery: 'success' };
    expect(blocked(release, green)).toEqual([]);
    expect(blocked(release, { ...green, recovery: 'failure' })).toEqual(['recovery']);
    expect(release.publish!.if).toContain('dry_run');
  });

  it('puts the build and route policy in static, not in a sweep', () => {
    expect(runs(release.static!)).toContain('stage static');
    expect(runs(release.static!)).toContain('build-payload.ts');
    for (const name of SWEEPS) {
      expect(release[name], `${name} left release.yml`).toBeUndefined();
      expect(runs(release.static!), name).not.toContain(`stage sweep ${name.replace('sweep-', '')}`);
    }
    expect(release.deep).toBeUndefined();
    expect(release.tier2).toBeUndefined();
    expect(release.perf).toBeUndefined();
    expect(release['tier2-attach']).toBeUndefined();
  });

  it('stage static runs the static checks, the audit gate, the build and the route policy; a sweep runs none of the policy', () => {
    // `stage sweep rest` used to be the only place the route policy ran, which is why 0.40.0 failed its first release
    // 25 minutes in. The stage's own source is the guard that build and route policy stay in static.
    const source = fs.readFileSync('scripts/test-run.ts', 'utf8');
    const body = (name: string): string => {
      const at = source.indexOf(`function ${name}(`);
      expect(at, name).toBeGreaterThan(-1);
      return source.slice(at, source.indexOf('\n}', at));
    };
    const staticBody = body('stageStatic');
    expect(staticBody).toContain('staticChecks(into)');
    expect(staticBody).toContain('runAuditGate(into)');
    expect(staticBody).toContain('productionBuild()');
    expect(staticBody).toContain('routePolicy(declared, into.failed)');
    expect(body('stageSweep')).not.toContain('routePolicy');
  });

  it('adopts, creates and updates from each of the last three releases, with no created rest sweep', () => {
    const consumer = runs(release.consumer!);
    expect(consumer).toMatch(/--adopt\b/);
    expect(consumer).toMatch(/--create\b/);
    expect(consumer).toMatch(/--update\b/);
    expect(consumer).toMatch(/--origins 3\b/);
    expect(consumer).not.toMatch(/--created-rest\b/);
    expect(consumer).not.toMatch(/--created-release\b/);
    expect(consumer).not.toContain('test:release');
  });

  it('runs no whole release suite anywhere in release.yml', () => {
    for (const [name, job] of Object.entries(release)) expect(runs(job), name).not.toMatch(/test:release|test-run\.ts release/);
  });

  it('dispatches after-release.yml after tagging, with the tag as ref, and not on a dry run', () => {
    expect(needs(release.release!)).toContain('publish');
    expect(release.release!.permissions).toMatchObject({ contents: 'write', actions: 'write' });
    const steps = release.release!.steps ?? [];
    const names = steps.map((s) => s.name ?? '');
    const tagAt = names.findIndex((n) => n === 'Tag, last');
    const relAt = names.findIndex((n) => n === 'GitHub Release, with the changelog section');
    const dispatchAt = names.findIndex((n) => /Dispatch/i.test(n));
    expect(tagAt).toBeGreaterThanOrEqual(0);
    expect(relAt).toBeGreaterThan(tagAt);
    expect(dispatchAt).toBeGreaterThan(relAt);
    const dispatch = steps[dispatchAt]!;
    expect(dispatch.if).toBe('${{ inputs.dry_run == false }}');
    expect(dispatch.run).toContain('gh workflow run after-release.yml');
    expect(dispatch.run).toContain('-f "ref=v$VERSION"');
    // Nothing dispatches before the tag step has run.
    for (const step of steps.slice(0, tagAt)) expect(step.run ?? '', step.name).not.toContain('after-release.yml');
  });
});

describe('after-release.yml runs the checks a patch can take back, and never touches the tag or npm', () => {
  it('is dispatched by hand with any tag or commit, and has nothing scheduled', () => {
    const on = afterWorkflow.on as Record<string, any>;
    expect(on.workflow_dispatch).toBeDefined();
    expect(on.schedule).toBeUndefined();
    expect(on.workflow_dispatch.inputs.ref.required).toBe(true);
    expect(on.workflow_dispatch.inputs.ref.type).toBe('string');
  });

  it('has the four sweeps, deep, created, postgres, Tier 2 and the summary', () => {
    expect(Object.keys(after).sort()).toEqual(['created', 'deep', 'postgres', 'summary', 'sweep-audit', 'sweep-interactions', 'sweep-keyboard', 'sweep-rest', 'tier2', 'tier2-attach'].sort());
    for (const name of SWEEPS) {
      const job = after[name]!;
      const checkout = (job.steps ?? []).find((s) => s.uses?.startsWith('actions/checkout@'));
      expect(checkout?.with?.ref, name).toBe('${{ inputs.ref }}');
      expect(runs(job), name).toContain(`stage sweep ${name.replace('sweep-', '')}`);
      expect(job['continue-on-error'], name).toBeUndefined();
    }
  });

  it('checks out the ref and holds no publishing credentials anywhere', () => {
    for (const [name, job] of Object.entries(after)) {
      for (const step of (job.steps ?? []).filter((s) => s.uses?.startsWith('actions/checkout@'))) {
        expect(step.with?.ref, name).toBe('${{ inputs.ref }}');
      }
      expect(JSON.stringify(job), name).not.toContain('id-token');
      expect(JSON.stringify(job), name).not.toContain('NPM_TOKEN');
      expect(runs(job), name).not.toContain('npm publish');
      expect(runs(job), name).not.toMatch(/git push|git tag\b/);
    }
    expect(JSON.stringify(after)).not.toContain('gh release create');
    expect(runs(after['tier2-attach']!)).toContain('refs/tags');
  });

  it('deep runs the whole set only when scripts/, journeys/ or a deep test changed, in two legs, seeing the tags', () => {
    const deep = after.deep!;
    const checkout = (deep.steps ?? []).find((s) => s.uses?.startsWith('actions/checkout@'));
    expect(checkout?.with?.['fetch-depth']).toBe(0);
    expect(checkout?.with?.['fetch-tags']).toBe(true);
    expect(deep.strategy?.['fail-fast']).toBe(false);
    expect(JSON.stringify(deep.strategy)).toContain('part');
    const run = runs(deep);
    expect(run).toContain('stage deep --since');
    expect(run).toContain('git');
    expect(run).toContain('tag');
    expect(deep.outputs?.['not-run']).toBeDefined();
    expect(run).toContain('not run: tests/deep-');
  });

  it('created runs the created dashboard\'s rest sweep, not its whole test:release', () => {
    const run = runs(after.created!);
    expect(run).toContain('smoke.ts');
    expect(run).toMatch(/--create\b/);
    expect(run).toMatch(/--created-rest\b/);
    expect(run).not.toMatch(/--created-release\b/);
    expect(run).not.toMatch(/--created-t2\b/);
    expect(run).not.toContain('test:release');
  });

  it('postgres keeps the services and the fixture, and reports a service that did not start', () => {
    const postgres = after.postgres!;
    const services = postgres.services as Record<string, { image?: string; ports?: string[] }>;
    expect(services.postgres?.image).toContain('postgres:17-alpine');
    expect(services.pgbouncer?.image).toContain('edoburu/pgbouncer');
    expect(runs(postgres)).toContain('scripts/fixtures/postgres/vitest.config.ts');
    expect(postgres.outputs?.['not-run']).toBeDefined();
    const ready = (postgres.steps ?? []).find((s) => s.id === 'ready');
    expect(ready?.run).toContain('not-run=the service did not start');
    const fixture = (postgres.steps ?? []).find((s) => (s.run ?? '').includes('vitest.config.ts'));
    expect(fixture?.if).toContain("steps.ready.outputs.not-run == ''");
  });

  it('tier2 reports and never fails; tier2-attach adds the record and table to the Release without touching the tag', () => {
    const tier2 = after.tier2!;
    expect(tier2['continue-on-error']).toBe(true);
    expect(runs(tier2)).toContain('stage tier2');
    expect(runs(tier2)).not.toContain('stage perf');
    expect(runs(tier2)).toContain('perf-history.json');
    const attach = after['tier2-attach']!;
    expect(needs(attach)).toEqual(['tier2']);
    expect(attach.permissions).toMatchObject({ contents: 'write' });
    const run = runs(attach);
    expect(run).toContain('perf-record.json');
    expect(run).toContain('perf-history.json');
    expect(run).toContain('gh release upload');
    expect(run).toContain('gh release edit');
    expect(run).toContain('record.table');
    expect(run).not.toContain('merged.values');
    expect(run).toContain('nextHistory');
  });

  it('tier2-attach attaches only when the checked-out commit is the commit tag v<version> points to; otherwise it says no Release and stays green', () => {
    const historyStep = (after['tier2-attach']!.steps ?? []).find((s) => s.id === 'history')!;
    expect(historyStep).toBeDefined();
    expect(historyStep.env?.REF).toBe('${{ inputs.ref }}');
    expect(after['tier2-attach']!.outputs).toMatchObject({ record: "${{ steps.history.outputs.record }}", release: "${{ steps.history.outputs.release }}" });
    const script = historyStep.run!;
    expect(script).toContain('TAG_REF="refs/tags/v$V"');
    expect(script).toContain('git rev-parse -q --verify "$TAG_REF^{commit}"');
    expect(script).toContain('git rev-parse HEAD');
    expect(script).toContain('there is no Release for this ref');
    expect(script).toContain('release=no');
    expect(script).toContain('exit 0');
    expect(script).not.toContain('${{ inputs.ref }}');
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-attach-'));
    const repo = path.join(base, 'repo');
    const tmpTier = path.join(base, 'tier2');
    const bin = path.join(base, 'bin');
    try {
      fs.mkdirSync(repo, { recursive: true });
      fs.mkdirSync(bin, { recursive: true });
      fs.mkdirSync(tmpTier, { recursive: true });
      fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ version: '0.41.0' }) + '\n');
      fs.symlinkSync(path.join(process.cwd(), 'scripts'), path.join(repo, 'scripts'));
      fs.writeFileSync(path.join(tmpTier, 'perf-record.json'), JSON.stringify({ values: [], table: [] }) + '\n');
      fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
      const git = (...args: string[]) => {
        const r = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
        expect(r.status, r.stderr).toBe(0);
        return r.stdout.trim();
      };
      git('init', '-q');
      git('config', 'user.email', 'test@example.com');
      git('config', 'user.name', 'Test');
      git('add', 'package.json');
      git('commit', '-q', '-m', 'release');
      git('tag', 'v0.41.0');
      const tagCommit = git('rev-parse', 'HEAD');
      git('commit', '-q', '--allow-empty', '-m', 'after release');
      const laterCommit = git('rev-parse', 'HEAD');
      const runStep = (ref: string) => {
        const envFile = path.join(base, `env-${ref.replace(/\W/g, '')}`);
        const outFile = path.join(base, `out-${ref.replace(/\W/g, '')}`);
        fs.writeFileSync(envFile, '');
        fs.writeFileSync(outFile, '');
        const r = spawnSync('bash', ['-c', script.replaceAll('/tmp/tier2', tmpTier)], {
          cwd: repo,
          encoding: 'utf8',
          env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}`, REF: ref, GITHUB_ENV: envFile, GITHUB_OUTPUT: outFile, GH_TOKEN: 'test' },
        });
        return { r, outputs: fs.readFileSync(outFile, 'utf8'), env: fs.readFileSync(envFile, 'utf8') };
      };
      // The tag's own commit: the tag points at HEAD, so the record and history are prepared.
      git('checkout', '-q', tagCommit);
      const matched = runStep(tagCommit);
      expect(matched.r.status, matched.r.stderr).toBe(0);
      expect(matched.outputs).toContain('record=yes');
      expect(matched.outputs).toContain('release=yes');
      expect(matched.outputs).not.toContain('release=no');
      expect(fs.existsSync(path.join(tmpTier, 'perf-history.json'))).toBe(true);
      // A later commit with the same package version still resolves to v0.41.0, but v0.41.0 points at another commit.
      fs.rmSync(path.join(tmpTier, 'perf-history.json'), { force: true });
      git('checkout', '-q', laterCommit);
      const mismatched = runStep(laterCommit);
      expect(mismatched.r.status, mismatched.r.stderr).toBe(0);
      expect(mismatched.outputs).toContain('record=yes');
      expect(mismatched.outputs).toContain('release=no');
      expect(mismatched.r.stdout).toContain('there is no Release for this ref');
      expect(fs.existsSync(path.join(tmpTier, 'perf-history.json'))).toBe(false);
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });

  it('the summary writes one verdict line with the version, and the not-run form after it', () => {
    const summary = after.summary!;
    expect(summary.if).toBe('always()');
    expect(needs(summary)).toEqual(expect.arrayContaining([...AFTER_CHECKS, 'tier2', 'tier2-attach']));
    const run = runs(summary);
    expect(run).toContain('is released. Every check after release passed.');
    expect(run).toContain('failed after release:');
    expect(run).toContain('Fix it in the next patch.');
    expect(run).toContain('is released. Not run:');
    expect(run).toContain('GITHUB_STEP_SUMMARY');
    expect(run).toContain('DEEP_NOT_RUN');
    expect(run).toContain('POSTGRES_NOT_RUN');
    expect(run).toContain('TIER2_RECORD');
    expect(run).toContain('TIER2_ATTACH');
    expect((summary.steps ?? []).some((s) => JSON.stringify(s.env ?? {}).includes('needs.deep.outputs.not-run'))).toBe(true);
    expect((summary.steps ?? []).some((s) => JSON.stringify(s.env ?? {}).includes('needs.postgres.outputs.not-run'))).toBe(true);
    expect((summary.steps ?? []).some((s) => JSON.stringify(s.env ?? {}).includes('needs.tier2-attach.outputs.record'))).toBe(true);
  });

  it('reads TIER2 and TIER2_ATTACH: a failed tier2-attach is named and no record says Tier 2 was not run', () => {
    const step = (after.summary!.steps ?? []).find((s) => (s.run ?? '').includes('GITHUB_STEP_SUMMARY'))!;
    const run = (overrides: Record<string, string>) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-summary-'));
      const file = path.join(dir, 'summary.md');
      try {
        const env = {
          ...process.env,
          PATH: process.env.PATH ?? '',
          REF: 'v0.41.0',
          GITHUB_STEP_SUMMARY: file,
          AUDIT: 'success', INTERACTIONS: 'success', KEYBOARD: 'success', REST: 'success',
          DEEP: 'success', CREATED: 'success', POSTGRES: 'success',
          TIER2: 'success', TIER2_ATTACH: 'success',
          TIER2_RECORD: 'yes', TIER2_RELEASE: 'yes',
          ...overrides,
        };
        const r = spawnSync('bash', ['-c', step.run!], { env, encoding: 'utf8' });
        expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0);
        return fs.readFileSync(file, 'utf8');
      } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    };
    const passed = run({});
    expect(passed).toContain('v0.41.0 is released. Every check after release passed.');
    expect(passed).not.toContain('Tier 2 was not run');
    const failedAttach = run({ TIER2_ATTACH: 'failure' });
    expect(failedAttach).toContain('failed after release: tier2-attach');
    expect(failedAttach).toContain('Fix it in the next patch.');
    expect(failedAttach).not.toContain('Every check after release passed.');
    const noRecord = run({ TIER2_RECORD: 'no', TIER2_ATTACH: 'success' });
    expect(noRecord).toContain('Tier 2 was not run');
    expect(noRecord).not.toContain('Every check after release passed.');
    const skippedTier2 = run({ TIER2: 'skipped' });
    expect(skippedTier2).toContain('Not run: tier2 (the job was skipped).');
  });

  it('passes inputs.ref to every after-release script through env, never inside a run script', () => {
    for (const [name, job] of Object.entries(after)) {
      for (const step of job.steps ?? []) {
        if (!step.run) continue;
        expect(step.run, `${name}: ${step.name}`).not.toMatch(/\$\{\{\s*inputs\.ref\s*\}\}/);
      }
    }
    for (const name of ['deep', 'tier2', 'tier2-attach', 'summary']) {
      expect((after[name]!.steps ?? []).some((s) => s.env?.REF === '${{ inputs.ref }}'), name).toBe(true);
    }
    expect((after.summary!.steps ?? []).some((s) => (s.run ?? '').includes('REF') && s.env?.REF === '${{ inputs.ref }}')).toBe(true);
  });
});

describe('weekly.yml is gone', () => {
  it('exists nowhere and nothing schedules a weekly run in its place', () => {
    expect(fs.existsSync('.github/workflows/weekly.yml')).toBe(false);
    expect(fs.existsSync('tests/cli-weekly-jobs.test.ts')).toBe(false);
    for (const file of fs.readdirSync('.github/workflows').filter((f) => /\.ya?ml$/.test(f))) {
      const text = fs.readFileSync(`.github/workflows/${file}`, 'utf8');
      expect(text, file).not.toMatch(/^\s*schedule:/m);
      expect(text, file).not.toContain('weekly.yml');
    }
  });
});

// The reader the workflows are read through, except two branches the workflows never take: an unreadable line, which the
// contract requires the reader to refuse by line number rather than return a partial tree, and a quote escaped inside a
// quoted scalar.
describe('the reader the workflows are read through', () => {
  it('refuses a line it cannot read, naming the line and its text', () => {
    expect(() => parseYaml('jobs:\n  build:\n    runs-on: ubuntu\n    this is not yaml\n')).toThrow(/^line 4: not a "key: value" line: "    this is not yaml"$/);
    expect(() => parseYaml('jobs:\n  build: 1\n   other: 2\n')).toThrow(/^line 3: unexpected indentation/);
  });

  it("reads a quote escaped with '' and keeps a block scalar's own lines", () => {
    const text = parseYaml("note: 'it''s here'\nrun: |\n  set -e\n  echo \"a: b\"\n");
    expect(text).toEqual({ note: "it's here", run: 'set -e\necho "a: b"\n' });
  });
});

describe('the 20-sample protocol is deleted', () => {
  it('leaves no script, browser depth, stage or workflow step', () => {
    // A gate that waits on a measurement fails for the wrong reason: measured on one product, the protocol took its push
    // gate from 1 h 47 m to 2 h 37 m against a 180-minute limit. The protocol, its depth and its stage are removed.
    for (const file of ['scripts/perf.ts', 'scripts/lib/live-start.ts', 'tests/live-start-conditions.test.ts', 'scripts/fixtures/deep/config-live.ts']) {
      expect(fs.existsSync(file), file).toBe(false);
    }
    expect(GATE_DEPTHS).not.toContain('perf');
    expect(STAGE_DEPTHS).toEqual({ tier2: 'timed' });
    expect('perf' in STAGE_DEPTHS).toBe(false);
    expect(release.perf).toBeUndefined();
    const testRun = fs.readFileSync('scripts/test-run.ts', 'utf8');
    expect(testRun).not.toContain("'perf'");
    expect(testRun).not.toMatch(/stagePerf|STAGE_DEPTHS\.perf/);
    const plan = fs.readFileSync('scripts/lib/browser-plan.ts', 'utf8');
    expect(plan).not.toMatch(/'perf'|perf protocol|20-sample/);
    expect(runs(release.static!)).not.toContain('stage perf');
    for (const [name, job] of Object.entries(after)) expect(runs(job), name).not.toContain('stage perf');
  });
});
