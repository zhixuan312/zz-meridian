// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { alreadyAnswered, reconcilePackage, type AnsweredSession } from '../cli/src/reconcile.ts';
import type { Migration, Resolution } from '../cli/src/update-session.ts';

const template = {
  dependencies: { next: '16.3.8', zod: '4.6.5' },
  devDependencies: { typescript: '6.0.3' },
  scripts: { 'test:t2': 'node scripts/test-run.ts t2', 'test:release': 'node scripts/test-run.ts release' },
};
const need = { runtime: ['next', 'zod'], dev: ['typescript'], scripts: ['test:t2', 'test:release'] };
const pkg = (o: object) => JSON.stringify({ name: 'team-app', private: true, ...o }, null, 2) + '\n';
const plan = (o: object, base?: typeof template, shipped?: ReadonlySet<string>) => reconcilePackage(pkg(o), template, need, base, shipped);

const item = (o: Partial<Migration> = {}): Migration => ({
  id: 'script:test:t2',
  summary: 'script "test:t2" differs from Meridian\'s',
  paths: ['package.json'],
  instructions: 'Merge the two.',
  checks: [],
  compared: { project: 'pnpm exec vitest run --tier2', release: 'node scripts/test-run.ts t2' },
  ...o,
});

const resolutionFor = (m: Migration): Resolution => ({ id: `migration:${m.id}`, status: 'resolved', reason: 'Ours is deliberate.', files: { 'package.json': null } });
const session = (id: string, migrations: Migration[], o: { phase?: AnsweredSession['phase']; resolutions?: Resolution[] } = {}): AnsweredSession => ({
  id,
  phase: o.phase ?? 'complete',
  migrations,
  resolutions: o.resolutions ?? migrations.map(resolutionFor),
});

describe('reconcilePackage carries the two values compared for every package.json item', () => {
  it('a script that differs from the release', () => {
    const m = plan({ scripts: { 'test:t2': 'pnpm exec vitest run --tier2', 'test:release': template.scripts['test:release'] } }).migrations.find((x) => x.id === 'script:test:t2')!;
    expect(m.compared).toEqual({ project: 'pnpm exec vitest run --tier2', release: 'node scripts/test-run.ts t2' });
    expect(m.broken).toBeUndefined();
  });

  it('a dependency newer than the tested range, a nonstandard range, and one with an older major', () => {
    const newer = plan({ dependencies: { next: '16.4.0', zod: '4.6.5' }, devDependencies: { typescript: '6.0.3' }, scripts: template.scripts }).migrations.find((x) => x.id === 'dependency:next')!;
    expect(newer.compared).toEqual({ project: '16.4.0', release: '16.3.8' });
    expect(newer.broken).toBeUndefined();

    const odd = plan({ dependencies: { next: '16.3.8', zod: 'workspace:*' }, devDependencies: { typescript: '6.0.3' }, scripts: template.scripts }).migrations.find((x) => x.id === 'dependency:zod')!;
    expect(odd.compared).toEqual({ project: 'workspace:*', release: '4.6.5' });
    expect(odd.broken).toBeUndefined();

    const old = plan({ dependencies: { next: '16.3.8', zod: '4.6.5' }, devDependencies: { typescript: '^5.4.0' }, scripts: template.scripts }).migrations.find((x) => x.id === 'dependency:typescript')!;
    expect(old.compared).toEqual({ project: '^5.4.0', release: '6.0.3' });
    expect(old.broken).toBe(true);
  });

  it('an override of a needed package', () => {
    const m = plan({ dependencies: { next: '16.3.8', zod: '4.6.5' }, devDependencies: { typescript: '6.0.3' }, scripts: template.scripts, pnpm: { overrides: { zod: '4.5.0' } } }).migrations.find((x) => x.id === 'dependency-override:zod')!;
    expect(m.compared).toEqual({ project: '4.5.0', release: '4.6.5' });
    expect(m.broken).toBeUndefined();
  });

  it('a dropped script, broken only when it calls a file the release removes', () => {
    const base = { ...template, scripts: { ...template.scripts, gate: 'node scripts/gate.ts' } };
    const shipped = new Set(['scripts/test-run.ts']);
    const lost = plan({ dependencies: {}, devDependencies: { typescript: '6.0.3' }, scripts: { ...base.scripts, gate: 'node scripts/gate.ts --verbose' } }, base, shipped).migrations.find((x) => x.id === 'script:gate')!;
    expect(lost.compared).toEqual({ project: 'node scripts/gate.ts --verbose', release: null });
    expect(lost.broken).toBe(true);

    const liveBase = { ...base, scripts: { ...base.scripts, live: 'node scripts/test-run.ts live' } };
    const live = plan({ dependencies: {}, devDependencies: { typescript: '6.0.3' }, scripts: { ...liveBase.scripts, live: 'node scripts/test-run.ts live --check' } }, liveBase, shipped).migrations.find((x) => x.id === 'script:live')!;
    expect(live.compared).toEqual({ project: 'node scripts/test-run.ts live --check', release: null });
    expect(live.broken).toBeUndefined();
  });
});

describe('alreadyAnswered', () => {
  const older = session('20261218T100000000Z', [item()]);
  const newer = session('20261218T120000000Z', [item()]);

  it('skips an item answered with the same two values in the most recent completed session holding it', () => {
    expect(alreadyAnswered([older, newer], item())).toBe(true);
  });

  it('asks again when the project value changed', () => {
    expect(alreadyAnswered([older], item({ compared: { project: 'pnpm exec vitest run --tier2', release: 'node scripts/test-run.ts t2' } }))).toBe(true);
    expect(alreadyAnswered([older], item({ compared: { project: 'pnpm exec vitest run', release: 'node scripts/test-run.ts t2' } }))).toBe(false);
  });

  it('asks again when the release value changed', () => {
    expect(alreadyAnswered([older], item({ compared: { project: 'pnpm exec vitest run --tier2', release: 'node scripts/test-run.ts t2 --new' } }))).toBe(false);
  });

  it('reads only the most recent completed session holding the item', () => {
    const changed = session('20261218T130000000Z', [item({ compared: { project: 'pnpm exec vitest run --tier2', release: 'node scripts/test-run.ts t2 --new' } })]);
    expect(alreadyAnswered([older, changed], item())).toBe(false);
  });

  it('answers nothing when the most recent completed session has no two values (before 0.43.0)', () => {
    const ancient = session('20261218T140000000Z', [{ ...item(), compared: undefined }]);
    expect(alreadyAnswered([older, ancient], item())).toBe(false);
  });

  it('ignores an aborted or unfinished session', () => {
    expect(alreadyAnswered([session('20261218T130000000Z', [item()], { phase: 'aborted' })], item())).toBe(false);
    expect(alreadyAnswered([session('20261218T130000000Z', [item()], { phase: 'failed' })], item())).toBe(false);
  });

  it('ignores a completed session that did not resolve the item', () => {
    expect(alreadyAnswered([session('20261218T130000000Z', [item()], { resolutions: [] })], item())).toBe(false);
  });

  it('always raises an item that says something is broken', () => {
    const broken = item({ broken: true });
    expect(alreadyAnswered([session('20261218T130000000Z', [broken])], broken)).toBe(false);
  });
});
