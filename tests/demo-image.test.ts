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

/** A temporary copy of the files `apply.sh` touches, optionally with its accent or name line removed from app.config.ts. */
function copyForApply({ withAccent = true, withName = true } = {}): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-demo-image-'));
  temps.push(dir);
  for (const f of ['.github/demo/icon.svg', '.github/demo/icon-full.svg', '.github/demo/apply.sh', 'src/app.config.ts', 'app/icon.ts']) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  }
  if (!withAccent || !withName) {
    const config = path.join(dir, 'src/app.config.ts');
    let text = fs.readFileSync(config, 'utf8');
    if (!withAccent) text = text.replace(/^  accent: .*\n/m, '');
    if (!withName) text = text.replace(/^  name: 'ZZ Meridian',\n/m, '');
    fs.writeFileSync(config, text);
  }
  return dir;
}

const runApply = (cwd: string) => spawnSync('sh', ['.github/demo/apply.sh'], { cwd, encoding: 'utf8' });

describe('the demo image mark', () => {
  it('apply.sh gives the copy the icons, the logo and icon config, the demo name and no generated icon route', () => {
    const dir = copyForApply();
    const icon = fs.readFileSync(path.join(ROOT, '.github/demo/icon.svg'));
    const full = fs.readFileSync(path.join(ROOT, '.github/demo/icon-full.svg'));
    const run = runApply(dir);
    expect(run.status, run.stderr).toBe(0);
    expect(fs.readFileSync(path.join(dir, 'public/logo.svg')).equals(icon)).toBe(true);
    expect(fs.readFileSync(path.join(dir, 'app/icon.svg')).equals(icon)).toBe(true);
    expect(fs.readFileSync(path.join(dir, 'public/app-icon.svg')).equals(full)).toBe(true);
    expect(fs.existsSync(path.join(dir, 'app/icon.ts'))).toBe(false);

    const config = fs.readFileSync(path.join(dir, 'src/app.config.ts'), 'utf8');
    const lines = config.split('\n');
    const accent = lines.findIndex((l) => /^  accent: /.test(l));
    expect(accent).toBeGreaterThan(-1);
    const logo = lines[accent + 1]!.match(/^  logo: '([^']+)',$/);
    expect(logo, lines[accent + 1]).toBeTruthy();
    expect(logoSource(logo![1])).toBe('/logo.svg');
    const appIcon = lines[accent + 2]!.match(/^  icon: '([^']+)',$/);
    expect(appIcon, lines[accent + 2]).toBeTruthy();
    expect(logoSource(appIcon![1])).toBe('/app-icon.svg');
    expect(lines[accent + 3]).toBe("  iconGround: '#5d6499',");
    expect(lines.filter((l) => /^  name: /.test(l))).toEqual(["  name: 'Meridian',"]);
  });

  it('apply.sh exits non-zero when the config has no accent line', () => {
    const dir = copyForApply({ withAccent: false });
    const before = fs.readFileSync(path.join(dir, 'src/app.config.ts'), 'utf8');
    const run = runApply(dir);
    expect(run.status).not.toBe(0);
    expect(run.stderr.trim().split('\n')).toHaveLength(1);
    expect(fs.readFileSync(path.join(dir, 'src/app.config.ts'), 'utf8')).toBe(before);
  });

  it('apply.sh exits non-zero when the config has no name line to rename', () => {
    const dir = copyForApply({ withName: false });
    const before = fs.readFileSync(path.join(dir, 'src/app.config.ts'), 'utf8');
    const run = runApply(dir);
    expect(run.status).not.toBe(0);
    expect(run.stderr.trim().split('\n')).toHaveLength(1);
    expect(fs.readFileSync(path.join(dir, 'src/app.config.ts'), 'utf8')).toBe(before);
  });

  it('the template keeps its neutral mark and name', () => {
    expect((app as { logo?: unknown; icon?: unknown }).logo).toBeUndefined();
    expect((app as { logo?: unknown; icon?: unknown }).icon).toBeUndefined();
    expect((app as { name: string }).name).toBe('ZZ Meridian');
    expect(fs.existsSync(path.join(ROOT, 'app/icon.ts'))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, 'public/logo.svg'))).toBe(false);
    expect(fs.existsSync(path.join(ROOT, 'app/icon.svg'))).toBe(false);
    expect(fs.existsSync(path.join(ROOT, 'public/app-icon.svg'))).toBe(false);
    expect(PAYLOAD_EXCLUDE.test('.github/demo/icon.svg')).toBe(true);
    expect(PAYLOAD_EXCLUDE.test('.github/demo/icon-full.svg')).toBe(true);
    expect(PAYLOAD_EXCLUDE.test('.github/demo/apply.sh')).toBe(true);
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
