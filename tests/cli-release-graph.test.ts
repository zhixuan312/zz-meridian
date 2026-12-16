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
    expect(on.workflow_dispatch.inputs.baseline.required).toBe(false);
    expect(on.workflow_dispatch.inputs.baseline.default).toBe('');
    expect(on.workflow_dispatch.inputs.baseline.type).toBe('string');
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

  it('checks out the ref for every job except tier2, which checks out the workflow commit as its harness, and holds no publishing credentials anywhere', () => {
    for (const [name, job] of Object.entries(after)) {
      for (const step of (job.steps ?? []).filter((s) => s.uses?.startsWith('actions/checkout@'))) {
        expect(step.with?.ref, name).toBe(name === 'tier2' ? '${{ github.sha }}' : '${{ inputs.ref }}');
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

  it('tier2 builds and measures baseline and ref on one runner, three alternating passes with the workflow commit\'s scripts, and reports without failing', () => {
    const tier2 = after.tier2!;
    expect(tier2['continue-on-error']).toBe(true);
    const run = runs(tier2);
    expect(run).toContain('tier2-pair.ts resolve');
    expect(run).toContain('tier2-pair.ts build');
    expect(run).toContain('tier2-pair.ts measure');
    expect(run).toContain('tier2-pair.ts report');
    expect(run).toContain('for pass in 1 2 3; do');
    expect(run).toMatch(/for pass in 1 2 3; do[\s\S]*baseline-\$pass\.json[\s\S]*ref-\$pass\.json/);
    expect(run).toContain('git worktree add --detach');
    expect(run).toContain('cp -R "$GITHUB_WORKSPACE/scripts"');
    expect(run).toContain('--same-commit');
    expect(run).not.toContain('stage tier2');
    expect(run).not.toContain('stage perf');
    expect(run).not.toContain('perf-history');
    expect(JSON.stringify(tier2)).not.toContain('perf-history');
    expect(run).not.toContain('nextHistory');
    const checkout = (tier2.steps ?? []).find((s) => s.uses?.startsWith('actions/checkout@'));
    expect(checkout?.with?.ref).toBe('${{ github.sha }}');
    expect(checkout?.with?.['fetch-depth']).toBe(0);
    expect(checkout?.with?.['fetch-tags']).toBe(true);
    const attach = after['tier2-attach']!;
    expect(needs(attach)).toEqual(['tier2']);
    expect(attach.permissions).toMatchObject({ contents: 'write' });
    expect(attach.outputs).toMatchObject({
      record: '${{ steps.history.outputs.record }}',
      release: '${{ steps.history.outputs.release }}',
      skip: '${{ steps.history.outputs.skip }}',
    });
    const runAttach = runs(attach);
    expect(runAttach).toContain('perf-record.json');
    expect(runAttach).toContain('gh release upload');
    expect(runAttach).toContain('gh release edit');
    expect(runAttach).toContain('record.table');
    expect(runAttach).not.toContain('perf-history');
    expect(runAttach).not.toContain('nextHistory');
    expect(runAttach).not.toContain('merged.values');
    expect(runAttach).toContain('given-baseline');
    expect(runAttach).toContain('a comparison run with a given baseline attaches nothing');
    const upload = (attach.steps ?? []).map((s) => s.run ?? '').find((r) => r.includes('gh release upload')) ?? '';
    expect(upload).toContain('perf-record.json');
    expect(upload).not.toContain('perf-history');
  });

  it('runs each tier2 run step in its own shell and passes on only what GITHUB_ENV carries', () => {
    const tier2 = after.tier2!;
    const runSteps = (tier2.steps ?? []).filter((s) => typeof s.run === 'string');
    expect(runSteps.length).toBeGreaterThan(3);
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-tier2-steps-'));
    try {
      const bin = path.join(base, 'bin');
      const workspace = path.join(base, 'workspace');
      const runnerTemp = path.join(base, 'runner');
      const log = path.join(base, 'calls.log');
      fs.mkdirSync(bin, { recursive: true });
      fs.mkdirSync(path.join(workspace, 'scripts'), { recursive: true });
      fs.mkdirSync(runnerTemp, { recursive: true });
      fs.writeFileSync(path.join(workspace, 'package.json'), '{}\n');
      fs.writeFileSync(path.join(workspace, 'scripts', 'contrast.ts'), '// stub\n');
      fs.writeFileSync(path.join(workspace, 'scripts', 'other.ts'), '// stub\n');
      fs.writeFileSync(path.join(bin, 'node'), `#!/usr/bin/env bash
set -euo pipefail
echo "node $*" >> "${log}"
case "$*" in
  *"tier2-pair.ts resolve"*)
    cat >> "$GITHUB_ENV" <<'ENV'
REF_COMMIT=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
REF_SHA7=aaaaaaa
BASELINE_COMMIT=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
BASELINE_SHA7=bbbbbbb
BASELINE_LABEL=release 0.40.0
BASELINE_TAG=v0.40.0
BASELINE_GIVEN=no
HAVE_BASELINE=yes
SAME_COMMIT=no
ENV
    ;;
  *"tier2-pair.ts measure"*)
    out=""
    prev=""
    for arg in "$@"; do
      if [ "$prev" = "--out" ]; then out="$arg"; fi
      prev="$arg"
    done
    mkdir -p "$(dirname "$out")"
    printf '[]' > "$out"
    ;;
  *"tier2-pair.ts report"*)
    mkdir -p out
    printf '{"values":[],"table":[]}' > out/perf-record.json
    ;;
esac
exit 0
`, { mode: 0o755 });
      fs.writeFileSync(path.join(bin, 'git'), `#!/usr/bin/env bash
set -euo pipefail
echo "git $*" >> "${log}"
if [ "\${1:-}" = "worktree" ] && [ "\${2:-}" = "add" ]; then
  if [ "\${3:-}" = "--detach" ]; then dest="\${4:-}"; else dest="\${3:-}"; fi
  mkdir -p "$dest"
fi
exit 0
`, { mode: 0o755 });
      fs.writeFileSync(path.join(bin, 'pnpm'), `#!/usr/bin/env bash
set -euo pipefail
echo "pnpm $*" >> "${log}"
exit 0
`, { mode: 0o755 });
      const substitute = (value: unknown) => String(value).replaceAll('${{ inputs.ref }}', 'v0.41.0').replaceAll('${{ inputs.baseline }}', '');
      const baseEnv: Record<string, string> = {};
      for (const [k, v] of Object.entries(process.env)) if (typeof v === 'string') baseEnv[k] = v;
      delete baseEnv.GITHUB_ENV;
      delete baseEnv.GITHUB_OUTPUT;
      baseEnv.PATH = `${bin}:${baseEnv.PATH ?? ''}`;
      baseEnv.RUNNER_TEMP = runnerTemp;
      baseEnv.GITHUB_WORKSPACE = workspace;
      const jobEnv = Object.fromEntries(Object.entries((tier2.env as Record<string, unknown> | undefined) ?? {}).map(([k, v]) => [k, substitute(v)]));
      const carried: Record<string, string> = {};
      for (const [i, step] of runSteps.entries()) {
        const envFile = path.join(base, `env-${i}`);
        const outFile = path.join(base, `out-${i}`);
        fs.writeFileSync(envFile, '');
        fs.writeFileSync(outFile, '');
        const stepEnv = Object.fromEntries(Object.entries(step.env ?? {}).map(([k, v]) => [k, substitute(v)]));
        const r = spawnSync('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', step.run!], {
          cwd: workspace,
          encoding: 'utf8',
          env: { ...baseEnv, ...jobEnv, ...stepEnv, ...carried, NODE_ENV: 'test', GITHUB_ENV: envFile, GITHUB_OUTPUT: outFile },
        });
        expect(r.status, `${step.name ?? 'run'} failed:\n${r.stdout}\n${r.stderr}`).toBe(0);
        for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
          const at = line.indexOf('=');
          if (at > 0) carried[line.slice(0, at)] = line.slice(at + 1);
        }
      }
      const calls = fs.readFileSync(log, 'utf8');
      const passes = path.join(runnerTemp, 'tier2-pair', 'passes');
      expect(carried).toMatchObject({ REF_COMMIT: 'a'.repeat(40), BASELINE_COMMIT: 'b'.repeat(40), HAVE_BASELINE: 'yes' });
      expect(calls).toContain('git worktree add --detach');
      expect(calls.match(/tier2-pair\.ts measure/g)).toHaveLength(6);
      expect(calls).toContain(`tier2-pair.ts report --passes ${passes}`);
      expect(fs.readdirSync(passes).sort()).toEqual(['baseline-1.json', 'baseline-2.json', 'baseline-3.json', 'ref-1.json', 'ref-2.json', 'ref-3.json']);
      expect(fs.existsSync(path.join(workspace, 'out', 'perf-record.json'))).toBe(true);
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });

  it('tier2-attach attaches only when the checked-out commit is the commit tag v<version> points to; otherwise it says no Release and stays green', () => {
    const historyStep = (after['tier2-attach']!.steps ?? []).find((s) => s.id === 'history')!;
    expect(historyStep).toBeDefined();
    expect(historyStep.env?.REF).toBe('${{ inputs.ref }}');
    expect(historyStep.env?.BASELINE).toBe('${{ inputs.baseline }}');
    expect(after['tier2-attach']!.outputs).toMatchObject({ record: "${{ steps.history.outputs.record }}", release: "${{ steps.history.outputs.release }}", skip: "${{ steps.history.outputs.skip }}" });
    const script = historyStep.run!;
    expect(script).toContain('TAG_REF="refs/tags/v$V"');
    expect(script).toContain('git rev-parse -q --verify "$TAG_REF^{commit}"');
    expect(script).toContain('git rev-parse HEAD');
    expect(script).toContain('there is no Release for this ref');
    expect(script).toContain('release=no');
    expect(script).toContain('given-baseline');
    expect(script).toContain('a comparison run with a given baseline attaches nothing');
    expect(script).toContain('skip=no-release');
    expect(script).toContain('exit 0');
    expect(script).not.toContain('${{ inputs.ref }}');
    expect(script).not.toContain('${{ inputs.baseline }}');
    expect(script).not.toContain('perf-history');
    expect(script).not.toContain('nextHistory');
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
      const runStep = (ref: string, baseline = '') => {
        const envFile = path.join(base, `env-${ref.replace(/\W/g, '')}-${baseline.replace(/\W/g, '')}`);
        const outFile = path.join(base, `out-${ref.replace(/\W/g, '')}-${baseline.replace(/\W/g, '')}`);
        fs.writeFileSync(envFile, '');
        fs.writeFileSync(outFile, '');
        const r = spawnSync('bash', ['-c', script.replaceAll('/tmp/tier2', tmpTier)], {
          cwd: repo,
          encoding: 'utf8',
          env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}`, REF: ref, BASELINE: baseline, GITHUB_ENV: envFile, GITHUB_OUTPUT: outFile, GH_TOKEN: 'test' },
        });
        return { r, outputs: fs.readFileSync(outFile, 'utf8'), env: fs.readFileSync(envFile, 'utf8') };
      };
      // The tag's own commit: the tag points at HEAD, so the record is ready to attach.
      git('checkout', '-q', tagCommit);
      const matched = runStep(tagCommit);
      expect(matched.r.status, matched.r.stderr).toBe(0);
      expect(matched.outputs).toContain('record=yes');
      expect(matched.outputs).toContain('release=yes');
      expect(matched.outputs).not.toContain('release=no');
      expect(matched.outputs).not.toContain('skip=given-baseline');
      expect(fs.existsSync(path.join(tmpTier, 'perf-history.json'))).toBe(false);
      // A comparison run with a given baseline attaches nothing, even when the tag points at this commit.
      const given = runStep(tagCommit, 'v0.41.0');
      expect(given.r.status, given.r.stderr).toBe(0);
      expect(given.outputs).toContain('record=yes');
      expect(given.outputs).toContain('release=no');
      expect(given.outputs).toContain('skip=given-baseline');
      expect(given.r.stdout).toContain('a comparison run with a given baseline attaches nothing');
      expect(fs.existsSync(path.join(tmpTier, 'perf-history.json'))).toBe(false);
      // A later commit with the same package version still resolves to v0.41.0, but v0.41.0 points at another commit.
      git('checkout', '-q', laterCommit);
      const mismatched = runStep(laterCommit);
      expect(mismatched.r.status, mismatched.r.stderr).toBe(0);
      expect(mismatched.outputs).toContain('record=yes');
      expect(mismatched.outputs).toContain('release=no');
      expect(mismatched.outputs).toContain('skip=no-release');
      expect(mismatched.r.stdout).toContain('there is no Release for this ref');
      expect(fs.existsSync(path.join(tmpTier, 'perf-history.json'))).toBe(false);
      // No record at all: the Release is left as it is.
      fs.rmSync(path.join(tmpTier, 'perf-record.json'));
      const missing = runStep(laterCommit);
      expect(missing.r.status, missing.r.stderr).toBe(0);
      expect(missing.outputs).toContain('record=no');
      expect(missing.outputs).toContain('skip=no-record');
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });

  it('the summary writes one verdict line with the version, and the not-run form after it', () => {
    const summary = after.summary!;
    expect(summary.if).toBe('always()');
    expect(needs(summary)).toEqual(expect.arrayContaining([...AFTER_CHECKS, 'tier2', 'tier2-attach']));
    const run = runs(summary);
    expect(run).toContain('is released.');
    expect(run).toContain('is not a release.');
    expect(run).toContain('Every check after release passed.');
    expect(run).toContain('failed after release:');
    expect(run).toContain('Fix it in the next patch.');
    expect(run).toContain('Not run:');
    expect(run).toContain('GITHUB_STEP_SUMMARY');
    expect(run).toContain('DEEP_NOT_RUN');
    expect(run).toContain('POSTGRES_NOT_RUN');
    expect(run).toContain('TIER2_RECORD');
    expect(run).toContain('TIER2_ATTACH');
    expect(run).toContain('TIER2_SKIP');
    expect((summary.steps ?? []).some((s) => JSON.stringify(s.env ?? {}).includes('needs.deep.outputs.not-run'))).toBe(true);
    expect((summary.steps ?? []).some((s) => JSON.stringify(s.env ?? {}).includes('needs.postgres.outputs.not-run'))).toBe(true);
    expect((summary.steps ?? []).some((s) => JSON.stringify(s.env ?? {}).includes('needs.tier2-attach.outputs.record'))).toBe(true);
    expect((summary.steps ?? []).some((s) => JSON.stringify(s.env ?? {}).includes('needs.tier2-attach.outputs.skip'))).toBe(true);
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
          TIER2_RECORD: 'yes', TIER2_RELEASE: 'yes', TIER2_SKIP: '',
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
    const givenBaseline = run({ TIER2_SKIP: 'given-baseline', TIER2_RELEASE: 'no' });
    expect(givenBaseline).toContain('v0.41.0 is released. Every check after release passed.');
    expect(givenBaseline).toContain('Not run: tier2-attach (a comparison run with a given baseline attaches nothing).');
    expect(givenBaseline).not.toContain('there is no Release for this ref');
    const noRelease = run({ TIER2_SKIP: 'no-release', TIER2_RELEASE: 'no' });
    expect(noRelease).toContain('Not run: tier2-attach (there is no Release for this ref).');
    // A commit ref is not a release: the same opening on every form, never the package version.
    const commitPassed = run({ REF: 'abc1234' });
    expect(commitPassed).toBe('Commit abc1234 is not a release. Every check after release passed.\n');
    expect(commitPassed).not.toContain('is released');
    const commitFailed = run({ REF: 'abc1234', TIER2_ATTACH: 'failure' });
    expect(commitFailed).toContain('Commit abc1234 is not a release. 1 check failed after release: tier2-attach. Fix it in the next patch.');
    const commitNotRun = run({ REF: 'abc1234', TIER2: 'skipped' });
    expect(commitNotRun).toContain('Commit abc1234 is not a release. Not run: tier2 (the job was skipped).');
    const commitNoRecord = run({ REF: 'abc1234', TIER2_RECORD: 'no' });
    expect(commitNoRecord).toContain('Commit abc1234 is not a release. Not run: Tier 2 was not run (no Tier 2 record was produced).');
    const fullSha = run({ REF: '0123456789abcdef0123456789abcdef01234567' });
    expect(fullSha).toBe('Commit 0123456 is not a release. Every check after release passed.\n');
  });

  it('passes inputs.ref and inputs.baseline to every after-release script through env, never inside a run script', () => {
    for (const [name, job] of Object.entries(after)) {
      for (const step of job.steps ?? []) {
        if (!step.run) continue;
        expect(step.run, `${name}: ${step.name}`).not.toMatch(/\$\{\{\s*inputs\.ref\s*\}\}/);
        expect(step.run, `${name}: ${step.name}`).not.toMatch(/\$\{\{\s*inputs\.baseline\s*\}\}/);
      }
    }
    for (const name of ['deep', 'tier2', 'tier2-attach', 'summary']) {
      expect((after[name]!.steps ?? []).some((s) => s.env?.REF === '${{ inputs.ref }}'), name).toBe(true);
    }
    expect((after.tier2!.steps ?? []).some((s) => s.env?.BASELINE === '${{ inputs.baseline }}')).toBe(true);
    expect((after['tier2-attach']!.steps ?? []).some((s) => s.env?.BASELINE === '${{ inputs.baseline }}')).toBe(true);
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
