// @vitest-environment node
// What the release workflows guarantee that their job graphs do not: who holds a credential, that a failed run's output
// is kept, and that every job has a clock. The graphs themselves (which jobs exist, what each needs) are asserted by
// tests/cli-release-graph.test.ts. Both read the workflows through tests/lib/yaml.ts. Only `publish` may request the npm
// OIDC token; only `publish` and `release` may write to the repository before the release, and only `tier2-attach` after
// it (the Release's assets and notes, never the tag).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseYaml } from './lib/yaml';

const ROOT = path.resolve(import.meta.dirname, '..');
type Step = { uses?: string; name?: string; run?: string; if?: string; with?: Record<string, unknown>; env?: Record<string, unknown> };
type Job = { environment?: unknown; permissions?: Record<string, string>; 'timeout-minutes'?: number; steps?: Step[]; [key: string]: unknown };

const readJobs = (file: string): Record<string, Job> => (parseYaml(fs.readFileSync(path.join(ROOT, file), 'utf8')) as { jobs: Record<string, Job> }).jobs;
const jobs = readJobs('.github/workflows/release.yml');
const after = readJobs('.github/workflows/after-release.yml');
const publish = jobs.publish!;
const consumer = jobs.consumer!;
const recovery = jobs.recovery!;
/** Everything a job's steps say, for a rule about a word none of them may hold. */
const said = (job: Job): string => JSON.stringify(job.steps ?? []);

describe('the release workflow', () => {
  it('gives the consumer and recovery no credential', () => {
    for (const [name, job] of [['consumer', consumer], ['recovery', recovery]] as const) {
      expect(job.environment, name).toBeUndefined();
      expect(job.permissions, name).toBeUndefined();
      expect(JSON.stringify(job), name).not.toContain('id-token');
      expect(JSON.stringify(job), name).not.toContain('secrets.');
    }
  });

  it('lets no job but publish and release hold id-token or contents: write', () => {
    for (const [name, job] of Object.entries(jobs)) {
      if (['publish', 'release'].includes(name)) continue;
      expect(job.permissions?.['id-token'], name).not.toBe('write');
      expect(job.permissions?.contents, name).not.toBe('write');
      expect(said(job), name).not.toContain('id-token');
    }
    expect(publish.permissions?.['id-token']).toBe('write');
    expect(publish.environment).toBe('npm');
    expect(jobs.release!.permissions).toMatchObject({ contents: 'write', actions: 'write' });
  });

  it("keeps a failed consumer or recovery run's own output, so a red names its cause", () => {
    for (const [name, job, artifact] of [['consumer', consumer, 'consumer-test'], ['recovery', recovery, 'recovery-test']] as const) {
      const upload = (job.steps ?? []).find((step) => step.uses?.startsWith('actions/upload-artifact@'));
      expect(upload, name).toBeDefined();
      expect(upload!.if, name).toBe('always()');
      expect(upload!.with, name).toMatchObject({ name: artifact, path: 'out/', 'if-no-files-found': 'ignore' });
    }
  });

  it('gives every job its own clock', () => {
    for (const [name, job] of Object.entries(jobs)) expect(typeof job['timeout-minutes'], name).toBe('number');
  });
});

describe('the after-release workflow', () => {
  it('keeps every job on a clock, and holds no npm credential', () => {
    for (const [name, job] of Object.entries(after)) {
      expect(typeof job['timeout-minutes'], name).toBe('number');
      expect(job.permissions?.['id-token'], name).not.toBe('write');
      expect(JSON.stringify(job), name).not.toContain('secrets.');
    }
  });

  it('lets no job but tier2-attach write to the repository, and never with checkout credentials', () => {
    for (const [name, job] of Object.entries(after)) {
      if (name !== 'tier2-attach') expect(job.permissions?.contents, name).not.toBe('write');
      for (const step of (job.steps ?? []).filter((s) => s.uses?.startsWith('actions/checkout@'))) {
        expect(step.with?.['persist-credentials'], name).toBe(false);
        expect(step.with?.ref, name).toBe(name === 'tier2' ? '${{ github.sha }}' : '${{ inputs.ref }}');
      }
    }
    expect(after['tier2-attach']!.permissions).toMatchObject({ contents: 'write' });
  });

  it('keeps the sweeps and created output when they fail', () => {
    for (const name of ['sweep-audit', 'sweep-interactions', 'sweep-keyboard', 'sweep-rest', 'deep', 'created']) {
      const uploads = (after[name]!.steps ?? []).filter((s) => s.uses?.startsWith('actions/upload-artifact@'));
      expect(uploads.some((u) => u.if === 'failure()' || u.if === 'always()'), name).toBe(true);
      expect(uploads.every((u) => (u.with?.name as string | undefined)?.startsWith('after-release-')), name).toBe(true);
    }
  });
});
