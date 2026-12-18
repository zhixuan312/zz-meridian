// @vitest-environment node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PAYLOAD_EXCLUDE } from '../cli/scripts/build-payload.ts';
import { app } from '../src/app.config.ts';
import { logoSource } from '../src/lib/logo.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const temps: string[] = [];

afterEach(() => {
  for (const dir of temps.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

/** A temporary copy of the files `apply.sh` touches, optionally with its name line removed from app.config.ts. */
function copyForApply({ withName = true } = {}): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-demo-image-'));
  temps.push(dir);
  for (const f of ['.github/demo/apply.sh', 'src/app.config.ts', 'app/icon.ts', 'public/logo.svg', 'public/app-icon.svg']) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  }
  if (!withName) {
    const config = path.join(dir, 'src/app.config.ts');
    fs.writeFileSync(config, fs.readFileSync(config, 'utf8').replace(/^  name: 'ZZ Meridian',\n/m, ''));
  }
  return dir;
}

const runApply = (cwd: string) => spawnSync('sh', ['.github/demo/apply.sh'], { cwd, encoding: 'utf8' });

describe('the demo image mark', () => {
  it('apply.sh only renames the app to Meridian and leaves the logo, icons and tab route as the template has them', () => {
    const dir = copyForApply();
    const before = fs.readFileSync(path.join(dir, 'src/app.config.ts'), 'utf8');
    const run = runApply(dir);
    expect(run.status, run.stderr).toBe(0);
    const after = fs.readFileSync(path.join(dir, 'src/app.config.ts'), 'utf8');
    expect(after).toBe(before.replace("  name: 'ZZ Meridian',", "  name: 'Meridian',"));
    expect(fs.readFileSync(path.join(dir, 'public/logo.svg')).equals(fs.readFileSync(path.join(ROOT, 'public/logo.svg')))).toBe(true);
    expect(fs.readFileSync(path.join(dir, 'public/app-icon.svg')).equals(fs.readFileSync(path.join(ROOT, 'public/app-icon.svg')))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'app/icon.ts'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'app/icon.svg'))).toBe(false);
    expect(fs.existsSync(path.join(dir, '.github/demo/icon.svg'))).toBe(false);
    expect(fs.existsSync(path.join(dir, '.github/demo/icon-full.svg'))).toBe(false);
  });

  it('apply.sh exits non-zero when the config has no name line to rename', () => {
    const dir = copyForApply({ withName: false });
    const before = fs.readFileSync(path.join(dir, 'src/app.config.ts'), 'utf8');
    const run = runApply(dir);
    expect(run.status).not.toBe(0);
    expect(run.stderr.trim().split('\n')).toHaveLength(1);
    expect(fs.readFileSync(path.join(dir, 'src/app.config.ts'), 'utf8')).toBe(before);
  });

  it('the template carries Meridian\'s logo, icon and tab route as its defaults', () => {
    expect((app as { logo?: unknown; icon?: unknown; iconGround?: unknown }).logo).toBe('/logo.svg');
    expect((app as { logo?: unknown; icon?: unknown; iconGround?: unknown }).icon).toBe('/app-icon.svg');
    expect((app as { logo?: unknown; icon?: unknown; iconGround?: unknown }).iconGround).toBe('#5d6499');
    expect((app as { name: string }).name).toBe('ZZ Meridian');
    expect(fs.existsSync(path.join(ROOT, 'app/icon.ts'))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, 'app/icon.svg'))).toBe(false);
    for (const file of ['public/logo.svg', 'public/app-icon.svg']) {
      expect(fs.existsSync(path.join(ROOT, file)), file).toBe(true);
      expect(fs.readFileSync(path.join(ROOT, file), 'utf8')).toContain('#5d6499');
    }
    expect(PAYLOAD_EXCLUDE.test('public/logo.svg')).toBe(false);
    expect(PAYLOAD_EXCLUDE.test('public/app-icon.svg')).toBe(false);
    expect(PAYLOAD_EXCLUDE.test('.github/demo/apply.sh')).toBe(true);
    expect(fs.existsSync(path.join(ROOT, '.github/demo/icon.svg'))).toBe(false);
    expect(fs.existsSync(path.join(ROOT, '.github/demo/icon-full.svg'))).toBe(false);
  });

  it('the demo keeps the four manifest icon versions it had in 0.42.2', async () => {
    const { installIcon } = await import('../src/lib/app-icon.ts');
    const versions = Object.fromEntries(
      ['any-192', 'maskable-192', 'any-512', 'maskable-512'].map((name) => [name, installIcon(name)!.version]),
    );
    expect(versions).toEqual({
      'any-192': '23d75524',
      'maskable-192': 'e0718e71',
      'any-512': '4cb73396',
      'maskable-512': 'd07be1ac',
    });
  });

  it('the Dockerfile applies the mark before the build and serves public in the runtime image', () => {
    const dockerfile = fs.readFileSync(path.join(ROOT, 'Dockerfile'), 'utf8');
    const buildStart = dockerfile.indexOf(' AS build');
    const runtimeStart = dockerfile.indexOf(' AS runtime');
    expect(buildStart).toBeGreaterThan(-1);
    expect(runtimeStart).toBeGreaterThan(buildStart);
    const build = dockerfile.slice(buildStart, runtimeStart);
    const applyAt = build.indexOf('.github/demo/apply.sh');
    const buildAt = build.indexOf('pnpm build');
    expect(applyAt).toBeGreaterThan(-1);
    expect(buildAt).toBeGreaterThan(applyAt);
    const cacheAt = build.indexOf('rm -rf .next/cache');
    expect(cacheAt).toBeGreaterThan(buildAt);
    expect(cacheAt).toBeLessThan(build.indexOf('mkdir -p /runtime'));
    const runtime = dockerfile.slice(runtimeStart);
    expect(runtime).toMatch(/^COPY --from=build\b[^\n]*\/app\/public\s+\.\/public\s*$/m);
  });

  it('demo.yml names only the two CapRover secrets, tags the version and the commit, and deploys the version tag', () => {
    const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/demo.yml'), 'utf8');
    const caprover = [...workflow.matchAll(/secrets\.(CAPROVER_[A-Z0-9_]+)/g)].map((m) => m[1]);
    expect([...new Set(caprover)].sort()).toEqual(['CAPROVER_TOKEN_MERIDIAN', 'CAPROVER_URL']);
    expect(workflow).not.toMatch(/CAPROVER_SERVER|CAPROVER_APP_TOKEN|CAPROVER_APP\b/);
    expect(workflow).not.toMatch(/APP_RELEASE/);

    const metaStep = workflow.match(/id: meta\n\s+run: \|\n((?: {10}[^\n]*\n)+)/);
    expect(metaStep).toBeTruthy();
    const script = metaStep![1]!.split('\n').map((l) => l.slice(10)).join('\n');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-demo-meta-'));
    temps.push(dir);
    const out = path.join(dir, 'github-output');
    fs.writeFileSync(out, '');
    const meta = spawnSync('bash', ['-ec', script], {
      cwd: ROOT,
      env: { ...process.env, GITHUB_SHA: '0123456789abcdef0123456789abcdef01234567', GITHUB_OUTPUT: out },
      encoding: 'utf8',
    });
    expect(meta.status, meta.stderr).toBe(0);
    const version = (JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;
    const lines = fs.readFileSync(out, 'utf8').trim().split('\n');
    expect(lines).toContain(`version=${version}`);
    expect(lines).toContain(`image=ghcr.io/zhixuan312/zz-meridian:${version}`);
    expect(workflow).toMatch(/tags: \|\n\s+ghcr\.io\/zhixuan312\/zz-meridian:\$\{\{ steps\.meta\.outputs\.version \}\}\n\s+ghcr\.io\/zhixuan312\/zz-meridian:\$\{\{ github\.sha \}\}/);
    expect(workflow).toMatch(/image: \$\{\{ steps\.meta\.outputs\.image \}\}/);
    expect(workflow).toMatch(/IMAGE: \$\{\{ needs\.build\.outputs\.image \}\}/);
  });

  describe('demo.yml tag check', () => {
    const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/demo.yml'), 'utf8');
    const step = workflow.match(/- name: Require the v<version> tag on this commit\n\s+run: \|\n((?: {10}[^\n]*\n)+)/);
    const script = step![1]!.split('\n').map((l) => l.slice(10)).join('\n');

    function repo(): { repo: string; commit: (message: string) => string } {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-demo-tag-'));
      temps.push(dir);
      const remote = path.join(dir, 'remote.git');
      const work = path.join(dir, 'repo');
      fs.mkdirSync(work);
      const git = (cwd: string, ...args: string[]) => {
        const r = spawnSync('git', ['-c', 'user.email=test@example.com', '-c', 'user.name=Test', '-c', 'commit.gpgsign=false', ...args], {
          cwd,
          encoding: 'utf8',
          env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
        });
        expect(r.status, r.stderr).toBe(0);
        return r.stdout.trim();
      };
      git(dir, 'init', '-q', '--bare', remote);
      git(work, 'init', '-q');
      fs.writeFileSync(path.join(work, 'package.json'), `${JSON.stringify({ version: '1.2.3' }, null, 2)}\n`);
      git(work, 'add', 'package.json');
      git(work, 'commit', '-qm', 'one');
      git(work, 'remote', 'add', 'origin', remote);
      git(work, 'push', '-q', 'origin', 'HEAD:refs/heads/main');
      return {
        repo: work,
        commit: (message: string) => {
          fs.writeFileSync(path.join(work, 'file.txt'), `${message}\n`);
          git(work, 'add', 'file.txt');
          git(work, 'commit', '-qm', message);
          return git(work, 'rev-parse', 'HEAD');
        },
      };
    }

    const run = (cwd: string, sha: string) => spawnSync('bash', ['-ec', script], {
      cwd,
      env: { ...process.env, GITHUB_SHA: sha },
      encoding: 'utf8',
    });

    it('stops when the tag does not exist', () => {
      const r = repo();
      const sha = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: r.repo, encoding: 'utf8' }).stdout.trim();
      const out = run(r.repo, sha);
      expect(out.status).not.toBe(0);
      expect(out.stderr).toContain('1.2.3');
      expect(out.stderr).toContain('v1.2.3');
      expect(out.stderr).toContain(sha);
    });

    it('stops when the tag points to another commit', () => {
      const r = repo();
      const old = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: r.repo, encoding: 'utf8' }).stdout.trim();
      const built = r.commit('two');
      const tag = spawnSync('git', ['-c', 'user.email=test@example.com', '-c', 'user.name=Test', 'tag', 'v1.2.3', old], { cwd: r.repo, encoding: 'utf8' });
      expect(tag.status, tag.stderr).toBe(0);
      const push = spawnSync('git', ['push', '-q', 'origin', 'refs/tags/v1.2.3'], { cwd: r.repo, encoding: 'utf8' });
      expect(push.status, push.stderr).toBe(0);
      const out = run(r.repo, built);
      expect(out.status).not.toBe(0);
      expect(out.stderr).toContain('1.2.3');
      expect(out.stderr).toContain(old);
      expect(out.stderr).toContain(built);
    });

    for (const kind of ['lightweight', 'annotated'] as const) {
      it(`passes when a ${kind} tag points to the building commit`, () => {
        const r = repo();
        const sha = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: r.repo, encoding: 'utf8' }).stdout.trim();
        const tag = spawnSync('git', ['-c', 'user.email=test@example.com', '-c', 'user.name=Test', 'tag', ...(kind === 'annotated' ? ['-a', '-m', 'release'] : []), 'v1.2.3', sha], { cwd: r.repo, encoding: 'utf8' });
        expect(tag.status, tag.stderr).toBe(0);
        const push = spawnSync('git', ['push', '-q', 'origin', 'refs/tags/v1.2.3'], { cwd: r.repo, encoding: 'utf8' });
        expect(push.status, push.stderr).toBe(0);
        const out = run(r.repo, sha);
        expect(out.status, out.stderr).toBe(0);
      });
    }
  });
});
